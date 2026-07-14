import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";

// Human enters a goal -> kicks off the orchestrator via the scheduler.
// This is Convex acting as the workflow engine: no separate queue, no
// external orchestration framework, just `ctx.scheduler.runAfter`.
export const create = mutation({
  args: { text: v.string() },
  handler: async (ctx, args) => {
    const goalId = await ctx.db.insert("goals", {
      text: args.text,
      status: "planning",
      createdAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.agents.planAndNegotiate, { goalId });
    return goalId;
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("goals").order("desc").collect();
  },
});

export const get = query({
  args: { goalId: v.id("goals") },
  handler: async (ctx, { goalId }) => await ctx.db.get(goalId),
});

export const actionsForGoal = query({
  args: { goalId: v.id("goals") },
  handler: async (ctx, { goalId }) =>
    await ctx.db
      .query("agentActions")
      .withIndex("by_goal", (q) => q.eq("goalId", goalId))
      .collect(),
});

export const approvalsForGoal = query({
  args: { goalId: v.id("goals") },
  handler: async (ctx, { goalId }) =>
    await ctx.db
      .query("approvals")
      .withIndex("by_goal", (q) => q.eq("goalId", goalId))
      .collect(),
});

export const externalActionsForGoal = query({
  args: { goalId: v.id("goals") },
  handler: async (ctx, { goalId }) =>
    await ctx.db
      .query("externalActions")
      .withIndex("by_goal", (q) => q.eq("goalId", goalId))
      .collect(),
});

// Read by the cron poller: every approval still waiting on a decision.
export const pendingApprovals = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("approvals")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .collect();
  },
});

// FALLBACK ONLY. The real checkpoint is the Notion page — this mutation
// exists purely so the demo still works end-to-end before Notion keys are
// set. Once an approval has a notionPageId, this throws: the decision must
// be made in Notion, and the cron poller (agents.pollNotionApprovals) is
// what resolves it.
export const resolveApproval = mutation({
  args: {
    approvalId: v.id("approvals"),
    decision: v.union(v.literal("approved"), v.literal("rejected")),
  },
  handler: async (ctx, { approvalId, decision }) => {
    const approval = await ctx.db.get(approvalId);
    if (!approval) throw new Error("Approval not found");
    if (approval.notionPageId) {
      throw new Error("Notion is configured for this workflow — resolve this in the linked Notion page instead.");
    }

    await ctx.db.patch(approvalId, { status: decision, decidedAt: Date.now() });
    await ctx.db.patch(approval.goalId, { status: decision });

    if (decision === "approved") {
      await ctx.scheduler.runAfter(0, internal.agents.executeApproved, { goalId: approval.goalId });
    } else {
      await ctx.scheduler.runAfter(0, internal.agents.handleRejected, { goalId: approval.goalId });
    }
  },
});
