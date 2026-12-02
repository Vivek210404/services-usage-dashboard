const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanUsage, summarize, worseningServices } = require('../lib/usage');

test('cleanUsage drops invalid cost, removes exact duplicates, and normalises names', () => {
  const input = [
    { date: '2026-01-01', service: 'Payments-API', region: 'x', requests: 10, errors: 1, p95_ms: 20, cost_usd: 1 },
    { date: '2026-01-01', service: 'Payments-API', region: 'x', requests: 10, errors: 1, p95_ms: 20, cost_usd: 1 },
    { date: '2026-01-02', service: 'bad', region: 'x', requests: 1, errors: 0, p95_ms: 1, cost_usd: -1 }
  ];
  const { rows, issues } = cleanUsage(input);
  assert.equal(rows.length, 1); assert.equal(rows[0].service, 'payments-api');
  assert.equal(issues.duplicates, 1); assert.equal(issues.invalidCost, 1);
});

test('summary calculates request-weighted latency and error rate from records', () => {
  const summary = summarize([{ requests: 100, errors: 2, p95_ms: 100, cost_usd: 2 }, { requests: 300, errors: 6, p95_ms: 200, cost_usd: 3 }]);
  assert.deepEqual(summary, { requests: 400, errors: 8, cost: 5, errorRate: 2, p95Ms: 175, records: 2 });
});

test('worseningServices flags concurrent material error and latency deterioration', () => {
  const rows = ['01','02','03','04'].map((suffix, i) => ({ date: `2026-01-${suffix}`, service: 'search', region: 'x', requests: 100, errors: i < 2 ? 1 : 4, p95_ms: i < 2 ? 100 : 140, cost_usd: 1 }));
  assert.equal(worseningServices(rows)[0].service, 'search');
});
