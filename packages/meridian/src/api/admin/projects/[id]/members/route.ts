import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { requireProjectManage } from "../../../../utils/project-access.js"
import { EVENTS, PROJECT_ROLES } from "@meridianjs/types"

export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission("project:manage_access")(req, res, async () => {
    try {
      const projectMemberService = req.scope.resolve("projectMemberModuleService") as any
      const projectService = req.scope.resolve("projectModuleService") as any
      const eventBus = req.scope.resolve("eventBus") as any
      const { user_id, role } = req.body

      if (!user_id) {
        res.status(400).json({ error: { message: "user_id is required" } })
        return
      }

      if (role !== undefined && !Object.values(PROJECT_ROLES).includes(role)) {
        res.status(400).json({ error: { message: `role must be one of: ${Object.values(PROJECT_ROLES).join(", ")}` } })
        return
      }
      const project = await requireProjectManage(req, res)
      if (!project) return

      await projectMemberService.ensureProjectMember(project.id, user_id, role ?? PROJECT_ROLES.MEMBER)

      await eventBus.emit({
        name: EVENTS.PROJECT_MEMBER_ADDED,
        data: {
          project_id: project.id,
          project_name: project.name,
          workspace_id: project.workspace_id,
          user_id,
          actor_id: req.user?.id ?? "system",
        },
      }).catch(() => {})

      const activityService = req.scope.resolve("activityModuleService") as any
      await activityService.recordActivity({
        entity_type: "project", entity_id: project.id,
        actor_id: req.user?.id ?? "system", action: "member_added",
        workspace_id: project.workspace_id,
        changes: { user_id: { from: null, to: user_id }, role: { from: null, to: role ?? PROJECT_ROLES.MEMBER } },
      }).catch(() => {})

      res.status(201).json({ ok: true })
    } catch (err) {
      next(err)
    }
  })
}
