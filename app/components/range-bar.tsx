export function RangeBar({ label, count }: { label: string; count: number }) {
  const maxTrack = 220;
  const pct = Math.min(100, (count / maxTrack) * 100);
  const startPct = (150 / maxTrack) * 100;
  const widthPct = (50 / maxTrack) * 100;
  const isValid = count >= 150 && count <= 200;
  const isTooLong = count > 200;

  const statusText = isValid
    ? "Sesuai"
    : isTooLong
    ? `Lebih ${count - 200}`
    : count === 0
    ? "Kosong"
    : `Kurang ${150 - count}`;

  const statusColor = isValid
    ? "var(--lh-ok)"
    : isTooLong
    ? "var(--lh-danger)"
    : "var(--lh-warn)";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="lh-num flex items-center gap-2 text-[12px]">
          <span style={{ color: statusColor }} className="font-medium">
            {statusText}
          </span>
          <span className="text-muted-foreground">{count} / 200</span>
        </span>
      </div>
      <div
        className="relative h-1.5 w-full overflow-hidden rounded-full bg-secondary"
        aria-hidden="true"
      >
        <div
          className="absolute inset-y-0 rounded-full bg-foreground/15"
          style={{ left: `${startPct}%`, width: `${widthPct}%` }}
        />
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-150"
          style={{
            width: `${pct}%`,
            backgroundColor: statusColor,
          }}
        />
      </div>
    </div>
  );
}
