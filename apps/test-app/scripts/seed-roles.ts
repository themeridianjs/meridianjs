// Seeds/upserts the system app-roles. Safe to run repeatedly (also runs on every boot).
// Usage: npm run seed:roles -w apps/test-app
import { bootstrap } from "@meridianjs/framework"
import { fileURLToPath } from "node:url"
import path from "node:path"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const app = await bootstrap({ rootDir })
try {
  const svc = app.container.resolve("appRoleModuleService") as any
  const { created, updated } = await svc.seedSystemRoles()
  const roles = await svc.listAppRoles({ is_system: true })
  console.log(`created: ${created.join(", ") || "none"}`)
  console.log(`updated: ${updated.join(", ") || "none"}`)
  for (const r of roles) console.log(`  ${r.name}: ${(r.permissions ?? []).length} permissions`)
} finally {
  await app.stop()
}
process.exit(0)
