import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { resolveVisibleClient } from "../../../../utils/client-access.js"
import { contactSchema, zodMessage } from "../../../../utils/client-schemas.js"

export const GET = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_VIEW, PERMISSIONS.CLIENT_VIEW_ALL)(req, res, async () => {
    try {
      const client = await resolveVisibleClient(req, res)
      if (!client) return
      const clientService = req.scope.resolve("clientModuleService") as any
      const contacts = await clientService.listClientContacts({ client_id: client.id }, { orderBy: { name: "ASC" } })
      res.json({ contacts })
    } catch (err) {
      next(err)
    }
  })
}

export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      const client = await resolveVisibleClient(req, res)
      if (!client) return
      const parsed = contactSchema.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const clientService = req.scope.resolve("clientModuleService") as any
      const contact = await clientService.createClientContact({ ...parsed.data, client_id: client.id })
      res.status(201).json({ contact })
    } catch (err) {
      next(err)
    }
  })
}
