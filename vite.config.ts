import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    rollupOptions: {
      input: { main: "index.html", guide: "guide.html", companies: "companies.html", model: "model.html", example: "example.html" },
    },
  },
});
