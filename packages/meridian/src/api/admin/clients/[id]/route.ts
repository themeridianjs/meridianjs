import type { Response, NextFunction } from "express"
import { requirePermission, can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { toClientDto, resolveVisibleClient } from "../../../utils/client-access.js"
import { clientFieldsSchema, COMMERCIAL_INPUT_FIELDS, zodMessage } from "../../../utils/client-schemas.js"

export const GET = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_VIEW, PERMISSIONS.CLIENT_VIEW_ALL)(req, res, async () => {
    try {
      const client = await resolveVisibleClient(req, res)
      if (client) res.json({ client: toClientDto(client, req) })
    } catch (err) {
      next(err)
    }
  })
}

export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      const client = await resolveVisibleClient(req, res)
      if (!client) return
      const parsed = clientFieldsSchema.partial().safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const updates: Record<string, unknown> = { ...parsed.data }
      if (!can(req, PERMISSIONS.CLIENT_VIEW_COMMERCIALS)) {
        for (const f of COMMERCIAL_INPUT_FIELDS) delete updates[f]
      }
      const clientService = req.scope.resolve("clientModuleService") as any
      const updated = await clientService.updateClient(client.id, updates)
      res.json({ client: toClientDto(updated, req) })
    } catch (err) {
      next(err)
    }
  })
}

/** Only clients with no projects can be deleted; otherwise set status "churned". */
export const DELETE = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      const client = await resolveVisibleClient(req, res)
      if (!client) return
      const projectService = req.scope.resolve("projectModuleService") as any
      const projects = await projectService.listProjects({ client_id: client.id }, { limit: 1 })
      if (projects.length) {
        return res.status(409).json({ error: { message: "Client has projects — set its status to churned instead" } })
      }
      const clientService = req.scope.resolve("clientModuleService") as any
      const contacts = await clientService.listClientContacts({ client_id: client.id })
      for (const c of contacts) await clientService.deleteClientContact(c.id)
      await clientService.deleteClient(client.id)
      res.status(204).send()
    } catch (err) {
      next(err)
    }
  })
}
