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
  let message = "Terjadi Kesalahan";
  let details = "Terjadi kesalahan yang tidak terduga pada aplikasi.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404" : `Error ${error.status}`;
    details =
      error.status === 404
        ? "Halaman yang Anda cari tidak ditemukan."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="min-h-dvh bg-background text-foreground flex items-center justify-center p-4">
      <Card variant="craft" className="w-full max-w-md p-6 space-y-4">
        <Wordmark />
        <h1 className="text-[20px] font-medium tracking-[-0.02em]">{message}</h1>
        <p className="text-[14px] text-muted-foreground leading-relaxed">{details}</p>
        <Link
          to="/"
          className="inline-flex min-h-11 items-center text-[14px] text-foreground underline underline-offset-4 hover:text-muted-foreground transition-colors"
        >
          Kembali ke beranda
        </Link>
        {stack && (
          <pre className="craft-squircle w-full rounded-[12px] bg-muted p-3 overflow-x-auto text-[12px]">
            <code>{stack}</code>
          </pre>
        )}
      </Card>
    </main>
  );
}
