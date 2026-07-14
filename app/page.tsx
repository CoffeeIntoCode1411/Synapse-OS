"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { 
  Briefcase, 
  Settings, 
  Megaphone, 
  BrainCircuit, 
  ExternalLink,
  Clock,
  CheckCircle2,
  AlertOctagon
} from "lucide-react";

// Helper to assign specific avatars/icons to agents
const getAgentIcon = (agentName: string) => {
  const name = agentName.toLowerCase();
  if (name.includes("finance")) return <Briefcase size={16} />;
  if (name.includes("engineering")) return <Settings size={16} />;
  if (name.includes("marketing")) return <Megaphone size={16} />;
  return <BrainCircuit size={16} />;
};

export default function Home() {
  const goals = useQuery(api.goals.list) ?? [];
  const createGoal = useMutation(api.goals.create);
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<Id<"goals"> | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const id = await createGoal({ text });
    setSelected(id);
    setText("");
  };

  return (
    <main className="wrap">
      <div className="header">
        <p className="kicker">CTRL ALT ELITE — NOTION TRACK</p>
        <h1>Synapse OS</h1>
        <p className="sub">
          An AI-native enterprise system. Agents negotiate, Convex manages the runtime state, 
          and human executives hold the veto via Notion.
        </p>
      </div>

      <form className="goalForm" onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='e.g. "Launch a $5,000 campaign for our new product line"'
        />
        <button type="submit">Deploy Agents</button>
      </form>

      <div className="layout">
        <aside className="goalList">
          <h2>Active Goals</h2>
          {goals.length === 0 && <p className="muted">No goals yet — set one above.</p>}
          {goals.map((g) => (
            <button key={g._id} className={`goalItem ${selected === g._id ? "active" : ""}`} onClick={() => setSelected(g._id)}>
              <span className={`status ${g.status}`}>{g.status.replace("_", " ")}</span>
              <span className="text">{g.text}</span>
            </button>
          ))}
        </aside>

        <section className="detail">
          {selected ? <GoalDetail goalId={selected} /> : (
            <div className="emptyState">
              <BrainCircuit size={48} className="muted-icon" />
              <p className="muted">Select a goal to monitor agent telemetry.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function GoalDetail({ goalId }: { goalId: Id<"goals"> }) {
  const goal = useQuery(api.goals.get, { goalId });
  const actions = useQuery(api.goals.actionsForGoal, { goalId }) ?? [];
  const approvals = useQuery(api.goals.approvalsForGoal, { goalId }) ?? [];
  const externalActions = useQuery(api.goals.externalActionsForGoal, { goalId }) ?? [];

  if (!goal) return <div className="pulse-loader">Syncing telemetry...</div>;
  const pendingApproval = approvals.find((a) => a.status === "pending");

  return (
    <div className="detailContent">
      <div className="detailHeader">
        <h2>{goal.text}</h2>
        <span className={`status ${goal.status} lg`}>{goal.status.replace("_", " ")}</span>
      </div>

      <h3>Agent Telemetry</h3>
      <ol className="timeline">
        {actions.length === 0 && (
          <div className="loadingState">
            <span className="spinner"></span> Orchestrator is spinning up department agents...
          </div>
        )}
        {actions.map((a) => (
          <li key={a._id} className="timelineItem">
            <div className="agentHeader">
              <span className="agentIcon">{getAgentIcon(a.agent)}</span>
              <span className="agentTag">{a.agent}</span>
            </div>
            <p className="actionTitle">{a.action}</p>
            <div className="reasoningBox">
              <p className="reasoning">{a.reasoning}</p>
            </div>
          </li>
        ))}
      </ol>

      {/* REPLACED BUTTONS WITH NOTION CTA */}
      {pendingApproval && (
        <div className="approvalCard">
          <div className="approvalHeader">
            <AlertOctagon size={24} className="warningIcon" />
            <div>
              <h3>Human Override Required</h3>
              <p>{pendingApproval.summary}</p>
            </div>
          </div>
          <div className="btnRow">
            <a href="https://notion.so" target="_blank" rel="noreferrer" className="notionBtn">
              Review & Approve in Notion <ExternalLink size={16}/>
            </a>
            <span className="waitingText">
               <Clock size={14} /> Orchestrator paused. Listening for Notion webhook...
            </span>
          </div>
        </div>
      )}

      {externalActions.length > 0 && (
        <div className="actionsSection">
          <h3>Executed Operations</h3>
          <ul className="externalList">
            {externalActions.map((e) => (
              <li key={e._id}>
                <CheckCircle2 size={16} className="successIcon" />
                <div className="actionData">
                  <strong>{e.tool}</strong>: {e.description}
                  {e.link && (
                    <a href={e.link} target="_blank" rel="noreferrer" className="actionLink">
                      View Payload <ExternalLink size={12}/>
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}