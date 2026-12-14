import { useEffect } from "react";
import {
  isRouteErrorResponse,
  Links,
  Link,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import { Wordmark } from "~/components/wordmark";
import { WovenRibbonPattern } from "~/components/woven-ribbon-pattern";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";

import type { Route } from "./+types/root";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                const theme = localStorage.getItem('theme');
                const isDark = theme === 'dark' || (!theme && window.matchMedia('(prefers-color-scheme: dark)').matches);
                if (isDark) document.documentElement.classList.add('dark');
                else document.documentElement.classList.remove('dark');
              } catch (e) {}
            `,
          }}
        />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  useEffect(() => {
    console.error("[ErrorBoundary]", error);
  }, [error]);

  const isNotFound = isRouteErrorResponse(error) && error.status === 404;
  const heading = isNotFound
    ? "Halaman tidak ditemukan"
    : "Terjadi gangguan sementara";
  const description = isNotFound
    ? "Halaman yang Anda tuju tidak tersedia atau telah dipindahkan."
    : "Permintaan Anda belum dapat diproses saat ini. Silakan muat ulang halaman atau kembali ke halaman utama.";

  return (
    <main className="lh-textured-surface flex min-h-dvh items-center justify-center p-4">
      <WovenRibbonPattern variant="surface" />
      <Card variant="craft" className="w-full max-w-md space-y-5 p-6 sm:p-8">
        <Wordmark />
        <div className="space-y-2">
          <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">
            {heading}
          </h1>
          <p className="text-[14px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button
            type="button"
            size="sm"
            onClick={() => window.location.reload()}
          >
            Muat ulang
          </Button>
          <Link
            to="/"
            className="inline-flex min-h-11 items-center px-2 text-[14px] text-foreground underline underline-offset-4 hover:text-muted-foreground transition-colors"
          >
            Kembali ke beranda
          </Link>
        </div>
      </Card>
    </main>
  );
}
