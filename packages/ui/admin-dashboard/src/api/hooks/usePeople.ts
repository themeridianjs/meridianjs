import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "../client"

export type AttendanceStatus = "present" | "leave" | "half_day_leave"
export type DisplayStatus = "on_leave" | "half_day_leave" | "checked_in" | "checked_out" | "yet_to_check_in" | "not_recorded" | "off_day"

export interface AttendanceDay {
  date: string
  status: AttendanceStatus | null
  check_in_at: string | null
  check_out_at: string | null
  note: string | null
  display: DisplayStatus
}

export interface PersonProfile {
  id: string
  name: string
  email: string
  avatar_url: string | null
  designation: string | null
  department: string | null
  app_role: string | null
  is_active: boolean
}

export const DISPLAY_LABELS: Record<DisplayStatus, string> = {
  on_leave: "On leave",
  half_day_leave: "Half-day leave",
  checked_in: "Checked in",
  checked_out: "Checked out",
  yet_to_check_in: "Yet to check in",
  not_recorded: "Not recorded",
  off_day: "Off day",
}

const keys = {
  person: (id: string) => ["people", id] as const,
  me: ["attendance", "me"] as const,
}

export function usePersonProfile(userId: string) {
  return useQuery({
    queryKey: keys.person(userId),
    queryFn: () => api.get<{ profile: PersonProfile; today: AttendanceDay; history: AttendanceDay[] }>(`/admin/users/${userId}/profile`),
    enabled: !!userId,
  })
}

/** Any attendance change refreshes profiles and the top-bar button. */
function useInvalidateAttendance() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ["people"] })
    qc.invalidateQueries({ queryKey: keys.me })
  }
}

export function useUpdateProfileField(userId: string, field: "designation" | "department") {
  const invalidate = useInvalidateAttendance()
  return useMutation({
    mutationFn: (value: string | null) => api.put(`/admin/users/${userId}/profile`, { [field]: value }),
    onSuccess: invalidate,
  })
}

export function useMyAttendance(enabled = true) {
  return useQuery({
    queryKey: keys.me,
    queryFn: () => api.get<{ day: AttendanceDay }>("/admin/attendance/me"),
    select: (d) => d.day,
    enabled,
    refetchInterval: 5 * 60_000, // rolls over to the next day without a reload
  })
}

export function useCheckIn() {
  const invalidate = useInvalidateAttendance()
  return useMutation({ mutationFn: () => api.post("/admin/attendance/check-in", {}), onSuccess: invalidate })
}

export function useCheckOut() {
  const invalidate = useInvalidateAttendance()
  return useMutation({ mutationFn: () => api.post("/admin/attendance/check-out", {}), onSuccess: invalidate })
}

export function useSetAttendance(userId: string) {
  const invalidate = useInvalidateAttendance()
  return useMutation({
    mutationFn: ({ date, ...body }: {
      date: string
      status: AttendanceStatus
      check_in_at?: string | null
      check_out_at?: string | null
      note?: string | null
    }) => api.put(`/admin/users/${userId}/attendance/${date}`, body),
    onSuccess: invalidate,
  })
}

export function useClearAttendance(userId: string) {
  const invalidate = useInvalidateAttendance()
  return useMutation({
    mutationFn: (date: string) => api.delete(`/admin/users/${userId}/attendance/${date}`),
    onSuccess: invalidate,
  })
}
