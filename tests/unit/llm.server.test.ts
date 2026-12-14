import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateDailyReportFromCommits } from "~/lib/llm.server";

describe("llm.server", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.LLM_BASE_URL = "https://kenari.id/v1";
    process.env.LLM_API_KEY = "kn-test-key";
    process.env.LLM_MODEL = "nemotron-3-ultra-550b-a55b:free";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("returns error when LLM_API_KEY is missing", async () => {
    delete process.env.LLM_API_KEY;
    const res = await generateDailyReportFromCommits(["feat: login"]);
    expect(res.report).toBeUndefined();
    expect(res.error).toContain("LLM_API_KEY belum diset");
  });

  it("parses JSON daily report from OpenAI-compatible endpoint", async () => {
    const fakePayload = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              uraian_kegiatan: "  Mengimplementasikan fitur autentikasi SSO dan validasi sesi harian secara menyeluruh. ",
              pembelajaran: " Memahami mekanisme pertukaran kode OAuth2 serta pengelolaan cookie terenkripsi. ",
              kendala: " Tidak ada kendala berarti selama proses implementasi dan pengujian fitur hari ini. ",
            }),
          },
        },
      ],
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(fakePayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateDailyReportFromCommits(["feat: add SSO login"], {
      additionalActivity: "Daily standup tim engineering",
      isFallbackReview: true,
    });

    expect(res.error).toBeUndefined();
    expect(res.report).toEqual({
      uraian_kegiatan:
        "Mengimplementasikan fitur autentikasi SSO dan validasi sesi harian secara menyeluruh.",
      pembelajaran:
        "Memahami mekanisme pertukaran kode OAuth2 serta pengelolaan cookie terenkripsi.",
      kendala:
        "Tidak ada kendala berarti selama proses implementasi dan pengujian fitur hari ini.",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://kenari.id/v1/chat/completions");
    const parsedBody = JSON.parse((init as RequestInit).body as string);
    expect(parsedBody.model).toBe("nemotron-3-ultra-550b-a55b:free");
    expect(parsedBody.messages[1].content).toContain("Daily standup tim engineering");
    expect(parsedBody.messages[1].content).toContain("MODE FALLBACK");
  });

  it("supports native Google Gemini REST endpoint when baseUrl matches googleapis", async () => {
    process.env.LLM_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
    process.env.LLM_MODEL = "models/gemini-2.0-flash";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      uraian_kegiatan: "Kegiatan Gemini",
                      pembelajaran: "Pembelajaran Gemini",
                      kendala: "Kendala Gemini",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateDailyReportFromCommits(["chore: setup vitest"]);
    expect(res.report?.uraian_kegiatan).toBe("Kegiatan Gemini");
    expect(fetchMock.mock.calls[0][0]).toContain(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=kn-test-key"
    );
  });

  it("normalizes report fields to 150-200 chars and includes previousReport context when enabled", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  uraian_kegiatan: "Melanjutkan fitur dashboard.",
                  pembelajaran:
                    "Belajar sangat banyak hal mengenai arsitektur React Router, manajemen state, caching server-side, integrasi Cloudflare Workers, pengujian otomatis End-to-End dengan Playwright, serta optimasi performa antarmuka pengguna secara menyeluruh.",
                  kendala: "Tidak ada kendala.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateDailyReportFromCommits([], {
      additionalActivity: "Diskusi desain UI",
      previousReport: {
        uraian_kegiatan: "Merancang struktur navigasi sidebar baru.",
        pembelajaran: "Memahami alur data loader pada React Router.",
        kendala: "Tidak ada kendala berarti.",
      },
      enforceLengthRange: true,
    });

    expect(res.error).toBeUndefined();
    expect(res.report).toBeDefined();
    expect(res.report!.uraian_kegiatan.length).toBeGreaterThanOrEqual(150);
    expect(res.report!.uraian_kegiatan.length).toBeLessThanOrEqual(200);
    expect(res.report!.pembelajaran.length).toBeGreaterThanOrEqual(150);
    expect(res.report!.pembelajaran.length).toBeLessThanOrEqual(200);
    expect(res.report!.kendala.length).toBeGreaterThanOrEqual(150);
    expect(res.report!.kendala.length).toBeLessThanOrEqual(200);

    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(body.messages[1].content).toContain(
      "Merancang struktur navigasi sidebar baru."
    );
  });

  it("handles upstream HTTP errors cleanly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("model_unavailable", { status: 400 }))
    );

    const res = await generateDailyReportFromCommits(["fix: typo"]);
    expect(res.report).toBeUndefined();
    expect(res.error).toContain("LLM API Error (400)");
  });
});
