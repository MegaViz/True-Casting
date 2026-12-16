# Performance baseline and observability

Companion to [PERFORMANCE_OPTIMIZATION.md](../plans/PERFORMANCE_OPTIMIZATION.md), Phase 0. Every performance change is checked against numbers taken with the tools below.

## 1. Database and pool (0.1)

`pg_stat_statements` is preloaded by `docs/runbooks/postgresql.conf`; the API and worker export the pool on `/metrics` as `<prefix>db_pool_connections{state="total|idle|waiting"}`, and `collectDefaultMetrics` supplies `<prefix>nodejs_eventloop_lag_p99_seconds`.

Enable the extension once per database (`CREATE EXTENSION IF NOT EXISTS pg_stat_statements;`), then the three Grafana panels:

| Panel | Query |
| --- | --- |
| Top 20 statements | `SELECT calls, round(total_exec_time) AS total_ms, round(mean_exec_time::numeric,2) AS mean_ms, rows, left(query,120) AS query FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 20;` (PostgreSQL data source) |
| Pool waiting per process | `max by (instance) (<prefix>db_pool_connections{state="waiting"})` |
| Event-loop lag p99 | `<prefix>nodejs_eventloop_lag_p99_seconds` (alert above 0.1) |

Alert rule (Prometheus):

```yaml
groups:
  - name: true-casting-db
    rules:
      - alert: DbPoolWaiting
        expr: max by (instance) (<prefix>db_pool_connections{state="waiting"}) > 0
        for: 1m
        labels: { severity: warning }
        annotations:
          summary: "DB pool has waiting requests on {{ $labels.instance }}"
      - alert: EventLoopLag
        expr: <prefix>nodejs_eventloop_lag_p99_seconds > 0.1
        for: 5m
        labels: { severity: warning }
```

`<prefix>` is the metrics prefix in `src/core/observability/metrics.ts`.

Production Postgres must run `docs/runbooks/postgresql.conf`. Verify on the server: `SHOW shared_buffers;` (1536MB), `SHOW random_page_cost;` (1.1), `SHOW jit;` (off), and `SELECT rolname, rolconfig FROM pg_roles WHERE rolname IN ('tc_app','tc_worker');` for the `statement_timeout` settings (10s API, 60s worker).

## 2. API load (0.2)

```powershell
k6 run -e BASE_URL=https://api-staging.truecasting.in `
  -e TALENT_TOKEN=... -e COMPANY_TOKEN=... -e LISTING_ID=... -e THREAD_ID=... `
  -e SOCKET_URL=wss://api-staging.truecasting.in `
  nestjs-backend/test/load/flows.js
```

It ramps 50 → 200 virtual users over the feed, talent search, chat thread list and messages, applicants and notification list, plus a Socket.io connect and `message.send`. Record p50/p95/p99 per `flow` tag from the k6 summary, and the pool-waiting and top-statement panels over the same window. Run it on staging before and after each schema or query change.

## 3. Web bundle and vitals (0.3)

```powershell
npm run build
node scripts/bundle-budget.mjs        # per-route first-load JS table (gzip level 6)
npm run bundle:budget                 # same, exits 1 when a budget is exceeded or GSAP reaches an app route
```

Lighthouse (mobile, Slow 4G) on `/`, `/l/<slug>`, `/auth/sign-in`, `/company`, `/admin`: record LCP, INP, CLS and TTFB next to the table.

## 4. Mobile (0.4)

On a 3–4 GB Android device:

```powershell
cd my-expo-app
npx expo export -p android --source-maps --output-dir dist-android
npx source-map-explorer dist-android/_expo/static/js/android/*.hbc.map
adb shell am force-stop in.truecasting.app
adb shell am start -W -n in.truecasting.app/.MainActivity   # TotalTime, median of 10
```

Also record the release APK size per ABI (Android Studio APK Analyzer) and memory after scrolling the home feed and the company talent tab.
