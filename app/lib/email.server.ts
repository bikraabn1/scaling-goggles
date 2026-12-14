import { Resend } from "resend";

function getResendConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "LogiaHub <onboarding@resend.dev>";
  return {
    resend: apiKey ? new Resend(apiKey) : null,
    fromEmail,
  };
}

const emailHeaderHtml = `
  <div style="margin-bottom: 20px; padding-bottom: 14px; border-bottom: 1px solid #e2e8f0;">
    <table cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="vertical-align: middle; padding-right: 10px;">
          <div style="width: 32px; height: 32px; background-color: #092053; border: 1px solid #051333; border-radius: 8px; text-align: center; line-height: 32px; font-weight: 700; color: #ffffff; font-size: 15px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
            L<span style="color: #f5b731;">.</span>
          </div>
        </td>
        <td style="vertical-align: middle;">
          <span style="font-size: 17px; font-weight: 600; color: #092053; letter-spacing: -0.4px; display: inline-block;">LogiaHub<span style="color: #f5b731;">.</span></span>
        </td>
      </tr>
    </table>
  </div>
`;

export interface SendEmailResult {
  success: boolean;
  id?: string;
  error?: string;
}

/**
 * Kirim email notifikasi sukses presensi harian
 */
export async function sendAttendanceSuccessEmail(params: {
  to: string;
  userName: string;
  dateStr: string;
  monevId?: string;
  isFallbackReview?: boolean;
  fallbackReason?: "recent_commits" | "activity_continuation";
  activityLog: string;
}): Promise<SendEmailResult> {
  const { resend, fromEmail } = getResendConfig();
  if (!resend) {
    console.warn("[EmailService] RESEND_API_KEY tidak disetel. Email sukses di-skip.");
    return { success: false, error: "RESEND_API_KEY tidak disetel." };
  }

  const isContinuation = params.fallbackReason === "activity_continuation";
  const subject = params.isFallbackReview
    ? isContinuation
      ? `[LogiaHub] Presensi Berhasil (Mode Lanjutan Aktivitas) - ${params.dateStr}`
      : `[LogiaHub] Presensi Berhasil (Mode Review Commit) - ${params.dateStr}`
    : `[LogiaHub] Presensi MagangHub Berhasil - ${params.dateStr}`;

  const fallbackBanner = params.isFallbackReview
    ? `<div style="background-color: #fef3c7; border: 1px solid #fde68a; padding: 12px; border-radius: 8px; margin: 16px 0; font-size: 13px; color: #92400e;">
         <b>Info Mode Fallback:</b> ${
           isContinuation
             ? "Repository GitLab internal tidak dapat dijangkau dari server atau belum ada commit baru, sehingga sistem menyusun laporan dari aktivitas default dan riwayat laporan terakhir Anda."
             : "Karena tidak ada commit baru hari ini setelah penundaan, sistem merangkum aktivitas review & QA testing berdasarkan 5 commit terakhir Anda."
         }
       </div>`
    : "";

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
      ${emailHeaderHtml}
      <h2 style="color: #092053; margin-top: 0; font-weight: 600;">Presensi Harian Berhasil Disubmit</h2>
      <p style="color: #0d1b38;">Halo <b>${params.userName}</b>,</p>
      <p style="color: #4f5e7a;">Laporan presensi MagangHub Anda untuk tanggal <b>${params.dateStr}</b> telah berhasil dikirim ke Kemnaker.</p>

      ${fallbackBanner}

      <div style="background-color: #f7f9fc; border: 1px solid #e2e8f0; padding: 16px; border-radius: 8px; margin: 16px 0;">
        <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 600; color: #092053;">Ringkasan Uraian Kegiatan:</p>
        <p style="margin: 0; font-size: 13px; color: #0d1b38; line-height: 1.5;">${params.activityLog}</p>
        ${params.monevId ? `<p style="margin: 12px 0 0 0; font-size: 12px; color: #4f5e7a;">ID Presensi Kemnaker: #${params.monevId}</p>` : ""}
      </div>

      <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e8eef8; padding-top: 12px;">
        Email ini dikirim otomatis oleh LogiaHub.
      </p>
    </div>
  `;

  try {
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: params.to,
      subject,
      html,
    });

    if (error) {
      console.error("[EmailService] Gagal kirim email sukses:", error);
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (err: any) {
    console.error("[EmailService] Exception kirim email sukses:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Kirim email notifikasi bahwa commit hari ini 0, sistem menunda 1 jam
 */
export async function sendWaitingCommitEmail(params: {
  to: string;
  userName: string;
  dateStr: string;
  retryTimeStr: string;
}): Promise<SendEmailResult> {
  const { resend, fromEmail } = getResendConfig();
  if (!resend) {
    console.warn("[EmailService] RESEND_API_KEY tidak disetel. Email waiting di-skip.");
    return { success: false, error: "RESEND_API_KEY tidak disetel." };
  }

  const subject = `[LogiaHub] Perhatian: Belum Ada Commit Hari Ini (${params.dateStr})`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
      ${emailHeaderHtml}
      <h2 style="color: #8a4b00; margin-top: 0; font-weight: 600;">Belum Ada Commit Terdeteksi</h2>
      <p style="color: #0d1b38;">Halo <b>${params.userName}</b>,</p>
      <p style="color: #4f5e7a;">Sistem otomatis LogiaHub mencoba menjalankan presensi MagangHub untuk tanggal <b>${params.dateStr}</b>, namun <b>belum ada git commit</b> yang terdeteksi di repository Anda hari ini.</p>

      <div style="background-color: #fffbeb; border: 1px solid #fde68a; padding: 14px; border-radius: 8px; margin: 16px 0; font-size: 13px; color: #92400e; line-height: 1.5;">
        <b>Tindakan Sistem:</b><br />
        Sistem akan <b>menunda presensi selama 1 jam</b> (sekitar pukul <b>${params.retryTimeStr}</b>) untuk memberi Anda waktu melakukan commit kode.<br /><br />
        <i>Jika sampai jadwal retry tetap belum ada commit baru, sistem akan otomatis merangkum presensi dengan mode "Review & Testing 5 Commit Terakhir" agar presensi Anda tidak terlewat.</i>
      </div>

      <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e8eef8; padding-top: 12px;">
        Email ini dikirim otomatis oleh LogiaHub.
      </p>
    </div>
  `;

  try {
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: params.to,
      subject,
      html,
    });

    if (error) {
      console.error("[EmailService] Gagal kirim email waiting:", error);
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (err: any) {
    console.error("[EmailService] Exception kirim email waiting:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Kirim email darurat jika terjadi error/kegagalan presensi
 */
export async function sendAttendanceErrorEmail(params: {
  to: string;
  userName: string;
  dateStr: string;
  errorMessage: string;
}): Promise<SendEmailResult> {
  const { resend, fromEmail } = getResendConfig();
  if (!resend) {
    console.warn("[EmailService] RESEND_API_KEY tidak disetel. Email error di-skip.");
    return { success: false, error: "RESEND_API_KEY tidak disetel." };
  }

  const subject = `[LogiaHub PENTING] Gagal Melakukan Presensi Otomatis - ${params.dateStr}`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #fee2e2; border-radius: 12px; background-color: #ffffff;">
      ${emailHeaderHtml}
      <h2 style="color: #c93b3b; margin-top: 0; font-weight: 600;">Presensi Otomatis Gagal Disubmit</h2>
      <p style="color: #0d1b38;">Halo <b>${params.userName}</b>,</p>
      <p style="color: #4f5e7a;">Terjadi kendala saat sistem mencoba mengirimkan presensi harian MagangHub Anda untuk tanggal <b>${params.dateStr}</b>.</p>

      <div style="background-color: #fef2f2; border: 1px solid #fecaca; padding: 14px; border-radius: 8px; margin: 16px 0; font-size: 13px; color: #991b1b;">
        <b>Detail Error:</b><br />
        ${params.errorMessage}
      </div>

      <p style="font-size: 13px; color: #334155;">
        <b>Langkah yang disarankan:</b> Silakan buka aplikasi LogiaHub secara manual sekarang, periksa status login atau submit laporan secara manual sebelum batas jam presensi ditutup.
      </p>

      <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e8eef8; padding-top: 12px;">
        Email ini dikirim otomatis oleh LogiaHub.
      </p>
    </div>
  `;

  try {
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: params.to,
      subject,
      html,
    });

    if (error) {
      console.error("[EmailService] Gagal kirim email error:", error);
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (err: any) {
    console.error("[EmailService] Exception kirim email error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Kirim email diagnostik untuk verifikasi koneksi Resend dan trigger auto-absen
 */
export async function sendCronTestEmail(params: {
  to: string;
  userName: string;
  dateStr: string;
  statusSummary: string;
  monevId?: string | null;
}): Promise<SendEmailResult> {
  const { resend, fromEmail } = getResendConfig();
  if (!resend) {
    console.warn("[EmailService] RESEND_API_KEY tidak disetel. Email test di-skip.");
    return { success: false, error: "RESEND_API_KEY tidak disetel." };
  }

  const subject = `[LogiaHub] Tes Koneksi Auto-Absen & Email - ${params.dateStr}`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
      ${emailHeaderHtml}
      <h2 style="color: #092053; margin-top: 0; font-weight: 600;">Tes Koneksi Auto-Absen Berhasil</h2>
      <p style="color: #0d1b38;">Halo <b>${params.userName}</b>,</p>
      <p style="color: #4f5e7a;">Email ini mengonfirmasi bahwa layanan pengiriman email Resend dan endpoint cron otomatis LogiaHub pada tanggal <b>${params.dateStr}</b> aktif dan berfungsi dengan baik.</p>

      <div style="background-color: #f7f9fc; border: 1px solid #e2e8f0; padding: 16px; border-radius: 8px; margin: 16px 0;">
        <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 600; color: #092053;">Status Saat Ini:</p>
        <p style="margin: 0; font-size: 13px; color: #0d1b38; line-height: 1.5;">${params.statusSummary}</p>
        ${params.monevId ? `<p style="margin: 10px 0 0 0; font-size: 12px; color: #4f5e7a;">ID Presensi Kemnaker: #${params.monevId}</p>` : ""}
        <p style="margin: 10px 0 0 0; font-size: 12px; color: #4f5e7a;">Waktu pengujian (UTC): ${new Date().toISOString()}</p>
      </div>

      <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e8eef8; padding-top: 12px;">
        Email ini dikirim otomatis oleh LogiaHub.
      </p>
    </div>
  `;

  try {
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: params.to,
      subject,
      html,
    });

    if (error) {
      console.error("[EmailService] Gagal kirim email test:", error);
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (err: any) {
    console.error("[EmailService] Exception kirim email test:", err);
    return { success: false, error: err.message };
  }
}
