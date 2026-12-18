import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { resolveVisibleClient } from "../../../../../utils/client-access.js"
import { contactSchema, zodMessage } from "../../../../../utils/client-schemas.js"

async function resolveContact(req: any, res: Response): Promise<any | null> {
  const client = await resolveVisibleClient(req, res)
  if (!client) return null
  const clientService = req.scope.resolve("clientModuleService") as any
  const contact = await clientService.retrieveClientContact(req.params.contactId).catch(() => null)
  if (!contact || contact.client_id !== client.id) {
    res.status(404).json({ error: { message: "Contact not found" } })
    return null
  }
  return contact
}

export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      const contact = await resolveContact(req, res)
      if (!contact) return
      const parsed = contactSchema.partial().safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const clientService = req.scope.resolve("clientModuleService") as any
      res.json({ contact: await clientService.updateClientContact(contact.id, parsed.data) })
    } catch (err) {
      next(err)
    }
  })
}

export const DELETE = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      const contact = await resolveContact(req, res)
      if (!contact) return
      const clientService = req.scope.resolve("clientModuleService") as any
      await clientService.deleteClientContact(contact.id)
      res.status(204).send()
    } catch (err) {
      next(err)
    }
  })
}
