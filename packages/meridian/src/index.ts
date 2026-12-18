import { fileURLToPath } from "node:url"
import path from "node:path"
import type { PluginRegistrationContext } from "@meridianjs/types"
import { migrateLegacyRoles } from "./utils/migrate-legacy-roles.js"

export { transferProjectWorkflow } from "./workflows/transfer-project.js"
export type { TransferProjectInput } from "./workflows/transfer-project.js"
export { createIssueWorkflow } from "./workflows/create-issue.js"
export type { CreateIssueInput } from "./workflows/create-issue.js"
export { updateIssueStatusWorkflow } from "./workflows/update-issue-status.js"
export { assignIssueWorkflow } from "./workflows/assign-issue.js"
export { hasProjectAccess, isGlobalAdmin, accessibleProjectIds } from "./api/utils/project-access.js"
export { getAccessibleWorkspaceIds } from "./api/utils/workspace-access.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * Tells the Meridian plugin loader where to find this package's
 * api/, links/, subscribers/, and jobs/ directories.
 */
export const pluginRoot = path.resolve(__dirname, "..")

/**
 * Core modules that every Meridian application requires.
 * Auto-loaded when @meridianjs/meridian is registered as a plugin,
 * so users don't need to list them individually in meridian.config.ts.
 *
 * Only truly optional modules (event bus, job queue, custom modules)
 * belong in config.modules[].
 */
const CORE_MODULES = [
  "@meridianjs/user",
  "@meridianjs/workspace",
  "@meridianjs/auth",
  "@meridianjs/project",
  "@meridianjs/issue",
  "@meridianjs/sprint",
  "@meridianjs/activity",
  "@meridianjs/notification",
  "@meridianjs/invitation",
  "@meridianjs/workspace-member",
  "@meridianjs/team-member",
  "@meridianjs/project-member",
  "@meridianjs/app-role",
  "@meridianjs/org-calendar",
  "@meridianjs/api-token",
  "@meridianjs/client",
  "@meridianjs/finance",
  "@meridianjs/attendance",
  "@meridianjs/allocation",
]

class ConsoleEmailService {
  async send({ to, subject, text }: { to: string; subject: string; text?: string }): Promise<void> {
    console.log(`[Email] → ${to} | ${subject}`)
    if (text) console.log(`[Email]   ${text}`)
  }
}

export default async function register(ctx: PluginRegistrationContext): Promise<void> {
  for (const resolve of CORE_MODULES) {
    await ctx.addModule({ resolve })
  }
  // Register console fallback if no email provider module was configured
  try {
    ctx.container.resolve("emailService")
  } catch {
    ctx.container.register({ emailService: new ConsoleEmailService() })
  }
  await migrateLegacyRoles(ctx.container).catch(() => {}) // non-fatal, like the role seed
}
