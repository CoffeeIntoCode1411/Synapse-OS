import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// This is the "listen for the status change in Notion" requirement from
// the brief. Every 15 seconds, check every pending approval's Notion page
// and act the moment a human flips Status to Approved or Rejected.
// No-op (near-instant) for any approval that never got a Notion page, i.e.
// Notion wasn't configured when its checkpoint was created.
crons.interval("poll notion approvals", { seconds: 15 }, internal.agents.pollNotionApprovals, {});

export default crons;
