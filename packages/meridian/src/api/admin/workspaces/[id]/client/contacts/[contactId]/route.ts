import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { assertWorkspaceAccess } from "../../../../../../utils/workspace-access.js"
import { contactSchema, zodMessage } from "../../../../../../utils/client-schemas.js"

/** The contact, if it belongs to this workspace's client profile; sends 404 otherwise. */
async function resolveContact(req: any, res: Response): Promise<any | null> {
  if (!(await assertWorkspaceAccess(req, res))) return null
  const clientService = req.scope.resolve("clientModuleService") as any
  const profile = await clientService.getProfile(req.params.id)
  const contact = profile ? await clientService.retrieveClientContact(req.params.contactId).catch(() => null) : null
  if (!contact || contact.client_id !== profile.id) {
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
      await (req.scope.resolve("clientModuleService") as any).deleteClientContact(contact.id)
      res.status(204).send()
    } catch (err) {
      next(err)
    }
  })
}
