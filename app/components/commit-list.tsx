import { useState } from "react";
import type { GitLabCommit } from "~/lib/gitlab.server";

interface CommitListProps {
  commits: GitLabCommit[];
  recentCommits?: GitLabCommit[];
  filteredCount: number;
  onSelectSource?: (source: "today" | "recent") => void;
  selectedSource?: "today" | "recent";
}

function formatCommitDate(dateStr: string) {
  const d = new Date(dateStr);
  const now = new Date();
  const wibDayFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  });
  const isToday = wibDayFmt.format(d) === wibDayFmt.format(now);

  const timeStr = d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  if (isToday) return timeStr;

  const dateFormatted = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(d);

  return `${dateFormatted}, ${timeStr}`;
}

export function CommitList({
  commits,
  recentCommits = [],
  filteredCount,
  onSelectSource,
  selectedSource = commits.length > 0 ? "today" : "recent",
}: CommitListProps) {
  const [tab, setTab] = useState<"today" | "recent">(
    commits.length > 0 ? "today" : "recent"
  );

  const currentTab = onSelectSource ? selectedSource : tab;
  const activeList = currentTab === "today" ? commits : recentCommits;

  const handleTabChange = (newTab: "today" | "recent") => {
    setTab(newTab);
    onSelectSource?.(newTab);
  };

  return (
    <section aria-labelledby="commit-list-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="commit-list-heading"
          className="text-[16px] font-medium tracking-[-0.015em] text-foreground"
        >
          Sumber commit
        </h2>
        <span className="lh-num text-[12px] text-muted-foreground">
          {activeList.length} item
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Sumber commit GitLab"
        className="craft-squircle grid grid-cols-2 gap-1 rounded-[10px] bg-secondary p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={currentTab === "today"}
          onClick={() => handleTabChange("today")}
          className={`craft-squircle lh-num min-h-11 rounded-[8px] px-3 text-[13px] font-medium transition-colors ${
            currentTab === "today"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Hari Ini ({commits.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={currentTab === "recent"}
          onClick={() => handleTabChange("recent")}
          className={`craft-squircle lh-num min-h-11 rounded-[8px] px-3 text-[13px] font-medium transition-colors ${
            currentTab === "recent"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          5 Terakhir ({recentCommits.length})
        </button>
      </div>

      {currentTab === "recent" && commits.length === 0 && (
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Belum ada commit hari ini. Menampilkan 5 commit terakhir untuk
          pembuatan draf laporan.
        </p>
      )}

      {activeList.length === 0 ? (
        <div className="border-y border-border py-8 text-center space-y-1">
          <p className="text-[14px] font-medium text-foreground">
            Tidak ada commit yang ditemukan.
          </p>
          <p className="text-[12px] text-muted-foreground">
            Lengkapi Project ID dan Token GitLab di Pengaturan untuk memuat
            commit.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border border-y border-border max-h-[420px] overflow-y-auto">
          {activeList.map((commit, idx) => (
            <li key={commit.id || idx} className="py-3 space-y-1">
              <p className="text-[13px] leading-snug text-foreground break-words">
                {commit.title}
              </p>
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="truncate max-w-[170px]">
                  {commit.short_id} {commit.author_name}
                </span>
                <span className="lh-num shrink-0">
                  {formatCommitDate(commit.authored_date)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {filteredCount > 0 && (
        <p className="text-[12px] text-muted-foreground">
          <span className="lh-num">{filteredCount}</span> commit (merge atau
          wip) disaring otomatis.
        </p>
      )}
    </section>
  );
}
