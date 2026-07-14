// One Notion page per goal is the actual human checkpoint — not a button in
// the web UI. The orchestrator creates it with Status = "Pending Approval",
// a Convex cron polls getPageStatus() until a human flips it to "Approved"
// or "Rejected" inside Notion, then the orchestrator writes the outcome
// back (appendNote + updatePageStatus -> "Executed").
//
// Notion database setup required:
//   - "Name"   property, type Title
//   - "Status" property, type Select, with options:
//       Pending Approval, Approved, Rejected, Executed
// Share the database with your integration or these calls 404.

const NOTION_VERSION = "2022-06-28";

function notionHeaders(): Record<string, string> | null {
  const apiKey = process.env.NOTION_API_KEY;
  if (!apiKey) return null;
  return {
    "content-type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    "Notion-Version": NOTION_VERSION,
  };
}

// Creates the checkpoint page. Returns null if Notion isn't configured yet —
// callers use that to fall back to in-app approval so the demo never blocks.
export async function createDecisionPage(params: {
  title: string;
  summary: string;
}): Promise<{ id: string; url: string } | null> {
  const headers = notionHeaders();
  const databaseId = process.env.NOTION_DATABASE_ID;
  if (!headers || !databaseId) return null;

  const res = await fetch("https://api.notion.com/v1/pages", {
    method: "POST",
    headers,
    body: JSON.stringify({
      parent: { database_id: databaseId },
      properties: {
        Name: { title: [{ text: { content: params.title } }] },
        Status: { select: { name: "Pending Approval" } },
      },
      children: [
        {
          object: "block",
          type: "callout",
          callout: {
            icon: { emoji: "🕒" },
            rich_text: [
              {
                type: "text",
                text: { content: "Change Status above to Approved or Rejected to resolve this workflow. Synapse checks every ~15 seconds." },
              },
            ],
          },
        },
        {
          object: "block",
          type: "paragraph",
          paragraph: { rich_text: [{ type: "text", text: { content: params.summary.slice(0, 1900) } }] },
        },
      ],
    }),
  });

  if (!res.ok) {
    console.error("Notion page creation failed:", await res.text());
    return null;
  }
  const data = await res.json();
  return { id: data.id, url: data.url };
}

// Polled by the cron. Returns the current Select value of Status, or null
// if Notion isn't configured / the page couldn't be read.
export async function getPageStatus(pageId: string): Promise<string | null> {
  const headers = notionHeaders();
  if (!headers) return null;

  const res = await fetch(`https://api.notion.com/v1/pages/${pageId}`, { headers });
  if (!res.ok) {
    console.error("Notion page fetch failed:", await res.text());
    return null;
  }
  const data = await res.json();
  return data.properties?.Status?.select?.name ?? null;
}

export async function updatePageStatus(pageId: string, status: string): Promise<void> {
  const headers = notionHeaders();
  if (!headers) return;
  await fetch(`https://api.notion.com/v1/pages/${pageId}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ properties: { Status: { select: { name: status } } } }),
  });
}

export async function appendNote(pageId: string, text: string): Promise<void> {
  const headers = notionHeaders();
  if (!headers) return;
  await fetch(`https://api.notion.com/v1/blocks/${pageId}/children`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      children: [
        {
          object: "block",
          type: "paragraph",
          paragraph: { rich_text: [{ type: "text", text: { content: text.slice(0, 1900) } }] },
        },
      ],
    }),
  });
}
