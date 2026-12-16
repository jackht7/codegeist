# Bus Factor Radar

A Forge app for Jira that shows **where only one person holds the knowledge**, simulates **what happens if someone is away**, and includes a Rovo agent that **plans handovers and creates the tasks**.

Built for Codegeist 2026 (Software Teams category, Rovo agent bonus).

## What it does

| Feature | Where you see it |
|---|---|
| **Radar**: every knowledge area rated red (bus factor 1), orange (2) or green (3+), with who holds the knowledge | **Bus Factor Radar** in a Jira project's left sidebar |
| **What-if simulator**: pick people who would be absent and see which areas lose coverage and which open issues lose their assignee | Same page, "What if someone is away?" |
| **Issue panel**: the issue's area, its rating, a warning if the assignee is the single expert, and suggested backups | **Who else knows this?** panel on an issue |
| **Continuity Coach**: Rovo agent that analyses risk, simulates absence, and creates pairing and documentation tasks after you confirm | Rovo chat, Agents |
| **Demo data**: sample issues and fake history for five fictional people, so a fresh site has something to show | **Load demo data** button on the radar page |

It frames everything as team resilience. There is no leaderboard or individual performance view.

## Requirements

- **Node.js 20 or newer** and npm
- A **Jira Cloud site** you administer. A free Atlassian developer site works: https://developer.atlassian.com/console/install/
- **Rovo** turned on for the site (only needed to try the agent)
- An **Atlassian API token**: https://id.atlassian.com/manage-profile/security/api-tokens. Keep it private and never commit it.

## Setup

Run these from the repository root.

**1. Install dependencies and run the tests**

```bash
npm install
npm test
```

You should see 5 passing tests.

**2. Install the Forge CLI and log in**

```bash
npm install -g @forge/cli
forge login
```

`forge login` asks for your Atlassian email and the API token.

**3. Register the app**

```bash
forge register
```

This creates your own app ID and writes it into `manifest.yml`, replacing the placeholder `REPLACE-WITH-forge-register`. Name it `bus-factor-radar` (or anything unique).

**4. Check, deploy and install**

```bash
forge lint
forge deploy
forge install
```

When `forge install` asks, choose **Jira**, then enter your site, for example `yourname.atlassian.net`. If it asks you to approve permissions, accept them.

> The manifest has not been through `forge lint` yet. If lint or deploy reports an error, fix it or ask for help with the exact message.

## Run and try it

1. In Jira, create or open any project (company-managed or team-managed both work).
2. In the project's left sidebar, open **Bus Factor Radar**.
3. Press **Load demo data**. It takes about 15 seconds. This creates 15 `[Demo]` issues in the project and stores a fake activity history.
4. You should see:

   | Area | Expected |
   |---|---|
   | billing | Red, Priya about 90% |
   | deployment | Red, Marco about 89% |
   | auth | Orange |
   | mobile | Orange |
   | reporting | Green |

5. **Simulator:** under "What if someone is away?", pick **Marco**. Deployment should show "Goes dark" and some open issues should be listed as stranded.
6. **Issue panel:** open `[Demo] Rotate staging deploy keys`. The **Who else knows this?** panel shows a red rating and a single-point-of-failure warning.
7. **Rovo agent:** in Rovo chat, open the agent selector, choose **Browse agents**, enable **Continuity Coach**, then try:
   - "Which areas have a bus factor of 1?"
   - "What breaks if Marco is away?"
   - "Make a handover plan for Marco" (it should ask you to confirm before it creates tasks labelled `continuity`)
8. **Clean up:** press **Remove demo data** to delete the seeded issues and fake history.

### Using your real Jira data

Press **Use live Jira data**. The radar then reads the current project's issues. A knowledge area is a Jira **component**, or a **label starting with `area-`** such as `area-billing`. Add those to your issues and the radar scores each person's work: assigned, resolved, commented on, reported. You need more than one real person working in the project for it to be interesting.

## Developing

```bash
forge tunnel      # run backend code locally with live reload
forge logs        # see app logs
```

After you change `manifest.yml` (modules or permissions), redeploy and upgrade the install:

```bash
forge deploy
forge install --upgrade
```

## How the score works

- **Signals:** resolved ×3, assigned ×2, commented ×1, reported ×0.5.
- **Decay:** each signal loses half its value every 90 days, so old knowledge counts less.
- **Bus factor:** the fewest people whose shares together reach 50% of an area's knowledge. 1 is red, 2 is orange, 3 or more is green.
- Areas with very little activity show **Not enough data**.

## Project layout

```
manifest.yml              Forge modules, permissions, Rovo agent and actions
src/scoring.js            Scoring engine (pure functions, unit tested)
src/seed-data.js          Demo dataset
src/service.js            Jira reads and writes, storage, demo seeder
src/index.js              Resolver for the UI
src/agent.js              Rovo agent actions
src/frontend/radar.jsx    Project page UI
src/frontend/panel.jsx    Issue panel UI
test/scoring.test.js      Unit tests
docs/SETUP.md             Longer guide: test checklist, seeder details, troubleshooting
```

## Troubleshooting

| Problem | Likely fix |
|---|---|
| **Bus Factor Radar** missing from the sidebar | Run `forge install --upgrade`, then refresh. Confirm the app is installed on that site. |
| Load demo data fails with 400 | The project requires extra fields when creating issues. Try a simpler project. |
| Load demo data fails with 403 | You lack permission to create or delete issues in the project. |
| "No knowledge areas yet" | Live mode with no `area-` labels or components. Add some, or load demo data. |
| Agent is not listed in Rovo | Rovo is not turned on for the site, or the agent is not enabled under Browse agents. |
| `forge` commands say you are not logged in | Run `forge login` again, or set `FORGE_EMAIL` and `FORGE_API_TOKEN`. |

More detail, including how the seeder works, is in [docs/SETUP.md](docs/SETUP.md).

## Not included yet

Bitbucket signals, Confluence authorship and runbook generation, Teamwork Graph team grouping, trend history, scheduled snapshots, MCP tools, Marketplace listing.
