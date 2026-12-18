import type { Response } from "express"
import { requirePermission } from "@meridianjs/auth"
import { processUpload, deleteUpload } from "../../../../../utils/upload.js"
import { assertWorkspaceAccess } from "../../../../utils/workspace-access.js"

export const POST = async (req: any, res: Response) => {
  requirePermission("workspace:update")(req, res, async () => {
    if (!await assertWorkspaceAccess(req, res)) return

    const upload = await processUpload(req, res, "logo", "workspace-logos", { imagesOnly: true })
    if (!upload) {
      res.status(400).json({ error: { message: "No image uploaded. Send a png, jpeg, gif or webp as multipart/form-data field 'logo'." } })
      return
    }

    const workspaceService = req.scope.resolve("workspaceModuleService") as any
    const existing = await workspaceService.retrieveWorkspace(req.params.id).catch(() => null)
    if (!existing) {
      res.status(404).json({ error: { message: "Workspace not found." } })
      return
    }

    if (existing.logo_url) await deleteUpload(req, existing.logo_url)

    const workspace = await workspaceService.updateWorkspace(req.params.id, { logo_url: upload.url })
    res.json({ workspace })
  })
}

export const DELETE = async (req: any, res: Response) => {
  requirePermission("workspace:update")(req, res, async () => {
    if (!await assertWorkspaceAccess(req, res)) return

    const workspaceService = req.scope.resolve("workspaceModuleService") as any
    const existing = await workspaceService.retrieveWorkspace(req.params.id).catch(() => null)
    if (!existing) {
      res.status(404).json({ error: { message: "Workspace not found." } })
      return
    }

    if (existing.logo_url) await deleteUpload(req, existing.logo_url)
    const workspace = await workspaceService.updateWorkspace(req.params.id, { logo_url: null })
    res.json({ workspace })
  })
}
