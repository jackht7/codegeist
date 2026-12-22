// Demo dataset. A dev site only has one or two real users, so the seeder creates real Jira issues
// (so the issue panel and agent have something to point at) and stores a *synthetic activity ledger*
// with fictional people and backdated timestamps. Demo mode scores the ledger; live mode scores Jira.

export const DEMO_PEOPLE = ['Priya', 'Marco', 'Lee', 'Ana', 'Sam'];

const DAY = 24 * 60 * 60 * 1000;

// area -> list of [person, doneCount, commentCount, daysAgoSpread]
// Tuned so the demo shows red, orange and green areas.
const PLAN = {
  billing: { people: { Priya: [9, 8], Lee: [1, 2] }, open: [['Priya', 'Fix proration rounding on annual plans'], ['Priya', 'Invoice PDF missing VAT line'], ['Lee', 'Retry failed card payments']] },
  deployment: { people: { Marco: [8, 7], Sam: [1, 1] }, open: [['Marco', 'Rotate staging deploy keys'], ['Marco', 'Document rollback procedure'], ['Sam', 'Speed up CI cache']] },
  auth: { people: { Ana: [4, 3], Lee: [3, 3], Sam: [2, 2] }, open: [['Ana', 'Add SSO session timeout setting'], ['Lee', 'Audit password reset emails']] },
  reporting: { people: { Sam: [2, 2], Ana: [2, 2], Lee: [2, 2], Priya: [2, 2], Marco: [2, 2] }, open: [['Sam', 'Export dashboard as CSV'], ['Ana', 'Weekly digest email']] },
  mobile: { people: { Lee: [3, 3], Ana: [4, 3], Sam: [2, 1] }, old: { Lee: [6, 6] }, open: [['Ana', 'Fix Android back-button crash'], ['Lee', 'Update push notification copy']] },
};

export const AREA_LABEL_PREFIX = 'area-';

/** Build ledger events with backdated timestamps. Deterministic. */
export function buildDemoEvents(now = Date.now()) {
  const events = [];
  let n = 0;
  const when = (maxDays, minDays = 2) => now - (minDays + ((n++ * 7) % (maxDays - minDays))) * DAY;
  for (const [area, cfg] of Object.entries(PLAN)) {
    for (const [person, [done, comments]] of Object.entries(cfg.people)) {
      for (let i = 0; i < done; i++) {
        const ticket = `${area}:${person}:${i}`;
        events.push({ area, person, type: 'resolved', ts: when(70), ticket });
        events.push({ area, person, type: 'assigned', ts: when(70), ticket });
      }
      for (let i = 0; i < comments; i++) events.push({ area, person, type: 'commented', ts: when(70), ticket: `${area}:${person}:${i % Math.max(done, 1)}` });
    }
    // Old activity (about 10 months ago) that should barely count after decay
    for (const [person, [done, comments]] of Object.entries(cfg.old || {})) {
      for (let i = 0; i < done; i++) events.push({ area, person, type: 'resolved', ts: now - (300 + (i % 20)) * DAY, ticket: `${area}:old:${i}` });
      for (let i = 0; i < comments; i++) events.push({ area, person, type: 'commented', ts: now - (310 + (i % 20)) * DAY, ticket: `${area}:old:${i % Math.max(done, 1)}` });
    }
  }
  return events;
}

/** Open issues to create in Jira. assignee is a fictional name stored in the ledger, not a real account. */
export function demoIssues() {
  const out = [];
  for (const [area, cfg] of Object.entries(PLAN)) {
    for (const [assignee, summary] of cfg.open) {
      out.push({ area, assignee, summary, label: AREA_LABEL_PREFIX + area });
    }
  }
  return out;
}
