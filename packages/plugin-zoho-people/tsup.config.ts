import { defineConfig } from "tsup"

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/jobs/zoho-attendance-sync.ts",
    "src/api/admin/integrations/zoho-people/sync/route.ts",
  ],
  format: ["esm"],
  dts: true,
  clean: true,
  outDir: "dist",
  // Preserve the src/ directory structure inside dist/
  outExtension: () => ({ js: ".js" }),
})
