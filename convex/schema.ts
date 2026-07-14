import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // One row per company "goal" a human enters — the trigger for a workflow.
  goals: defineTable({
    text: v.string(),
    status: v.string(), // planning | pending_approval | approved | rejected | executed
    createdAt: v.number(),
  }),

  // Every step an agent (or the orchestrator) takes, with its reasoning.
  // This table IS the traceability layer described in the brief.
  agentActions: defineTable({
    goalId: v.id("goals"),
    agent: v.string(), // orchestrator | engineering | marketing | finance
    action: v.string(),
    reasoning: v.string(),
    createdAt: v.number(),
  }).index("by_goal", ["goalId"]),

  // The human checkpoint. THE decision itself happens in Notion — this row
  // just tracks which Notion page holds it and mirrors its resolved state
  // once the poller (or, as a fallback, the in-app buttons when Notion
  // isn't configured) resolves it.
  approvals: defineTable({
    goalId: v.id("goals"),
    summary: v.string(),
    status: v.string(), // pending | approved | rejected
    notionPageId: v.optional(v.string()),
    notionUrl: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
  })
    .index("by_goal", ["goalId"])
    .index("by_status", ["status"]),

  // Real actions fired in external tools after a human approves.
  externalActions: defineTable({
    goalId: v.id("goals"),
    tool: v.string(), // github | slack
    description: v.string(),
    link: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_goal", ["goalId"]),
});
