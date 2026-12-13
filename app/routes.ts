import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("dashboard", "routes/dashboard.tsx"),
  route("api/cron/attendance", "routes/api.cron.attendance.ts"),
  route("*", "routes/catch-all.tsx"),
] satisfies RouteConfig;
