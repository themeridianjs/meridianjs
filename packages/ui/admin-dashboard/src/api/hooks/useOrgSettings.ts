import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "../client"
import { buildQuery } from "@/lib/buildQuery"

export interface WorkingDays {
  mon: boolean
  tue: boolean
  wed: boolean
  thu: boolean
  fri: boolean
  sat: boolean
  sun: boolean
}

export interface OrgCalendar {
  working_days: WorkingDays | null
  timezone: string | null
  hours_per_day: number
  working_days_mode: "calendar" | "fixed"
  fixed_working_days: number | null
}

export interface OrgHoliday {
  id: string
  name: string
  date: string
  recurring: boolean
}

const DEFAULT_WORKING_DAYS: WorkingDays = {
  mon: true,
  tue: true,
  wed: true,
  thu: true,
  fri: true,
  sat: false,
  sun: false,
}

export function useOrgCalendar() {
  return useQuery({
    queryKey: ["org", "calendar"],
    queryFn: () => api.get<OrgCalendar>("/admin/org/calendar"),
    select: (data) => ({ ...data, working_days: data.working_days ?? DEFAULT_WORKING_DAYS }),
  })
}

export function useUpdateOrgCalendar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<OrgCalendar>) =>
      api.put<OrgCalendar>("/admin/org/calendar", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org", "calendar"] })
      qc.invalidateQueries({ queryKey: ["finance", "salaries"] }) // hourly cost depends on the calendar
    },
  })
}

export function useHolidays(year?: number) {
  const y = year ?? new Date().getFullYear()
  return useQuery({
    queryKey: ["org", "holidays", y],
    queryFn: () => api.get<{ holidays: OrgHoliday[]; count: number }>(`/admin/org/holidays${buildQuery({ year: y })}`),
    select: (data) => data.holidays,
  })
}

export function useCreateHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { name: string; date: string; recurring: boolean }) =>
      api.post<{ holiday: OrgHoliday }>("/admin/org/holidays", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org", "holidays"] })
    },
  })
}

export function useUpdateHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; name?: string; date?: string; recurring?: boolean }) =>
      api.put<{ holiday: OrgHoliday }>(`/admin/org/holidays/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org", "holidays"] })
    },
  })
}

export function useDeleteHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/admin/org/holidays/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org", "holidays"] })
    },
  })
}
