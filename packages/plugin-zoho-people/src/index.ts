import { fileURLToPath } from "node:url"
import path from "node:path"
import type { PluginRegistrationContext } from "@meridianjs/types"
import { resolveOptions, isConfigured } from "./options.js"

/** Directory the plugin loader scans for api/ and jobs/. */
export const pluginRoot: string = path.dirname(fileURLToPath(import.meta.url))

export default async function register(ctx: PluginRegistrationContext): Promise<void> {
  const opts = resolveOptions(ctx.pluginOptions)
  ctx.container.register({ zohoPeopleOptions: opts })
  if (!isConfigured(opts)) {
    const logger = ctx.container.resolve("logger") as any
    logger.warn("[zoho-people] ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET / ZOHO_REFRESH_TOKEN not set; attendance sync is off")
  }
}

export { syncAttendance } from "./sync.js"
export type { ZohoPeopleOptions } from "./zoho.js"
