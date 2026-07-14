// Opens a real GitHub issue for the Engineering agent's scoped task.
// No-ops until GITHUB_TOKEN + GITHUB_REPO ("owner/repo") are set.

export async function createGithubIssue(title: string, body: string): Promise<string | null> {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) return null;

  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
    },
    body: JSON.stringify({ title, body }),
  });

  if (!res.ok) {
    console.error("GitHub issue creation failed:", await res.text());
    return null;
  }

  const data = await res.json();
  return data.html_url ?? null;
}
