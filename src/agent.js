import { analyse, simulateAbsence } from './scoring.js';
import { createTasks as createJiraTasks, loadActivity } from './service.js';

const pct = (n) => `${n}%`;

export async function analyze(payload) {
  const a = await loadActivity(payload?.projectKey);
  const rows = analyse(a.events);
  if (!rows.length) return 'No knowledge-area activity found. Issues need an "area-<name>" label or a Jira component.';
  const lines = rows.map(
    (r) => `${r.area}: bus factor ${r.busFactor} (${r.rating}); ${r.contributors.slice(0, 3).map((c) => `${c.person} ${pct(c.share)}`).join(', ')}`,
  );
  return `Data source: ${a.settings.mode}. Weakest areas first.\n${lines.join('\n')}`;
}

export async function simulate(payload) {
  const people = String(payload?.people || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!people.length) return 'Tell me which person or people would be absent.';
  const a = await loadActivity(payload?.projectKey);
  const sim = simulateAbsence(a.events, people, a.openIssues);
  const hit = sim.areas.filter((x) => x.status === 'dark' || x.status === 'at-risk');
  const lines = hit.map((x) => `${x.area}: ${x.status}, ${pct(x.remainingPct)} of knowledge remains; best backups: ${x.backups.slice(0, 2).join(', ') || 'nobody'}`);
  const stranded = sim.stranded.map((i) => `${i.key} ${i.summary}`);
  return [
    `If ${people.join(' and ')} are absent:`,
    lines.length ? lines.join('\n') : 'No area drops below the safe threshold.',
    stranded.length ? `Open issues left without their assignee (${stranded.length}):\n${stranded.join('\n')}` : 'No open issues are stranded.',
  ].join('\n');
}

export async function createTasks(payload) {
  const person = String(payload?.person || '').trim();
  if (!person) return 'Which person should the handover cover?';
  const a = await loadActivity(payload?.projectKey);
  const projectKey = a.projectKey;
  if (!projectKey) return 'I could not tell which Jira project to use. Pass a project key.';
  const sim = simulateAbsence(a.events, [person], a.openIssues);
  const risky = sim.areas.filter((x) => x.status === 'dark' || x.status === 'at-risk').slice(0, 3);
  if (!risky.length) return `${person} is not a single point of failure in any area, so no tasks were created.`;
  const tasks = [];
  for (const r of risky) {
    const backup = r.backups[0] || 'a new backup owner';
    const labels = ['continuity', `area-${r.area}`];
    tasks.push({ summary: `Pairing: ${person} walks ${backup} through ${r.area}`, labels });
    tasks.push({ summary: `Document ${r.area}: runbook and key decisions (from ${person})`, labels });
  }
  const keys = await createJiraTasks(projectKey, tasks);
  return `Created ${keys.length} tasks in ${projectKey}: ${keys.join(', ')}. Areas covered: ${risky.map((r) => r.area).join(', ')}.`;
}
