import { useQuery, keepPreviousData } from "@tanstack/react-query"
import { api } from "../client"

export interface DashIssue {
  id: string
  identifier: string
  title: string
  priority: string
  status: string
  due_date: string | null
  project_id: string
  project_identifier: string | null
  project_name: string | null
  workspace_slug: string | null
}

export interface DashTask {
  id: string
  identifier: string
  title: string
  priority: string
  due_date: string | null
  status: { name: string; color: string; category: string }
  project: { name: string; identifier: string } | null
  workspace_slug: string | null
}

export type TaskGroup = "overdue" | "due_soon" | "todo" | "blocked"

export interface Overview {
  today: string
  tasks: Record<TaskGroup, { count: number; items: DashTask[] }>
  snapshot: {
    active_clients: number
    active_projects: number
    overdue_tickets: number
    open_tickets: number
    utilisation_pct?: number | null
    logged_hours?: number
    capacity_hours?: number
  }
  finance: null | {
    month: string
    currency: string
    revenue: number
    cost: number
    profit: number
    margin_pct: number | null
    over_budget: { project_id: string; name: string; identifier: string; workspace_slug: string | null; budget_used_pct: number; actual_cost: number; budget: number | null }[]
  }
  alerts: {
    at_risk: DashIssue[]
    at_risk_total: number
    ending_projects: { project_id: string; name: string; identifier: string; workspace_slug: string | null; end_date: string; open: number }[]
    overloaded: { user_id: string; name: string; department: string | null; week: string; load_pct: number; allocated: number; capacity: number }[]
    overloaded_total: number
  }
  can_view_pm: boolean
}

export interface PmMoney {
  revenue: number | null
  actual_cost: number
  expenses: number
  profit: number | null
  margin_pct: number | null
  budget_used_pct?: number | null
}

export interface PmProject {
  id: string
  name: string
  identifier: string
  workspace_id: string
  workspace_slug: string | null
  project_type: "retainer" | "fixed" | "tm" | null
  hours: { used: number; allocated: number | null; pct: number | null; period: { key: string } }
  hours_month: number
  hours_total: number
  members: { user_id: string; name: string; hours: number; limit: number | null; pct: number | null }[]
  open: number
  overdue: number
  money: PmMoney | null
  /** "month" for retainers; "lifetime" for fixed and T&M (the contract so far) */
  money_period: "month" | "lifetime"
  near_exhaustion: boolean
  exhausted: boolean
}

export interface PmClient {
  workspace_id: string
  workspace_slug: string | null
  name: string
  engagement: "retainer" | "project" | null
  projects: number
  hours_month: number
  hours_total: number
  hours_used: number
  hours_allocated: number | null
  open: number
  overdue: number
  /** Retainer projects, for the selected month */
  money: PmMoney | null
  /** Fixed and T&M projects, whole contract so far */
  money_lifetime: PmMoney | null
  near_exhaustion: boolean
}

export interface PmDashboard {
  can_view: boolean
  month: string
  today: string
  currency: string
  shows_money: boolean
  clients: PmClient[]
  projects: PmProject[]
  alerts: { kind: string; level: number; label: string; project_id: string; project_name: string | null; project_identifier: string | null; workspace_slug: string | null; period_key: string }[]
  overdue_issues: DashIssue[]
  overdue_total: number
}

export function useOverview() {
  return useQuery({
    queryKey: ["dashboards", "overview"],
    queryFn: () => api.get<Overview>("/admin/dashboards/overview"),
  })
}

export function usePmDashboard(month: string, enabled = true) {
  return useQuery({
    queryKey: ["dashboards", "pm", month],
    queryFn: () => api.get<PmDashboard>(`/admin/dashboards/pm?month=${month}`),
    enabled,
    placeholderData: keepPreviousData,
  })
}
