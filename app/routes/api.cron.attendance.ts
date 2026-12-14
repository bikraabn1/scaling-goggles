import type { Route } from "./+types/api.cron.attendance";
import { db } from "~/db/index.server";
import { logServerError } from "~/lib/error.server";
import { users, userConfigs, attendanceLogs, attendanceRetryQueue } from "~/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { fetchTodayGitLabCommits } from "~/lib/gitlab.server";
import {
  generateDailyReportFromCommits,
  type DailyReport,
} from "~/lib/llm.server";
import {
  checkMonevTodayStatus,
  submitToMonevMagangHub,
} from "~/lib/monev.server";
import {
  sendAttendanceSuccessEmail,
  sendWaitingCommitEmail,
  sendAttendanceErrorEmail,
  sendCronTestEmail,
} from "~/lib/email.server";

export async function action({ request }: Route.ActionArgs) {
  // Hanya menerima POST
  if (request.method !== "POST") {
    return Response.json({ error: "Method Not Allowed" }, { status: 405 });
  }

  // Verifikasi Secret Token
  const authHeader = request.headers.get("Authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Unauthorized: Invalid CRON_SECRET" }, { status: 401 });
  }

  const urlTestEmail = new URL(request.url).searchParams.get("testEmail") === "1";
  let body: { testEmail?: boolean } = {};
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    body = (await request.json().catch(() => ({}))) || {};
  }
  const shouldTestEmail = Boolean(urlTestEmail || body?.testEmail);

  // Waktu saat ini dalam WIB (UTC+7)
  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibDate = new Date(now.getTime() + wibOffsetMs);
  const currentHourWIB = wibDate.getUTCHours();
  const currentMinuteWIB = wibDate.getUTCMinutes();
  const currentTotalMinutes = currentHourWIB * 60 + currentMinuteWIB;

  const year = wibDate.getUTCFullYear();
  const month = String(wibDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(wibDate.getUTCDate()).padStart(2, "0");
  const todayDateStr = `${year}-${month}-${day}`;

  const results: Array<{
    userId: string;
    userName: string;
    status: string;
    monevAttendanceId?: string | null;
    message?: string;
    emailTest?: {
      sent: boolean;
      id?: string;
      to: string;
      error?: string;
    };
  }> = [];

  try {
    // Ambil semua user yang mengaktifkan autoAttendanceEnabled
    const activeConfigs = await db
      .select({
        user: users,
        config: userConfigs,
      })
      .from(userConfigs)
      .innerJoin(users, eq(userConfigs.userId, users.id))
      .where(eq(userConfigs.autoAttendanceEnabled, true));

    for (const item of activeConfigs) {
      const { user, config } = item;
      const targetEmail = config.notifyEmail?.trim() || user.email;
      let activeAccessToken = user.monevAccessToken || "";
      let activeRefreshToken = user.monevRefreshToken || undefined;

      const persistRefreshedTokens = async (
        newAccess?: string,
        newRefresh?: string
      ) => {
        if (!newAccess && !newRefresh) return;
        if (newAccess) activeAccessToken = newAccess;
        if (newRefresh) activeRefreshToken = newRefresh;
        try {
          await db
            .update(users)
            .set({
              ...(newAccess ? { monevAccessToken: newAccess } : {}),
              ...(newRefresh ? { monevRefreshToken: newRefresh } : {}),
              updatedAt: now,
            })
            .where(eq(users.id, user.id));
        } catch (tokenErr) {
          logServerError("CronWebhook:persistRefreshedTokens", tokenErr);
        }
      };

      const maybeSendTestEmail = async (
        statusSummary: string,
        monevId?: string | null
      ) => {
        if (!shouldTestEmail) return undefined;
        const emailRes = await sendCronTestEmail({
          to: targetEmail,
          userName: user.name,
          dateStr: todayDateStr,
          statusSummary,
          monevId,
        });
        return {
          sent: emailRes.success,
          id: emailRes.id,
          to: targetEmail,
          error: emailRes.error,
        };
      };

      const getPreviousAttendanceReport = async (): Promise<DailyReport | null> => {
        try {
          const rows = await db
            .select()
            .from(attendanceLogs)
            .where(eq(attendanceLogs.userId, user.id))
            .orderBy(desc(attendanceLogs.submittedAt))
            .limit(1);
          const last = rows[0];
          if (!last) return null;
          return {
            uraian_kegiatan: last.activityLog,
            pembelajaran: last.lessonLearned,
            kendala: last.obstacles,
          };
        } catch (prevErr) {
          logServerError("CronWebhook:previousAttendance", prevErr);
          return null;
        }
      };

      // 1. Guard: Cek apakah user sudah absen hari ini di DB lokal
      const existingAttendance = await db
        .select()
        .from(attendanceLogs)
        .where(and(eq(attendanceLogs.userId, user.id), eq(attendanceLogs.date, todayDateStr)))
        .limit(1);

      if (existingAttendance.length > 0) {
        const monevId = existingAttendance[0].monevAttendanceId;
        const emailTest = await maybeSendTestEmail(
          "Presensi hari ini sudah tercatat di database LogiaHub. Pengujian trigger Auto-Absen dan Resend Email berjalan normal.",
          monevId
        );
        results.push({
          userId: user.id,
          userName: user.name,
          status: "ALREADY_SUBMITTED",
          monevAttendanceId: monevId,
          message: "Presensi hari ini sudah pernah disubmit.",
          ...(emailTest ? { emailTest } : {}),
        });
        continue;
      }

      // 2. Cek apakah ada antrean retry
      const retryRecord = await db
        .select()
        .from(attendanceRetryQueue)
        .where(
          and(
            eq(attendanceRetryQueue.userId, user.id),
            eq(attendanceRetryQueue.date, todayDateStr),
            eq(attendanceRetryQueue.status, "WAITING_RETRY")
          )
        )
        .limit(1);

      const hasRetryWaiting = retryRecord.length > 0;

      // Parsing scheduled_time (format "HH:mm")
      const [schedH, schedM] = (config.scheduledTime || "16:00")
        .split(":")
        .map((v) => parseInt(v, 10));
      const scheduledTotalMinutes = (!isNaN(schedH) ? schedH : 16) * 60 + (!isNaN(schedM) ? schedM : 0);

      // Trigger pertama harus sudah mencapai jadwal waktu user (misal 16:15)
      const isTimeReached = currentTotalMinutes >= scheduledTotalMinutes;

      // Jika belum waktunya dan belum ada antrean retry -> skip
      if (!isTimeReached && !hasRetryWaiting) {
        if (shouldTestEmail) {
          const emailTest = await maybeSendTestEmail(
            `Jadwal auto-absen aktif pukul ${config.scheduledTime} WIB (belum masuk jam jadwal).`
          );
          results.push({
            userId: user.id,
            userName: user.name,
            status: "NOT_SCHEDULED_YET",
            message: `Jadwal auto-absen aktif pukul ${config.scheduledTime} WIB.`,
            emailTest,
          });
        }
        continue;
      }

      let isFallbackReview = false;

      // Jika ada retry queue, cek interval 1 jam (60 menit = 60 * 60 * 1000 ms) sejak lastAttemptAt
      if (hasRetryWaiting) {
        const retry = retryRecord[0];
        const elapsedSinceLastAttemptMs = now.getTime() - new Date(retry.lastAttemptAt).getTime();
        const oneHourMs = 60 * 60 * 1000;

        if (elapsedSinceLastAttemptMs < oneHourMs) {
          results.push({
            userId: user.id,
            userName: user.name,
            status: "WAITING_1H_COOLDOWN",
            message: `Menunggu retry 1 jam (${Math.round((oneHourMs - elapsedSinceLastAttemptMs) / 60000)} menit lagi).`,
          });
          continue;
        }

        if (retry.retryCount >= 1) {
          isFallbackReview = true;
        }
      }

      // 3. Guard resmi: Cek status hari ini langsung dari Monev MagangHub (/users/me/home)
      const monevStatus = await checkMonevTodayStatus({
        accessToken: activeAccessToken,
        refreshToken: activeRefreshToken,
      });
      await persistRefreshedTokens(
        monevStatus.newAccessToken,
        monevStatus.newRefreshToken
      );

      if (monevStatus.ok && monevStatus.isOffDay) {
        const msg = monevStatus.holidayName
          ? `Hari libur resmi: ${monevStatus.holidayName}`
          : "Jadwal hari libur posisi magang.";
        const emailTest = await maybeSendTestEmail(msg);
        results.push({
          userId: user.id,
          userName: user.name,
          status: "OFF_DAY",
          message: msg,
          ...(emailTest ? { emailTest } : {}),
        });
        continue;
      }

      if (monevStatus.ok && monevStatus.hasAttendance) {
        const msg = "Presensi hari ini sudah tercatat langsung di portal MagangHub.";
        const emailTest = await maybeSendTestEmail(msg);
        results.push({
          userId: user.id,
          userName: user.name,
          status: "ALREADY_SUBMITTED_MONEV",
          message: msg,
          ...(emailTest ? { emailTest } : {}),
        });
        continue;
      }

      // 4. Ambil commit GitLab dengan smart fallback untuk LAN privat / commit kosong
      const gitlabData = await fetchTodayGitLabCommits({
        baseUrl: config.gitlabBaseUrl,
        projectId: config.gitlabProjectId,
        token: config.gitlabToken,
        authorName: config.gitlabAuthorName,
      });

      let commitMessages: string[] = [];
      let previousReport: DailyReport | null = null;
      let usedFallback = false;
      let fallbackReason: "recent_commits" | "activity_continuation" | undefined;

      if (gitlabData.error) {
        logServerError("CronWebhook:GitLab", gitlabData.error);
        const prevLog = await getPreviousAttendanceReport();
        if (config.defaultNonCodingActivity?.trim() || prevLog) {
          previousReport = prevLog;
          usedFallback = true;
          fallbackReason = "activity_continuation";
        } else {
          await sendAttendanceErrorEmail({
            to: targetEmail,
            userName: user.name,
            dateStr: todayDateStr,
            errorMessage: `Gagal mengambil commit GitLab dan belum ada aktivitas default maupun riwayat laporan: ${gitlabData.error}`,
          });

          results.push({
            userId: user.id,
            userName: user.name,
            status: "GITLAB_ERROR",
            message: gitlabData.error,
          });
          continue;
        }
      } else if (gitlabData.commits.length === 0) {
        if (!isFallbackReview) {
          if (!hasRetryWaiting) {
            await db.insert(attendanceRetryQueue).values({
              userId: user.id,
              date: todayDateStr,
              firstAttemptAt: now,
              lastAttemptAt: now,
              retryCount: 1,
              status: "WAITING_RETRY",
            });
          } else {
            await db
              .update(attendanceRetryQueue)
              .set({
                lastAttemptAt: now,
                retryCount: retryRecord[0].retryCount + 1,
                updatedAt: now,
              })
              .where(
                and(
                  eq(attendanceRetryQueue.userId, user.id),
                  eq(attendanceRetryQueue.date, todayDateStr)
                )
              );
          }

          const nextRetryDate = new Date(wibDate.getTime() + 60 * 60 * 1000);
          const retryTimeStr = `${String(nextRetryDate.getUTCHours()).padStart(2, "0")}:${String(nextRetryDate.getUTCMinutes()).padStart(2, "0")} WIB`;

          await sendWaitingCommitEmail({
            to: targetEmail,
            userName: user.name,
            dateStr: todayDateStr,
            retryTimeStr,
          });

          results.push({
            userId: user.id,
            userName: user.name,
            status: "PENDING_RETRY_QUEUED",
            message: `Commit 0 terdeteksi. Pengecekan ulang dijadwalkan 1 jam lagi (${retryTimeStr}).`,
          });
          continue;
        }

        if (gitlabData.recentCommits.length > 0) {
          commitMessages = gitlabData.recentCommits.map((c) => c.title);
          usedFallback = true;
          fallbackReason = "recent_commits";
        } else {
          const prevLog = await getPreviousAttendanceReport();
          if (config.defaultNonCodingActivity?.trim() || prevLog) {
            previousReport = prevLog;
            usedFallback = true;
            fallbackReason = "activity_continuation";
          } else {
            await sendAttendanceErrorEmail({
              to: targetEmail,
              userName: user.name,
              dateStr: todayDateStr,
              errorMessage: "Tidak ada commit baru maupun recent commits di repository GitLab.",
            });
            results.push({
              userId: user.id,
              userName: user.name,
              status: "NO_ACTIVITY_SOURCE",
              message: "Tidak ada commit maupun aktivitas default untuk menyusun laporan.",
            });
            continue;
          }
        }
      } else {
        commitMessages = gitlabData.commits.map((c) => c.title);
      }

      // 5. Generate laporan via AI LLM dengan guardrail 150-200 karakter
      const aiResult = await generateDailyReportFromCommits(commitMessages, {
        additionalActivity: config.defaultNonCodingActivity,
        isFallbackReview: usedFallback,
        previousReport,
        enforceLengthRange: true,
      });

      if (aiResult.error || !aiResult.report) {
        await sendAttendanceErrorEmail({
          to: targetEmail,
          userName: user.name,
          dateStr: todayDateStr,
          errorMessage: `Gagal menghasilkan ringkasan AI: ${aiResult.error || "Laporan kosong"}`,
        });
        results.push({
          userId: user.id,
          userName: user.name,
          status: "LLM_ERROR",
          message: aiResult.error || "Laporan kosong",
        });
        continue;
      }

      // 6. Submit ke MagangHub Kemnaker
      const submission = await submitToMonevMagangHub({
        activity_log: aiResult.report.uraian_kegiatan,
        lesson_learned: aiResult.report.pembelajaran,
        obstacles: aiResult.report.kendala,
        accessToken: activeAccessToken,
        refreshToken: activeRefreshToken,
        latitude: config.officeLatitude,
        longitude: config.officeLongitude,
      });

      // Simpan token baru hasil rotasi baik saat sukses maupun gagal
      await persistRefreshedTokens(
        submission.newAccessToken,
        submission.newRefreshToken
      );

      if (!submission.success) {
        await sendAttendanceErrorEmail({
          to: targetEmail,
          userName: user.name,
          dateStr: todayDateStr,
          errorMessage: `Gagal submit ke Monev MagangHub: ${submission.error}`,
        });

        results.push({
          userId: user.id,
          userName: user.name,
          status: "MONEV_SUBMIT_FAILED",
          message: submission.error,
        });
        continue;
      }

      // 7. Simpan log presensi sukses ke database
      await db.insert(attendanceLogs).values({
        userId: user.id,
        date: todayDateStr,
        activityLog: aiResult.report.uraian_kegiatan,
        lessonLearned: aiResult.report.pembelajaran,
        obstacles: aiResult.report.kendala,
        monevAttendanceId: submission.data?.id ? String(submission.data.id) : null,
        approvalStatus: submission.data?.approval_status || "SUBMITTED",
        submittedAt: now,
      });

      // Update antrean retry jika ada
      if (hasRetryWaiting) {
        await db
          .update(attendanceRetryQueue)
          .set({ status: "RETRIED", updatedAt: now })
          .where(
            and(
              eq(attendanceRetryQueue.userId, user.id),
              eq(attendanceRetryQueue.date, todayDateStr)
            )
          );
      }

      // 8. Kirim email konfirmasi sukses
      await sendAttendanceSuccessEmail({
        to: targetEmail,
        userName: user.name,
        dateStr: todayDateStr,
        monevId: submission.data?.id ? String(submission.data.id) : undefined,
        isFallbackReview: usedFallback,
        fallbackReason,
        activityLog: aiResult.report.uraian_kegiatan,
      });

      results.push({
        userId: user.id,
        userName: user.name,
        status: "SUCCESS",
        monevAttendanceId: submission.data?.id ? String(submission.data.id) : null,
        message:
          fallbackReason === "activity_continuation"
            ? "Sukses via fallback lanjutan aktivitas."
            : fallbackReason === "recent_commits"
            ? "Sukses via fallback 5 commit."
            : "Sukses normal.",
      });
    }

    return Response.json({
      success: true,
      timestamp: now.toISOString(),
      currentHourWIB,
      todayDateStr,
      processed: results.length,
      results,
    });
  } catch (globalErr) {
    logServerError("CronWebhook", globalErr);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
