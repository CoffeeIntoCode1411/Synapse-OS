// Thin wrapper around the Gemini API (generateContent). Raw fetch, no SDK,
// so it runs in Convex's default action runtime with no extra npm install.
// Falls back to a mock string if no key is set yet, so the whole Synapse
// workflow stays demoable before you've plugged in a real key.

const GEMINI_API_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";

export async function callAgent(system: string, prompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return `[MOCK — set GEMINI_API_KEY with "npx convex env set" for real reasoning] ${prompt.slice(0, 160)}`;
  }

  const res = await fetch(GEMINI_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      systemInstruction: { parts: [{ text: system }] },
      generationConfig: { maxOutputTokens: 400 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  return text ?? "(no reasoning returned)";
}
