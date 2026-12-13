import { redirect } from "react-router";
import { isAuthenticatedRequest } from "~/lib/auth.server";
import type { Route } from "./+types/catch-all";

export async function loader({ request }: Route.LoaderArgs) {
  const authed = await isAuthenticatedRequest(request);
  return redirect(authed ? "/dashboard" : "/");
}

export async function action({ request }: Route.ActionArgs) {
  const authed = await isAuthenticatedRequest(request);
  return redirect(authed ? "/dashboard" : "/");
}

export default function CatchAll() {
  return null;
}
