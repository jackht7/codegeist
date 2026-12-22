import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse, simulateAbsence, decay } from '../src/scoring.js';
import { buildDemoEvents, demoIssues } from '../src/seed-data.js';

const NOW = Date.UTC(2026, 11, 16);
const byArea = (rows) => Object.fromEntries(rows.map((r) => [r.area, r]));

test('decay halves every 90 days', () => {
  assert.ok(Math.abs(decay(NOW - 90 * 86400000, NOW) - 0.5) < 1e-9);
});

test('demo data gives the intended red / orange / green mix', () => {
  const rows = byArea(analyse(buildDemoEvents(NOW), NOW));
  assert.equal(rows.billing.rating, 'red');
  assert.equal(rows.deployment.rating, 'red');
  assert.equal(rows.auth.rating, 'orange');
  assert.equal(rows.reporting.rating, 'green');
  assert.equal(rows.mobile.rating, 'orange');
  assert.equal(rows.billing.contributors[0].person, 'Priya');
});

test('old activity barely counts (mobile: Lee was dominant 10 months ago)', () => {
  const rows = byArea(analyse(buildDemoEvents(NOW), NOW));
  assert.equal(rows.mobile.contributors[0].person, 'Ana');
});

test('simulate: Marco absent leaves deployment dark and strands his issues', () => {
  const events = buildDemoEvents(NOW);
  const open = demoIssues().map((i, n) => ({ key: `D-${n}`, ...i }));
  const sim = simulateAbsence(events, ['Marco'], open, NOW);
  const dep = sim.areas.find((a) => a.area === 'deployment');
  assert.equal(dep.status, 'dark');
  assert.ok(sim.stranded.length >= 2);
  assert.equal(dep.backups[0], 'Sam');
});

test('empty and tiny data do not crash', () => {
  assert.deepEqual(analyse([], NOW), []);
  const r = analyse([{ area: 'x', person: 'a', type: 'commented', ts: NOW }], NOW);
  assert.equal(r[0].rating, 'unknown');
});

test('tickets counts distinct tickets per area, not events', () => {
  const rows = byArea(analyse(buildDemoEvents(NOW), NOW));
  // billing: Priya 9 + Lee 1 resolved tickets (comments reuse those tickets)
  assert.equal(rows.billing.tickets, 10);
  const two = [
    { area: 'x', person: 'a', type: 'resolved', ts: NOW, ticket: 'K-1' },
    { area: 'x', person: 'a', type: 'assigned', ts: NOW, ticket: 'K-1' },
    { area: 'x', person: 'b', type: 'commented', ts: NOW, ticket: 'K-1' },
    { area: 'x', person: 'b', type: 'commented', ts: NOW, ticket: 'K-2' },
  ];
  assert.equal(analyse(two, NOW)[0].tickets, 2);
});
