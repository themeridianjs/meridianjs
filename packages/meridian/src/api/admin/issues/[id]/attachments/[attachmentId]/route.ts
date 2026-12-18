import type { Response } from "express"
import { requirePermission } from "@meridianjs/auth"
import { assertIssueAccess } from "../../../../../utils/issue-access.js"
import { isGlobalAdmin } from "../../../../../utils/project-access.js"
import { managesProject } from "../../../../../utils/project-finance.js"
import { deleteUpload } from "../../../../../../utils/upload.js"

export const DELETE = async (req: any, res: Response) => {
  requirePermission("issue:update")(req, res, async () => {
    const issue = await assertIssueAccess(req, res)
    if (!issue) return
    const issueService = req.scope.resolve("issueModuleService") as any
    const repo = req.scope.resolve("attachmentRepository") as any
    const attachment = await repo.findOne({ id: req.params.attachmentId })
    if (!attachment) {
      res.status(404).json({ error: { message: "Attachment not found" } })
      return
    }

    // Verify the attachment belongs to the issue referenced in the URL (IDOR cross-reference)
    if (attachment.issue_id !== req.params.id) {
      res.status(403).json({ error: { message: "Forbidden" } })
      return
    }

    // Uploader, global admin, or the project's manager may delete
    let allowed = isGlobalAdmin(req) || attachment.uploader_id === req.user?.id
    if (!allowed && issue.project_id) {
      const project = await req.scope.resolve("projectModuleService").retrieveProject(issue.project_id).catch(() => null)
      allowed = !!project && (await managesProject(req, project))
    }
    if (!allowed) {
      res.status(403).json({ error: { message: "Forbidden" } })
      return
    }

    await issueService.deleteAttachment(req.params.attachmentId)
    await deleteUpload(req, attachment.url) // local (path-guarded) or S3
    res.json({ attachment })
  })
}
