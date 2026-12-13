export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span
      className={`text-[21px] font-medium tracking-[-0.025em] leading-none select-none ${
        light ? "text-white" : "text-[var(--lh-ink)]"
      }`}
    >
      LogiaHub
      <span className="text-[var(--lh-accent)]">.</span>
    </span>
  );
}
