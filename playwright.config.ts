import { defineConfig, devices } from "@playwright/test";

export const E2E_PORT = 3123;
export const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;
export const E2E_SESSION_SECRET = "e2e_test_session_secret_32_characters_minimum";
export const E2E_CRON_SECRET = "e2e_test_cron_secret_token_999";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  use: {
    baseURL: E2E_BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npm run build && npx react-router-serve ./build/server/index.js`,
    url: `${E2E_BASE_URL}/login`,
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      ...process.env,
      NODE_ENV: "development",
      PORT: String(E2E_PORT),
      SESSION_SECRET: E2E_SESSION_SECRET,
      CRON_SECRET: E2E_CRON_SECRET,
      // Fast-failing local port so DB queries fall through loader try/catch immediately when DB is offline
      DATABASE_URL: "postgresql://postgres:test@127.0.0.1:54399/postgres",
      GITLAB_BASE_URL: "",
      GITLAB_PROJECT_ID: "",
      GITLAB_TOKEN: "",
      RESEND_API_KEY: "",
      ADMIN_ALERT_EMAIL: "",
    },
  },
});
