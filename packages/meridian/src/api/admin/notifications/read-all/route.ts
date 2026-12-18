import type { Response } from "express"

export const POST = async (req: any, res: Response) => {
  const notifService = req.scope.resolve("notificationModuleService") as any
  const userId = req.user?.id
  if (!userId) { res.status(401).json({ error: { message: "Unauthorized" } }); return }
  const workspaceId = typeof req.query.workspace_id === "string" && req.query.workspace_id ? req.query.workspace_id : undefined
  await notifService.markAllAsRead(userId, workspaceId)
  res.json({ ok: true })
}
