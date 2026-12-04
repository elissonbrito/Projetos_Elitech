import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.png"],
      manifest: {
        name: "Elitech Projetos",
        short_name: "Elitech",
        description: "Projetos de infraestrutura de TI da Elitech, em campo e offline.",
        lang: "pt-BR",
        start_url: ".",
        display: "standalone",
        orientation: "portrait",
        background_color: "#ffffff",
        theme_color: "#00285A",
        icons: [
          { src: "icone-192.png", sizes: "192x192", type: "image/png" },
          { src: "icone-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: { globPatterns: ["**/*.{js,mjs,css,html,png,svg,woff2}"], navigateFallback: "index.html" },
    }),
  ],
});
