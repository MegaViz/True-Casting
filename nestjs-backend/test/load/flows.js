// k6 load script for the hottest flows (docs/plans/PERFORMANCE_OPTIMIZATION.md, Phase 0.2).
//
//   k6 run -e BASE_URL=https://api-staging.truecasting.in \
//          -e TALENT_TOKEN=... -e COMPANY_TOKEN=... -e LISTING_ID=... -e THREAD_ID=... \
//          -e SOCKET_URL=wss://api-staging.truecasting.in //          nestjs-backend/test/load/flows.js
//
// Tokens are short-lived access JWTs of a staging talent and company account (never production).
// Stages ramp 50 -> 200 virtual users. Watch pool waiting and `pg_stat_statements` while it runs.
import http from "k6/http";
import { check, group, sleep } from "k6";
import crypto from "k6/crypto";
import { Counter, Trend } from "k6/metrics";
import ws from "k6/ws";

// Socket.io scenario metrics (send by the company → message.new at the talent).
const socketLatency = new Trend("socket_message_latency", true);
const socketErrors = new Counter("socket_connect_errors");

const BASE = __ENV.BASE_URL || "http://localhost:5003";
const API = `${BASE}/api/v1`;

export const options = {
  scenarios: {
    sockets: {
      // Concurrent conversations: one company and one talent socket per VU.
      executor: "constant-vus",
      vus: Number(__ENV.SOCKET_VUS || 50),
      duration: "5m",
      exec: "socketFlow",
    },
    ramp: {
      executor: "ramping-vus",
      stages: [
        { duration: "1m", target: 50 },
        { duration: "3m", target: 50 },
        { duration: "1m", target: 200 },
        { duration: "3m", target: 200 },
        { duration: "1m", target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{flow:feed}": ["p(95)<400"],
    "http_req_duration{flow:talent_search}": ["p(95)<600"],
    "http_req_duration{flow:threads}": ["p(95)<300"],
    "http_req_duration{flow:applicants}": ["p(95)<400"],
    "http_req_duration{flow:notifications}": ["p(95)<200"],
    socket_message_latency: ["p(95)<500"],
    socket_connect_errors: ["count<10"],
  },
  summaryTrendStats: ["avg", "p(50)", "p(95)", "p(99)", "max"],
};

const auth = (token) => ({ headers: { Authorization: `Bearer ${token}` } });
const get = (flow, url, token) =>
  http.get(url, { ...auth(token), tags: { flow } });

export default function () {
  const talent = __ENV.TALENT_TOKEN;
  const company = __ENV.COMPANY_TOKEN;

  group("talent", () => {
    check(get("feed", `${API}/feed/collabs?limit=20`, talent), {
      "feed 200": (r) => r.status === 200,
    });
    check(get("threads", `${API}/chat/threads?limit=20`, talent), {
      "threads 200": (r) => r.status === 200,
    });
    check(get("notifications", `${API}/notifications?limit=20`, talent), {
      "notifications 200": (r) => r.status === 200,
    });
    if (__ENV.THREAD_ID) {
      get("messages", `${API}/chat/threads/${__ENV.THREAD_ID}/messages?limit=50`, talent);
    }
  });

  group("company", () => {
    check(get("talent_search", `${API}/talent-search?limit=20`, company), {
      "search 200": (r) => r.status === 200,
    });
    check(get("threads", `${API}/chat/threads?limit=20`, company), {
      "threads 200": (r) => r.status === 200,
    });
    if (__ENV.LISTING_ID) {
      check(
        get("applicants", `${API}/listings/${__ENV.LISTING_ID}/applicants?limit=20`, company),
        { "applicants 200": (r) => r.status === 200 },
      );
    }
  });

  sleep(1);
}

/** RFC 4122 v4 (clientMsgId must be a UUID). */
function uuidv4() {
  const b = new Uint8Array(crypto.randomBytes(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Engine.IO v4 framing over a raw WebSocket: "0" open, "40/chat,{auth}" join
 * the namespace, "42/chat,<id>[event,payload]" emit with ack id, "2"/"3" ping.
 */
function chatSocket(token, onEvent) {
  const url = `${__ENV.SOCKET_URL}/socket.io/?EIO=4&transport=websocket`;
  return (socket) => {
    socket.on("message", (data) => {
      if (data.startsWith("0")) socket.send(`40/chat,${JSON.stringify({ token })}`);
      else if (data === "2") socket.send("3");
      else if (data.startsWith("44/chat")) socketErrors.add(1);
      else onEvent(socket, data);
    });
    return url;
  };
}

export function socketFlow() {
  if (!__ENV.SOCKET_URL || !__ENV.THREAD_ID) return;
  const threadId = __ENV.THREAD_ID;
  const sentAt = {};
  // Talent: join, receive, acknowledge delivery.
  ws.connect(`${__ENV.SOCKET_URL}/socket.io/?EIO=4&transport=websocket`, {}, (talentSocket) => {
    chatSocket(__ENV.TALENT_TOKEN, (socket, data) => {
      if (data.startsWith("40/chat")) {
        socket.send(`42/chat,1${JSON.stringify(["thread.join", { threadId }])}`);
        // Company side in a nested connection sends three messages a second apart.
        ws.connect(`${__ENV.SOCKET_URL}/socket.io/?EIO=4&transport=websocket`, {}, (companySocket) => {
          chatSocket(__ENV.COMPANY_TOKEN, (cs, cdata) => {
            if (!cdata.startsWith("40/chat")) return;
            for (let i = 0; i < 3; i += 1)
              cs.setTimeout(() => {
                const clientMsgId = uuidv4();
                sentAt[clientMsgId] = Date.now();
                cs.send(
                  `42/chat,${10 + i}${JSON.stringify(["message.send", { threadId, clientMsgId, text: "load test" }])}`,
                );
              }, 1000 * (i + 1));
            cs.setTimeout(() => cs.close(), 5000);
          })(companySocket);
        });
      }
      if (data.startsWith('42/chat,["message.new"')) {
        const message = JSON.parse(data.slice("42/chat,".length))[1];
        const started = sentAt[message.clientMsgId];
        if (started) socketLatency.add(Date.now() - started);
        socket.send(
          `42/chat,${JSON.stringify(["delivered", { threadId, lastDeliveredMessageId: Number(message.id) }])}`,
        );
      }
    })(talentSocket);
    talentSocket.setTimeout(() => talentSocket.close(), 6000);
  });
  sleep(1);
}
