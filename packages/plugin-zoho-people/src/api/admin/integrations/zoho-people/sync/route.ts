import type { Response, NextFunction } from "express"
import { z } from "zod"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { isConfigured } from "../../../../../options.js"
import { dateIn, syncAttendance } from "../../../../../sync.js"
import type { ZohoPeopleOptions } from "../../../../../zoho.js"

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const Body = z.object({ from: ymd.optional(), to: ymd.optional(), dry_run: z.boolean().optional() })

/** POST /admin/integrations/zoho-people/sync — run a sync now (dry_run: true writes nothing and returns a raw sample). */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.ORG_SETTINGS)(req, res, async () => {
    try {
      const parsed = Body.safeParse(req.body ?? {})
      if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } })
      const opts = req.scope.resolve("zohoPeopleOptions") as ZohoPeopleOptions
      if (!isConfigured(opts)) {
        return res.status(400).json({ error: { message: "Zoho People is not configured: set ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET and ZOHO_REFRESH_TOKEN" } })
      }
      const to = parsed.data.to ?? dateIn(opts.timezone)
      const from = parsed.data.from ?? to
      const span = (Date.parse(to) - Date.parse(from)) / 86_400_000
      if (span < 0 || span > 30) return res.status(400).json({ error: { message: "from must be on or before to, at most 31 days" } })
      const summary = await syncAttendance(req.scope, opts, from, to, { dryRun: parsed.data.dry_run ?? false })
      res.json({ summary })
    } catch (err: any) {
      if (/^Zoho /.test(err?.message ?? "")) return res.status(502).json({ error: { message: err.message } })
      next(err)
    }
  })
}
