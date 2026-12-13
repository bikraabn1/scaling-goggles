import { useState, useEffect } from "react";
import { Moon, Sun } from "~/components/icons";
import { Button } from "~/components/ui/button";

export function ThemeToggle({
  className,
  light = false,
}: {
  className?: string;
  light?: boolean;
}) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  };

  if (light) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
        aria-label="Toggle theme"
        aria-pressed={isDark}
        className={`inline-flex size-11 items-center justify-center rounded-full border border-white/25 text-white hover:bg-white/10 transition-colors ${className || ""}`}
      >
        {isDark ? (
          <Sun className="size-4" aria-hidden="true" />
        ) : (
          <Moon className="size-4" aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <Button
      variant="outline"
      size="icon"
      type="button"
      onClick={toggleTheme}
      className={className}
      title={isDark ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
      aria-label="Toggle theme"
      aria-pressed={isDark}
    >
      {isDark ? (
        <Sun className="size-4 text-foreground" aria-hidden="true" />
      ) : (
        <Moon className="size-4 text-foreground" aria-hidden="true" />
      )}
    </Button>
  );
}
