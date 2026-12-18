import type { Response } from "express"
import { getAccessibleWorkspaceIds } from "../../../utils/workspace-access.js"
import { loadMyTasks } from "../../../utils/my-tasks.js"

export const GET = async (req: any, res: Response) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200)
  const offset = Number(req.query.offset) || 0

  const userId = req.user?.id
  if (!userId) {
    res.status(401).json({ error: { message: "Unauthorized" } })
    return
  }

  let accessibleWsIds = await getAccessibleWorkspaceIds(req)

  // If caller passed workspace_id filter, intersect with accessible IDs
  if (req.query.workspace_id) {
    const requested = (req.query.workspace_id as string).split(",").filter(Boolean)
    const accessibleSet = new Set(accessibleWsIds)
    accessibleWsIds = requested.filter((id) => accessibleSet.has(id))
  }

  if (accessibleWsIds.length === 0) {
    res.json({ issues: [], count: 0, limit, offset })
    return
  }

  const enriched = await loadMyTasks(req, accessibleWsIds, {
    priority: req.query.priority ? (req.query.priority as string).split(",").filter(Boolean) : undefined,
    type: req.query.type ? (req.query.type as string).split(",").filter(Boolean) : undefined,
  })

  // Per-category totals over the FULL enriched set — exact column counts
  // regardless of how many rows the client has paged in.
  const category_counts: Record<string, number> = {}
  for (const i of enriched) {
    category_counts[i._status.category] = (category_counts[i._status.category] ?? 0) + 1
  }

  // Apply category filter after enrichment
  if (req.query.category) {
    const categories = (req.query.category as string).split(",").filter(Boolean)
    const filtered = enriched.filter((i: any) => categories.includes(i._status.category))
    res.json({ issues: filtered.slice(offset, offset + limit), count: filtered.length, limit, offset, category_counts })
    return
  }

  const count = enriched.length
  res.json({ issues: enriched.slice(offset, offset + limit), count, limit, offset, category_counts })
}
