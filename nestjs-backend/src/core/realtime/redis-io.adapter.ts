/**
 * Socket.io server with the Redis adapter so events reach clients connected
 * to any api process. WebSocket transport only, no per-message deflate,
 * 16 KB frames, 25 s pings; browser origins must be on the CORS allow-list.
 */
import type { INestApplicationContext } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import type { Server, ServerOptions } from "socket.io";
import { validateRequestOrigin } from "../../config/cors.config";
import { KEY_PREFIX, type RedisService } from "../redis/redis.service";

export const SOCKET_IO_KEY = `${KEY_PREFIX}sio`;
export const REALTIME_NAMESPACE = "/chat";

export class RedisIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly redis: RedisService,
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server: Server = super.createIOServer(port, {
      ...(options as ServerOptions),
      path: "/socket.io",
      transports: ["websocket"],
      perMessageDeflate: false,
      maxHttpBufferSize: 16_384,
      pingInterval: 25_000,
      pingTimeout: 20_000,
      allowRequest: (req, callback) => {
        const origin = req.headers.origin;
        // Native mobile clients send no Origin; browsers must be allow-listed.
        callback(null, !origin || validateRequestOrigin(origin).allowed);
      },
    } as ServerOptions);
    server.adapter(
      createAdapter(this.redis.pub, this.redis.subscriber(), {
        key: SOCKET_IO_KEY,
      }),
    );
    return server;
  }
}
