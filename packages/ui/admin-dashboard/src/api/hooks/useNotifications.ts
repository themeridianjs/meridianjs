import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "../client"

export interface Notification {
  id: string
  user_id: string
  entity_type: string
  entity_id: string
  action: string
  message: string
  read: boolean
  created_at: string
  metadata?: Record<string, unknown> | null
}

interface NotificationsResponse {
  notifications: Notification[]
  count: number
}

export const notificationKeys = {
  all: ["notifications"] as const,
  list: () => [...notificationKeys.all, "list"] as const,
}

const scoped = (path: string, workspaceId?: string, extra = "") =>
  `${path}?${new URLSearchParams({ ...(workspaceId ? { workspace_id: workspaceId } : {}), ...(extra ? { unread: "true" } : {}) })}`

/** `workspaceId` set → only that workspace's notifications; omitted → all of the user's. */
export function useNotifications(workspaceId?: string) {
  return useQuery({
    queryKey: [...notificationKeys.list(), workspaceId ?? "all"],
    queryFn: () => api.get<NotificationsResponse>(scoped("/admin/notifications", workspaceId)),
    select: (data) => data.notifications,
  })
}

export function useUnreadCount(workspaceId?: string) {
  return useQuery({
    queryKey: [...notificationKeys.list(), workspaceId ?? "all", "unread"],
    queryFn: () => api.get<NotificationsResponse>(scoped("/admin/notifications", workspaceId, "unread")),
    select: (data) => data.count,
  })
}

export function useMarkAsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      api.post<{ ok: boolean }>(`/admin/notifications/${id}/read`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: notificationKeys.all })
    },
  })
}

export function useMarkAllAsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (workspaceId?: string) => api.post<{ ok: boolean }>(scoped("/admin/notifications/read-all", workspaceId)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: notificationKeys.all })
    },
  })
}
