/** Issues assigned to the caller in the given workspaces, enriched with `_project` and `_status` (incl. category). */
export async function loadMyTasks(
  req: any,
  accessibleWsIds: string[],
  filters: { priority?: string[]; type?: string[] } = {},
): Promise<any[]> {
  if (!accessibleWsIds.length || !req.user?.id) return []
  const issueService = req.scope.resolve("issueModuleService") as any
  const projectService = req.scope.resolve("projectModuleService") as any
  const wsFilter = accessibleWsIds.length === 1 ? accessibleWsIds[0] : { $in: accessibleWsIds }

  // Build DB filters — push priority/type into query instead of post-filtering
  const issueFilters: Record<string, unknown> = { workspace_id: wsFilter, assignee_ids: { $contains: req.user.id } }
  if (filters.priority?.length) {
    const priorities = filters.priority
    issueFilters.priority = priorities.length === 1 ? priorities[0] : { $in: priorities }
  }
  if (filters.type?.length) {
    const types = filters.type
    issueFilters.type = types.length === 1 ? types[0] : { $in: types }
  }

  // Fetch the COMPLETE assigned set in batches — counts and the JS category
  // filter below must operate on all rows, not a truncated window.
  const BATCH = 500
  const HARD_CAP = 5000
  let issues: any[] = []
  let dbCount = 0
  do {
    const [batch, total] = await issueService.listAndCountIssues(
      issueFilters,
      { limit: BATCH, offset: issues.length, orderBy: { updated_at: "DESC" } }
    )
    dbCount = total
    issues = issues.concat(batch)
    if (batch.length === 0) break
  } while (issues.length < dbCount && issues.length < HARD_CAP)

  // Collect unique project IDs for enrichment
  const projectIds = [...new Set(issues.map((i: any) => i.project_id))] as string[]

  // Batch-fetch projects and their statuses
  const projectMap = new Map<string, { name: string; identifier: string }>()
  const statusMap = new Map<string, { name: string; color: string; category: string }>()

  if (projectIds.length > 0) {
    const [projects] = await projectService.listAndCountProjects(
      { id: { $in: projectIds } },
      { limit: projectIds.length }
    )
    for (const p of projects) {
      projectMap.set(p.id, { name: p.name, identifier: p.identifier })
    }

    // Batch-fetch statuses for all projects in one query
    try {
      const allStatuses = await projectService.listProjectStatuss(
        { project_id: projectIds.length === 1 ? projectIds[0] : { $in: projectIds } },
        { limit: projectIds.length * 50 }
      )
      for (const s of allStatuses) {
        statusMap.set(`${s.project_id}:${s.key}`, { name: s.name, color: s.color, category: s.category })
      }
    } catch {
      // Projects may not have custom statuses
    }
  }

  // Enrich issues
  const enriched = issues.map((issue: any) => {
    const proj = projectMap.get(issue.project_id)
    const status = statusMap.get(`${issue.project_id}:${issue.status}`)
    return {
      ...issue,
      _project: proj ?? null,
      _status: status ?? { name: issue.status, color: "#94a3b8", category: "backlog" },
    }
  })
  return enriched
}
