const competitionId = 161954;
const kaggle = "https://www.kaggle.com";

async function request(url: string, body?: object) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { "User-Agent": "QTrace/0.6 (github.com/whydumb/site)", ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
  });
  if (!response.ok) throw Error(String(response.status));
  return response;
}

async function publicData<T>(service: string, body: object): Promise<T> {
  return (await request(kaggle + "/api/i/" + service, body)).json();
}

type Author = { userName?: string; displayName?: string };
type Team = {
  teamId: number; teamName: string; isBenchmark?: boolean; teamMembers?: Author[];
  submissionCount?: number; lastSubmissionDate?: string;
};
type Standing = { teamId: number; displayScore?: string; rank?: number };

async function standings() {
  const data = await publicData<{ teams: Team[]; publicLeaderboard: Standing[] }>(
    "competitions.LeaderboardService/GetLeaderboard", { competitionId, leaderboardMode: "LEADERBOARD_MODE_DEFAULT" }
  );
  const scores = new Map(data.publicLeaderboard.map(row => [row.teamId, row]));
  const rows = data.teams.flatMap(t => {
    const match = scores.get(t.teamId);
    if (t.isBenchmark || !match?.displayScore || !Number.isFinite(Number(match.displayScore))) return [];
    const members = (t.teamMembers || []).filter(m => m.userName).map(m => [m.userName, m.displayName]);
    return [[String(t.teamId), Number(match.displayScore), match.rank, t.teamName, t.submissionCount, t.lastSubmissionDate, members]];
  });
  if (!rows.length) throw Error("Empty leaderboard");
  return { at: new Date().toISOString(), rows };
}

async function discussions() {
  type Topic = { title: string; topicUrl: string; authorUser?: Author; postDate: string };
  const data = await publicData<{ topics: Topic[] }>("discussions.DiscussionsService/GetTopicListByForumId", { forumId: 12630171, page: 1 });
  return data.topics.map(t => ({
    kind: "토론", user: t.authorUser?.userName, date: t.postDate, title: t.title, url: kaggle + t.topicUrl,
  }));
}

async function notebooks() {
  type Kernel = {
    dataSources?: { reference?: { sourceId?: number } }[]; author?: Author;
    scriptVersionDateCreated: string; scriptUrl: string; scriptVersionId: string; title: string;
  };
  const data = await publicData<{ kernels: Kernel[] }>("kernels.KernelsService/ListKernels", {
    kernelFilterCriteria: { listRequest: { competitionId, page: 1, pageSize: 50, privacy: "public" } },
  });
  return data.kernels.filter(k => k.scriptUrl && k.dataSources?.some(s => Number(s.reference?.sourceId) === competitionId))
    .map(k => ({
      kind: "노트북", user: k.author?.userName, date: k.scriptVersionDateCreated,
      title: k.title, url: kaggle + k.scriptUrl + "?scriptVersionId=" + k.scriptVersionId,
    }));
}

async function repositories() {
  const params = new URLSearchParams({
    q: '"verifiable quantum circuit compilation" OR "google-verifiable-quantum-circuit-compilation" in:name,description,readme',
    sort: "updated", per_page: "50",
  });
  type Repo = { full_name: string; name: string; description?: string; pushed_at: string; html_url: string; owner: { login: string } };
  const response = await request("https://api.github.com/search/repositories?" + params);
  const { items }: { items: Repo[] } = await response.json();
  return items.filter(r => /quantum|vqcc|gvqcc|circuit/i.test(r.name + " " + (r.description || "")))
    .map(r => ({
      kind: "GitHub", title: r.full_name, url: r.html_url, date: r.pushed_at, author: r.owner.login, excerpt: r.description,
    }));
}

// Foundations of the three subroutines in arXiv:2610.23832 that the search may miss.
// Keep in sync with corePapers in research/explorer.js.
const corePapers = [
  "2610.23832", "2408.08292", "1805.12445", "1712.08254", "2105.12767", "2308.12352", "1805.03662",
  "1812.00954", "1902.02134", "2007.14460", "2011.03494", "1905.07682", "2407.17966", "2505.15917",
];
const paperId = (entry: string) => entry.match(/<id>[^<]*\/abs\/([^<]+?)(v\d+)?<\/id>/)?.[1];

async function papers() {
  const query = 'cat:quant-ph AND (all:"quantum circuit compilation" OR all:"decoded quantum interferometry" OR all:"verifiable quantum circuits" OR all:"double factorization" OR all:"tensor hypercontraction" OR all:"VQCC")';
  const params = new URLSearchParams({ search_query: query, sortBy: "submittedDate", sortOrder: "descending", max_results: "200" });
  const core = new URLSearchParams({ id_list: corePapers.join(","), max_results: String(corePapers.length) });
  const [xml, extra] = await Promise.all([
    request("https://export.arxiv.org/api/query?" + params).then(r => r.text()),
    request("https://export.arxiv.org/api/query?" + core).then(r => r.text()).catch(() => ""),
  ]);
  if (!xml.includes("<entry>") || xml.includes("<title>Error</title>")) throw Error("Feed unavailable");
  const seen = new Set((xml.match(/<entry>[\s\S]*?<\/entry>/g) || []).map(paperId));
  const added = (extra.match(/<entry>[\s\S]*?<\/entry>/g) || []).filter(e => paperId(e) && !seen.has(paperId(e)));
  // The client reads ids, titles, authors, dates and abstracts only.
  return xml.replace("</feed>", added.join("") + "</feed>").replace(/<(link|category) [^>]*\/>/g, "");
}

export async function GET() {
  const sources = { arXiv: papers, GitHub: repositories, "토론": discussions, "노트북": notebooks, "순위표": standings };
  const results = await Promise.all(Object.entries(sources).map(async ([name, load]) => {
    try {
      return [name, await load()];
    } catch {
      return [name, null];
    }
  }));
  return Response.json({ checked: new Date().toISOString(), sources: Object.fromEntries(results) }, {
    headers: { "Cache-Control": "public, s-maxage=240, stale-while-revalidate=45" },
  });
}
