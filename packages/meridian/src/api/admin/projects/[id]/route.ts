import type { Response, NextFunction } from "express"
import { projectCommercialsSchema, zodMessage } from "../../../utils/client-schemas.js"
import { ensureManagerAndExecutive } from "../../../utils/project-team.js"
import { requirePermission } from "@meridianjs/auth"
import { hasProjectAccess } from "../../../utils/project-access.js"

export const GET = async (req: any, res: Response) => {
  const projectService = req.scope.resolve("projectModuleService") as any
  const project = await projectService.retrieveProject(req.params.id).catch(() => null)
  if (!project) { res.status(404).json({ error: { message: "Project not found" } }); return }

  if (!await hasProjectAccess(req, project)) {
    res.status(403).json({ error: { message: "Forbidden" } })
    return
  }

  res.json({ project })
}

export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission("project:update")(req, res, async () => {
    try {
      const projectService = req.scope.resolve("projectModuleService") as any
      const activityService = req.scope.resolve("activityModuleService") as any
      const { name, description, status, visibility, icon, color, metadata } = req.body
      const updates: Record<string, unknown> = {}
      if (name !== undefined) updates.name = name
      if (description !== undefined) updates.description = description
      if (status !== undefined) updates.status = status
      if (visibility !== undefined) updates.visibility = visibility
      if (icon !== undefined) updates.icon = icon
      if (color !== undefined) updates.color = color
      if (metadata !== undefined) updates.metadata = metadata
      const commercials = projectCommercialsSchema.safeParse(req.body)
      if (!commercials.success) {
        res.status(400).json({ error: { message: zodMessage(commercials.error) } })
        return
      }
      Object.assign(updates, commercials.data)
      if (req.body.client_id !== undefined) {
        const current = await projectService.retrieveProject(req.params.id)
        if (req.body.client_id) {
          const client = await (req.scope.resolve("clientModuleService") as any).retrieveClient(req.body.client_id).catch(() => null)
          if (!client || client.workspace_id !== current.workspace_id) {
            res.status(400).json({ error: { message: "client_id does not belong to this workspace" } })
            return
          }
        }
        updates.client_id = req.body.client_id || null
      }
      const project = await projectService.updateProject(req.params.id, updates)
      await ensureManagerAndExecutive(req.scope.resolve("projectMemberModuleService"), project.id, commercials.data)
      await activityService.recordActivity({
        entity_type: "project", entity_id: req.params.id,
        actor_id: req.user?.id ?? "system", action: "updated", workspace_id: project.workspace_id,
        changes: Object.fromEntries(Object.keys(updates).map(k => [k, { to: updates[k] }])),
      }).catch(() => {})
      res.json({ project })
    } catch (err) {
      next(err)
    }
  })
}

export const DELETE = async (req: any, res: Response, next: NextFunction) => {
  requirePermission("project:delete")(req, res, async () => {
    try {
      const projectService = req.scope.resolve("projectModuleService") as any
      await projectService.softDeleteProject(req.params.id)
      res.status(204).send()
    } catch (err) {
      next(err)
    }
  })
}
