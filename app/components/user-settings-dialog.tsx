import { useState } from "react";
import { Form } from "react-router";
import { MapPin, Save, Check, RefreshCw } from "~/components/icons";
import { Card } from "~/components/ui/card";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import type { UserConfig } from "~/db/schema";

interface UserSettingsPanelProps {
  config: UserConfig | null;
  defaultConfig: {
    gitlabBaseUrl?: string;
    gitlabProjectId?: string;
    gitlabAuthorName?: string;
    officeLatitude?: string;
    officeLongitude?: string;
  };
  isFirstSetup?: boolean;
  onClose: () => void;
}

export function UserSettingsPanel({
  config,
  defaultConfig,
  isFirstSetup = false,
  onClose,
}: UserSettingsPanelProps) {
  const [lat, setLat] = useState(
    config?.officeLatitude?.toString() ||
      defaultConfig.officeLatitude ||
      "-7.565374884700425"
  );
  const [lng, setLng] = useState(
    config?.officeLongitude?.toString() ||
      defaultConfig.officeLongitude ||
      "110.81394969592333"
  );
  const [autoEnabled, setAutoEnabled] = useState(
    config?.autoAttendanceEnabled ?? false
  );
  const [gettingLocation, setGettingLocation] = useState(false);
  const [locationSuccess, setLocationSuccess] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("Browser tidak mendukung fitur geolokasi.");
      return;
    }
    setGettingLocation(true);
    setLocationSuccess(false);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(14));
        setLng(pos.coords.longitude.toFixed(14));
        setGettingLocation(false);
        setLocationSuccess(true);
        setTimeout(() => setLocationSuccess(false), 3000);
      },
      (err) => {
        console.warn("[Geolocation]", err);
        setLocationError("Izin lokasi ditolak atau sinyal GPS belum tersedia.");
        setGettingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <Card
      variant="craft"
      role="region"
      aria-label="Pengaturan Pengguna"
      className="p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-[18px] font-medium tracking-[-0.02em] text-foreground">
            Pengaturan jadwal dan repository
          </h2>
          <p className="text-[13px] text-muted-foreground">
            Kustomisasi koneksi GitLab, koordinat kantor, dan jadwal otomatis
            MagangHub Anda.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Tutup
        </Button>
      </div>

      {isFirstSetup && (
        <div className="border-y border-border py-3 text-[13px] text-foreground">
          Lengkapi <span className="font-medium">Project ID</span> dan{" "}
          <span className="font-medium">Personal Access Token GitLab</span>{" "}
          terlebih dahulu agar sistem dapat menarik commit harian.
        </div>
      )}

      <Form method="post" onSubmit={onClose} className="space-y-6">
        <input type="hidden" name="intent" value="save_config" />

        {/* Section 1: GitLab */}
        <div className="space-y-3">
          <h3 className="text-[14px] font-medium text-foreground">
            Konfigurasi GitLab
          </h3>
          <div className="grid grid-cols-1 gap-4 border-y border-border py-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label
                htmlFor="settings-gitlab-url"
                className="text-[12px] text-muted-foreground"
              >
                GitLab Base URL
              </Label>
              <Input
                id="settings-gitlab-url"
                name="gitlabBaseUrl"
                defaultValue={
                  config?.gitlabBaseUrl || defaultConfig.gitlabBaseUrl || ""
                }
                placeholder="https://gitlab.com"
                className="bg-muted/40"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="settings-project-id"
                className="text-[12px] text-muted-foreground"
              >
                Project ID
              </Label>
              <Input
                id="settings-project-id"
                name="gitlabProjectId"
                defaultValue={
                  config?.gitlabProjectId || defaultConfig.gitlabProjectId || ""
                }
                placeholder="12345"
                className="lh-num bg-muted/40"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="settings-author"
                className="text-[12px] text-muted-foreground"
              >
                Author Filter
              </Label>
              <Input
                id="settings-author"
                name="gitlabAuthorName"
                defaultValue={
                  config?.gitlabAuthorName ||
                  defaultConfig.gitlabAuthorName ||
                  ""
                }
                placeholder="username_gitlab"
                className="bg-muted/40"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="settings-pat"
                  className="text-[12px] text-muted-foreground"
                >
                  Personal Access Token (GitLab PAT)
                </Label>
                {config?.gitlabToken && (
                  <span
                    className="text-[12px] font-medium"
                    style={{ color: "var(--lh-ok)" }}
                  >
                    Tersimpan di database
                  </span>
                )}
              </div>
              <Input
                id="settings-pat"
                name="gitlabToken"
                type="text"
                defaultValue={config?.gitlabToken || ""}
                placeholder="glpat-xxxxxxxxxxxxxxxxxxxx"
                className="bg-muted/40"
              />
            </div>
          </div>
        </div>

        {/* Section 2: GPS Location */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[14px] font-medium text-foreground">
              Koordinat kantor presensi
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleGetCurrentLocation}
              disabled={gettingLocation}
            >
              {gettingLocation ? (
                <>
                  <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
                  <span>Mencari GPS...</span>
                </>
              ) : locationSuccess ? (
                <>
                  <Check
                    className="size-3.5"
                    style={{ color: "var(--lh-ok)" }}
                    aria-hidden="true"
                  />
                  <span>GPS terisi</span>
                </>
              ) : (
                <>
                  <MapPin className="size-3.5" aria-hidden="true" />
                  <span>Gunakan GPS sekarang</span>
                </>
              )}
            </Button>
          </div>

          {locationError && (
            <p className="text-[12px]" style={{ color: "var(--lh-danger)" }}>
              {locationError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 border-y border-border py-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label
                htmlFor="settings-lat"
                className="text-[12px] text-muted-foreground"
              >
                Latitude
              </Label>
              <Input
                id="settings-lat"
                name="officeLatitude"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="lh-num bg-muted/40"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="settings-lng"
                className="text-[12px] text-muted-foreground"
              >
                Longitude
              </Label>
              <Input
                id="settings-lng"
                name="officeLongitude"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="lh-num bg-muted/40"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Auto-Attendance */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[14px] font-medium text-foreground">
              Automasi presensi
            </h3>

            <label
              htmlFor="settings-auto-bot"
              className="flex min-h-11 items-center gap-3 select-none"
            >
              <span className="text-[13px] text-foreground">
                Aktifkan auto-absen harian
              </span>
              <span className="relative inline-flex items-center">
                <input
                  id="settings-auto-bot"
                  type="checkbox"
                  role="switch"
                  aria-checked={autoEnabled}
                  name="autoAttendanceEnabled"
                  value="true"
                  checked={autoEnabled}
                  onChange={(e) => setAutoEnabled(e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-7 w-12 rounded-full border border-border bg-secondary transition-colors peer-checked:border-[var(--lh-hero-bg)] peer-checked:bg-[var(--lh-hero-bg)] peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card" />
                <span className="pointer-events-none absolute left-1 size-5 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </div>

          {autoEnabled && (
            <div className="grid grid-cols-1 gap-4 border-y border-border py-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="settings-time"
                  className="text-[12px] text-muted-foreground"
                >
                  Jadwal Presensi (WIB)
                </Label>
                <Input
                  id="settings-time"
                  name="scheduledTime"
                  type="time"
                  defaultValue={config?.scheduledTime || "16:00"}
                  className="lh-num bg-muted/40"
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="settings-email"
                  className="text-[12px] text-muted-foreground"
                >
                  Email notifikasi
                </Label>
                <Input
                  id="settings-email"
                  name="notifyEmail"
                  type="email"
                  defaultValue={config?.notifyEmail || ""}
                  placeholder="email@anda.com"
                  className="bg-muted/40"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label
                  htmlFor="settings-standby"
                  className="text-[12px] text-muted-foreground"
                >
                  Aktivitas non-coding cadangan (saat 0 commit)
                </Label>
                <Input
                  id="settings-standby"
                  name="defaultNonCodingActivity"
                  defaultValue={config?.defaultNonCodingActivity || ""}
                  placeholder="Contoh: QA testing, verifikasi integrasi sistem, dan sprint review"
                  className="bg-muted/40"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" size="sm">
            <Save className="size-4" aria-hidden="true" />
            <span>Simpan pengaturan</span>
          </Button>
        </div>
      </Form>
    </Card>
  );
}
