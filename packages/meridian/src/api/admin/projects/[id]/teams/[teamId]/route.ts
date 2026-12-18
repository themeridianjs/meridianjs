import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { requireProjectManage } from "../../../../../utils/project-access.js"

export const DELETE = async (req: any, res: Response, next: NextFunction) => {
  requirePermission("project:manage_access")(req, res, async () => {
    try {
      const projectMemberService = req.scope.resolve("projectMemberModuleService") as any
      const projectService = req.scope.resolve("projectModuleService") as any

      const project = await requireProjectManage(req, res)
      if (!project) return

      await projectMemberService.removeProjectTeam(project.id, req.params.teamId)

      const activityService = req.scope.resolve("activityModuleService") as any
      await activityService.recordActivity({
        entity_type: "project", entity_id: project.id,
        actor_id: req.user?.id ?? "system", action: "team_removed",
        workspace_id: project.workspace_id,
        changes: { team_id: { from: req.params.teamId, to: null } },
      }).catch(() => {})

      res.status(204).send()
    } catch (err) {
      next(err)
    }
  })
}
