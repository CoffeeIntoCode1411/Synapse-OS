import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { callAgent } from "./lib/gemini";
import { createDecisionPage, getPageStatus, updatePageStatus, appendNote } from "./lib/notion";
import { createGithubIssue } from "./lib/github";
import { postToSlack } from "./lib/slack";

const FINANCE_POLICY =
  "Company policy: any campaign spend over $2,000 must be flagged for human review, regardless of projected ROI.";

// STEP 1 — triggered by goals.create via ctx.scheduler.
// Marketing proposes work + a budget. Finance checks it against policy and
// pushes back if it's over the limit. Engineering scopes the technical task.
// The orchestrator then opens the real human checkpoint: a Notion page.
// If Notion isn't configured yet, notionPageId stays undefined and the
// frontend falls back to in-app buttons so the demo still runs end-to-end.
export const planAndNegotiate = internalAction({
  args: { goalId: v.id("goals") },
  handler: async (ctx, { goalId }) => {
    const goal = await ctx.runQuery(api.goals.get, { goalId });
    if (!goal) return;
    const goalText = goal.text;

    const marketing = await callAgent(
      "You are the Marketing agent inside an AI-native enterprise OS. Given a company goal, " +
        "propose one concrete marketing action and a specific budget request in USD. " +
        "Under 80 words. End with the line: Budget requested: $X",
      `Goal: ${goalText}`
    );
    await ctx.runMutation(internal.internalFns.logAction, {
      goalId,
      agent: "marketing",
      action: "Proposed a campaign and requested budget",
      reasoning: marketing,
    });

    const finance = await callAgent(
      `You are the Finance agent. ${FINANCE_POLICY} Evaluate the Marketing agent's request against ` +
        "policy. State clearly whether it is APPROVED or FLAGGED FOR HUMAN REVIEW, and why. Under 80 words.",
      `Marketing's request:\n${marketing}`
    );
    await ctx.runMutation(internal.internalFns.logAction, {
      goalId,
      agent: "finance",
      action: "Checked the request against budget policy",
      reasoning: finance,
    });

    const engineering = await callAgent(
      "You are the Engineering agent. Given a company goal, define one concrete, scoped GitHub issue " +
        "(a title, then a 2-3 line description) needed to support it. Under 80 words.",
      `Goal: ${goalText}`
    );
    await ctx.runMutation(internal.internalFns.logAction, {
      goalId,
      agent: "engineering",
      action: "Scoped the supporting technical task",
      reasoning: engineering,
    });

    const orchestratorNote =
      "Marketing and Finance have negotiated a budget. Engineering has scoped a supporting task. " +
      "This is the human checkpoint — open Notion, review the negotiation, and set Status to Approved " +
      "or Rejected. Nothing external fires until you do.";
    await ctx.runMutation(internal.internalFns.logAction, {
      goalId,
      agent: "orchestrator",
      action: "Routed the negotiation and opened the Notion checkpoint",
      reasoning: orchestratorNote,
    });

    const notionPage = await createDecisionPage({
      title: goalText,
      summary:
        `Marketing:\n${marketing}\n\n` +
        `Finance:\n${finance}\n\n` +
        `Engineering:\n${engineering}\n\n` +
        `Orchestrator:\n${orchestratorNote}`,
    });

    await ctx.runMutation(internal.internalFns.createApproval, {
      goalId,
      summary: `Approve the budget + engineering task for: "${goalText}"?`,
      notionPageId: notionPage?.id,
      notionUrl: notionPage?.url,
    });
  },
});

// Runs on a Convex cron every ~15 seconds. This IS the "listen for the
// status change in Notion" step from the brief — implemented as polling
// rather than a webhook subscription, since polling needs zero manual
// webhook setup in the Notion UI and is just as real functionally.
export const pollNotionApprovals = internalAction({
  args: {},
  handler: async (ctx) => {
    const pending = await ctx.runQuery(api.goals.pendingApprovals, {});
    for (const approval of pending) {
      if (!approval.notionPageId) continue; // fallback-mode approvals resolve via the UI instead

      const notionStatus = await getPageStatus(approval.notionPageId);
      if (notionStatus === "Approved") {
        await ctx.runMutation(internal.internalFns.resolveApprovalFromNotion, {
          approvalId: approval._id,
          decision: "approved",
        });
        await ctx.runAction(internal.agents.executeApproved, {
          goalId: approval.goalId,
          notionPageId: approval.notionPageId,
        });
      } else if (notionStatus === "Rejected") {
        await ctx.runMutation(internal.internalFns.resolveApprovalFromNotion, {
          approvalId: approval._id,
          decision: "rejected",
        });
        await ctx.runAction(internal.agents.handleRejected, {
          goalId: approval.goalId,
          notionPageId: approval.notionPageId,
        });
      }
      // otherwise still "Pending Approval" — leave it for the next poll
    }
  },
});

// STEP 2a — triggered either by the poller (real path) or by the in-app
// fallback mutation (only reachable when Notion wasn't configured).
export const executeApproved = internalAction({
  args: { goalId: v.id("goals"), notionPageId: v.optional(v.string()) },
  handler: async (ctx, { goalId, notionPageId }) => {
    const goal = await ctx.runQuery(api.goals.get, { goalId });
    if (!goal) return;
    const actions = await ctx.runQuery(api.goals.actionsForGoal, { goalId });
    const engineeringNote = actions.find((a) => a.agent === "engineering")?.reasoning ?? goal.text;

    const issueUrl = await createGithubIssue(`[Synapse] ${goal.text}`, engineeringNote);
    if (issueUrl) {
      await ctx.runMutation(internal.internalFns.logExternalAction, {
        goalId,
        tool: "github",
        description: "Created a GitHub issue for the scoped engineering task",
        link: issueUrl,
      });
    }

    const slackOk = await postToSlack(
      `✅ *Synapse approved*: "${goal.text}"${issueUrl ? `\nGitHub: ${issueUrl}` : ""}`
    );
    if (slackOk) {
      await ctx.runMutation(internal.internalFns.logExternalAction, {
        goalId,
        tool: "slack",
        description: "Posted an approval notification to Slack",
      });
    }

    await ctx.runMutation(internal.internalFns.setGoalStatus, { goalId, status: "executed" });

    if (notionPageId) {
      await updatePageStatus(notionPageId, "Executed");
      await appendNote(
        notionPageId,
        `Executed by Synapse.${issueUrl ? ` GitHub issue: ${issueUrl}` : " (GitHub not configured — no issue created.)"}` +
          `${slackOk ? " Slack notified." : ""}`
      );
    }
  },
});

// STEP 2b — the workflow stops cleanly. Nothing external ever fires.
export const handleRejected = internalAction({
  args: { goalId: v.id("goals"), notionPageId: v.optional(v.string()) },
  handler: async (ctx, { goalId, notionPageId }) => {
    if (notionPageId) {
      await appendNote(notionPageId, "Rejected. No external actions were taken.");
    }
  },
});
