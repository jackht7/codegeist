// Pure scoring logic: no Forge or Jira imports, so it can be unit tested with plain node.

export const WEIGHTS = { resolved: 3, assigned: 2, commented: 1, reported: 0.5 };
export const HALF_LIFE_DAYS = 90;
export const COVERAGE_TARGET = 0.5; // bus factor = fewest people who together hold >= 50% of knowledge
export const MIN_EVIDENCE = 4; // areas with less total weight are "not enough data"

const DAY = 24 * 60 * 60 * 1000;

export function decay(ts, now) {
  const ageDays = Math.max(0, (now - ts) / DAY);
  return Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
}

/**
 * events: [{ area, person, type, ts }]  type in WEIGHTS
 * returns { [area]: { people: { [person]: score }, total } }
 */
export function scoreEvents(events, now = Date.now()) {
  const areas = {};
  for (const e of events) {
    const w = WEIGHTS[e.type];
    if (!w || !e.person || !e.area) continue;
    const a = (areas[e.area] ||= { people: {}, total: 0, tickets: new Set() });
    if (e.ticket) a.tickets.add(e.ticket);
    const s = w * decay(e.ts, now);
    a.people[e.person] = (a.people[e.person] || 0) + s;
    a.total += s;
  }
  return areas;
}

export function ratingFor(busFactor, enoughData) {
  if (!enoughData) return 'unknown';
  if (busFactor <= 1) return 'red';
  if (busFactor === 2) return 'orange';
  return 'green';
}

/** Summarise one area: shares, bus factor, rating. */
export function summariseArea(name, area) {
  const shares = Object.entries(area.people)
    .map(([person, score]) => ({ person, share: area.total ? score / area.total : 0 }))
    .sort((a, b) => b.share - a.share);
  let cum = 0;
  let busFactor = 0;
  for (const s of shares) {
    cum += s.share;
    busFactor += 1;
    if (cum >= COVERAGE_TARGET) break;
  }
  const enoughData = area.total >= MIN_EVIDENCE;
  return {
    area: name,
    busFactor: shares.length ? busFactor : 0,
    rating: ratingFor(busFactor, enoughData),
    enoughData,
    contributors: shares.map((s) => ({ person: s.person, share: Math.round(s.share * 100) })),
    evidence: Math.round(area.total * 10) / 10,
    tickets: area.tickets ? area.tickets.size : 0,
  };
}

export function analyse(events, now = Date.now()) {
  const scored = scoreEvents(events, now);
  const order = { red: 0, orange: 1, green: 2, unknown: 3 };
  return Object.entries(scored)
    .map(([name, a]) => summariseArea(name, a))
    .sort((x, y) => order[x.rating] - order[y.rating] || y.evidence - x.evidence);
}

/**
 * What if these people are absent?
 * openIssues: [{ key, summary, area, assignee }]
 */
export function simulateAbsence(events, absent, openIssues = [], now = Date.now()) {
  const gone = new Set(absent);
  const scored = scoreEvents(events, now);
  const areas = Object.entries(scored)
    .map(([name, a]) => {
      const lost = Object.entries(a.people)
        .filter(([p]) => gone.has(p))
        .reduce((sum, [, s]) => sum + s, 0);
      const remaining = a.total ? 1 - lost / a.total : 1;
      const status = a.total < MIN_EVIDENCE ? 'unknown' : remaining < 0.2 ? 'dark' : remaining < COVERAGE_TARGET ? 'at-risk' : 'ok';
      const backups = Object.entries(a.people)
        .filter(([p]) => !gone.has(p))
        .sort((x, y) => y[1] - x[1])
        .map(([p]) => p);
      return { area: name, remainingPct: Math.round(remaining * 100), status, backups };
    })
    .sort((x, y) => x.remainingPct - y.remainingPct);
  const stranded = openIssues.filter((i) => gone.has(i.assignee));
  return { absent: [...gone], areas, stranded };
}

export function allPeople(events) {
  return [...new Set(events.map((e) => e.person).filter(Boolean))].sort();
}
