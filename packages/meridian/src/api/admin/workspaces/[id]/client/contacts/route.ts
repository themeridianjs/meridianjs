import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { assertWorkspaceAccess } from "../../../../../utils/workspace-access.js"
import { contactSchema, zodMessage } from "../../../../../utils/client-schemas.js"

export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    if (!(await assertWorkspaceAccess(req, res))) return
    const clientService = req.scope.resolve("clientModuleService") as any
    const profile = await clientService.getProfile(req.params.id)
    const contacts = profile
      ? await clientService.listClientContacts({ client_id: profile.id }, { orderBy: { name: "ASC" } })
      : []
    res.json({ contacts })
  } catch (err) {
    next(err)
  }
}

export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      if (!(await assertWorkspaceAccess(req, res))) return
      const parsed = contactSchema.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const clientService = req.scope.resolve("clientModuleService") as any
      const profile = (await clientService.getProfile(req.params.id)) ?? (await clientService.upsertProfile(req.params.id, {}))
      const contact = await clientService.createClientContact({ ...parsed.data, client_id: profile.id })
      res.status(201).json({ contact })
    } catch (err) {
      next(err)
    }
  })
}
