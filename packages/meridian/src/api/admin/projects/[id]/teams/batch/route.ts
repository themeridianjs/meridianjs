import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { requireProjectManage } from "../../../../../utils/project-access.js"

export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission("project:manage_access")(req, res, async () => {
    try {
      const projectMemberService = req.scope.resolve("projectMemberModuleService") as any
      const projectService = req.scope.resolve("projectModuleService") as any
      const activityService = req.scope.resolve("activityModuleService") as any

      const { team_ids } = req.body

      if (!Array.isArray(team_ids) || team_ids.length === 0) {
        res.status(400).json({ error: { message: "team_ids must be a non-empty array" } })
        return
      }

      const project = await requireProjectManage(req, res)
      if (!project) return

      let added = 0
      let skipped = 0

      for (const teamId of team_ids) {
        try {
          await projectMemberService.ensureProjectTeam(project.id, teamId)
          added++
        } catch {
          skipped++
          continue
        }

        await activityService.recordActivity({
          entity_type: "project",
          entity_id: project.id,
          actor_id: req.user?.id ?? "system",
          action: "team_added",
          workspace_id: project.workspace_id,
          changes: { team_id: { from: null, to: teamId } },
        }).catch(() => {})
      }

      res.status(201).json({ added, skipped })
    } catch (err) {
      next(err)
    }
  })
}
