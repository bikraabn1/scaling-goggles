import { useState, Fragment } from "react";
import { Copy, Check, ChevronDown, ChevronUp } from "~/components/icons";
import { Card } from "~/components/ui/card";
import { Button } from "~/components/ui/button";
import type { AttendanceLog } from "~/db/schema";

interface AttendanceHistoryPanelProps {
  attendances: AttendanceLog[];
  onClose: () => void;
}

export function AttendanceHistoryPanel({
  attendances,
  onClose,
}: AttendanceHistoryPanelProps) {
  const [expandedId, setExpandedId] = useState<number | null>(
    attendances[0]?.id || null
  );
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const toggleExpand = (id: number) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const copyLog = async (log: AttendanceLog) => {
    const formatted = `1. Uraian Kegiatan:\n${log.activityLog}\n\n2. Pembelajaran yang Diperoleh:\n${log.lessonLearned}\n\n3. Kendala:\n${log.obstacles}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedId(log.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error("Gagal menyalin log", err);
    }
  };

  return (
    <Card
      variant="craft"
      role="region"
      aria-label="Riwayat Presensi MagangHub"
      className="p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-[18px] font-medium tracking-[-0.02em] text-foreground">
            Riwayat presensi MagangHub
          </h2>
          <p className="text-[13px] text-muted-foreground">
            Daftar log harian yang sudah dikirim ke portal Kemnaker.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Tutup
        </Button>
      </div>

      {attendances.length === 0 ? (
        <div className="border-y border-border py-10 text-center space-y-1">
          <p className="text-[14px] font-medium text-foreground">
            Belum ada riwayat presensi yang tersimpan.
          </p>
          <p className="text-[13px] text-muted-foreground">
            Presensi yang dikirim melalui workspace ini akan tercatat di sini.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border-y border-border">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Tanggal</th>
                <th className="px-4 py-2.5 font-medium">ID</th>
                <th className="px-4 py-2.5 font-medium">Huruf</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="py-2.5 pl-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {attendances.map((item) => {
                const isExpanded = expandedId === item.id;
                const isApproved = item.approvalStatus === "APPROVED";
                const chars = `${item.activityLog.length} / ${item.lessonLearned.length} / ${item.obstacles.length}`;

                return (
                  <Fragment key={item.id}>
                    <tr>
                      <td className="lh-num py-3 pr-4 text-foreground">
                        {item.date}
                      </td>
                      <td className="lh-num px-4 py-3 text-muted-foreground">
                        {item.monevAttendanceId
                          ? `#${item.monevAttendanceId}`
                          : "Tanpa ID"}
                      </td>
                      <td className="lh-num px-4 py-3 text-muted-foreground">
                        {chars}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className="text-[12px] font-medium"
                          style={{
                            color: isApproved
                              ? "var(--lh-ok)"
                              : "var(--lh-ink)",
                          }}
                        >
                          {isApproved ? "Disetujui" : "Terkirim"}
                        </span>
                      </td>
                      <td className="py-2 pl-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-expanded={isExpanded}
                            onClick={() => toggleExpand(item.id)}
                          >
                            {isExpanded ? (
                              <ChevronUp className="size-4" aria-hidden="true" />
                            ) : (
                              <ChevronDown
                                className="size-4"
                                aria-hidden="true"
                              />
                            )}
                            <span>{isExpanded ? "Tutup" : "Lihat"}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => copyLog(item)}
                            aria-label={`Salin draf tanggal ${item.date}`}
                            title="Salin seluruh draf laporan"
                          >
                            {copiedId === item.id ? (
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
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-muted/35">
                        <td colSpan={5} className="px-4 py-4">
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-[13px]">
                            <div className="space-y-1">
                              <span className="lh-num text-[12px] font-medium text-muted-foreground">
                                Uraian kegiatan ({item.activityLog.length} huruf)
                              </span>
                              <p className="leading-relaxed text-foreground">
                                {item.activityLog}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <span className="lh-num text-[12px] font-medium text-muted-foreground">
                                Pembelajaran ({item.lessonLearned.length} huruf)
                              </span>
                              <p className="leading-relaxed text-foreground">
                                {item.lessonLearned}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <span className="lh-num text-[12px] font-medium text-muted-foreground">
                                Kendala ({item.obstacles.length} huruf)
                              </span>
                              <p className="leading-relaxed text-foreground">
                                {item.obstacles}
                              </p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
