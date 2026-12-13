import { describe, expect, it } from "vitest";
import {
  createUserSession,
  destroyUserSession,
  requireGuestSession,
  requireUserSession,
} from "~/lib/auth.server";

function extractCookiePair(setCookieHeader: string | null): string {
  expect(setCookieHeader).toBeTruthy();
  return (setCookieHeader as string).split(";")[0];
}

describe("auth.server", () => {
  it("creates a signed session cookie and redirects to /dashboard", async () => {
    const req = new Request("http://localhost:3020/login");
    const res = await createUserSession(req, {
      userId: "u-123",
      name: "Carlo Intern",
      accessToken: "acc-token-xyz",
      refreshToken: "ref-token-abc",
    });

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/dashboard");

    const cookiePair = extractCookiePair(res.headers.get("Set-Cookie"));
    expect(cookiePair).toContain("__ngabsen_session=");

    const authedReq = new Request("http://localhost:3020/dashboard", {
      headers: { Cookie: cookiePair },
    });
    const { user } = await requireUserSession(authedReq);

    expect(user.userId).toBe("u-123");
    expect(user.name).toBe("Carlo Intern");
    expect(user.monevAccessToken).toBe("acc-token-xyz");
    expect(user.monevRefreshToken).toBe("ref-token-abc");
    expect(user.loginAt).toBeTruthy();
  });

  it("redirects unauthenticated requests to /", async () => {
    const req = new Request("http://localhost:3020/dashboard");

    let caught: unknown;
    try {
      await requireUserSession(req);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(Response);
    const redirectRes = caught as Response;
    expect(redirectRes.status).toBe(302);
    expect(redirectRes.headers.get("Location")).toBe("/");
  });

  it("redirects authenticated requests away from guest pages to /dashboard", async () => {
    const loginReq = new Request("http://localhost:3020/login");
    const loginRes = await createUserSession(loginReq, {
      userId: "u-123",
      name: "Carlo Intern",
      accessToken: "acc-token-xyz",
    });
    const cookiePair = extractCookiePair(loginRes.headers.get("Set-Cookie"));

    const authedGuestReq = new Request("http://localhost:3020/", {
      headers: { Cookie: cookiePair },
    });

    let caught: unknown;
    try {
      await requireGuestSession(authedGuestReq);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(Response);
    const redirectRes = caught as Response;
    expect(redirectRes.status).toBe(302);
    expect(redirectRes.headers.get("Location")).toBe("/dashboard");

    const unauthReq = new Request("http://localhost:3020/");
    await expect(requireGuestSession(unauthReq)).resolves.toBeUndefined();
  });

  it("destroys session cookie and redirects to /", async () => {
    const loginReq = new Request("http://localhost:3020/login");
    const loginRes = await createUserSession(loginReq, {
      userId: "u-123",
      name: "Carlo Intern",
      accessToken: "acc-token-xyz",
    });
    const cookiePair = extractCookiePair(loginRes.headers.get("Set-Cookie"));

    const logoutReq = new Request("http://localhost:3020/logout", {
      headers: { Cookie: cookiePair },
    });
    const logoutRes = await destroyUserSession(logoutReq);

    expect(logoutRes.status).toBe(302);
    expect(logoutRes.headers.get("Location")).toBe("/");
    expect(logoutRes.headers.get("Set-Cookie")).toContain("Expires=");
  });
});
