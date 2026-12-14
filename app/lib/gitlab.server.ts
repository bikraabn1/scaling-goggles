import dns from "node:dns";
import { Agent } from "undici";
import {
  fetchGitLabCommitsDirect,
  type GitLabCommit,
  type GitLabFetchResult,
} from "./gitlab-shared";

export type { GitLabCommit, GitLabFetchResult };

try {
  dns.setDefaultResultOrder?.("ipv4first");
} catch {
  // Ignored on runtimes without mutable DNS ordering (e.g. Cloudflare Workers)
}

const isCloudflareWorkers =
  typeof navigator !== "undefined" &&
  navigator.userAgent === "Cloudflare-Workers";

// Insecure/custom CA agent for internal corporate GitLab instances
const gitlabAgent = new Agent({
  connect: {
    rejectUnauthorized: false,
  },
});

const GITLAB_CACHE_TTL_MS = 45_000;
const gitlabCommitsCache = new Map<
  string,
  {
    expiresAt: number;
    value: GitLabFetchResult;
  }
>();

export function invalidateGitLabCommitsCache() {
  gitlabCommitsCache.clear();
}

export async function fetchTodayGitLabCommits(configOverride?: {
  baseUrl?: string | null;
  projectId?: string | null;
  token?: string | null;
  authorName?: string | null;
}): Promise<GitLabFetchResult> {
  const baseUrl = (
    configOverride?.baseUrl?.trim() || process.env.GITLAB_BASE_URL
  )?.replace(/\/$/, "");
  const projectId =
    configOverride?.projectId?.trim() || process.env.GITLAB_PROJECT_ID;
  const token = configOverride?.token?.trim() || process.env.GITLAB_TOKEN;
  const authorName =
    configOverride?.authorName !== undefined
      ? configOverride.authorName?.trim()
      : process.env.GITLAB_AUTHOR_NAME?.trim();

  if (!baseUrl || !projectId || !token) {
    return {
      commits: [],
      recentCommits: [],
      filteredCount: 0,
      error:
        "GitLab configuration is incomplete. Check GITLAB_BASE_URL, GITLAB_PROJECT_ID, and GITLAB_TOKEN in .env",
    };
  }

  const useCache = !process.env.VITEST;
  const cacheKey = `${baseUrl}|${projectId}|${token.slice(-6)}|${authorName || ""}`;
  if (useCache) {
    const cached = gitlabCommitsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  const result = await fetchGitLabCommitsDirect({
    baseUrl,
    projectId,
    token,
    authorName,
    timeoutMs: 5000,
    fetchExtraInit: !isCloudflareWorkers
      ? { dispatcher: gitlabAgent }
      : undefined,
  });

  if (useCache && !result.error) {
    gitlabCommitsCache.set(cacheKey, {
      expiresAt: Date.now() + GITLAB_CACHE_TTL_MS,
      value: result,
    });
  }

  return result;
}
