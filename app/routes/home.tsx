import { useState } from "react";
import { Link } from "react-router";
import { Check } from "~/components/icons";
import { requireGuestSession } from "~/lib/auth.server";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Wordmark } from "~/components/wordmark";
import { WovenRibbonPattern } from "~/components/woven-ribbon-pattern";
import { RangeBar } from "~/components/range-bar";
import { ThemeToggle } from "~/components/theme-toggle";
import type { Route } from "./+types/home";

export const meta: Route.MetaFunction = () => [
  { title: "LogiaHub - Log harian MagangHub" },
];

export async function loader({ request }: Route.LoaderArgs) {
  await requireGuestSession(request);
  return null;
}

const SAMPLE_COMMITS = [
  {
    sha: "a8f3c12",
    time: "10:24",
    message: "feat(monev): sinkronisasi token sesi siapkerja otomatis",
  },
  {
    sha: "c41d90e",
    time: "13:48",
    message: "fix(report): validasi rentang 150 sampai 200 karakter",
  },
];

export default function HomePage() {
  const [heroMode, setHeroMode] = useState<"manual" | "auto">("manual");
  const [autoTime, setAutoTime] = useState("16:30 WIB");
  const [manualSent, setManualSent] = useState(false);

  return (
    <div className="min-h-dvh">
      {/* Section 1: Opening Hero (100dvh navy) */}
      <section
        data-testid="landing-first-section"
        className="lh-textured-navy relative overflow-hidden bg-[var(--lh-hero-bg)] text-white min-h-screen min-h-dvh flex flex-col justify-between"
      >
        <WovenRibbonPattern variant="navy" />
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between px-4 pt-4 pb-8 sm:px-6 sm:pt-5 sm:pb-10">
          <header className="craft-glass sticky top-3 z-30 flex items-center justify-between gap-3 rounded-full border border-white/20 bg-[var(--lh-hero-bg)]/90 px-4 py-1.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <Wordmark light />
              <span
                className="hidden h-4 w-px bg-white/20 sm:inline-block"
                aria-hidden="true"
              />
              <span className="hidden text-[13px] text-[#d4def2] sm:inline">
                Log harian MagangHub
              </span>
            </div>

            <nav
              aria-label="Navigasi utama"
              className="flex shrink-0 items-center gap-1 sm:gap-2"
            >
              <a
                href="#cara-kerja"
                className="hidden min-h-11 items-center rounded-full px-3 text-[14px] text-white/90 hover:bg-white/10 transition-colors md:inline-flex"
              >
                Cara pakai
              </a>
              <a
                href="#keamanan"
                className="hidden min-h-11 items-center rounded-full px-3 text-[14px] text-white/90 hover:bg-white/10 transition-colors md:inline-flex"
              >
                Keamanan
              </a>
              <ThemeToggle light />
              <Link
                to="/login"
                prefetch="render"
                className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-[14px] font-medium text-[var(--lh-deep)] hover:bg-white/90 transition-colors"
              >
                Masuk
              </Link>
            </nav>
          </header>

          <div className="my-auto grid grid-cols-1 items-center gap-10 py-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-6">
              <h1 className="text-[clamp(32px,4.4vw,52px)] font-medium tracking-[-0.03em] leading-[1.08] text-white">
                Susun laporan harian dan kirim presensi MagangHub langsung dari commit
                GitLab
              </h1>
              <p className="max-w-[46ch] text-[17px] leading-[1.6] text-[#d4def2]">
                Tarik commit GitLab hari ini, susun menjadi 3 poin laporan 150 sampai
                200 huruf, lalu kirim ke portal Kemnaker. Kamu bisa kirim sekali klik,
                atau atur jam agar terkirim otomatis setiap hari kerja.
              </p>
              <div className="flex flex-wrap items-center gap-5 pt-1">
                <Link
                  to="/login"
                  prefetch="render"
                  className="inline-flex min-h-12 items-center rounded-full bg-[var(--lh-accent)] px-6 text-[15px] font-medium text-[var(--lh-deep)] hover:bg-[var(--lh-accent-hover)] active:scale-[0.98] transition-[background-color,transform]"
                >
                  Masuk dengan SIAPkerja
                </Link>
                <a
                  href="#cara-kerja"
                  className="inline-flex min-h-11 items-center text-[14px] text-white underline underline-offset-4 hover:text-[#d4def2] transition-colors"
                >
                  Lihat dua mode
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <Card variant="craft" className="p-5 sm:p-6 space-y-5">
                <div
                  role="tablist"
                  aria-label="Mode penggunaan"
                  className="craft-squircle grid grid-cols-2 gap-1 rounded-[12px] bg-secondary p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroMode === "manual"}
                    onClick={() => setHeroMode("manual")}
                    className={`craft-squircle min-h-11 rounded-[9px] px-3 text-[13px] font-medium transition-colors ${
                      heroMode === "manual"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Sekali klik
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroMode === "auto"}
                    onClick={() => setHeroMode("auto")}
                    className={`craft-squircle min-h-11 rounded-[9px] px-3 text-[13px] font-medium transition-colors ${
                      heroMode === "auto"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Jadwal otomatis
                  </button>
                </div>

                {heroMode === "manual" ? (
                  <div className="space-y-4">
                    <div className="divide-y divide-border border-y border-border">
                      {SAMPLE_COMMITS.map((c) => (
                        <div
                          key={c.sha}
                          className="flex items-start justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[14px] text-foreground">
                              {c.message}
                            </p>
                            <p className="text-[12px] tracking-[0.01em] text-muted-foreground">
                              {c.sha}
                            </p>
                          </div>
                          <span className="lh-num shrink-0 text-[12px] text-muted-foreground">
                            {c.time}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2.5">
                      <RangeBar label="Uraian kegiatan" count={178} />
                      <p className="text-[13px] leading-relaxed text-muted-foreground">
                        Melakukan sinkronisasi token sesi SIAPkerja pada modul presensi
                        MagangHub, memperbaiki validasi panjang laporan, serta menambah
                        pengujian antrean retry.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <Button
                        type="button"
                        onClick={() => setManualSent((v) => !v)}
                        className="w-full sm:w-auto rounded-full px-5"
                      >
                        {manualSent ? (
                          <>
                            <Check className="size-4" aria-hidden="true" />
                            Terabsen pukul 16:04 WIB
                          </>
                        ) : (
                          "Simulasi kirim presensi"
                        )}
                      </Button>
                      <span className="text-[12px] text-muted-foreground">
                        {manualSent
                          ? "Tercatat pada riwayat harian"
                          : "Siap dikirim ke Kemnaker"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <p className="text-[13px] text-muted-foreground">
                        Pilih jam pengiriman harian dalam zona waktu WIB
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {["16:00 WIB", "16:30 WIB", "17:00 WIB"].map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setAutoTime(slot)}
                            className={`craft-squircle lh-num min-h-11 rounded-[10px] border text-[13px] transition-colors ${
                              autoTime === slot
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-muted text-foreground hover:bg-secondary"
                            }`}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    </div>

                    <dl className="divide-y divide-border border-y border-border text-[13px]">
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="text-muted-foreground">Repository</dt>
                        <dd className="truncate text-foreground">
                          tim-produk/core-web
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="text-muted-foreground">Koordinat GPS</dt>
                        <dd className="lh-num text-foreground">
                          -7.5654, 110.8139
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="text-muted-foreground">Saat 0 commit</dt>
                        <dd className="text-foreground">
                          Tunda 1 jam lalu pakai 5 commit terakhir
                        </dd>
                      </div>
                    </dl>

                    <p className="text-[13px] leading-relaxed text-foreground">
                      Presensi dijalankan otomatis setiap hari kerja pukul{" "}
                      <span className="lh-num font-medium">{autoTime}</span> tanpa
                      perlu membuka aplikasi.
                    </p>
                  </div>
                )}
              </Card>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/15 pt-5 text-[13px] text-[#d4def2]">
            <span>Sinkronisasi GitLab API v4</span>
            <span
              className="hidden h-3.5 w-px bg-white/25 sm:inline-block"
              aria-hidden="true"
            />
            <span className="lh-num">Rentang valid 150 sampai 200 huruf</span>
            <span
              className="hidden h-3.5 w-px bg-white/25 sm:inline-block"
              aria-hidden="true"
            />
            <span>OAuth2 resmi SIAPkerja Kemnaker</span>
          </div>
        </div>
      </section>

      {/* Section 2: How It Works (100dvh light/dark surface) */}
      <section
        id="cara-kerja"
        data-testid="landing-middle-section"
        className="lh-textured-surface min-h-screen min-h-dvh flex flex-col justify-between scroll-mt-0"
      >
        <WovenRibbonPattern variant="surface" />
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between px-4 py-14 sm:px-6 sm:py-16">
          <div className="my-auto space-y-10 py-8">
            <h2 className="max-w-2xl text-[clamp(26px,3.2vw,38px)] font-normal tracking-[-0.022em] leading-[1.15] text-foreground">
              Dua cara kerja yang bisa kamu sesuaikan dengan rutinitas harian
            </h2>

            <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
              <div className="divide-y divide-border border-y border-border lg:col-span-6">
                <div className="space-y-2 py-6">
                  <h3 className="text-[20px] font-medium tracking-[-0.015em] text-foreground">
                    Sekali klik ketika kamu ingin meninjau draf terlebih dahulu
                  </h3>
                  <p className="text-[15px] leading-[1.65] text-muted-foreground">
                    Satu tombol mengambil seluruh commit GitLab hari ini, merangkum tiga
                    bagian laporan wajib Kemnaker dalam rentang 150 sampai 200 huruf,
                    lalu mengirim presensi beserta koordinat kantor ke MagangHub.
                  </p>
                </div>
                <div className="space-y-2 py-6">
                  <h3 className="text-[20px] font-medium tracking-[-0.015em] text-foreground">
                    Jadwal otomatis agar presensi terkirim di jam pulang kerja
                  </h3>
                  <p className="text-[15px] leading-[1.65] text-muted-foreground">
                    Simpan Project ID GitLab, titik koordinat kantor, dan jam kirim satu
                    kali di menu pengaturan. Ketika jam tiba, sistem menyusun laporan dan
                    mengirim status keberhasilan langsung ke email terdaftar.
                  </p>
                </div>
              </div>

              <Card variant="craft" className="p-6 sm:p-7 space-y-5 lg:col-span-6">
                <div className="space-y-3.5">
                  <RangeBar label="Uraian kegiatan" count={178} />
                  <RangeBar label="Pembelajaran yang diperoleh" count={169} />
                  <RangeBar label="Kendala yang dihadapi" count={164} />
                </div>
                <div className="divide-y divide-border border-t border-border pt-2 text-[13px]">
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <span className="lh-num text-muted-foreground">16:30</span>
                    <span className="text-foreground">Ambil commit dan susun laporan</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <span className="lh-num text-muted-foreground">16:30</span>
                    <span className="text-foreground">Kirim presensi ke MagangHub</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <span className="lh-num text-muted-foreground">16:31</span>
                    <span className="text-foreground">Kirim ringkasan status ke email</span>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5 text-[13px] text-muted-foreground">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span>Tiga bagian wajib: Uraian kegiatan</span>
              <span className="hidden h-3.5 w-px bg-border sm:inline-block" aria-hidden="true" />
              <span>Pembelajaran harian</span>
              <span className="hidden h-3.5 w-px bg-border sm:inline-block" aria-hidden="true" />
              <span>Kendala pengerjaan</span>
            </div>
            <a
              href="#keamanan"
              className="inline-flex min-h-11 items-center text-foreground underline underline-offset-4 hover:text-muted-foreground transition-colors"
            >
              Lihat spesifikasi keamanan
            </a>
          </div>
        </div>
      </section>

      {/* Section 3: Security & Closing CTA (100dvh navy) */}
      <section
        id="keamanan"
        data-testid="landing-last-section"
        className="lh-textured-navy relative overflow-hidden bg-[var(--lh-hero-bg)] text-white min-h-screen min-h-dvh flex flex-col justify-between scroll-mt-0"
      >
        <WovenRibbonPattern variant="navy" />
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between px-4 pt-16 pb-10 sm:px-6 sm:pt-20 sm:pb-12">
          <div className="my-auto space-y-12 py-8">
            <div className="space-y-8">
              <h2 className="max-w-2xl text-[clamp(26px,3.2vw,38px)] font-normal tracking-[-0.022em] leading-[1.15] text-white">
                Cara LogiaHub menjaga akun dan jadwal presensimu
              </h2>

              <dl className="divide-y divide-white/15 border-y border-white/15">
                <div className="grid grid-cols-1 gap-2 py-6 sm:grid-cols-12 sm:gap-6">
                  <dt className="text-[15px] font-medium text-white sm:col-span-4">
                    OAuth2 resmi Kemnaker
                  </dt>
                  <dd className="text-[14px] leading-relaxed text-[#d4def2] sm:col-span-8">
                    Login diverifikasi langsung ke server account.kemnaker.go.id tanpa
                    menyimpan password pengguna di server maupun database.
                  </dd>
                </div>
                <div className="grid grid-cols-1 gap-2 py-6 sm:grid-cols-12 sm:gap-6">
                  <dt className="text-[15px] font-medium text-white sm:col-span-4">
                    Rotasi sesi selama 30 hari
                  </dt>
                  <dd className="text-[14px] leading-relaxed text-[#d4def2] sm:col-span-8">
                    Refresh token diperbarui otomatis ketika access token habis agar jadwal
                    presensi harian tetap berjalan tanpa login ulang setiap hari.
                  </dd>
                </div>
                <div className="grid grid-cols-1 gap-2 py-6 sm:grid-cols-12 sm:gap-6">
                  <dt className="text-[15px] font-medium text-white sm:col-span-4">
                    Antrean tunda dan notifikasi email
                  </dt>
                  <dd className="text-[14px] leading-relaxed text-[#d4def2] sm:col-span-8">
                    Apabila belum ada commit pada jam jadwal, sistem menunda satu jam lalu
                    mengirim email pemberitahuan sebelum beralih ke ringkasan 5 commit
                    terakhir.
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-col items-start justify-between gap-6 pt-2 md:flex-row md:items-end">
              <p className="max-w-xl text-[clamp(22px,2.6vw,30px)] font-medium tracking-[-0.02em] leading-[1.2] text-white">
                Mulai rapikan laporan harian MagangHub minggu ini
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to="/login"
                  prefetch="render"
                  className="inline-flex min-h-12 items-center rounded-full bg-[var(--lh-accent)] px-6 text-[15px] font-medium text-[var(--lh-deep)] hover:bg-[var(--lh-accent-hover)] active:scale-[0.98] transition-[background-color,transform]"
                >
                  Masuk dengan SIAPkerja
                </Link>
                <a
                  href="#cara-kerja"
                  className="inline-flex min-h-12 items-center rounded-full border border-white/30 px-5 text-[14px] font-medium text-white hover:bg-white/10 transition-colors"
                >
                  Pelajari cara kerja
                </a>
              </div>
            </div>
          </div>

          <footer className="flex flex-col items-start justify-between gap-3 border-t border-white/15 pt-6 text-[13px] text-[#d4def2] sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <Wordmark light />
              <span>Log harian MagangHub</span>
            </div>
            <div className="flex items-center gap-5">
              <a
                href="#cara-kerja"
                className="inline-flex min-h-11 items-center hover:text-white transition-colors"
              >
                Cara pakai
              </a>
              <a
                href="#keamanan"
                className="inline-flex min-h-11 items-center hover:text-white transition-colors"
              >
                Keamanan
              </a>
              <Link
                to="/login"
                prefetch="render"
                className="inline-flex min-h-11 items-center hover:text-white transition-colors"
              >
                Masuk
              </Link>
            </div>
          </footer>
        </div>
      </section>
    </div>
  );
}
