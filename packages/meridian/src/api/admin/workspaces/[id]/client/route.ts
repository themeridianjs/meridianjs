import type { Response, NextFunction } from "express"
import { requirePermission, can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { assertWorkspaceAccess } from "../../../../utils/workspace-access.js"
import { toClientDto } from "../../../../utils/client-access.js"
import { clientFieldsSchema, COMMERCIAL_INPUT_FIELDS, zodMessage } from "../../../../utils/client-schemas.js"

/** GET /admin/workspaces/:id/client — the workspace's client profile (null if never saved). */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    if (!(await assertWorkspaceAccess(req, res))) return
    const profile = await (req.scope.resolve("clientModuleService") as any).getProfile(req.params.id)
    res.json({ client: profile ? toClientDto(profile, req) : null })
  } catch (err) {
    next(err)
  }
}

/** PUT /admin/workspaces/:id/client — create or update the profile. Commercials need `client:view_commercials`. */
export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      if (!(await assertWorkspaceAccess(req, res))) return
      const parsed = clientFieldsSchema.omit({ name: true }).partial().safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const updates: Record<string, unknown> = { ...parsed.data }
      if (!can(req, PERMISSIONS.CLIENT_VIEW_COMMERCIALS)) {
        for (const f of COMMERCIAL_INPUT_FIELDS) delete updates[f]
      }
      const profile = await (req.scope.resolve("clientModuleService") as any).upsertProfile(req.params.id, updates)
      res.json({ client: toClientDto(profile, req) })
    } catch (err) {
      next(err)
    }
  })
}
