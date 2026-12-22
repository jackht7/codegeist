import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { AREA_LABEL_PREFIX, buildDemoEvents, demoIssues } from './seed-data.js';

const SETTINGS_KEY = 'settings';
const DEMO_KEY = 'demo-ledger';

async function jira(method, path, body) {
  const res = await api.asUser().requestJira(path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Jira ${method} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return res.status === 204 ? null : res.json();
}

export async function getSettings() {
  return (await kvs.get(SETTINGS_KEY)) || { mode: 'demo', projectKey: null };
}

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await kvs.set(SETTINGS_KEY, next);
  return next;
}

/** Areas of an issue: Jira components, plus labels that start with "area-". */
function areasOf(fields) {
  const fromComponents = (fields.components || []).map((c) => c.name.toLowerCase());
  const fromLabels = (fields.labels || [])
    .filter((l) => l.startsWith(AREA_LABEL_PREFIX))
    .map((l) => l.slice(AREA_LABEL_PREFIX.length));
  return [...new Set([...fromComponents, ...fromLabels])];
}

/** Live mode: turn Jira activity into scoring events. */
async function loadLive(projectKey) {
  const events = [];
  const openIssues = [];
  let nextPageToken;
  let fetched = 0;
  do {
    const data = await jira('POST', route`/rest/api/3/search/jql`, {
      jql: `project = "${projectKey}" ORDER BY created DESC`,
      fields: ['summary', 'labels', 'components', 'assignee', 'reporter', 'status', 'resolutiondate', 'created', 'comment'],
      maxResults: 100,
      nextPageToken,
    });
    for (const issue of data.issues || []) {
      const f = issue.fields;
      const areas = areasOf(f);
      const done = f.status?.statusCategory?.key === 'done';
      const assignee = f.assignee?.displayName;
      for (const area of areas) {
        const created = Date.parse(f.created);
        if (f.reporter?.displayName) events.push({ area, person: f.reporter.displayName, type: 'reported', ts: created, ticket: issue.key });
        if (assignee) events.push({ area, person: assignee, type: 'assigned', ts: created, ticket: issue.key });
        if (assignee && done) events.push({ area, person: assignee, type: 'resolved', ts: Date.parse(f.resolutiondate || f.created), ticket: issue.key });
        for (const c of f.comment?.comments || []) {
          if (c.author?.displayName) events.push({ area, person: c.author.displayName, type: 'commented', ts: Date.parse(c.created), ticket: issue.key });
        }
        if (!done) openIssues.push({ key: issue.key, summary: f.summary, area, assignee });
      }
    }
    fetched += (data.issues || []).length;
    nextPageToken = data.nextPageToken;
  } while (nextPageToken && fetched < 500);
  return { events, openIssues };
}

/** Returns { settings, events, openIssues } for the current mode. */
export async function loadActivity(projectKeyHint) {
  const settings = await getSettings();
  const projectKey = projectKeyHint || settings.projectKey;
  if (settings.mode === 'demo') {
    const ledger = await kvs.get(DEMO_KEY);
    return { settings, projectKey, events: ledger?.events || [], openIssues: ledger?.issues || [], hasDemo: !!ledger };
  }
  if (!projectKey) return { settings, projectKey, events: [], openIssues: [], hasDemo: !!(await kvs.get(DEMO_KEY)) };
  const live = await loadLive(projectKey);
  return { settings, projectKey, ...live, hasDemo: !!(await kvs.get(DEMO_KEY)) };
}

async function pickIssueTypeId(projectKey) {
  const project = await jira('GET', route`/rest/api/3/project/${projectKey}`);
  const types = (project.issueTypes || []).filter((t) => !t.subtask && t.name !== 'Epic');
  const task = types.find((t) => t.name === 'Task') || types[0];
  if (!task) throw new Error(`Project ${projectKey} has no usable issue type`);
  return task.id;
}

async function createIssue(projectKey, issueTypeId, summary, labels) {
  const created = await jira('POST', route`/rest/api/3/issue`, {
    fields: { project: { key: projectKey }, issuetype: { id: issueTypeId }, summary, labels },
  });
  return created.key;
}

/** Create real Jira issues + the synthetic ledger. Replaces any earlier demo data. */
export async function seedDemo(projectKey) {
  if (!projectKey) throw new Error('No project key. Open the radar from inside a Jira project.');
  await clearDemo(false);
  const issueTypeId = await pickIssueTypeId(projectKey);
  const issues = [];
  for (const d of demoIssues()) {
    const key = await createIssue(projectKey, issueTypeId, d.summary, [d.label]);
    issues.push({ key, summary: d.summary, area: d.area, assignee: d.assignee });
  }
  await kvs.set(DEMO_KEY, { events: buildDemoEvents(), issues, projectKey, seededAt: Date.now() });
  await saveSettings({ mode: 'demo', projectKey });
  return { created: issues.length };
}

/** Delete demo issues and ledger. */
export async function clearDemo(switchToLive = true) {
  const ledger = await kvs.get(DEMO_KEY);
  let deleted = 0;
  for (const i of ledger?.issues || []) {
    try {
      await jira('DELETE', route`/rest/api/3/issue/${i.key}`);
      deleted++;
    } catch (e) {
      console.warn(`Could not delete ${i.key}: ${e.message}`);
    }
  }
  await kvs.delete(DEMO_KEY);
  if (switchToLive) await saveSettings({ mode: 'live' });
  return { deleted };
}

/** For the issue panel: the labels/components of one issue. */
export async function getIssueAreas(issueKey) {
  const issue = await jira('GET', route`/rest/api/3/issue/${issueKey}?fields=labels,components,assignee,summary`);
  return { areas: areasOf(issue.fields), assignee: issue.fields.assignee?.displayName, summary: issue.fields.summary, projectKey: issueKey.split('-')[0] };
}

export async function createTasks(projectKey, tasks) {
  const issueTypeId = await pickIssueTypeId(projectKey);
  const keys = [];
  for (const t of tasks) keys.push(await createIssue(projectKey, issueTypeId, t.summary, t.labels));
  return keys;
}
