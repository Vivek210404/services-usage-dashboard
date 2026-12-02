# Service Usage Dashboard

A small full-stack dashboard for daily platform usage data. It is deliberately dependency-light: Node.js, Express, and a responsive vanilla frontend are served from one process.

## Run

```bash
npm install && npm start
```

Open `http://localhost:3000`.

## Architecture

- `server.js` is the Express API and static frontend host.
- `lib/usage.js` contains the pure cleaning, filtering, aggregation, and trend-detection logic.
- `data/service-usage.json` is the provided source dataset, copied into the project so it is self-contained.
- `public/` contains the dashboard UI.
- `test/usage.test.js` tests cleaning, aggregation, and deterioration detection.

## API

- `GET /api/meta` — available services, dataset dates, and cleaning counters.
- `GET /api/usage?service=&start=&end=&search=` — validated records.
- `GET /api/summary?...` — request count, error rate, request-weighted p95 latency, and cost.
- `GET /api/trends?...` — daily aggregates plus services with worsening reliability and latency.

All endpoints accept optional `service`, `start` (`YYYY-MM-DD`), `end` (`YYYY-MM-DD`), and `search` parameters. Invalid ranges return `400`.

## Data-cleaning decisions and assumptions

The source is an array of daily records. The cleaner normalizes service names to lowercase, sorts records by date, removes exact duplicate records, and excludes records that lack required fields, have invalid dates, negative numbers, or non-numeric required measurements. Missing `p95_ms` does **not** invalidate a record: it is shown as unavailable and excluded only from the request-weighted latency calculation. The supplied dataset contains an exact duplicate, two missing latency values, one negative cost, a case-inconsistent service label, and an out-of-order record. A negative cost is treated as invalid rather than a credit because the assignment describes usage costs and no credit semantics are provided.

“Worsening” requires both a >20% error-rate increase and >15% p95 latency increase between the first and second halves of a service’s selected range. This avoids flagging a service from a single noisy metric.
