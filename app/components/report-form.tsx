import { useState } from "react";
import { Form } from "react-router";
import { Check, Copy, Send, Key, RefreshCw } from "~/components/icons";
import { Textarea } from "~/components/ui/textarea";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Button } from "~/components/ui/button";
import { RangeBar } from "~/components/range-bar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import type { DailyReport } from "~/lib/llm.server";

interface ReportFormProps {
  initialReport?: DailyReport;
  hasEnvCredentials?: boolean;
  isSubmittingMonev?: boolean;
}

export function ReportForm({
  initialReport,
  hasEnvCredentials = false,
  isSubmittingMonev = false,
}: ReportFormProps) {
  const [kegiatan, setKegiatan] = useState(initialReport?.uraian_kegiatan || "");
  const [pembelajaran, setPembelajaran] = useState(
    initialReport?.pembelajaran || ""
  );
  const [kendala, setKendala] = useState(initialReport?.kendala || "");
  const [customToken, setCustomToken] = useState("");
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch (err) {
      console.error("Gagal menyalin ke clipboard", err);
    }
  };

  const copyAll = async () => {
    const formatted = `1. Uraian Kegiatan:\n${kegiatan}\n\n2. Pembelajaran yang Diperoleh:\n${pembelajaran}\n\n3. Kendala:\n${kendala}`;
    await copyToClipboard(formatted, "all");
  };

  const canSubmit =
    kegiatan.trim().length > 0 &&
    pembelajaran.trim().length > 0 &&
    kendala.trim().length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <h2 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">
            Draf laporan harian
          </h2>
          <p className="text-[13px] text-muted-foreground">
            Target Kemnaker 150 sampai 200 huruf per bagian.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={copyAll}
            disabled={!kegiatan && !pembelajaran && !kendala}
          >
            {copiedKey === "all" ? (
              <>
                <Check
                  className="size-4"
                  style={{ color: "var(--lh-ok)" }}
                  aria-hidden="true"
                />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="size-4" aria-hidden="true" />
                <span>Salin semua</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={showTokenInput ? "secondary" : "outline"}
            onClick={() => setShowTokenInput(!showTokenInput)}
            aria-expanded={showTokenInput}
            aria-label="Token"
            title="Pengaturan Token Monev MagangHub"
          >
            <Key className="size-4" aria-hidden="true" />
            <span>Token</span>
          </Button>
        </div>
      </div>

      {showTokenInput && (
        <div className="space-y-2 border-b border-border pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label
              htmlFor="field-custom-token"
              className="text-[13px] font-medium text-foreground"
            >
              Override Bearer Token (Opsional)
            </Label>
            {hasEnvCredentials && (
              <span
                className="text-[12px] font-medium"
                style={{ color: "var(--lh-ok)" }}
              >
                Auto-login SSO aktif
              </span>
            )}
          </div>
          <p className="text-[12px] text-muted-foreground leading-relaxed">
            Secara default aplikasi login otomatis melalui Kemnaker SSO. Isi
            kolom ini hanya jika ingin override manual.
          </p>
          <Input
            id="field-custom-token"
            type="password"
            placeholder="Tempel Bearer token manual jika diperlukan (eyJ...)"
            value={customToken}
            onChange={(e) => setCustomToken(e.target.value)}
            className="bg-muted/40"
          />
        </div>
      )}

      <div className="divide-y divide-border">
        {/* Field 1: Uraian Kegiatan */}
        <div className="space-y-2.5 pb-6">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="field-uraian" className="text-[14px] font-medium">
              Uraian Kegiatan
            </Label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => copyToClipboard(kegiatan, "kegiatan")}
              disabled={!kegiatan}
              aria-label="Salin Uraian Kegiatan"
              title="Salin Uraian Kegiatan"
            >
              {copiedKey === "kegiatan" ? (
                <Check
                  className="size-4"
                  style={{ color: "var(--lh-ok)" }}
                  aria-hidden="true"
                />
              ) : (
                <Copy
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </Button>
          </div>
          <RangeBar label="Rentang valid" count={kegiatan.length} />
          <Textarea
            id="field-uraian"
            value={kegiatan}
            onChange={(e) => setKegiatan(e.target.value)}
            placeholder="Rangkuman pekerjaan teknis yang dikerjakan hari ini..."
            rows={3}
            className="resize-none bg-muted/40"
          />
        </div>

        {/* Field 2: Pembelajaran yang Diperoleh */}
        <div className="space-y-2.5 py-6">
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor="field-pembelajaran"
              className="text-[14px] font-medium"
            >
              Pembelajaran yang Diperoleh
            </Label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => copyToClipboard(pembelajaran, "pembelajaran")}
              disabled={!pembelajaran}
              aria-label="Salin Pembelajaran"
              title="Salin Pembelajaran"
            >
              {copiedKey === "pembelajaran" ? (
                <Check
                  className="size-4"
                  style={{ color: "var(--lh-ok)" }}
                  aria-hidden="true"
                />
              ) : (
                <Copy
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </Button>
          </div>
          <RangeBar label="Rentang valid" count={pembelajaran.length} />
          <Textarea
            id="field-pembelajaran"
            value={pembelajaran}
            onChange={(e) => setPembelajaran(e.target.value)}
            placeholder="Insight teknis, arsitektur, atau pemahaman alur yang didapat..."
            rows={3}
            className="resize-none bg-muted/40"
          />
        </div>

        {/* Field 3: Kendala yang Dihadapi */}
        <div className="space-y-2.5 pt-6">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="field-kendala" className="text-[14px] font-medium">
              Kendala yang Dihadapi
            </Label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => copyToClipboard(kendala, "kendala")}
              disabled={!kendala}
              aria-label="Salin Kendala"
              title="Salin Kendala"
            >
              {copiedKey === "kendala" ? (
                <Check
                  className="size-4"
                  style={{ color: "var(--lh-ok)" }}
                  aria-hidden="true"
                />
              ) : (
                <Copy
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </Button>
          </div>
          <RangeBar label="Rentang valid" count={kendala.length} />
          <Textarea
            id="field-kendala"
            value={kendala}
            onChange={(e) => setKendala(e.target.value)}
            placeholder="Kendala yang dihadapi atau catatan bahwa implementasi berjalan lancar..."
            rows={3}
            className="resize-none bg-muted/40"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <p className="text-[13px] text-muted-foreground">
          Periksa kembali sebelum dikirim ke portal Kemnaker.
        </p>

        <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
          <DialogTrigger
            render={
              <Button
                type="button"
                size="lg"
                disabled={!canSubmit || isSubmittingMonev}
                className="w-full sm:w-auto"
              >
                {isSubmittingMonev ? (
                  <>
                    <RefreshCw
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Mengirim ke MagangHub...</span>
                  </>
                ) : (
                  <>
                    <Send className="size-4" aria-hidden="true" />
                    <span>Kirim presensi ke MagangHub</span>
                  </>
                )}
              </Button>
            }
          />

          <DialogContent className="sm:max-w-md max-h-[88dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Konfirmasi Presensi MagangHub</DialogTitle>
              <DialogDescription>
                Kirim laporan harian hari ini ke portal resmi Monev Kemnaker.
              </DialogDescription>
            </DialogHeader>

            <div className="divide-y divide-border border-y border-border text-[13px]">
              <div className="space-y-1 py-3">
                <span className="lh-num text-[12px] font-medium text-foreground">
                  Uraian Kegiatan ({kegiatan.length} huruf)
                </span>
                <p className="line-clamp-2 text-[12px] text-muted-foreground">
                  {kegiatan}
                </p>
              </div>
              <div className="space-y-1 py-3">
                <span className="lh-num text-[12px] font-medium text-foreground">
                  Pembelajaran ({pembelajaran.length} huruf)
                </span>
                <p className="line-clamp-2 text-[12px] text-muted-foreground">
                  {pembelajaran}
                </p>
              </div>
              <div className="space-y-1 py-3">
                <span className="lh-num text-[12px] font-medium text-foreground">
                  Kendala ({kendala.length} huruf)
                </span>
                <p className="line-clamp-2 text-[12px] text-muted-foreground">
                  {kendala}
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsConfirmOpen(false)}
              >
                Batal
              </Button>

              <Form method="post" onSubmit={() => setIsConfirmOpen(false)}>
                <input type="hidden" name="intent" value="submit_monev" />
                <input type="hidden" name="activity_log" value={kegiatan} />
                <input
                  type="hidden"
                  name="lesson_learned"
                  value={pembelajaran}
                />
                <input type="hidden" name="obstacles" value={kendala} />
                <input type="hidden" name="customToken" value={customToken} />

                <Button type="submit" size="sm" className="w-full sm:w-auto">
                  <Send className="size-4" aria-hidden="true" />
                  <span>Ya, Kirim Sekarang</span>
                </Button>
              </Form>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
