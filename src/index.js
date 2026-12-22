import * as ResolverModule from '@forge/resolver';
import { analyse, simulateAbsence, allPeople } from './scoring.js';
import { clearDemo, getIssueAreas, loadActivity, saveSettings, seedDemo } from './service.js';

// Works whether the bundler hands us the class, a default wrapper, or a namespace object.
const Resolver = [ResolverModule.default?.default, ResolverModule.default].find((x) => typeof x === 'function');
const resolver = new Resolver();

const projectKeyOf = (req) => req.context?.extension?.project?.key;

resolver.define('getState', async (req) => {
  const a = await loadActivity(projectKeyOf(req));
  const areas = analyse(a.events);
  if (a.settings.mode === 'demo') {
    for (const r of areas) r.tickets += a.openIssues.filter((i) => i.area === r.area).length;
  }
  return {
    mode: a.settings.mode,
    projectKey: a.projectKey,
    hasDemo: a.hasDemo,
    areas,
    people: allPeople(a.events),
    openIssueCount: a.openIssues.length,
  };
});

resolver.define('setMode', async (req) => {
  await saveSettings({ mode: req.payload.mode, projectKey: projectKeyOf(req) });
  return { ok: true };
});

resolver.define('seedDemo', async (req) => seedDemo(projectKeyOf(req)));
resolver.define('clearDemo', async () => clearDemo(true));

resolver.define('simulate', async (req) => {
  const a = await loadActivity(projectKeyOf(req));
  return simulateAbsence(a.events, req.payload.people || [], a.openIssues);
});

resolver.define('issueInsight', async (req) => {
  const key = req.context.extension.issue.key;
  const info = await getIssueAreas(key);
  const a = await loadActivity(info.projectKey);
  const rows = analyse(a.events);
  // In demo mode the assignee of a seeded issue is a fictional name kept in the ledger.
  const ledgerIssue = a.openIssues.find((i) => i.key === key);
  const assignee = ledgerIssue?.assignee || info.assignee;
  const insights = info.areas.map((area) => {
    const row = rows.find((r) => r.area === area);
    return row ? { ...row, assigneeIsKeyPerson: !!assignee && row.contributors[0]?.person === assignee && row.contributors[0].share >= 50 && row.rating !== 'unknown' } : { area, rating: 'unknown', contributors: [], busFactor: 0 };
  });
  const sim = (insight) => {
    if (!assignee) return [];
    return simulateAbsence(a.events, [assignee], [], Date.now()).areas.find((x) => x.area === insight.area)?.backups.slice(0, 2) || [];
  };
  return { assignee, insights: insights.map((i) => ({ ...i, suggestedBackups: sim(i) })), mode: a.settings.mode };
});

export const handler = resolver.getDefinitions();
