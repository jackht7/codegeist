# Bus Factor Radar: setup and test guide (MVP)

Jira data only. No Bitbucket. Everything runs on Forge, with no servers of your own.

## 1. One-time setup (about 20 minutes)

1. **Atlassian developer site.** Go to https://developer.atlassian.com/console/install/ and create a free developer site, or reuse any Jira Cloud site you admin. You need Jira. Turn on Rovo for the site (Atlassian admin, Rovo) so you can test the agent.
2. **API token.** https://id.atlassian.com/manage-profile/security/api-tokens, create a token. Keep it private; never paste it in chat or commit it.
3. **Create a Jira project to test in.** Any template. Company-managed or team-managed both work, because the app uses labels (`area-billing`), not components.
4. **Install Node 20+ and the Forge CLI.**
   ```bash
   npm install -g @forge/cli
   forge login        # paste your email and the API token
   ```
5. **Install this repo's dependencies.**
   ```bash
   npm install
   npm test           # 5 scoring tests should pass
   ```
6. **Register the app.** This replaces the placeholder `app.id` in `manifest.yml`.
   ```bash
   forge register     # name: bus-factor-radar
   ```
7. **Lint, deploy, install.**
   ```bash
   forge lint
   forge deploy
   forge install      # choose Jira, then your site URL
   ```
   The manifest has never been run through `forge lint`, because linting needs a login. If lint complains, paste me the error and I'll fix the manifest.
8. **Live development (optional).** `forge tunnel` reloads backend code instantly. After changing the manifest or scopes, run `forge deploy` and `forge install --upgrade`.

## 2. Test it (about 10 minutes)

1. Open your test project. In the left sidebar choose **Bus Factor Radar**.
2. Press **Load demo data** (the seeder, below). Wait about 15 seconds.
3. You should see 5 areas:

   | Area | Expected |
   |---|---|
   | billing | Red, Priya 90% |
   | deployment | Red, Marco 89% |
   | auth | Orange, Ana 42% / Lee 35% / Sam 23% |
   | mobile | Orange, Ana 43% / Lee 38% / Sam 19% (Lee's old work has decayed) |
   | reporting | Green, five people around 20% each |

4. **What if.** Pick Marco. Deployment should show "Goes dark" and 2 stranded issues.
5. **Issue panel.** Open one of the `[Demo] Rotate staging deploy keys` issues. The "Who else knows this?" panel shows deployment as red with the single-point-of-failure warning and a suggested backup (Sam).
6. **Rovo.** Open Rovo chat, Agents, find **Continuity Coach**, enable it, then try:
   - "Which areas have a bus factor of 1?"
   - "What breaks if Marco is away?"
   - "Make a handover plan for Marco" (it should ask you to confirm, then create pairing and documentation tasks labelled `continuity`)
7. **Live mode.** Press **Use live Jira data**. Real issues get scored from their assignee, reporter, comments and resolution. You need issues labelled `area-<name>` and more than one real user for this to be interesting.
8. **Clean up.** **Remove demo data** deletes the seeded issues and the ledger.

## 3. The seeder plan

### Why a seeder is needed
A fresh dev site has one or two users and no history. A bus-factor tool with no history shows nothing, and judges install on empty sites. You also can't fake other people's activity through Jira: every issue you create is made by you, and dated today.

### How it works
- **Real issues, fake people.** The seeder creates **15 real Jira issues** in the current project, each labelled `area-<name>` and `demo-seed`. These give the issue panel and the Rovo agent real things to point at.
- **A synthetic activity ledger.** It stores about 100 backdated events, such as "Priya resolved a billing issue 40 days ago", in Forge storage under `demo-ledger`. These use fictional names: Priya, Marco, Lee, Ana, Sam. Demo mode scores this ledger. Live mode scores Jira. The two never mix.
- **Backdating.** Events within the last ~70 days show current work. A few events from ~10 months ago show that old knowledge decays: with a 90-day half-life they count for almost nothing.
- **Deterministic.** The data has no randomness, so every install shows the same picture, which makes the demo video reliable.

### The designed story

| Area | Design | Why it's there |
|---|---|---|
| billing | Priya does 9 of 10 tasks | The obvious red |
| deployment | Marco does 8 of 9 | A second red. Simulating Marco shows the impact |
| auth | 3 people, top two hold 77% | Orange: only two people stand between you and red |
| mobile | Lee used to own it, Ana took over | Shows decay turning an old owner into a minor one |
| reporting | 5 people near-equal | Green, showing what healthy looks like |

### Idempotency and cleanup
- Pressing **Load demo data** again first deletes the earlier seeded issues, then recreates everything. It won't pile up duplicates.
- **Remove demo data** deletes the issues and ledger and switches to live mode.
- Seeded issues are all labelled `demo-seed`, so you can also find them with JQL: `labels = demo-seed`.

### Known limits
- Seeded issues are assigned to nobody in Jira. The fictional assignee lives only in the ledger.
- If the project's issue type scheme has no "Task", the first non-subtask, non-Epic type is used.
- Seeding runs as the person who clicks the button, so they need permission to create and delete issues in the project.

## 4. How scoring works

- **Signals:** resolved ×3, assigned ×2, commented ×1, reported ×0.5.
- **Decay:** every signal halves in value each 90 days.
- **Bus factor:** the fewest people whose shares add up to at least 50% of an area's knowledge. 1 is red, 2 is orange, 3 or more is green.
- **Not enough data:** areas with very little activity show "Not enough data" instead of a score.
- **Areas** are Jira components plus labels starting with `area-`.
- **Privacy:** no leaderboard, no per-person ranking page. Data stays in Jira and Forge storage.

## 5. Troubleshooting

| Symptom | Likely cause |
|---|---|
| Sidebar item missing | App not installed on that site, or project is a type that doesn't show app pages. Run `forge install --upgrade` |
| "Load demo data" errors with 400 | The project requires extra fields on create. Make them optional or use a simpler project |
| "Load demo data" errors with 403 | You lack create/delete permission in the project |
| Radar says no knowledge areas | Live mode with no `area-` labels or components |
| Agent not listed in Rovo | Rovo isn't on for the site, or the agent is not enabled under Browse Agents |
| Changes don't appear | After manifest or scope changes: `forge deploy` and `forge install --upgrade` |

## 6. Not in the MVP (next)
Bitbucket signals, Confluence authorship, Teamwork Graph team grouping, trend history, scheduled snapshots, Rovo MCP tools, Marketplace listing.
