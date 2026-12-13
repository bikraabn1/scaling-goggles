import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const selectMock = vi.fn();
const insertValuesMock = vi.fn();
const updateWhereMock = vi.fn();

vi.mock("~/db/index.server", () => ({
  db: {
    select: (...args: unknown[]) => selectMock(...args),
    insert: () => ({ values: (...args: unknown[]) => insertValuesMock(...args) }),
    update: () => ({
      set: () => ({ where: (...args: unknown[]) => updateWhereMock(...args) }),
    }),
  },
}));

const fetchCommitsMock = vi.fn();
vi.mock("~/lib/gitlab.server", () => ({
  fetchTodayGitLabCommits: (...args: unknown[]) => fetchCommitsMock(...args),
}));

const generateReportMock = vi.fn();
vi.mock("~/lib/llm.server", () => ({
  generateDailyReportFromCommits: (...args: unknown[]) => generateReportMock(...args),
}));

const submitMonevMock = vi.fn();
vi.mock("~/lib/monev.server", () => ({
  submitToMonevMagangHub: (...args: unknown[]) => submitMonevMock(...args),
}));

const sendSuccessEmailMock = vi.fn();
const sendWaitingEmailMock = vi.fn();
const sendErrorEmailMock = vi.fn();
vi.mock("~/lib/email.server", () => ({
  sendAttendanceSuccessEmail: (...args: unknown[]) => sendSuccessEmailMock(...args),
  sendWaitingCommitEmail: (...args: unknown[]) => sendWaitingEmailMock(...args),
  sendAttendanceErrorEmail: (...args: unknown[]) => sendErrorEmailMock(...args),
}));

import { action } from "~/routes/api.cron.attendance";

function makeSelectChain(result: unknown[]) {
  const chain: Record<string, unknown> = {};
  chain.from = () => chain;
  chain.innerJoin = () => chain;
  chain.where = () => {
    const p = Promise.resolve(result) as Promise<unknown[]> & {
      limit: () => Promise<unknown[]>;
    };
    p.limit = () => Promise.resolve(result);
    return p;
  };
  return chain;
}

describe("api.cron.attendance action", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.CRON_SECRET = "super-secret-cron";
    selectMock.mockReset();
    insertValuesMock.mockReset();
    updateWhereMock.mockReset();
    fetchCommitsMock.mockReset();
    generateReportMock.mockReset();
    submitMonevMock.mockReset();
    sendSuccessEmailMock.mockReset();
    sendWaitingEmailMock.mockReset();
    sendErrorEmailMock.mockReset();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("rejects GET requests with 405 Method Not Allowed", async () => {
    const req = new Request("http://localhost:3020/api/cron/attendance", {
      method: "GET",
    });

    const res = await action({ request: req, params: {}, context: {} } as never);
    expect(res.status).toBe(405);
  });

  it("rejects unauthorized POST requests with 401", async () => {
    const req = new Request("http://localhost:3020/api/cron/attendance", {
      method: "POST",
      headers: { Authorization: "Bearer wrong-secret" },
    });

    const res = await action({ request: req, params: {}, context: {} } as never);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toContain("Unauthorized");
  });

  it("queues WAITING_RETRY and sends waiting email when today has 0 commits", async () => {
    // 1st select: activeConfigs (scheduledTime 00:00 so always reached)
    // 2nd select: existingAttendance -> []
    // 3rd select: retryRecord -> []
    selectMock
      .mockReturnValueOnce(
        makeSelectChain([
          {
            user: {
              id: "u-1",
              email: "u1@example.com",
              name: "Budi",
              monevAccessToken: "tok-1",
              monevRefreshToken: "ref-1",
            },
            config: {
              userId: "u-1",
              gitlabBaseUrl: "https://gitlab.example.com",
              gitlabProjectId: "10",
              gitlabToken: "glpat-1",
              gitlabAuthorName: "budi",
              autoAttendanceEnabled: true,
              scheduledTime: "00:00",
              notifyEmail: "notify@example.com",
            },
          },
        ])
      )
      .mockReturnValueOnce(makeSelectChain([]))
      .mockReturnValueOnce(makeSelectChain([]));

    fetchCommitsMock.mockResolvedValue({
      commits: [],
      recentCommits: [],
      filteredCount: 0,
    });
    insertValuesMock.mockResolvedValue(undefined);
    sendWaitingEmailMock.mockResolvedValue({ success: true });

    const req = new Request("http://localhost:3020/api/cron/attendance", {
      method: "POST",
      headers: { Authorization: "Bearer super-secret-cron" },
    });

    const res = await action({ request: req, params: {}, context: {} } as never);
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.success).toBe(true);
    expect(body.results[0].status).toBe("PENDING_RETRY_QUEUED");
    expect(insertValuesMock).toHaveBeenCalledTimes(1);
    expect(sendWaitingEmailMock).toHaveBeenCalledTimes(1);
  });

  it("generates AI report, submits to Monev, logs attendance, and emails user on success", async () => {
    selectMock
      .mockReturnValueOnce(
        makeSelectChain([
          {
            user: {
              id: "u-1",
              email: "u1@example.com",
              name: "Budi",
              monevAccessToken: "tok-1",
              monevRefreshToken: "ref-1",
            },
            config: {
              userId: "u-1",
              gitlabBaseUrl: "https://gitlab.example.com",
              gitlabProjectId: "10",
              gitlabToken: "glpat-1",
              gitlabAuthorName: "budi",
              officeLatitude: -7.56,
              officeLongitude: 110.81,
              autoAttendanceEnabled: true,
              scheduledTime: "00:00",
              notifyEmail: null,
              defaultNonCodingActivity: "Code review",
            },
          },
        ])
      )
      .mockReturnValueOnce(makeSelectChain([]))
      .mockReturnValueOnce(makeSelectChain([]));

    fetchCommitsMock.mockResolvedValue({
      commits: [{ id: "c1", title: "feat: add dashboard history" }],
      recentCommits: [{ id: "c1", title: "feat: add dashboard history" }],
      filteredCount: 0,
    });

    generateReportMock.mockResolvedValue({
      report: {
        uraian_kegiatan: "Kegiatan A",
        pembelajaran: "Pembelajaran B",
        kendala: "Kendala C",
      },
    });

    submitMonevMock.mockResolvedValue({
      success: true,
      data: { id: 5511 },
    });

    insertValuesMock.mockResolvedValue(undefined);
    sendSuccessEmailMock.mockResolvedValue({ success: true });

    const req = new Request("http://localhost:3020/api/cron/attendance", {
      method: "POST",
      headers: { Authorization: "Bearer super-secret-cron" },
    });

    const res = await action({ request: req, params: {}, context: {} } as never);
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.results).toEqual([
      {
        userId: "u-1",
        userName: "Budi",
        status: "SUCCESS",
        message: "Sukses normal.",
      },
    ]);
    expect(submitMonevMock).toHaveBeenCalledTimes(1);
    expect(insertValuesMock).toHaveBeenCalledTimes(1);
    expect(sendSuccessEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "u1@example.com",
        monevId: "5511",
        isFallbackReview: false,
      })
    );
  });
});
