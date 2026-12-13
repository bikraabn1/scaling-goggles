import { expect, test } from "@playwright/test";
import { createCookieSessionStorage } from "react-router";
import {
  E2E_BASE_URL,
  E2E_CRON_SECRET,
  E2E_SESSION_SECRET,
} from "../../playwright.config";

async function createSignedAuthCookie(params: {
  userId: string;
  name: string;
  accessToken: string;
}) {
  const storage = createCookieSessionStorage({
    cookie: {
      name: "__ngabsen_session",
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
      sameSite: "lax",
      secrets: [E2E_SESSION_SECRET],
      secure: false,
    },
  });

  const session = await storage.getSession();
  session.set("authenticated", true);
  session.set("user_id", params.userId);
  session.set("name", params.name);
  session.set("monev_access_token", params.accessToken);
  session.set("loginAt", new Date().toISOString());

  const setCookie = await storage.commitSession(session);
  const [nameValue] = setCookie.split(";");
  const eqIdx = nameValue.indexOf("=");
  return {
    name: nameValue.slice(0, eqIdx),
    value: nameValue.slice(eqIdx + 1),
  };
}

test.describe("LogiaHub E2E", () => {
  test("renders Landing Page at / and guards unauthenticated routes", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page).toHaveTitle("LogiaHub - Log harian MagangHub");
    await expect(page.locator("header").getByText("LogiaHub.")).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: /Susun laporan harian dan kirim presensi MagangHub/i,
      })
    ).toBeVisible();

    await expect(page.locator(".lh-mono, .font-mono")).toHaveCount(0);
    await expect(page.getByTestId("lh-woven-pattern")).toHaveCount(3);

    const firstBox = await page.getByTestId("landing-first-section").boundingBox();
    const middleBox = await page.getByTestId("landing-middle-section").boundingBox();
    const lastBox = await page.getByTestId("landing-last-section").boundingBox();
    expect(firstBox?.height).toBeGreaterThanOrEqual(800);
    expect(middleBox?.height).toBeGreaterThanOrEqual(800);
    expect(lastBox?.height).toBeGreaterThanOrEqual(800);

    // Interactive hero mode switch
    await page.getByRole("tab", { name: "Jadwal otomatis" }).click();
    await page.getByRole("button", { name: "17:00 WIB" }).click();
    await expect(page.getByText(/pukul 17:00 WIB/i)).toBeVisible();

    // Mobile zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    // Unauthenticated route guards: /dashboard, random path, and removed /test -> /
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/halaman-random-tidak-ada");
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/test");
    await expect(page).toHaveURL(/\/$/);

    expect(pageErrors).toEqual([]);
  });

  test("renders SIAPkerja /login page with required inputs, mobile layout, and theme toggle", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");

    await expect(page.locator("html")).toHaveAttribute("lang", "id");
    await expect(page).toHaveTitle("Masuk - LogiaHub");
    await expect(page.getByText("LogiaHub.")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Masuk dengan SIAPkerja" })
    ).toBeVisible();
    await expect(page.locator(".lh-mono, .font-mono")).toHaveCount(0);

    const emailInput = page.getByLabel("Email Akun Kemnaker");
    const passwordInput = page.getByLabel("Password SIAPkerja");
    const submitButton = page.getByRole("button", { name: /Masuk ke Workspace/i });

    await expect(emailInput).toBeVisible();
    await expect(emailInput).toHaveAttribute("required", "");
    await expect(passwordInput).toBeVisible();
    await expect(passwordInput).toHaveAttribute("required", "");
    await expect(submitButton).toBeEnabled();

    const submitBox = await submitButton.boundingBox();
    expect(submitBox?.height).toBeGreaterThanOrEqual(44);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    const themeBtn = page.getByRole("button", { name: "Toggle theme" });
    await themeBtn.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await themeBtn.click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    expect(errors).toEqual([]);
  });

  test("protects /api/cron/attendance webhook against invalid methods and tokens", async ({
    request,
  }) => {
    const getRes = await request.get("/api/cron/attendance");
    expect([400, 405]).toContain(getRes.status());

    const noAuthRes = await request.post("/api/cron/attendance");
    expect(noAuthRes.status()).toBe(401);

    const badAuthRes = await request.post("/api/cron/attendance", {
      headers: { Authorization: `Bearer ${E2E_CRON_SECRET}_wrong` },
    });
    expect(badAuthRes.status()).toBe(401);
    const body = await badAuthRes.json();
    expect(body.error).toContain("Unauthorized");
  });

  test("guards authenticated users into /dashboard, exercises inline panels & form controls, mobile layout, dark mode, and logout", async ({
    context,
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const signed = await createSignedAuthCookie({
      userId: "user-e2e-01",
      name: "Budi Magang E2E",
      accessToken: "e2e-monev-token",
    });

    await context.addCookies([
      {
        name: signed.name,
        value: signed.value,
        url: E2E_BASE_URL,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);

    // Authenticated route guards: /, /login, and random path all redirect to /dashboard
    await page.goto("/");
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/path-ngawur-123");
    await expect(page).toHaveURL(/\/dashboard$/);

    await expect(page).toHaveTitle("Workspace - LogiaHub");
    await expect(page.getByText("Budi Magang E2E")).toBeVisible();
    await expect(page.locator(".lh-mono, .font-mono")).toHaveCount(0);

    // 1. Inline Pengaturan panel auto-opens when unconfigured -> toggle switch -> close
    const settingsPanel = page.getByRole("region", { name: "Pengaturan Pengguna" });
    await expect(settingsPanel).toBeVisible();
    const botSwitch = settingsPanel.getByRole("switch", {
      name: /Aktifkan auto-absen harian/i,
    });
    await settingsPanel.locator('label[for="settings-auto-bot"]').click();
    await expect(botSwitch).toBeChecked();
    await expect(settingsPanel.getByLabel("Jadwal Presensi (WIB)")).toBeVisible();
    await settingsPanel.getByRole("button", { name: "Tutup" }).click();
    await expect(settingsPanel).toBeHidden();

    // 2. Toggle inline Riwayat panel open & closed
    await page.getByRole("button", { name: "Riwayat" }).click();
    const historyPanel = page.getByRole("region", {
      name: "Riwayat Presensi MagangHub",
    });
    await expect(historyPanel).toBeVisible();
    await historyPanel.getByRole("button", { name: "Tutup" }).click();
    await expect(historyPanel).toBeHidden();

    // 3. Segmented control tabs in CommitList
    const todayTab = page.getByRole("tab", { name: /Hari Ini/i });
    const recentTab = page.getByRole("tab", { name: /5 Terakhir/i });
    await todayTab.click();
    await expect(todayTab).toHaveAttribute("aria-selected", "true");
    await recentTab.click();
    await expect(recentTab).toHaveAttribute("aria-selected", "true");

    // 4. Token toggle & ReportForm 160-char validation + Confirmation dialog
    await page.getByRole("button", { name: "Token" }).click();
    await expect(page.getByLabel(/Override Bearer Token/i)).toBeVisible();

    const sample160 = "A".repeat(160);
    await page.getByRole("textbox", { name: "Uraian Kegiatan" }).fill(sample160);
    await page
      .getByRole("textbox", { name: "Pembelajaran yang Diperoleh" })
      .fill(sample160);
    await page
      .getByRole("textbox", { name: "Kendala yang Dihadapi" })
      .fill(sample160);

    await expect(page.getByText("160 / 200")).toHaveCount(3);

    const submitMonevBtn = page.getByRole("button", {
      name: /Kirim presensi ke MagangHub/i,
    });
    await expect(submitMonevBtn).toBeEnabled();
    await submitMonevBtn.click();

    const confirmDialog = page.getByRole("dialog", {
      name: "Konfirmasi Presensi MagangHub",
    });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole("button", { name: "Batal" }).click();
    await expect(confirmDialog).toBeHidden();

    // 5. Dark mode & mobile 390x844 zero horizontal overflow
    await page.getByRole("button", { name: "Toggle theme" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);

    // 6. Logout redirects to / (Landing Page) and /dashboard is guarded again
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/$/);

    expect(pageErrors).toEqual([]);
  });
});
