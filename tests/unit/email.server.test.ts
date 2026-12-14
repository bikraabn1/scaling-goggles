import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendMock = vi.fn();

vi.mock("resend", () => {
  return {
    Resend: class MockResend {
      emails = {
        send: sendMock,
      };
    },
  };
});

describe("email.server", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    sendMock.mockReset();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("skips sending and returns error when RESEND_API_KEY is unset", async () => {
    delete process.env.RESEND_API_KEY;
    const { sendAttendanceSuccessEmail } = await import("~/lib/email.server");

    const res = await sendAttendanceSuccessEmail({
      to: "user@example.com",
      userName: "Carlo",
      dateStr: "2026-12-11",
      activityLog: "Mengerjakan fitur laporan",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("RESEND_API_KEY tidak disetel");
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("sends success, fallback-review, waiting, and error emails via Resend", async () => {
    process.env.RESEND_API_KEY = "re_test_valid_key";
    process.env.RESEND_FROM_EMAIL = "Ngabsennn <noreply@example.com>";
    sendMock.mockResolvedValue({ data: { id: "em-001" }, error: null });

    const {
      sendAttendanceErrorEmail,
      sendAttendanceSuccessEmail,
      sendWaitingCommitEmail,
    } = await import("~/lib/email.server");

    const resSuccess = await sendAttendanceSuccessEmail({
      to: "user@example.com",
      userName: "Carlo",
      dateStr: "2026-12-11",
      monevId: "991",
      isFallbackReview: true,
      activityLog: "Review 5 commit terakhir",
    });

    expect(resSuccess).toEqual({ success: true, id: "em-001" });
    expect(sendMock.mock.calls[0][0]).toMatchObject({
      from: "Ngabsennn <noreply@example.com>",
      to: "user@example.com",
      subject: "[LogiaHub] Presensi Berhasil (Mode Review Commit) - 2026-12-11",
    });

    const resWaiting = await sendWaitingCommitEmail({
      to: "user@example.com",
      userName: "Carlo",
      dateStr: "2026-12-11",
      retryTimeStr: "17:00 WIB",
    });
    expect(resWaiting.success).toBe(true);

    const resErr = await sendAttendanceErrorEmail({
      to: "user@example.com",
      userName: "Carlo",
      dateStr: "2026-12-11",
      errorMessage: "Token expired",
    });
    expect(resErr.success).toBe(true);
    expect(sendMock).toHaveBeenCalledTimes(3);
  });

  it("returns error when Resend SDK responds with an error object", async () => {
    process.env.RESEND_API_KEY = "re_test_valid_key";
    sendMock.mockResolvedValue({
      data: null,
      error: { message: "Domain not verified" },
    });

    const { sendAttendanceErrorEmail } = await import("~/lib/email.server");
    const res = await sendAttendanceErrorEmail({
      to: "user@example.com",
      userName: "Carlo",
      dateStr: "2026-12-11",
      errorMessage: "DB down",
    });

    expect(res).toEqual({ success: false, error: "Domain not verified" });
  });

  it("sends diagnostic cron test email using runtime RESEND_API_KEY", async () => {
    process.env.RESEND_API_KEY = "re_test_runtime_key";
    process.env.RESEND_FROM_EMAIL = "LogiaHub <onboarding@resend.dev>";
    sendMock.mockResolvedValue({ data: { id: "em-test-99" }, error: null });

    const { sendCronTestEmail } = await import("~/lib/email.server");
    const res = await sendCronTestEmail({
      to: "user@example.com",
      userName: "Bikra",
      dateStr: "2026-12-14",
      statusSummary: "Presensi hari ini sudah tercatat.",
      monevId: "18502225",
    });

    expect(res).toEqual({ success: true, id: "em-test-99" });
    expect(sendMock.mock.calls[0][0]).toMatchObject({
      from: "LogiaHub <onboarding@resend.dev>",
      to: "user@example.com",
      subject: "[LogiaHub] Tes Koneksi Auto-Absen & Email - 2026-12-14",
    });
  });
});
