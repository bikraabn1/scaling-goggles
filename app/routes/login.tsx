import { Form, Link, useActionData, useNavigation } from "react-router";
import { createUserSession, requireGuestSession } from "~/lib/auth.server";
import { authenticateKemnakerMonev } from "~/lib/kemnaker-auth.server";
import { db } from "~/db/index.server";
import { users } from "~/db/schema";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { ShieldAlert } from "~/components/icons";
import { Wordmark } from "~/components/wordmark";
import { WovenRibbonPattern } from "~/components/woven-ribbon-pattern";
import { ThemeToggle } from "~/components/theme-toggle";
import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = () => [
  { title: "Masuk - LogiaHub" },
];

export async function loader({ request }: Route.LoaderArgs) {
  await requireGuestSession(request);
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const email = formData.get("email")?.toString() || "";
  const password = formData.get("password")?.toString() || "";

  if (!email || !password) {
    return {
      error: "Email dan password Kemnaker wajib diisi.",
    };
  }

  const authResult = await authenticateKemnakerMonev({ email, password });

  if (!authResult.success || !authResult.access_token) {
    return {
      error:
        authResult.error ||
        "Gagal masuk. Periksa email dan password akun Kemnaker Anda.",
    };
  }

  try {
    if (authResult.user_id) {
      await db
        .insert(users)
        .values({
          id: authResult.user_id,
          email,
          name: authResult.name || "Peserta Magang",
          monevAccessToken: authResult.access_token,
          monevRefreshToken: authResult.refresh_token,
        })
        .onConflictDoUpdate({
          target: users.id,
          set: {
            email,
            name: authResult.name || "Peserta Magang",
            monevAccessToken: authResult.access_token,
            monevRefreshToken: authResult.refresh_token,
            updatedAt: new Date(),
          },
        });
    }
  } catch (dbErr) {
    console.error("Gagal menyimpan user ke Supabase:", dbErr);
  }

  return createUserSession(request, {
    userId: authResult.user_id || "",
    name: authResult.name || "Peserta Magang",
    accessToken: authResult.access_token,
    refreshToken: authResult.refresh_token,
  });
}

export default function LoginPage() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  return (
    <div className="lh-textured-surface flex min-h-dvh flex-col">
      <WovenRibbonPattern variant="surface" />

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-4 sm:px-6">
        <Link
          to="/"
          prefetch="render"
          className="inline-flex min-h-11 items-center text-[13px] text-muted-foreground hover:text-foreground transition-colors"
        >
          Kembali ke beranda
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-12 pt-4">
        <div className="w-full max-w-[400px] space-y-6">
          <div className="space-y-1 text-center">
            <Link to="/" prefetch="render" className="inline-block">
              <Wordmark />
            </Link>
            <p className="text-[13px] text-muted-foreground">
              Log harian MagangHub
            </p>
          </div>

          <Card variant="craft" className="p-6 sm:p-8 space-y-6">
            <div className="space-y-1">
              <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">
                Masuk dengan SIAPkerja
              </h1>
              <p className="text-[13px] text-muted-foreground">
                Diverifikasi langsung ke account.kemnaker.go.id.
              </p>
            </div>

            {actionData?.error && (
              <Alert variant="destructive">
                <ShieldAlert className="size-4" aria-hidden="true" />
                <AlertTitle>Gagal Masuk</AlertTitle>
                <AlertDescription>{actionData.error}</AlertDescription>
              </Alert>
            )}

            <Form method="post" className="space-y-5">
              <div className="divide-y divide-border border-y border-border">
                <div className="space-y-1 py-2.5">
                  <Label
                    htmlFor="email"
                    className="text-[12px] text-muted-foreground"
                  >
                    Email Akun Kemnaker
                  </Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="nama@email.com"
                    required
                    autoFocus
                    className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                  />
                </div>
                <div className="space-y-1 py-2.5">
                  <Label
                    htmlFor="password"
                    className="text-[12px] text-muted-foreground"
                  >
                    Password SIAPkerja
                  </Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    placeholder="Password akun"
                    required
                    className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                  />
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full min-h-11"
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? "Menghubungkan ke SIAPkerja..."
                  : "Masuk ke Workspace"}
              </Button>
            </Form>

            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Password hanya dipakai saat handshake OAuth2 dan tidak pernah
              disimpan di database.
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
