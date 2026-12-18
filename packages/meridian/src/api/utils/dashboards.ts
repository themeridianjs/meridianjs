import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { toYmd } from "@meridianjs/finance"
import { managedProjectIds } from "./project-finance.js"

const DONE = new Set(["completed", "cancelled"])

/** Active projects on the PM dashboard: all for org-wide viewers, else the ones the caller manages; null = no dashboard. */
export async function pmProjects(req: any): Promise<any[] | null> {
  const projects: any[] = await (req.scope.resolve("projectModuleService") as any).listProjects({ status: "active" }, { limit: 100000, orderBy: { name: "ASC" } })
  if (can(req, PERMISSIONS.ORG_VIEW_ALL)) return projects
  const mine = await managedProjectIds(req, projects)
  return mine.size ? projects.filter((p) => mine.has(p.id)) : null
}

/** `${project_id}:${status key}` of every done (completed / cancelled) status of these projects. */
export async function doneStatusKeys(scope: any, projectIds: string[]): Promise<Set<string>> {
  const done = new Set<string>()
  if (!projectIds.length) return done
  const statuses: any[] = await (scope.resolve("projectModuleService") as any)
    .listProjectStatuss({ project_id: { $in: projectIds } }, { limit: 100000 })
  for (const s of statuses) if (DONE.has(s.category)) done.add(`${s.project_id}:${s.key}`)
  return done
}

export const isDone = (done: Set<string>, issue: { project_id: string; status: string }) =>
  done.has(`${issue.project_id}:${issue.status}`)

/** Open and overdue (open, due before today) issue counts per project. */
export async function issueCounts(scope: any, projectIds: string[], today: string, done: Set<string>) {
  const rows = await (scope.resolve("issueModuleService") as any).countIssuesByStatus({ project_ids: projectIds, today })
  const out = new Map<string, { open: number; overdue: number }>()
  for (const id of projectIds) out.set(id, { open: 0, overdue: 0 })
  for (const r of rows as any[]) {
    if (isDone(done, r)) continue
    const c = out.get(r.project_id)!
    c.open += r.total
    c.overdue += r.overdue
  }
  return out
}

/** Open issues of these projects due on or before `to` (YYYY-MM-DD), earliest first. */
export async function openIssuesDueBy(scope: any, projectIds: string[], to: string, done: Set<string>, from?: string) {
  if (!projectIds.length) return []
  const due: Record<string, unknown> = { $lte: to, $ne: null }
  if (from) due.$gte = from
  const issues: any[] = await (scope.resolve("issueModuleService") as any)
    .listIssues({ project_id: { $in: projectIds }, due_date: due }, { limit: 2000, orderBy: { due_date: "ASC" } })
  return issues.filter((i) => !isDone(done, i))
}

export const fullName = (u: any) => (u ? [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email : "Unknown")

export function issueRow(i: any, project?: any, workspace?: any) {
  return {
    id: i.id,
    identifier: i.identifier,
    title: i.title,
    priority: i.priority,
    status: i.status,
    due_date: i.due_date ? toYmd(i.due_date) : null,
    project_id: i.project_id,
    project_identifier: project?.identifier ?? null,
    project_name: project?.name ?? null,
    workspace_id: i.workspace_id,
    workspace_slug: workspace?.slug ?? null,
  }
}
