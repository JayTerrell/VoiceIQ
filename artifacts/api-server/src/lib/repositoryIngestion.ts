import { ReplitConnectors } from "@replit/connectors-sdk";

const github = new ReplitConnectors();
const MAX_TEXT = 180_000;

export type RepositoryEvidence = {
  statement: string;
  quote: string;
  locator: Record<string, string>;
};

export function dedupePullRequests(repositoryUrl: string, pulls: Array<{ title?: unknown; number?: unknown; html_url?: unknown }>) {
  const seen = new Set<string>();
  return pulls.filter((pull) => {
    const number = String(pull.number ?? "");
    if (!number || seen.has(`${repositoryUrl}:pull_request_title:${number}`)) return false;
    seen.add(`${repositoryUrl}:pull_request_title:${number}`);
    return Boolean(String(pull.title ?? "").trim());
  });
}

function repositoryParts(input: string) {
  const url = new URL(input);
  if (url.hostname !== "github.com") throw new Error("Only GitHub repository URLs are supported.");
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2 || parts.length > 2) throw new Error("Enter a public GitHub repository URL.");
  return { owner: parts[0], repo: parts[1].replace(/\.git$/, "") };
}

async function get(path: string): Promise<any> {
  const response = await github.proxy("github", path, { method: "GET" });
  if (!response.ok) throw new Error("GitHub repository data could not be read.");
  return response.json();
}

export async function listRepositories() {
  const items = await get("/user/repos?per_page=100&sort=updated");
  return (Array.isArray(items) ? items : []).map((item) => ({
    id: Number(item.id),
    fullName: String(item.full_name || ""),
    name: String(item.name || ""),
    owner: String(item.owner?.login || ""),
    url: String(item.html_url || ""),
    private: Boolean(item.private),
    defaultBranch: item.default_branch ? String(item.default_branch) : null,
  })).filter((item) => item.fullName && item.url);
}

export async function verifyRepositoryChoice(input: string) {
  const url = new URL(input);
  if (url.hostname !== "github.com" || url.username || url.password || url.search || url.hash || url.protocol !== "https:") throw new Error("Only canonical connected GitHub repositories are allowed.");
  const parts = url.pathname.split("/").filter(Boolean);
  const fullName = parts.length === 2 ? `${parts[0]}/${parts[1].replace(/\.git$/, "")}` : "";
  const repositories = await listRepositories();
  const match = repositories.find((repository) => repository.fullName.toLowerCase() === fullName.toLowerCase());
  if (!match) throw new Error("Select a repository from the connected GitHub account.");
  return match;
}

export async function verifyRepositoryChoiceSlugs(owner: string, repo: string) {
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) {
    throw new Error("Invalid repository selection.");
  }
  const repositories = await listRepositories();
  const fullName = `${owner}/${repo}`;
  const match = repositories.find((item) => item.fullName === fullName);
  if (!match) throw new Error("Select a repository from the connected GitHub account.");
  return match;
}

export async function acquireRepository(input: string) {
  const { owner, repo } = repositoryParts(input);
  const prefix = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const metadata = await get(prefix);
  const [commits, pulls, readme] = await Promise.all([
    get(`${prefix}/commits?per_page=100`),
    get(`${prefix}/pulls?state=all&per_page=100`),
    get(`${prefix}/readme`),
  ]);
  const changePaths = ["CHANGELOG.md", "CHANGELOG", "CHANGES.md", "HISTORY.md"];
  let changelog: any = null;
  for (const path of changePaths) {
    try { changelog = await get(`${prefix}/contents/${path}`); break; } catch { /* optional */ }
  }
  const repositoryUrl = `https://github.com/${owner}/${repo}`;
  const evidence: RepositoryEvidence[] = [];
  const seen = new Set<string>();
  for (const commit of (Array.isArray(commits) ? commits : []).slice(0, 100)) {
    const sha = String(commit.sha || "");
    const date = String(commit.commit?.author?.date || commit.commit?.committer?.date || "").slice(0, 10);
    const message = String(commit.commit?.message || "").split("\n")[0].trim();
    if (!sha || !message || seen.has(`c:${sha}`)) continue;
    seen.add(`c:${sha}`);
    evidence.push({
      statement: `Committed: ${message}`,
      quote: message,
      locator: { kind: "commit", repository: repositoryUrl, sha, date, url: `${repositoryUrl}/commit/${sha}` },
    });
  }
  for (const pull of dedupePullRequests(repositoryUrl, (Array.isArray(pulls) ? pulls : []).slice(0, 100))) {
    const title = String(pull.title || "").trim();
    const number = String(pull.number);
    if (!title || !number) continue;
    evidence.push({
      statement: `Pull request: ${title}`,
      quote: title,
      locator: { kind: "pull_request_title", repository: repositoryUrl, number, url: String(pull.html_url || `${repositoryUrl}/pull/${number}`) },
    });
  }
  const decode = (value: any) => {
    if (!value?.content) return "";
    return Buffer.from(String(value.content).replace(/\s/g, ""), "base64").toString("utf8");
  };
  const readmeText = decode(readme);
  const changelogText = decode(changelog);
  const rawText = [
    `REPOSITORY: ${repositoryUrl}`,
    `NAME: ${metadata.full_name || `${owner}/${repo}`}`,
    `DESCRIPTION: ${metadata.description || ""}`,
    `README:\n${readmeText}`,
    changelogText ? `CHANGELOG:\n${changelogText}` : "",
  ].filter(Boolean).join("\n\n").slice(0, MAX_TEXT);
  return { title: `${metadata.full_name || `${owner}/${repo}`} repository`, rawText, evidence, meta: { repositoryUrl, fullName: String(metadata.full_name || `${owner}/${repo}`), owner, repo, defaultBranch: metadata.default_branch || null, private: Boolean(metadata.private), commitCount: evidence.filter((item) => item.locator.kind === "commit").length, pullRequestCount: evidence.filter((item) => item.locator.kind === "pull_request_title").length, hasReadme: Boolean(readmeText), hasChangelog: Boolean(changelogText), deterministicEvidence: evidence } };
}