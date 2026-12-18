import { MeridianService, getContextEm } from "@meridianjs/framework-utils"
import type { MeridianContainer } from "@meridianjs/types"
import { aggregateTimeLogs, type TimeLogUserGroup, type TimeLogProjectGroup } from "./reporting.js"
import IssueModel from "./models/issue.js"
import CommentModel from "./models/comment.js"
import AttachmentModel from "./models/attachment.js"
import TimeLogModel from "./models/time-log.js"
import TaskListModel from "./models/task-list.js"

export interface CreateIssueInput {
  title: string
  project_id: string
  workspace_id: string
  description?: string
  type?: string
  priority?: string
  status?: string
  assignee_ids?: string[]
  reporter_id?: string
  parent_id?: string | null
  start_date?: Date | null
  due_date?: Date
  estimate?: number
  sprint_id?: string | null
  task_list_id?: string | null
  recurrence_frequency?: "weekly" | "monthly" | null
  recurrence_end_date?: Date | null
  next_occurrence_date?: Date | null
  recurrence_source_id?: string | null
  depends_on_ids?: string[] | null
  related_to_ids?: string[] | null
}

export interface CreateAttachmentInput {
  issue_id: string
  comment_id?: string | null
  filename: string
  original_name: string
  mime_type: string
  size: number
  url: string
  uploader_id: string
  workspace_id: string
}

export interface CreateManualTimeLogInput {
  issue_id: string
  user_id: string
  workspace_id: string
  project_id?: string
  duration_minutes: number
  description?: string
  logged_date?: Date
}

export class IssueModuleService extends MeridianService({
  Issue: IssueModel,
  Comment: CommentModel,
  Attachment: AttachmentModel,
  TimeLog: TimeLogModel,
  TaskList: TaskListModel,
}) {
  private readonly container: MeridianContainer

  constructor(container: MeridianContainer) {
    super(container)
    this.container = container
  }

  /**
   * Create an issue with an auto-generated sequential identifier (e.g. PROJ-42).
   * Looks up the project to get its identifier prefix, then assigns the next number.
   */
  async createIssueInProject(input: CreateIssueInput): Promise<any> {
    const issueRepo = this.container.resolve<any>("issueRepository")
    const projectService = this.container.resolve<any>("projectModuleService")

    const project = await projectService.retrieveProject(input.project_id)
    if (!project) {
      throw Object.assign(new Error(`Project ${input.project_id} not found`), { status: 404 })
    }

    if (input.parent_id) {
      const config = this.container.resolve("config") as any
      const maxDepth: number = config?.projectConfig?.maxChildIssueDepth ?? 1

      let depth = 1
      let currentParentId: string | null = input.parent_id
      while (currentParentId) {
        const parent: any = await issueRepo.findOne({ id: currentParentId })
        if (!parent) break
        currentParentId = parent.parent_id ?? null
        if (currentParentId) depth++
        if (depth > maxDepth) {
          throw Object.assign(
            new Error(`Child issues are limited to ${maxDepth} level(s) deep`),
            { status: 400 }
          )
        }
      }
    }

    // Assign the next sequential number for this project. Because two concurrent
    // creates can read the same max, the unique (project_id, number) index is the
    // source of truth: on a 23505 violation we re-read the max and retry.
    const MAX_ATTEMPTS = 10
    for (let attempt = 1; ; attempt++) {
      const [highest] = await issueRepo.find(
        { project_id: input.project_id },
        { orderBy: { number: "DESC" }, limit: 1 }
      )
      const maxNumber = (highest as any)?.number ?? 0
      const nextNumber = maxNumber + 1
      const identifier = `${project.identifier}-${nextNumber}`

      const issue = issueRepo.create({
        ...input,
        number: nextNumber,
        identifier,
        type: input.type ?? "task",
        priority: input.priority ?? "none",
        status: input.status ?? "backlog",
      })

      try {
        await issueRepo.persistAndFlush(issue)
        return issue
      } catch (err: any) {
        // 23505 = Postgres unique_violation. Anything else is a real error.
        const code = err?.code ?? err?.cause?.code
        if (code !== "23505" || attempt >= MAX_ATTEMPTS) throw err
        // Drop the poisoned entity from the identity map before retrying, then
        // back off a jittered few ms to de-synchronize concurrent creators.
        issueRepo.clear?.()
        await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 15) + attempt * 5))
      }
    }
  }

  /**
   * Bulk-reassign every issue in a project from one workspace to another in a
   * single UPDATE. Returns the affected row count. Used by project transfer —
   * replaces a per-issue update loop that silently capped at 10k rows.
   */
  async reassignProjectIssuesWorkspace(
    projectId: string,
    fromWorkspaceId: string,
    toWorkspaceId: string
  ): Promise<number> {
    const repo = this.container.resolve<any>("issueRepository")
    return repo.nativeUpdate(
      { project_id: projectId, workspace_id: fromWorkspaceId },
      { workspace_id: toWorkspaceId, updated_at: new Date() }
    )
  }

  /** Return all template issues whose next_occurrence_date is due (≤ end of today). */
  async listDueRecurringIssues(): Promise<any[]> {
    const repo = this.container.resolve<any>("issueRepository")
    const endOfToday = new Date()
    endOfToday.setHours(23, 59, 59, 999)
    return repo.find({
      recurrence_frequency: { $ne: null },
      next_occurrence_date: { $ne: null, $lte: endOfToday },
      deleted_at: null,
    })
  }

  /**
   * Moves a template's next_occurrence_date from `prev` to `next` only if it is still `prev`.
   * Returns true for the one caller that won (other processes running the same job get false).
   */
  async claimRecurrence(id: string, prev: Date, next: Date | null): Promise<boolean> {
    const repo = this.container.resolve<any>("issueRepository")
    const n = await repo.nativeUpdate({ id, next_occurrence_date: prev, deleted_at: null }, { next_occurrence_date: next })
    return n === 1
  }

  /** List issues for a project with optional filters. */
  async listIssuesByProject(
    projectId: string,
    filters: { status?: string; type?: string } = {},
    options: { limit?: number; offset?: number } = {}
  ): Promise<any[]> {
    const repo = this.container.resolve<any>("issueRepository")
    return repo.find(
      { project_id: projectId, deleted_at: null, ...filters },
      { limit: options.limit ?? 50, offset: options.offset ?? 0 }
    )
  }

  /** List all comments for an issue. */
  async listCommentsByIssue(issueId: string): Promise<any[]> {
    const repo = this.container.resolve<any>("commentRepository")
    return repo.find({ issue_id: issueId, deleted_at: null }, { orderBy: { created_at: "DESC" } })
  }

  /** Add a comment to an issue. */
  async createComment(input: {
    issue_id: string
    body: string
    author_id: string
  }): Promise<any> {
    const repo = this.container.resolve<any>("commentRepository")
    const comment = repo.create(input)
    await repo.persistAndFlush(comment)
    return comment
  }

  // ---------------------------------------------------------------------------
  // Attachments
  // ---------------------------------------------------------------------------

  /** List all attachments for an issue, ordered by creation date. */
  async listAttachmentsByIssue(issueId: string): Promise<any[]> {
    const repo = this.container.resolve<any>("attachmentRepository")
    return repo.find({ issue_id: issueId }, { orderBy: { created_at: "ASC" } })
  }

  /** Persist an attachment record after the file has been stored on disk. */
  async createAttachment(input: CreateAttachmentInput): Promise<any> {
    const repo = this.container.resolve<any>("attachmentRepository")
    const attachment = repo.create(input)
    await repo.persistAndFlush(attachment)
    return attachment
  }

  /** Delete an attachment record by ID. The caller is responsible for removing the file. */
  async deleteAttachment(attachmentId: string): Promise<any> {
    const repo = this.container.resolve<any>("attachmentRepository")
    const attachment = await repo.findOne({ id: attachmentId })
    if (!attachment) {
      throw Object.assign(new Error(`Attachment ${attachmentId} not found`), { status: 404 })
    }
    await repo.removeAndFlush(attachment)
    return attachment
  }

  // ---------------------------------------------------------------------------
  // Time Logging
  // ---------------------------------------------------------------------------

  /** List all time log entries for an issue, newest first. */
  async listTimeLogsByIssue(issueId: string): Promise<any[]> {
    const repo = this.container.resolve<any>("timeLogRepository")
    return repo.find({ issue_id: issueId }, { orderBy: { created_at: "DESC" } })
  }

  /** Create a manual time log entry with an explicit duration. */
  async createManualTimeLog(input: CreateManualTimeLogInput): Promise<any> {
    const repo = this.container.resolve<any>("timeLogRepository")
    const entry = repo.create({
      ...input,
      source: "manual",
      logged_date: input.logged_date ?? new Date(),
    })
    await repo.persistAndFlush(entry)
    return entry
  }

  /**
   * Start a timer for a user on an issue.
   * Auto-stops any existing running timer for this user (on any issue).
   * Returns `{ entry, stoppedEntry }` where `stoppedEntry` is the previously running timer (if any).
   */
  async startTimer(issueId: string, userId: string, workspaceId: string, projectId?: string): Promise<{ entry: any; stoppedEntry: any | null }> {
    // Auto-stop any running timer for this user
    const stoppedEntry = await this.stopTimerForUser(userId)

    const repo = this.container.resolve<any>("timeLogRepository")
    const entry = repo.create({
      issue_id: issueId,
      user_id: userId,
      workspace_id: workspaceId,
      project_id: projectId ?? null,
      source: "timer",
      started_at: new Date(),
    })
    await repo.persistAndFlush(entry)
    return { entry, stoppedEntry }
  }

  /**
   * Stop the active timer for a user on an issue.
   * Calculates duration from started_at and finalises the entry.
   */
  async stopTimer(issueId: string, userId: string): Promise<any> {
    const repo = this.container.resolve<any>("timeLogRepository")

    const active = await repo.findOne({
      issue_id: issueId,
      user_id: userId,
      started_at: { $ne: null },
      stopped_at: null,
    })
    if (!active) {
      throw Object.assign(
        new Error("No active timer found for this issue."),
        { status: 404 }
      )
    }

    const now = new Date()
    const durationMs = now.getTime() - new Date(active.started_at).getTime()
    const durationMinutes = Math.max(1, Math.round(durationMs / 60_000))

    active.stopped_at = now
    active.duration_minutes = durationMinutes
    active.logged_date = now
    await repo.persistAndFlush(active)
    return active
  }

  /** Return the running timer entry for a user on an issue, or null if none. */
  async getActiveTimer(issueId: string, userId: string): Promise<any | null> {
    const repo = this.container.resolve<any>("timeLogRepository")
    return repo.findOne({
      issue_id: issueId,
      user_id: userId,
      started_at: { $ne: null },
      stopped_at: null,
    }) ?? null
  }

  /** Query time logs for reporting — supports filtering by user, project, workspace, and date range.
   *  Each returned entry is enriched with `issue_identifier` and `issue_title`.
   *  Returns paginated results plus aggregates computed over the full filtered set. */
  /**
   * List time logs with full-set aggregates for the reporting pages.
   *
   * Invariants: `total_projects` counts distinct NON-null project_ids, while
   * `by_project` keeps a `project_id: null` bucket so that the sum of
   * `by_project[].total_minutes` always equals `total_minutes`.
   */
  /**
   * Logged minutes grouped by (user, project, day) for `from`..`to` (YYYY-MM-DD, inclusive), done in
   * SQL so roll-ups don't load every log. Projects come from the (non-deleted) issue, like the
   * reporting filter; days are bucketed in the server's time zone to match `toYmd`.
   */
  async aggregateTimeLogMinutes(filters: { from: string; to: string; project_ids?: string[]; tz?: string }): Promise<
    { user_id: string; project_id: string; date: string; minutes: number }[]
  > {
    if (filters.project_ids && !filters.project_ids.length) return []
    // Bucket days in the org's time zone (callers pass it); the server's is only a fallback
    const tz = filters.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
    const params: unknown[] = [tz, filters.from, filters.to]
    let projectFilter = ""
    if (filters.project_ids) {
      projectFilter = ` AND i.project_id IN (${filters.project_ids.map(() => "?").join(", ")})`
      params.push(...filters.project_ids)
    }
    const sql = `
      SELECT t.user_id, i.project_id, to_char(d.day, 'YYYY-MM-DD') AS date, SUM(t.duration_minutes)::int AS minutes
      FROM time_log t
      JOIN issue i ON i.id::text = t.issue_id AND i.deleted_at IS NULL
      CROSS JOIN LATERAL (SELECT (COALESCE(t.logged_date, t.started_at) AT TIME ZONE ?)::date AS day) d
      WHERE t.deleted_at IS NULL AND t.duration_minutes > 0
        AND d.day BETWEEN ?::date AND ?::date${projectFilter}
      GROUP BY t.user_id, i.project_id, d.day`
    const orm = this.container.resolve<any>("issueOrm")
    const rows: any[] = await getContextEm(orm).getConnection().execute(sql, params)
    return rows.map((r) => ({ user_id: r.user_id, project_id: r.project_id, date: r.date, minutes: Number(r.minutes) }))
  }

  /**
   * Issue counts per (project, status), with how many are overdue (`due_date` before `today`,
   * YYYY-MM-DD). Callers decide which statuses count as done from the project's status categories.
   */
  async countIssuesByStatus(filters: { project_ids: string[]; today: string }): Promise<
    { project_id: string; status: string; total: number; overdue: number }[]
  > {
    if (!filters.project_ids.length) return []
    const sql = `
      SELECT project_id, status, COUNT(*)::int AS total,
             (COUNT(*) FILTER (WHERE due_date IS NOT NULL AND due_date::date < ?::date))::int AS overdue
      FROM issue
      WHERE deleted_at IS NULL AND project_id IN (${filters.project_ids.map(() => "?").join(", ")})
      GROUP BY project_id, status`
    const orm = this.container.resolve<any>("issueOrm")
    const rows: any[] = await getContextEm(orm).getConnection().execute(sql, [filters.today, ...filters.project_ids])
    return rows.map((r) => ({ project_id: r.project_id, status: r.status, total: Number(r.total), overdue: Number(r.overdue) }))
  }

  async listTimeLogsForReporting(filters: {
    user_id?: string | string[]
    workspace_id?: string | string[]
    project_id?: string | string[]
    logged_date?: Record<string, unknown>
    limit?: number
    offset?: number
  }): Promise<{
    time_logs: any[]
    count: number
    total_minutes: number
    total_employees: number
    total_projects: number
    by_user: TimeLogUserGroup[]
    by_project: TimeLogProjectGroup[]
  }> {
    const repo = this.container.resolve<any>("timeLogRepository")
    const issueRepo = this.container.resolve<any>("issueRepository")
    const where: Record<string, unknown> = {}

    if (filters.user_id) {
      where.user_id = Array.isArray(filters.user_id) ? { $in: filters.user_id } : filters.user_id
    }
    if (filters.workspace_id) where.workspace_id = filters.workspace_id
    if (filters.logged_date) where.logged_date = filters.logged_date

    // For project filtering, resolve via issue IDs to catch logs without denormalized project_id
    let issueCache: Map<string, any> | null = null
    if (filters.project_id) {
      const projectIds = Array.isArray(filters.project_id) ? filters.project_id : [filters.project_id]
      const issues = await issueRepo.find({ project_id: { $in: projectIds }, deleted_at: null })
      if ((issues as any[]).length === 0) {
        return { time_logs: [], count: 0, total_minutes: 0, total_employees: 0, total_projects: 0, by_user: [], by_project: [] }
      }
      issueCache = new Map((issues as any[]).map((i: any) => [i.id, i]))
      where.issue_id = { $in: [...issueCache.keys()] }
    }

    // Fetch all matching logs for aggregation
    const allLogs: any[] = await repo.find(where, { orderBy: { logged_date: "DESC" } })
    if (allLogs.length === 0) {
      return { time_logs: [], count: 0, total_minutes: 0, total_employees: 0, total_projects: 0, by_user: [], by_project: [] }
    }

    // Compute aggregates over the full result set
    const { totalMinutes, employeeCount, projectCount, byUser, byProject } = aggregateTimeLogs(allLogs)

    // Apply pagination
    const limit = filters.limit ?? 200
    const offset = filters.offset ?? 0
    const paginatedLogs = allLogs.slice(offset, offset + limit)

    // Enrich with issue identifier + title (reuse cache if already loaded above)
    if (!issueCache) {
      const uniqueIssueIds = [...new Set(paginatedLogs.map((l: any) => l.issue_id))]
      const issues = await issueRepo.find({ id: { $in: uniqueIssueIds } })
      issueCache = new Map((issues as any[]).map((i: any) => [i.id, i]))
    }

    const enrichedLogs = paginatedLogs.map((l: any) => ({
      ...l,
      issue_identifier: issueCache!.get(l.issue_id)?.identifier ?? null,
      issue_title: issueCache!.get(l.issue_id)?.title ?? null,
    }))

    return {
      time_logs: enrichedLogs,
      count: allLogs.length,
      total_minutes: totalMinutes,
      total_employees: employeeCount,
      total_projects: projectCount,
      by_user: byUser,
      by_project: byProject,
    }
  }

  /** Retrieve a single time log entry by ID, or null if not found. */
  async retrieveTimeLog(id: string): Promise<any | null> {
    const repo = this.container.resolve<any>("timeLogRepository")
    return repo.findOne({ id }) ?? null
  }

  /** Update a time log entry (duration, description, logged_date). Rejects edits on running timers. */
  async updateTimeLog(id: string, data: { duration_minutes?: number; description?: string; logged_date?: Date }): Promise<any> {
    const repo = this.container.resolve<any>("timeLogRepository")
    const entry = await repo.findOne({ id })
    if (!entry) {
      throw Object.assign(new Error(`Time log entry ${id} not found`), { status: 404 })
    }
    if (entry.started_at && !entry.stopped_at) {
      throw Object.assign(new Error("Cannot edit a running timer. Stop it first."), { status: 400 })
    }
    if (data.duration_minutes !== undefined) entry.duration_minutes = data.duration_minutes
    if (data.description !== undefined) entry.description = data.description
    if (data.logged_date !== undefined) entry.logged_date = data.logged_date
    await repo.persistAndFlush(entry)
    return entry
  }

  /** Return the running timer for a user across ALL issues, or null if none. */
  async getActiveTimerForUser(userId: string): Promise<any | null> {
    const repo = this.container.resolve<any>("timeLogRepository")
    return repo.findOne({
      user_id: userId,
      started_at: { $ne: null },
      stopped_at: null,
    }) ?? null
  }

  /** Stop whatever timer is running for the user (any issue). Returns the stopped entry or null. */
  async stopTimerForUser(userId: string): Promise<any | null> {
    const repo = this.container.resolve<any>("timeLogRepository")
    const active = await repo.findOne({
      user_id: userId,
      started_at: { $ne: null },
      stopped_at: null,
    })
    if (!active) return null

    const now = new Date()
    const durationMs = now.getTime() - new Date(active.started_at).getTime()
    const durationMinutes = Math.max(1, Math.round(durationMs / 60_000))

    active.stopped_at = now
    active.duration_minutes = durationMinutes
    active.logged_date = now
    await repo.persistAndFlush(active)
    return active
  }

  /** Delete a time log entry by ID. */
  async deleteTimeLog(id: string): Promise<any> {
    const repo = this.container.resolve<any>("timeLogRepository")
    const entry = await repo.findOne({ id })
    if (!entry) {
      throw Object.assign(new Error(`Time log entry ${id} not found`), { status: 404 })
    }
    await repo.removeAndFlush(entry)
    return entry
  }

  // ---------------------------------------------------------------------------
  // Task Lists
  // ---------------------------------------------------------------------------

  /** List all task lists for a project, ordered by position. */
  async listTaskListsByProject(projectId: string): Promise<any[]> {
    const repo = this.container.resolve<any>("taskListRepository")
    return repo.find({ project_id: projectId }, { orderBy: { position: "ASC" } })
  }

  /** Create a task list for a project. Position defaults to max+1. */
  async createTaskList(input: { name: string; description?: string; project_id: string }): Promise<any> {
    const repo = this.container.resolve<any>("taskListRepository")
    const existing = await repo.find({ project_id: input.project_id })
    const maxPos = (existing as any[]).reduce((m: number, tl: any) => Math.max(m, tl.position ?? 0), -1)
    const taskList = repo.create({ ...input, position: maxPos + 1 })
    await repo.persistAndFlush(taskList)
    return taskList
  }

  /** Update a task list's name or description. */
  async updateTaskList(id: string, data: { name?: string; description?: string }): Promise<any> {
    const repo = this.container.resolve<any>("taskListRepository")
    const taskList = await repo.findOne({ id })
    if (!taskList) throw Object.assign(new Error(`TaskList ${id} not found`), { status: 404 })
    Object.assign(taskList, data)
    await repo.persistAndFlush(taskList)
    return taskList
  }

  /** Delete a task list by ID. Clears task_list_id on associated issues. */
  async deleteTaskList(id: string): Promise<any> {
    const taskListRepo = this.container.resolve<any>("taskListRepository")
    const issueRepo = this.container.resolve<any>("issueRepository")
    const taskList = await taskListRepo.findOne({ id })
    if (!taskList) throw Object.assign(new Error(`TaskList ${id} not found`), { status: 404 })
    // Clear task_list_id on all issues that belonged to this list
    const issues = await issueRepo.find({ task_list_id: id })
    for (const issue of issues as any[]) {
      issue.task_list_id = null
    }
    if ((issues as any[]).length > 0) await issueRepo.flush()
    await taskListRepo.removeAndFlush(taskList)
    return taskList
  }
}
