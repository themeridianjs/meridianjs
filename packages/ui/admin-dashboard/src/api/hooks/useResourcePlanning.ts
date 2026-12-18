import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query"
import { api } from "../client"

export interface WeekCell {
  week: string
  capacity: number
  allocated: number
  /** null when the person has no working hours that week (holidays, leave) */
  load_pct: number | null
}

export interface Allocation {
  id: string
  user_id: string
  project_id: string
  project_name: string | null
  start_date: string
  end_date: string
  hours_per_week: number
  note: string | null
  editable: boolean
}

export interface PlanningPerson {
  user_id: string
  name: string
  avatar_url: string | null
  designation: string | null
  department: string | null
  weeks: WeekCell[]
  allocations: Allocation[]
}

export interface PlanningProject {
  id: string
  name: string
  identifier: string
  workspace_id: string
  can_allocate: boolean
}

export interface PlanningGrid {
  from: string
  to: string
  weeks: string[]
  hours_per_day: number
  people: PlanningPerson[]
  departments: string[]
  projects: PlanningProject[]
}

export interface GridQuery {
  from: string
  to: string
  department?: string
  project_id?: string
  workspace_id?: string
}

export interface AllocationInput {
  user_id: string
  project_id: string
  start_date: string
  end_date: string
  hours_per_week: number
  note?: string | null
}

const KEY = ["resource-planning"] as const

export function usePlanningGrid(q: GridQuery) {
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => !!v) as [string, string][]).toString()
  return useQuery({
    queryKey: [...KEY, "grid", qs],
    queryFn: () => api.get<PlanningGrid>(`/admin/resource-planning/grid?${qs}`),
    placeholderData: keepPreviousData,
  })
}

export function useSaveAllocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: AllocationInput & { id?: string }) =>
      id
        ? api.put(`/admin/resource-planning/allocations/${id}`, { ...data, user_id: undefined })
        : api.post("/admin/resource-planning/allocations", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteAllocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/admin/resource-planning/allocations/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}
