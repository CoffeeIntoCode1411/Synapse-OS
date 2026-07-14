// Posts a real message to Slack via an Incoming Webhook.
// No-ops until SLACK_WEBHOOK_URL is set.

export async function postToSlack(text: string): Promise<boolean> {
  const webhook = process.env.SLACK_WEBHOOK_URL;
  if (!webhook) return false;

  const res = await fetch(webhook, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
  });

  return res.ok;
}
