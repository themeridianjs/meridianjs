import { useQuery, keepPreviousData } from "@tanstack/react-query"
import { api } from "../client"

export type ProfitLevel = "project" | "client" | "department" | "individual" | "agency"

export interface ProfitRow {
  key: string | null
  label: string
  hours: number
  revenue: number
  labour_cost: number
  expenses: number
  actual_cost: number
  profit: number
  margin_pct: number | null
  missing_revenue: boolean
  flag?: "no_budget" | "no_dates"
  identifier?: string | null
  client_name?: string | null
  department?: string | null
}

export interface Profitability {
  level: ProfitLevel
  from: string
  to: string
  currency: string
  mixed_currency: boolean
  rows: ProfitRow[]
  total: ProfitRow
  levels: ProfitLevel[]
}

export function useProfitability(level: ProfitLevel, from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ["finance", "profitability", level, from, to],
    queryFn: () => api.get<Profitability>(`/admin/finance/profitability?level=${level}&from=${from}&to=${to}`),
    enabled,
    placeholderData: keepPreviousData,
  })
}
