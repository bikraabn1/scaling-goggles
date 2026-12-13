import dns from "node:dns";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

dns.setDefaultResultOrder("ipv4first");

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  resolve: {
    tsconfigPaths: true,
  },
  optimizeDeps: {
    entries: ["app/root.tsx", "app/routes/*.tsx"],
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "react-router",
      "react-router/dom",
      "lucide-react/dist/esm/createLucideIcon.mjs",
      "lucide-react/dist/esm/icons/x.mjs",
      "lucide-react/dist/esm/icons/copy.mjs",
      "lucide-react/dist/esm/icons/check.mjs",
      "lucide-react/dist/esm/icons/chevron-down.mjs",
      "lucide-react/dist/esm/icons/chevron-up.mjs",
      "lucide-react/dist/esm/icons/map-pin.mjs",
      "lucide-react/dist/esm/icons/save.mjs",
      "lucide-react/dist/esm/icons/refresh-cw.mjs",
      "lucide-react/dist/esm/icons/send.mjs",
      "lucide-react/dist/esm/icons/key.mjs",
      "lucide-react/dist/esm/icons/moon.mjs",
      "lucide-react/dist/esm/icons/sun.mjs",
      "lucide-react/dist/esm/icons/shield-alert.mjs",
      "lucide-react/dist/esm/icons/log-out.mjs",
      "lucide-react/dist/esm/icons/triangle-alert.mjs",
      "lucide-react/dist/esm/icons/circle-check.mjs",
      "class-variance-authority",
      "cn",
      "clsx",
      "tailwind-merge",
      "@base-ui/react/button",
      "@base-ui/react/dialog",
      "@base-ui/react/input",
      "@base-ui/react/merge-props",
      "@base-ui/react/separator",
      "@base-ui/react/tooltip",
      "@base-ui/react/use-render",
    ],
  },
  server: {
    host: true,
    port: Number(process.env.PORT) || 3020,
    warmup: {
      clientFiles: [
        "./app/root.tsx",
        "./app/routes/*.tsx",
        "./app/components/*.tsx",
        "./app/components/ui/*.tsx",
      ],
      ssrFiles: [
        "./app/root.tsx",
        "./app/routes/*.tsx",
        "./app/lib/*.server.ts",
        "./app/db/*.ts",
      ],
    },
  },
});
