import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "../client"

export interface SalaryRow {
  user_id: string
  name: string
  email: string
  avatar_url: string | null
  designation: string | null
  monthly_salary: number | null
  currency: string | null
  effective_from: string | null
  hourly_cost: number | null
}

export interface SalaryHistoryEntry {
  id: string
  monthly_salary: number
  currency: string
  effective_from: string
}

export function useSalaries() {
  return useQuery({
    queryKey: ["finance", "salaries"],
    queryFn: () => api.get<{ salaries: SalaryRow[]; working_days: number; hours_per_day: number }>("/admin/finance/salaries"),
  })
}

export function useSalaryHistory(userId: string | null) {
  return useQuery({
    queryKey: ["finance", "salaries", userId],
    queryFn: () => api.get<{ history: SalaryHistoryEntry[] }>(`/admin/finance/salaries/${userId}`),
    select: (d) => d.history,
    enabled: !!userId,
  })
}

export function useSetSalary() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, ...data }: { userId: string; monthly_salary: number; effective_from: string }) =>
      api.put(`/admin/finance/salaries/${userId}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["finance", "salaries"] }),
  })
}
