import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query"
import { api } from "../client"

export type Billing = "retainer" | "fixed" | "tm"

export interface MemberHours { user_id: string; used: number; limit: number | null; pct: number | null }

export interface HoursSummary {
  period: { key: string; from: string | null; to: string | null }
  base: number | null
  carried: number
  allocated: number | null
  used: number
  remaining: number | null
  pct: number | null
  members: MemberHours[]
  history: { month: string; used: number; allocated: number | null }[]
}

export interface Budget {
  project_id: string
  billing: Billing
  amount: number | null
  billing_rate: number | null
  alert_threshold_pct: number
  currency: string
}

export interface MoneySummary {
  revenue: number | null
  planned_cost: number
  labour_cost: number
  expenses: number
  actual_cost: number
  profit: number | null
  margin_pct: number | null
  budget: number | null
  budget_used_pct: number | null
  budget_remaining: number | null
}

export interface ProjectFinance {
  project_id: string
  month: string
  hours: HoursSummary
  budget?: Budget | null
  money?: MoneySummary
  cost_lines?: { user_id: string; hours: number; cost: number }[]
  access: { money: boolean; cost_lines: boolean; manage: boolean; request_change: boolean; edit_limits: boolean }
}

export interface Expense { id: string; project_id: string; amount: number; date: string; description: string; created_by: string | null; created_at: string }

export interface ChangeRequest {
  id: string
  project_id: string
  requested_by: string
  current_amount: number | null
  requested_amount: number
  reason: string
  status: "pending" | "approved" | "rejected"
  decided_by: string | null
  decided_at: string | null
  decision_note: string | null
  created_at: string
  project_name?: string | null
  project_identifier?: string | null
}

const keys = {
  all: ["project-finance"] as const,
  project: (id: string) => ["project-finance", id] as const,
}

export function useProjectFinance(projectId: string | undefined, month?: string) {
  return useQuery({
    queryKey: [...keys.project(projectId ?? ""), "summary", month ?? "current"],
    queryFn: () => api.get<ProjectFinance>(`/admin/projects/${projectId}/finance${month ? `?month=${month}` : ""}`),
    enabled: !!projectId,
    placeholderData: keepPreviousData,
  })
}

export function useProjectExpenses(projectId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: [...keys.project(projectId ?? ""), "expenses"],
    queryFn: () => api.get<{ expenses: Expense[] }>(`/admin/projects/${projectId}/expenses`).then((r) => r.expenses),
    enabled: !!projectId && enabled,
  })
}

export function useProjectChangeRequests(projectId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: [...keys.project(projectId ?? ""), "change-requests"],
    queryFn: () => api.get<{ requests: ChangeRequest[] }>(`/admin/projects/${projectId}/budget-change-requests`).then((r) => r.requests),
    enabled: !!projectId && enabled,
  })
}

/** Every mutation here changes the figures, so all project-finance queries refetch. */
function useFinanceMutation<TVars>(fn: (v: TVars) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }) })
}

export const useSaveBudget = (projectId: string) =>
  useFinanceMutation((b: Omit<Budget, "project_id" | "currency"> & { currency?: string }) => api.put(`/admin/projects/${projectId}/budget`, b))

export const useAddExpense = (projectId: string) =>
  useFinanceMutation((e: { amount: number; date: string; description: string }) => api.post(`/admin/projects/${projectId}/expenses`, e))

export const useDeleteExpense = (projectId: string) =>
  useFinanceMutation((id: string) => api.delete(`/admin/projects/${projectId}/expenses/${id}`))

export const useSaveHoursLimits = (projectId: string) =>
  useFinanceMutation((limits: { user_id: string; hours: number }[]) => api.put(`/admin/projects/${projectId}/hours-limits`, { limits }))

export const useRequestBudgetChange = (projectId: string) =>
  useFinanceMutation((r: { requested_amount: number; reason: string }) => api.post(`/admin/projects/${projectId}/budget-change-requests`, r))

export function usePendingChangeRequests(enabled = true) {
  return useQuery({
    queryKey: [...keys.all, "queue"],
    queryFn: () => api.get<{ requests: ChangeRequest[] }>("/admin/finance/budget-change-requests?status=all").then((r) => r.requests),
    enabled,
  })
}

export const useDecideChangeRequest = () =>
  useFinanceMutation(({ id, ...body }: { id: string; decision: "approved" | "rejected"; note?: string }) =>
    api.post(`/admin/finance/budget-change-requests/${id}`, body))
