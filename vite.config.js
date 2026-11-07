import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
    clearScreen: false,
    server: {
        port: 5173,
        strictPort: true,
        watch: {
            ignored: [
                "**/src-tauri/**",
                "**/target/**",
                "**/.venv/**",
                "**/cloud-api/**",
                "**/.git/**",
                function (p) {
                    return p.includes("src-tauri") ||
                        p.includes("target") ||
                        p.includes(".venv") ||
                        p.includes("cloud-api");
                },
            ],
        },
    },
    build: {
        outDir: "src-tauri/gen/dist",
        emptyOutDir: true,
    },
});
