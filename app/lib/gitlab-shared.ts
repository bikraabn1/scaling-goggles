export interface GitLabCommit {
  id: string;
  short_id: string;
  title: string;
  message: string;
  author_name: string;
  author_email: string;
  authored_date: string;
  web_url: string;
}

export interface GitLabFetchResult {
  commits: GitLabCommit[];
  recentCommits: GitLabCommit[];
  filteredCount: number;
  error?: string;
}

export function getTodayStartWibMs(now = new Date()): number {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibDate = new Date(now.getTime() + wibOffsetMs);

  const year = wibDate.getUTCFullYear();
  const month = String(wibDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(wibDate.getUTCDate()).padStart(2, "0");

  const sinceISO = `${year}-${month}-${day}T00:00:00+07:00`;
  return new Date(sinceISO).getTime();
}

const IGNORED_PATTERNS = [
  /^merge branch/i,
  /^merge remote-tracking branch/i,
  /^wip$/i,
  /^temp$/i,
];

export async function fetchGitLabCommitsDirect(params: {
  baseUrl: string;
  projectId: string;
  token: string;
  authorName?: string | null;
  timeoutMs?: number;
  fetchExtraInit?: Record<string, unknown>;
}): Promise<GitLabFetchResult> {
  const cleanBaseUrl = params.baseUrl.trim().replace(/\/$/, "");
  const projectId = params.projectId.trim();
  const token = params.token.trim();
  const authorName = params.authorName?.trim() || undefined;
  const sinceTime = getTodayStartWibMs();

  try {
    const encodedProjectId = encodeURIComponent(projectId);
    const endpoint = new URL(
      `${cleanBaseUrl}/api/v4/projects/${encodedProjectId}/repository/commits`
    );
    endpoint.searchParams.set("all", "true");
    endpoint.searchParams.set("per_page", "100");
    endpoint.searchParams.set("with_stats", "false");
    if (authorName) {
      endpoint.searchParams.set("author", authorName);
    }

    const response = await fetch(endpoint.toString(), {
      headers: {
        "PRIVATE-TOKEN": token,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(params.timeoutMs ?? 6000),
      ...(params.fetchExtraInit ?? {}),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return {
        commits: [],
        recentCommits: [],
        filteredCount: 0,
        error: `GitLab API responded with ${response.status}: ${errorText.slice(0, 150)}`,
      };
    }

    const rawCommits = (await response.json()) as GitLabCommit[];

    let filteredCount = 0;
    const cleanCommits = rawCommits.filter((commit) => {
      if (
        authorName &&
        !commit.author_name.toLowerCase().includes(authorName.toLowerCase()) &&
        !commit.author_email.toLowerCase().includes(authorName.toLowerCase())
      ) {
        filteredCount++;
        return false;
      }

      const isIgnored = IGNORED_PATTERNS.some((pattern) =>
        pattern.test(commit.title.trim())
      );
      if (isIgnored) {
        filteredCount++;
        return false;
      }

      return true;
    });

    cleanCommits.sort(
      (a, b) =>
        new Date(b.authored_date).getTime() -
        new Date(a.authored_date).getTime()
    );

    const todayCommits = cleanCommits.filter(
      (c) => new Date(c.authored_date).getTime() >= sinceTime
    );

    const recentCommits = cleanCommits.slice(0, 5);

    return {
      commits: todayCommits,
      recentCommits,
      filteredCount,
    };
  } catch (err: any) {
    return {
      commits: [],
      recentCommits: [],
      filteredCount: 0,
      error: `Failed to connect to GitLab: ${err?.message || String(err)}`,
    };
  }
}
