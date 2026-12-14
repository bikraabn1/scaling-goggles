import { describe, expect, it, vi, afterEach } from "vitest";
import { logServerError, redactSensitiveText } from "~/lib/error.server";

describe("error.server", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("redacts Drizzle SQL params, JWTs, GitLab PATs, DB URLs, and Bearer headers", () => {
    const raw =
      'Failed query: insert into "ngabsennn"."users" ("id", "monev_access_token") values ($1, $2) params: u-1,eyJhbGciOiJSUzUxMiJ9.eyJzdWIiOiIxMjMifQ.sig123,glpat-abcDEF123';
    const safe = redactSensitiveText(raw);

    expect(safe).not.toContain("params:");
    expect(safe).not.toContain("eyJhbGci");
    expect(safe).not.toContain("glpat-abcDEF123");
    expect(safe).toContain("[params redacted]");

    const authLeak =
      "Authorization: Bearer tok_secret_99 url=postgresql://user:pass@host:6543/db pat=glpat-xyz123 jwt=eyJhbGciOiJIUzI1NiJ9.eyJhIjoxfQ.sig456";
    const safeAuth = redactSensitiveText(authLeak);

    expect(safeAuth).toContain("Bearer [redacted]");
    expect(safeAuth).toContain("[db-url-redacted]");
    expect(safeAuth).toContain("[pat-redacted]");
    expect(safeAuth).toContain("[jwt-redacted]");
  });

  it("logs redacted DrizzleQueryError message and underlying cause safely", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = new Error(
      'Failed query: insert into "ngabsennn"."users" values ($1) params: secret-token,eyJhbGciOiJSUzUxMiJ9.eyJzdWIiOiIxIn0.sig'
    );
    (err as { cause?: unknown }).cause = {
      code: "ECONNRESET",
      message: "read ECONNRESET",
    };

    logServerError("DashboardAction:save_config", err);

    expect(consoleSpy).toHaveBeenCalledTimes(1);
    const [label, payload] = consoleSpy.mock.calls[0];
    expect(label).toBe("[DashboardAction:save_config]");
    expect(JSON.stringify(payload)).not.toContain("secret-token");
    expect(JSON.stringify(payload)).not.toContain("eyJhbGci");
    expect(payload).toMatchObject({
      cause: {
        code: "ECONNRESET",
        message: "read ECONNRESET",
      },
    });
  });
});
