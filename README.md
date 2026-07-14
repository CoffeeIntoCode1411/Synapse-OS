# Synapse — AI-Native Enterprise Operating System

**Team Ctrl Alt Elite · Notion Track**

Engineering, Marketing, and Finance run as AI agents that negotiate work with
each other. **The human checkpoint lives in Notion, not in the web app** —
a manager approves or rejects by editing a Notion page, exactly as the brief
requires. Convex is the database, the backend, and the workflow
orchestrator: no separate Express server, no external orchestration
framework.

## The workflow

1. **Human enters a goal** in the dashboard → `goals.create` mutation
   schedules `agents.planAndNegotiate`.
2. **Marketing** proposes an action + a budget request (Gemini call).
3. **Finance** checks it against a hardcoded policy and flags it if it's
   over budget — two agents reaching a decision without a human moving
   data between them.
4. **Engineering** scopes a concrete GitHub issue.
5. **Orchestrator** creates **one Notion page** holding the full
   negotiation transcript, with `Status = Pending Approval`. This page —
   not any button in the app — is the real checkpoint.
6. **A Convex cron job polls every 15 seconds**, checking every pending
   approval's Notion page. This is the "listen for a Notion status change"
   requirement, implemented as polling rather than a webhook subscription
   (functionally equivalent, zero manual webhook setup in Notion's UI).
7. **Human opens Notion, reads the negotiation, sets Status to `Approved`
   or `Rejected`.**
8. **Next poll catches it** → on approval, a real GitHub issue is opened
   and a real Slack message is posted, then the Notion page's Status is
   flipped to `Executed` with a closing note. On rejection, nothing
   external fires and the page gets a note explaining that.

The web dashboard is **read-only** for the checkpoint step — it shows the
negotiation, links to the Notion page, and shows a spinner while waiting.
No Approve/Reject buttons appear once Notion is configured.

### Fallback mode (Notion not configured)

If `NOTION_API_KEY` / `NOTION_DATABASE_ID` aren't set yet, `createDecisionPage`
returns `null`, the approval row has no `notionPageId`, and the dashboard
falls back to showing in-app Approve/Reject buttons instead — so you can
demo the full pipeline before Notion is wired up. The moment Notion is
configured, all new checkpoints move there and the buttons disappear.

## Setup

```bash
npm install
npx convex dev
```

Choose **"Start without an account (run Convex locally)"** unless you want
a shareable cloud URL — either works for local development. This writes
`NEXT_PUBLIC_CONVEX_URL` into `.env.local` and deploys your schema,
functions, and cron automatically. **Leave this running.**

In a second terminal:

```bash
npm run dev
```

Open `http://localhost:3000`.

### Notion database setup

Create a Notion database (or use an existing one) with:
- **Name** — Title property
- **Status** — Select property, with exactly these options:
  `Pending Approval`, `Approved`, `Rejected`, `Executed`

Create a Notion integration at `https://www.notion.so/my-integrations`,
copy its secret, and **share your database with that integration**
(the "..." menu on the database → Connections → add your integration —
this step is easy to miss and causes silent 404s if skipped).

### Setting keys

In a third terminal:

```bash
npx convex env set GEMINI_API_KEY your-key
npx convex env set NOTION_API_KEY secret_...
npx convex env set NOTION_DATABASE_ID your-database-id
npx convex env set GITHUB_TOKEN ghp_...
npx convex env set GITHUB_REPO your-org/your-repo
npx convex env set SLACK_WEBHOOK_URL https://hooks.slack.com/services/...
```

Every one of these is optional at runtime — set them one at a time and
watch the fallback behavior disappear as each integration comes online.

## Project layout

```
convex/
  schema.ts             goals / agentActions / approvals / externalActions
  goals.ts               public queries + mutations the frontend calls
  agents.ts               orchestrator: negotiation, Notion checkpoint, poller, execution
  crons.ts                 polls Notion every 15s for approval status changes
  internalFns.ts            internal mutations used only by agents.ts
  lib/
    gemini.ts               LLM call for agent reasoning (mocked if no key)
    notion.ts                 create/read/update the checkpoint page
    github.ts                  opens real issues
    slack.ts                    posts real messages
app/
  page.tsx               dashboard: goal input, negotiation timeline, Notion link
  ConvexClientProvider.tsx
  layout.tsx, globals.css
```

## Why polling instead of a webhook

Notion supports webhooks for integrations, and that's the "more real-time"
version of step 6. It needs a verification handshake configured manually
in Notion's integration settings pointed at a public URL, which is one
more manual setup step under hackathon time pressure. Convex HTTP Actions
(`convex/http.ts`) would give you a public endpoint to receive it if you
want to add this later — the polling version is what's wired up now
because it needs zero extra Notion-side configuration and behaves
identically from a judge's point of view (a status flip in Notion still
autonomously triggers real actions within seconds).
