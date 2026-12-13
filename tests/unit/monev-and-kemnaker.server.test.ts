import { afterEach, describe, expect, it, vi } from "vitest";
import { submitToMonevMagangHub } from "~/lib/monev.server";
import {
  authenticateKemnakerMonev,
  refreshMonevToken,
} from "~/lib/kemnaker-auth.server";

describe("monev.server & kemnaker-auth.server", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects empty accessToken before calling Monev API", async () => {
    const res = await submitToMonevMagangHub({
      activity_log: "a",
      lesson_learned: "b",
      obstacles: "c",
      accessToken: "   ",
    });

    expect(res.success).toBe(false);
    expect(res.code).toBe(401);
  });

  it("submits attendance and transparently refreshes token on 401", async () => {
    const fetchMock = vi
      .fn()
      // 1st attempt -> 401 expired
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Token expired" }), { status: 401 })
      )
      // 2nd call -> refresh endpoint returns rotated tokens
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "fresh-access-token" }), {
          status: 200,
          headers: {
            "Set-Cookie": "monev_refresh_token=rotated-refresh-token; Path=/; HttpOnly",
          },
        })
      )
      // 3rd call -> retry attendance succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 7788,
              participant_id: "p-1",
              date: "2026-12-11",
              status: "PRESENT",
              approval_status: "PENDING",
            },
          }),
          { status: 200 }
        )
      );

    vi.stubGlobal("fetch", fetchMock);

    const res = await submitToMonevMagangHub({
      activity_log: " Mengerjakan unit test ",
      lesson_learned: " Mempelajari mocking fetch ",
      obstacles: " Tidak ada kendala ",
      accessToken: "Bearer expired-token",
      refreshToken: "old-refresh-token",
      latitude: -6.2,
      longitude: 106.8,
    });

    expect(res.success).toBe(true);
    expect(res.data?.id).toBe(7788);
    expect(res.newAccessToken).toBe("fresh-access-token");
    expect(res.newRefreshToken).toBe("rotated-refresh-token");
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Verify retry used refreshed bearer token
    const retryHeaders = (fetchMock.mock.calls[2][1] as RequestInit).headers as Record<
      string,
      string
    >;
    expect(retryHeaders.Authorization).toBe("Bearer fresh-access-token");
  });

  it("validates empty credentials in authenticateKemnakerMonev", async () => {
    const res = await authenticateKemnakerMonev({ email: " ", password: "" });
    expect(res.success).toBe(false);
    expect(res.error).toContain("wajib diisi");
  });

  it("completes 4-step OAuth SSO exchange in authenticateKemnakerMonev", async () => {
    const fetchMock = vi
      .fn()
      // Step 1a: initial /auth redirect
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location: "https://account.kemnaker.go.id/auth/login",
            "set-cookie": "kemnaker_sess=s1; Path=/",
          },
        })
      )
      // Step 1b: login HTML with csrf-token meta
      .mockResolvedValueOnce(
        new Response(
          '<html><head><meta name="csrf-token" content="csrf-xyz-123"></head></html>',
          { status: 200 }
        )
      )
      // Step 2: POST /auth/login
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { authenticated: true } }), {
          status: 200,
          headers: { "set-cookie": "kemnaker_authed=1; Path=/" },
        })
      )
      // Step 3: authorize redirect with code & state
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location:
              "https://monev.maganghub.kemnaker.go.id/sso/callback?code=oauth-code-999&state=oauth-state-111",
          },
        })
      )
      // Step 4: monev callback token exchange
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: "monev-jwt-abc",
            user_id: "usr-42",
            name: "Peserta Satu",
          }),
          {
            status: 200,
            headers: {
              "set-cookie": "monev_refresh_token=ref-30d-xyz; Path=/; HttpOnly",
            },
          }
        )
      );

    vi.stubGlobal("fetch", fetchMock);

    const res = await authenticateKemnakerMonev({
      email: "intern@example.com",
      password: "secret-password",
    });

    expect(res).toEqual({
      success: true,
      access_token: "monev-jwt-abc",
      refresh_token: "ref-30d-xyz",
      user_id: "usr-42",
      name: "Peserta Satu",
    });
  });

  it("handles missing refresh token in refreshMonevToken", async () => {
    const res = await refreshMonevToken("");
    expect(res.success).toBe(false);
    expect(res.error).toContain("Refresh token tidak tersedia");
  });
});
