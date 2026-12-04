import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig(({ mode }) => {
  // `npm run dev:gateway` proxies the API to a running gateway (GATEWAY_URL).
  const gateway = loadEnv(mode, ".", "").GATEWAY_URL || "http://127.0.0.1:8080";
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: {
      host: "127.0.0.1",
      proxy: mode === "gateway" ? { "/api": gateway, "/healthz": gateway } : undefined,
    },
  };
});
