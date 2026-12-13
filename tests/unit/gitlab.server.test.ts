import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchTodayGitLabCommits, type GitLabCommit } from "~/lib/gitlab.server";

describe("gitlab.server", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.GITLAB_BASE_URL;
    delete process.env.GITLAB_PROJECT_ID;
    delete process.env.GITLAB_TOKEN;
    delete process.env.GITLAB_AUTHOR_NAME;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("returns error when GitLab config is incomplete", async () => {
    const res = await fetchTodayGitLabCommits({
      baseUrl: "https://gitlab.example.com",
      projectId: "",
      token: "",
    });

    expect(res.commits).toEqual([]);
    expect(res.error).toContain("GitLab configuration is incomplete");
  });

  it("filters noise/foreign commits and separates today vs recent commits", async () => {
    const nowIso = new Date().toISOString();
    const threeDaysAgoIso = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

    const mockCommits: GitLabCommit[] = [
      {
        id: "1",
        short_id: "1",
        title: "feat: add attendance webhook retry",
        message: "feat: add attendance webhook retry",
        author_name: "Carlo Dev",
        author_email: "carlo@example.com",
        authored_date: nowIso,
        web_url: "https://gitlab.example.com/c/1",
      },
      {
        id: "2",
        short_id: "2",
        title: "Merge branch 'dev' into 'main'",
        message: "Merge branch 'dev' into 'main'",
        author_name: "Carlo Dev",
        author_email: "carlo@example.com",
        authored_date: nowIso,
        web_url: "https://gitlab.example.com/c/2",
      },
      {
        id: "3",
        short_id: "3",
        title: "wip",
        message: "wip",
        author_name: "Carlo Dev",
        author_email: "carlo@example.com",
        authored_date: nowIso,
        web_url: "https://gitlab.example.com/c/3",
      },
      {
        id: "4",
        short_id: "4",
        title: "fix: someone else commit",
        message: "fix: someone else commit",
        author_name: "Other Person",
        author_email: "other@example.com",
        authored_date: nowIso,
        web_url: "https://gitlab.example.com/c/4",
      },
      {
        id: "5",
        short_id: "5",
        title: "refactor: clean up dashboard loader",
        message: "refactor: clean up dashboard loader",
        author_name: "Carlo Dev",
        author_email: "carlo@example.com",
        authored_date: threeDaysAgoIso,
        web_url: "https://gitlab.example.com/c/5",
      },
    ];

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(mockCommits), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await fetchTodayGitLabCommits({
      baseUrl: "https://gitlab.example.com/",
      projectId: "group/repo",
      token: "glpat-secret",
      authorName: "carlo",
    });

    expect(res.error).toBeUndefined();
    expect(res.filteredCount).toBe(3); // Merge branch, wip, and Other Person
    expect(res.commits).toHaveLength(1);
    expect(res.commits[0].id).toBe("1");
    expect(res.recentCommits.map((c) => c.id)).toEqual(["1", "5"]);

    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toContain(
      "https://gitlab.example.com/api/v4/projects/group%2Frepo/repository/commits"
    );
    expect((calledInit as RequestInit).headers).toMatchObject({
      "PRIVATE-TOKEN": "glpat-secret",
    });
  });

  it("returns formatted error when GitLab API responds with non-200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("401 Unauthorized", { status: 401 }))
    );

    const res = await fetchTodayGitLabCommits({
      baseUrl: "https://gitlab.example.com",
      projectId: "99",
      token: "bad-token",
    });

    expect(res.commits).toEqual([]);
    expect(res.error).toContain("GitLab API responded with 401");
  });
});
