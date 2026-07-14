import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const logAction = internalMutation({
  args: {
    goalId: v.id("goals"),
    agent: v.string(),
    action: v.string(),
    reasoning: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("agentActions", { ...args, createdAt: Date.now() });
  },
});

export const createApproval = internalMutation({
  args: {
    goalId: v.id("goals"),
    summary: v.string(),
    notionPageId: v.optional(v.string()),
    notionUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("approvals", {
      goalId: args.goalId,
      summary: args.summary,
      status: "pending",
      notionPageId: args.notionPageId,
      notionUrl: args.notionUrl,
    });
    await ctx.db.patch(args.goalId, { status: "pending_approval" });
  },
});

export const setGoalStatus = internalMutation({
  args: { goalId: v.id("goals"), status: v.string() },
  handler: async (ctx, { goalId, status }) => {
    await ctx.db.patch(goalId, { status });
  },
});

export const logExternalAction = internalMutation({
  args: {
    goalId: v.id("goals"),
    tool: v.string(),
    description: v.string(),
    link: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("externalActions", { ...args, createdAt: Date.now() });
  },
});

// Called by the Notion poller once a human has flipped Status in Notion
// itself. Only mirrors the decision into Convex — the poller separately
// triggers execution/rejection handling.
export const resolveApprovalFromNotion = internalMutation({
  args: {
    approvalId: v.id("approvals"),
    decision: v.union(v.literal("approved"), v.literal("rejected")),
  },
  handler: async (ctx, { approvalId, decision }) => {
    const approval = await ctx.db.get(approvalId);
    if (!approval) return;
    await ctx.db.patch(approvalId, { status: decision, decidedAt: Date.now() });
    await ctx.db.patch(approval.goalId, { status: decision });
  },
});
