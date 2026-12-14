import { useEffect, useState } from "react";
import { Form, useNavigation } from "react-router";
import { requireUserSession, sessionStorage } from "~/lib/auth.server";
import {
  fetchTodayGitLabCommits,
  invalidateGitLabCommitsCache,
} from "~/lib/gitlab.server";
import {
  fetchGitLabCommitsDirect,
  type GitLabCommit,
} from "~/lib/gitlab-shared";
import {
  generateDailyReportFromCommits,
  type DailyReport,
} from "~/lib/llm.server";
import { submitToMonevMagangHub } from "~/lib/monev.server";
import { db, withDbRetry } from "~/db/index.server";
import { logServerError } from "~/lib/error.server";
import {
  attendanceLogs,
  users,
  userConfigs,
  type AttendanceLog,
  type UserConfig,
} from "~/db/schema";
import { eq, desc } from "drizzle-orm";
import { CommitList } from "~/components/commit-list";
import { ReportForm } from "~/components/report-form";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Wordmark } from "~/components/wordmark";
import { WovenRibbonPattern } from "~/components/woven-ribbon-pattern";
import { ThemeToggle } from "~/components/theme-toggle";
import { UserSettingsPanel } from "~/components/user-settings-dialog";
import { AttendanceHistoryPanel } from "~/components/attendance-history-dialog";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { RefreshCw, LogOut, AlertTriangle, CheckCircle2 } from "~/components/icons";
import type { Route } from "./+types/dashboard";

export const meta: Route.MetaFunction = () => [
  { title: "Workspace - LogiaHub" },
];

type PanelMode = "none" | "settings" | "history";

const DASHBOARD_DB_TTL_MS = 30_000;
const dashboardDbCache = new Map<
  string,
  {
    expiresAt: number;
    userConfig: UserConfig | null;
    recentAttendances: AttendanceLog[];
  }
>();

export async function loader({ request }: Route.LoaderArgs) {
  const { user } = await requireUserSession(request);

  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibDate = new Date(now.getTime() + wibOffsetMs);
  const year = wibDate.getUTCFullYear();
  const month = String(wibDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(wibDate.getUTCDate()).padStart(2, "0");
  const todayDateStr = `${year}-${month}-${day}`;

  const dateFormatted = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(now);

  let userConfig: UserConfig | null = null;
  let recentAttendances: AttendanceLog[] = [];

  const cachedDb = dashboardDbCache.get(user.userId);
  if (cachedDb && cachedDb.expiresAt > Date.now()) {
    userConfig = cachedDb.userConfig;
    recentAttendances = cachedDb.recentAttendances;
  } else {
    const [configResult, logsResult] = await Promise.all([
      withDbRetry("DashboardLoader:userConfigs", () =>
        db
          .select()
          .from(userConfigs)
          .where(eq(userConfigs.userId, user.userId))
          .limit(1)
      ).catch((err) => {
        logServerError("DashboardLoader:userConfigs", err);
        return null;
      }),
      withDbRetry("DashboardLoader:attendanceLogs", () =>
        db
          .select()
          .from(attendanceLogs)
          .where(eq(attendanceLogs.userId, user.userId))
          .orderBy(desc(attendanceLogs.submittedAt))
          .limit(10)
      ).catch((dbErr) => {
        logServerError("DashboardLoader:attendanceLogs", dbErr);
        return null;
      }),
    ]);

    if (configResult && configResult.length > 0) {
      userConfig = configResult[0];
    }
    if (logsResult) {
      recentAttendances = logsResult;
    }

    if (configResult !== null && logsResult !== null) {
      dashboardDbCache.set(user.userId, {
        expiresAt: Date.now() + DASHBOARD_DB_TTL_MS,
        userConfig,
        recentAttendances,
      });
    }
  }

  const needsSetup = !userConfig?.gitlabProjectId || !userConfig?.gitlabToken;
  const todayAttendance =
    recentAttendances.find((item) => item.date === todayDateStr) ?? null;

  const gitlabData = await fetchTodayGitLabCommits({
    baseUrl: userConfig?.gitlabBaseUrl,
    projectId: userConfig?.gitlabProjectId,
    token: userConfig?.gitlabToken,
    authorName: userConfig?.gitlabAuthorName,
  });

  const defaultConfig = {
    gitlabBaseUrl: process.env.GITLAB_BASE_URL,
    gitlabProjectId: process.env.GITLAB_PROJECT_ID,
    gitlabAuthorName: process.env.GITLAB_AUTHOR_NAME,
    officeLatitude: process.env.MONEV_LATITUDE,
    officeLongitude: process.env.MONEV_LONGITUDE,
  };

  let safeGitlabError: string | undefined;
  if (!needsSetup && gitlabData.error) {
    logServerError("DashboardLoader:GitLab", gitlabData.error);
    safeGitlabError =
      "Tidak dapat memuat commit dari GitLab. Periksa kembali koneksi dan pengaturan repository Anda.";
  }

  return {
    user,
    userConfig,
    defaultConfig,
    needsSetup,
    dateFormatted,
    todayDateStr,
    todayAttendance,
    recentAttendances,
    commits: gitlabData.commits,
    recentCommits: gitlabData.recentCommits,
    filteredCount: gitlabData.filteredCount,
    gitlabError: safeGitlabError,
  };
}

export async function action({ request }: Route.ActionArgs) {
  try {
    const { session, user } = await requireUserSession(request);

    const formData = await request.formData();
    const intent = formData.get("intent");
    const source = formData.get("source")?.toString();

    const getUserConfig = async () => {
      try {
        const configs = await withDbRetry("DashboardAction:getUserConfig", () =>
          db
            .select()
            .from(userConfigs)
            .where(eq(userConfigs.userId, user.userId))
            .limit(1)
        );
        return configs[0] || null;
      } catch (err) {
        logServerError("DashboardAction:getUserConfig", err);
        return null;
      }
    };

    if (intent === "save_config") {
      const gitlabBaseUrl =
        formData.get("gitlabBaseUrl")?.toString().trim() || null;
      const gitlabProjectId =
        formData.get("gitlabProjectId")?.toString().trim() || null;
      const gitlabAuthorName =
        formData.get("gitlabAuthorName")?.toString().trim() || null;
      const gitlabTokenRaw = formData.get("gitlabToken")?.toString().trim();
      const gitlabToken =
        gitlabTokenRaw !== undefined && gitlabTokenRaw !== ""
          ? gitlabTokenRaw
          : null;
      const officeLatitude = parseFloat(
        formData.get("officeLatitude")?.toString() || ""
      );
      const officeLongitude = parseFloat(
        formData.get("officeLongitude")?.toString() || ""
      );
      const autoAttendanceEnabled =
        formData.get("autoAttendanceEnabled") === "true" ||
        formData.get("autoAttendanceEnabled") === "on";
      const scheduledTime =
        formData.get("scheduledTime")?.toString().trim() || "16:00";
      const notifyEmail =
        formData.get("notifyEmail")?.toString().trim() || null;
      const defaultNonCodingActivity =
        formData.get("defaultNonCodingActivity")?.toString().trim() || null;

      try {
        await withDbRetry("DashboardAction:save_config", async () => {
          await db
            .insert(users)
            .values({
              id: user.userId,
              email: notifyEmail || "user@kemnaker.go.id",
              name: user.name || "Peserta Magang",
              monevAccessToken: user.monevAccessToken || null,
              monevRefreshToken: user.monevRefreshToken || null,
            })
            .onConflictDoUpdate({
              target: users.id,
              set: {
                name: user.name || "Peserta Magang",
                ...(user.monevAccessToken
                  ? { monevAccessToken: user.monevAccessToken }
                  : {}),
                ...(user.monevRefreshToken
                  ? { monevRefreshToken: user.monevRefreshToken }
                  : {}),
                updatedAt: new Date(),
              },
            });

          const updateSet: Record<string, any> = {
            gitlabBaseUrl,
            gitlabProjectId,
            gitlabAuthorName,
            officeLatitude: !isNaN(officeLatitude) ? officeLatitude : null,
            officeLongitude: !isNaN(officeLongitude) ? officeLongitude : null,
            autoAttendanceEnabled,
            scheduledTime,
            notifyEmail,
            defaultNonCodingActivity,
            updatedAt: new Date(),
          };

          if (gitlabToken) {
            updateSet.gitlabToken = gitlabToken;
          }

          await db
            .insert(userConfigs)
            .values({
              userId: user.userId,
              gitlabBaseUrl,
              gitlabProjectId,
              gitlabToken: gitlabToken || null,
              gitlabAuthorName,
              officeLatitude: !isNaN(officeLatitude) ? officeLatitude : null,
              officeLongitude: !isNaN(officeLongitude)
                ? officeLongitude
                : null,
              autoAttendanceEnabled,
              scheduledTime,
              notifyEmail,
              defaultNonCodingActivity,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: userConfigs.userId,
              set: updateSet,
            });
        });

        dashboardDbCache.delete(user.userId);
        invalidateGitLabCommitsCache();
        return { configSuccess: "Pengaturan berhasil diperbarui." };
      } catch (err) {
        logServerError("DashboardAction:save_config", err);
        return {
          configError:
            "Pengaturan belum dapat disimpan saat ini. Silakan coba lagi beberapa saat.",
        };
      }
    }

    if (intent === "generate") {
      const userConfig = await getUserConfig();

      if (!userConfig?.gitlabProjectId || !userConfig?.gitlabToken) {
        return {
          error:
            "Konfigurasi GitLab Anda belum lengkap. Silakan isi Project ID dan Personal Access Token di menu Pengaturan.",
        };
      }

      let fallbackClientTitles: string[] = [];
      const rawClientTitles = formData.get("clientCommitTitles")?.toString();
      if (rawClientTitles) {
        try {
          const parsed = JSON.parse(rawClientTitles);
          if (Array.isArray(parsed)) {
            fallbackClientTitles = parsed
              .filter((item): item is string => typeof item === "string")
              .map((item) => item.trim().slice(0, 300))
              .filter(Boolean)
              .slice(0, 50);
          }
        } catch {
          // Ignore malformed clientCommitTitles
        }
      }

      invalidateGitLabCommitsCache();
      const gitlabData = await fetchTodayGitLabCommits({
        baseUrl: userConfig?.gitlabBaseUrl,
        projectId: userConfig?.gitlabProjectId,
        token: userConfig?.gitlabToken,
        authorName: userConfig?.gitlabAuthorName,
      });

      let messages: string[] = [];
      if (gitlabData.error) {
        logServerError("DashboardAction:generate:GitLab", gitlabData.error);
        if (fallbackClientTitles.length > 0) {
          messages = fallbackClientTitles;
        } else {
          return {
            error:
              "Tidak dapat mengambil commit dari GitLab. Periksa pengaturan repository atau koneksi VPN kantor Anda.",
          };
        }
      } else {
        const targetCommits =
          source === "recent" ||
          (gitlabData.commits.length === 0 &&
            gitlabData.recentCommits.length > 0)
            ? gitlabData.recentCommits
            : gitlabData.commits;

        messages =
          targetCommits.length > 0
            ? targetCommits.map((c) => c.title)
            : fallbackClientTitles;
      }

      if (messages.length === 0) {
        return {
          error:
            "Tidak ada commit yang ditemukan. Pastikan sudah ada commit di repository.",
        };
      }

      const nonCodingActivity =
        formData.get("nonCodingActivity")?.toString().trim() || null;

      const result = await generateDailyReportFromCommits(messages, {
        additionalActivity: nonCodingActivity,
      });

      if (result.error) {
        logServerError("DashboardAction:generate:LLM", result.error);
        return {
          error:
            "Gagal menyusun draf laporan otomatis saat ini. Silakan coba lagi.",
        };
      }

      return { report: result.report };
    }

    if (intent === "submit_monev") {
      const activity_log = formData.get("activity_log")?.toString() || "";
      const lesson_learned = formData.get("lesson_learned")?.toString() || "";
      const obstacles = formData.get("obstacles")?.toString() || "";
      const customToken = formData.get("customToken")?.toString() || "";

      const activeToken = customToken.trim() || user.monevAccessToken;
      const refreshToken = user.monevRefreshToken;

      const userConfig = await getUserConfig();

      const submission = await submitToMonevMagangHub({
        activity_log,
        lesson_learned,
        obstacles,
        accessToken: activeToken,
        refreshToken,
        latitude: userConfig?.officeLatitude,
        longitude: userConfig?.officeLongitude,
      });

      let headers: HeadersInit | undefined;
      if (submission.newAccessToken) {
        session.set("monev_access_token", submission.newAccessToken);
        if (submission.newRefreshToken) {
          session.set("monev_refresh_token", submission.newRefreshToken);
          try {
            await withDbRetry("DashboardAction:updateRefreshToken", () =>
              db
                .update(users)
                .set({
                  monevRefreshToken: submission.newRefreshToken,
                  updatedAt: new Date(),
                })
                .where(eq(users.id, user.userId))
            );
          } catch (dbErr) {
            logServerError("DashboardAction:updateRefreshToken", dbErr);
          }
        }
        headers = {
          "Set-Cookie": await sessionStorage.commitSession(session),
        };
      }

      if (!submission.success) {
        logServerError("DashboardAction:submit_monev", submission.error);
        const safeMonevError =
          submission.code === 401
            ? "Sesi SIAPkerja Anda telah berakhir. Silakan keluar lalu masuk kembali."
            : submission.code === 400 || submission.code === 422
            ? "Laporan ditolak oleh portal MagangHub. Pastikan ketiga bagian berisi 150 sampai 200 huruf."
            : "Presensi belum dapat dikirim ke portal MagangHub saat ini. Silakan coba lagi.";

        const responseData = {
          monevError: safeMonevError,
          report: {
            uraian_kegiatan: activity_log,
            pembelajaran: lesson_learned,
            kendala: obstacles,
          },
        };
        return headers
          ? new Response(JSON.stringify(responseData), { headers })
          : responseData;
      }

      try {
        const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000);
        const wibDateStr = `${nowWib.getUTCFullYear()}-${String(
          nowWib.getUTCMonth() + 1
        ).padStart(2, "0")}-${String(nowWib.getUTCDate()).padStart(2, "0")}`;

        await withDbRetry("DashboardAction:insertAttendanceLog", () =>
          db.insert(attendanceLogs).values({
            userId: user.userId,
            date: submission.data?.date || wibDateStr,
            activityLog: activity_log,
            lessonLearned: lesson_learned,
            obstacles: obstacles,
            monevAttendanceId: String(submission.data?.id || ""),
            approvalStatus: submission.data?.approval_status || "PENDING",
          })
        );
        dashboardDbCache.delete(user.userId);
      } catch (dbErr) {
        logServerError("DashboardAction:insertAttendanceLog", dbErr);
      }

      const responseData = {
        monevSuccess: true,
        monevData: submission.data,
        report: {
          uraian_kegiatan: activity_log,
          pembelajaran: lesson_learned,
          kendala: obstacles,
        },
      };

      return headers
        ? new Response(JSON.stringify(responseData), { headers })
        : responseData;
    }

    return null;
  } catch (unexpectedErr) {
    if (unexpectedErr instanceof Response) {
      throw unexpectedErr;
    }
    logServerError("DashboardAction:unexpected", unexpectedErr);
    return {
      error:
        "Terjadi gangguan saat memproses permintaan Anda. Silakan coba lagi.",
    };
  }
}

export default function DashboardPage({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const navigation = useNavigation();
  const isGenerating =
    navigation.state === "submitting" &&
    navigation.formData?.get("intent") === "generate";
  const isSubmittingMonev =
    navigation.state === "submitting" &&
    navigation.formData?.get("intent") === "submit_monev";

  const [selectedSource, setSelectedSource] = useState<"today" | "recent">(
    loaderData.commits.length > 0 ? "today" : "recent"
  );
  const [panel, setPanel] = useState<PanelMode>(
    loaderData.needsSetup ? "settings" : "none"
  );
  const [clientGitlab, setClientGitlab] = useState<{
    status: "idle" | "loading" | "ok" | "failed";
    commits: GitLabCommit[];
    recentCommits: GitLabCommit[];
    filteredCount: number;
  }>({
    status: "idle",
    commits: [],
    recentCommits: [],
    filteredCount: 0,
  });

  useEffect(() => {
    const projectId = loaderData.userConfig?.gitlabProjectId;
    const token = loaderData.userConfig?.gitlabToken;
    if (
      loaderData.needsSetup ||
      !loaderData.gitlabError ||
      !projectId ||
      !token
    ) {
      setClientGitlab({
        status: "idle",
        commits: [],
        recentCommits: [],
        filteredCount: 0,
      });
      return;
    }

    let cancelled = false;
    setClientGitlab((prev) => ({ ...prev, status: "loading" }));

    fetchGitLabCommitsDirect({
      baseUrl:
        loaderData.userConfig?.gitlabBaseUrl ||
        loaderData.defaultConfig.gitlabBaseUrl ||
        "https://gitlab.com",
      projectId,
      token,
      authorName: loaderData.userConfig?.gitlabAuthorName,
      timeoutMs: 8000,
    }).then((res) => {
      if (cancelled) return;
      if (!res.error) {
        setClientGitlab({
          status: "ok",
          commits: res.commits,
          recentCommits: res.recentCommits,
          filteredCount: res.filteredCount,
        });
        setSelectedSource(res.commits.length > 0 ? "today" : "recent");
      } else {
        setClientGitlab({
          status: "failed",
          commits: [],
          recentCommits: [],
          filteredCount: 0,
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    loaderData.needsSetup,
    loaderData.gitlabError,
    loaderData.userConfig?.gitlabBaseUrl,
    loaderData.userConfig?.gitlabProjectId,
    loaderData.userConfig?.gitlabToken,
    loaderData.userConfig?.gitlabAuthorName,
    loaderData.defaultConfig.gitlabBaseUrl,
  ]);

  const data = actionData as any;
  const report: DailyReport | undefined =
    data?.report ||
    (loaderData.todayAttendance
      ? {
          uraian_kegiatan: loaderData.todayAttendance.activityLog,
          pembelajaran: loaderData.todayAttendance.lessonLearned,
          kendala: loaderData.todayAttendance.obstacles,
        }
      : undefined);

  const effectiveCommits =
    clientGitlab.status === "ok" ? clientGitlab.commits : loaderData.commits;
  const effectiveRecentCommits =
    clientGitlab.status === "ok"
      ? clientGitlab.recentCommits
      : loaderData.recentCommits;
  const effectiveFilteredCount =
    clientGitlab.status === "ok"
      ? clientGitlab.filteredCount
      : loaderData.filteredCount;
  const activeCommits =
    selectedSource === "today" ? effectiveCommits : effectiveRecentCommits;
  const activeCount = activeCommits.length;

  const botEnabled = loaderData.userConfig?.autoAttendanceEnabled ?? false;
  const botTime = loaderData.userConfig?.scheduledTime || "16:00";

  return (
    <div className="lh-textured-surface min-h-dvh">
      <WovenRibbonPattern variant="surface" />

      <header className="craft-glass sticky top-0 z-30 border-b border-border bg-card/85">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-3">
            <Wordmark />
            <span
              className="hidden h-4 w-px bg-border sm:inline-block"
              aria-hidden="true"
            />
            <span className="lh-num hidden text-[12px] text-muted-foreground sm:inline">
              {loaderData.dateFormatted}
            </span>
          </div>

          <nav
            aria-label="Utilitas workspace"
            className="flex flex-wrap items-center gap-2"
          >
            <Button
              type="button"
              variant={panel === "history" ? "secondary" : "outline"}
              size="sm"
              aria-expanded={panel === "history"}
              onClick={() =>
                setPanel((p) => (p === "history" ? "none" : "history"))
              }
            >
              Riwayat
            </Button>
            <Button
              type="button"
              variant={panel === "settings" ? "secondary" : "outline"}
              size="sm"
              aria-expanded={panel === "settings"}
              onClick={() =>
                setPanel((p) => (p === "settings" ? "none" : "settings"))
              }
            >
              Pengaturan
            </Button>
            <ThemeToggle />
            <Form method="post" action="/logout">
              <Button
                variant="ghost"
                size="sm"
                type="submit"
                aria-label="Keluar"
                title="Keluar dari akun"
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </Button>
            </Form>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-[13px] text-muted-foreground">
          <span>Peserta aktif: {loaderData.user.name}</span>
          <span className="lh-num">
            Auto-absen:{" "}
            {botEnabled ? `aktif pukul ${botTime} WIB` : "nonaktif"}
          </span>
        </div>

        {data?.configSuccess && (
          <Alert>
            <CheckCircle2
              className="size-4"
              style={{ color: "var(--lh-ok)" }}
              aria-hidden="true"
            />
            <AlertTitle>Pengaturan disimpan</AlertTitle>
            <AlertDescription>{data.configSuccess}</AlertDescription>
          </Alert>
        )}

        {data?.configError && (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <AlertTitle>Gagal menyimpan pengaturan</AlertTitle>
            <AlertDescription>{data.configError}</AlertDescription>
          </Alert>
        )}

        {loaderData.needsSetup && panel !== "settings" && (
          <Alert>
            <AlertTriangle
              className="size-4"
              style={{ color: "var(--lh-warn)" }}
              aria-hidden="true"
            />
            <AlertTitle>Pengaturan GitLab diperlukan</AlertTitle>
            <AlertDescription>
              Lengkapi Project ID dan Personal Access Token GitLab Anda di menu{" "}
              <button
                type="button"
                onClick={() => setPanel("settings")}
                className="font-medium underline underline-offset-4"
              >
                Pengaturan
              </button>{" "}
              agar sistem dapat menarik commit harian.
            </AlertDescription>
          </Alert>
        )}

        {loaderData.gitlabError && clientGitlab.status === "failed" && (
          <Alert>
            <AlertTriangle
              className="size-4"
              style={{ color: "var(--lh-warn)" }}
              aria-hidden="true"
            />
            <AlertTitle>Koneksi GitLab belum terjangkau</AlertTitle>
            <AlertDescription>
              Tidak dapat memuat commit dari GitLab. Jika memakai GitLab internal
              kantor, pastikan perangkat terhubung ke Wi-Fi kantor atau VPN dan
              alamat HTTPS GitLab dapat dibuka di browser ini.
            </AlertDescription>
          </Alert>
        )}

        {data?.error && (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <AlertTitle>Gagal menyusun laporan</AlertTitle>
            <AlertDescription>{data.error}</AlertDescription>
          </Alert>
        )}

        {loaderData.todayAttendance && !data?.monevSuccess && (
          <Alert>
            <CheckCircle2
              className="size-4"
              style={{ color: "var(--lh-ok)" }}
              aria-hidden="true"
            />
            <AlertTitle>
              Presensi hari ini ({loaderData.todayAttendance.date}) telah
              terkirim
            </AlertTitle>
            <AlertDescription className="lh-num">
              Status {loaderData.todayAttendance.approvalStatus} | ID{" "}
              {loaderData.todayAttendance.monevAttendanceId || "Tanpa ID"} |
              Tersimpan di database.
            </AlertDescription>
          </Alert>
        )}

        {data?.monevSuccess && (
          <Alert>
            <CheckCircle2
              className="size-4"
              style={{ color: "var(--lh-ok)" }}
              aria-hidden="true"
            />
            <AlertTitle>Presensi berhasil dikirim ke MagangHub</AlertTitle>
            <AlertDescription className="lh-num">
              Peserta {loaderData.user.name} | Status {data.monevData?.status} |
              Approval {data.monevData?.approval_status} | ID{" "}
              {data.monevData?.id}
            </AlertDescription>
          </Alert>
        )}

        {data?.monevError && (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <AlertTitle>Gagal mengirim ke Monev MagangHub</AlertTitle>
            <AlertDescription>{data.monevError}</AlertDescription>
          </Alert>
        )}

        {panel === "settings" && (
          <UserSettingsPanel
            config={loaderData.userConfig}
            defaultConfig={loaderData.defaultConfig}
            isFirstSetup={loaderData.needsSetup}
            onClose={() => setPanel("none")}
          />
        )}

        {panel === "history" && (
          <AttendanceHistoryPanel
            attendances={loaderData.recentAttendances}
            onClose={() => setPanel("none")}
          />
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          <aside className="space-y-5 lg:col-span-4">
            <CommitList
              commits={effectiveCommits}
              recentCommits={effectiveRecentCommits}
              filteredCount={effectiveFilteredCount}
              selectedSource={selectedSource}
              onSelectSource={setSelectedSource}
            />

            <Form method="post" className="space-y-3">
              <input type="hidden" name="intent" value="generate" />
              <input type="hidden" name="source" value={selectedSource} />
              <input
                type="hidden"
                name="clientCommitTitles"
                value={JSON.stringify(activeCommits.map((c) => c.title))}
              />

              <div className="space-y-1.5">
                <Label
                  htmlFor="nonCodingActivity"
                  className="text-[12px] text-muted-foreground"
                >
                  Catatan non-coding (opsional)
                </Label>
                <Input
                  id="nonCodingActivity"
                  name="nonCodingActivity"
                  placeholder="Contoh: QA testing, sprint review"
                  className="bg-card"
                />
              </div>

              <Button
                type="submit"
                disabled={isGenerating || activeCount === 0}
                className="w-full"
              >
                {isGenerating ? (
                  <>
                    <RefreshCw
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Menyusun draf...</span>
                  </>
                ) : selectedSource === "today" ? (
                  "Rangkum dari commit hari ini"
                ) : (
                  "Rangkum dari 5 commit terakhir"
                )}
              </Button>
            </Form>
          </aside>

          <Card variant="craft" className="p-5 sm:p-8 lg:col-span-8">
            <ReportForm
              key={report ? JSON.stringify(report) : "empty"}
              initialReport={report}
              hasEnvCredentials={true}
              isSubmittingMonev={isSubmittingMonev}
            />
          </Card>
        </div>
      </main>
    </div>
  );
}
