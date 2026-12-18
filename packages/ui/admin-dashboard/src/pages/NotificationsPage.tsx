import { useNavigate, useParams } from "react-router-dom"
import { useNotifications, useMarkAsRead, useMarkAllAsRead } from "@/api/hooks/useNotifications"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Bell, CheckCheck, GitBranch, Layers, MessageSquare, UserPlus, Zap } from "lucide-react"
import { format, formatDistanceToNow, isToday, isYesterday } from "date-fns"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { useAuth } from "@/stores/auth"

const ENTITY_CONFIG: Record<string, { icon: React.FC<{ className?: string }>; label: string }> = {
  issue: { icon: GitBranch, label: "Issue" },
  project: { icon: Layers, label: "Project" },
  comment: { icon: MessageSquare, label: "Comment" },
  sprint: { icon: Zap, label: "Sprint" },
  workspace_access_request: { icon: UserPlus, label: "Access Request" },
  project_access_request: { icon: UserPlus, label: "Access Request" },
  project_access_resolved: { icon: UserPlus, label: "Access Request" },
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr)
  if (isToday(date)) return formatDistanceToNow(date, { addSuffix: true })
  if (isYesterday(date)) return `Yesterday ${format(date, "h:mm a")}`
  return format(date, "MMM d, yyyy")
}

function getMetadataString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null
}

/** `scope="workspace"`: the selected workspace's notifications; `"global"`: everything, labelled by workspace. */
export function NotificationsPage({ scope = "workspace" }: { scope?: "workspace" | "global" }) {
  const { workspace } = useParams<{ workspace: string }>()
  const { workspace: current } = useAuth()
  const navigate = useNavigate()
  const isGlobal = scope === "global"
  const workspaceId = isGlobal ? undefined : current?.id

  const { data: notifications, isLoading } = useNotifications(workspaceId)
  const markAsRead = useMarkAsRead()
  const markAllAsRead = useMarkAllAsRead()

  const unreadCount = notifications?.filter((n) => !n.read).length ?? 0

  function getLink(notification: NonNullable<typeof notifications>[number]): string | null {
    const metadata = notification.metadata ?? {}
    const workspaceSlug = getMetadataString(metadata.workspace_slug) ?? workspace ?? null
    const projectIdentifier = getMetadataString(metadata.project_identifier)

    if (notification.entity_type === "issue" && workspaceSlug && projectIdentifier) {
      return `/${workspaceSlug}/projects/${projectIdentifier}/issues/${notification.entity_id}`
    }
    if (notification.entity_type === "project") {
      if (workspaceSlug && projectIdentifier) return `/${workspaceSlug}/projects/${projectIdentifier}/board`
    }
    if (notification.entity_type === "workspace_access_request") {
      if (workspaceSlug) return `/${workspaceSlug}/settings?tab=access-requests`
    }
    if (
      (notification.entity_type === "project_access_request" ||
        notification.entity_type === "project_access_resolved") &&
      workspaceSlug &&
      projectIdentifier
    ) {
      return `/${workspaceSlug}/projects/${projectIdentifier}/access`
    }
    return null
  }

  return (
    <div className="p-2 pb-24 md:pb-2">
      <div className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">

        {/* Card header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h1 className="text-base font-semibold">
            {isGlobal ? "All notifications" : `Notifications · ${current?.name ?? ""}`}
          </h1>
          {unreadCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() =>
                markAllAsRead.mutate(workspaceId, {
                  onSuccess: () => toast.success("All marked as read"),
                  onError: () => toast.error("Failed"),
                })
              }
              disabled={markAllAsRead.isPending}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          )}
        </div>

        {/* Table column headers — desktop only */}
        <div className="hidden md:grid grid-cols-[20px_130px_1fr_130px_88px] items-center px-6 py-2.5 border-b border-border">
          <span />
          <span className="text-xs font-medium text-[#6b7280]">Type</span>
          <span className="text-xs font-medium text-[#6b7280]">Message</span>
          <span className="text-xs font-medium text-[#6b7280]">Time</span>
          <span />
        </div>

        {/* Rows */}
        {isLoading ? (
          <div className="divide-y divide-border">
            {[1, 2, 3, 4].map((i) => (
              <div key={i}>
                <div className="hidden md:grid grid-cols-[20px_130px_1fr_130px_88px] items-center px-6 py-3">
                  <div />
                  <Skeleton className="h-5 w-20 rounded-full" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-20" />
                  <div />
                </div>
                <div className="md:hidden flex items-start gap-3 px-4 py-3">
                  <Skeleton className="h-4 w-4 rounded-full mt-1 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-24 rounded-full" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : !notifications?.length ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-3">
              <Bell className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium mb-1">No notifications</p>
            <p className="text-sm text-muted-foreground">You're all caught up.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {notifications.map((notification) => {
              const cfg = ENTITY_CONFIG[notification.entity_type] ?? { icon: Bell, label: notification.entity_type }
              const Icon = cfg.icon
              const link = getLink(notification)

              const handleClick = () => {
                if (link) {
                  if (!notification.read) markAsRead.mutate(notification.id)
                  navigate(link)
                }
              }

              return (
                <div key={notification.id}>
                  {/* Desktop row */}
                  <div
                    className={cn(
                      "hidden md:grid grid-cols-[20px_130px_1fr_130px_88px] items-center px-6 py-3 transition-colors",
                      !notification.read && "bg-[#eff6ff] dark:bg-indigo-950/20",
                      "hover:bg-[#f9fafb] dark:hover:bg-muted/30",
                      link && "cursor-pointer"
                    )}
                    onClick={handleClick}
                  >
                    <div className="flex items-center justify-center">
                      {!notification.read && <div className="h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />}
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                        <Icon className="h-3 w-3" />
                        {cfg.label}
                      </span>
                    </div>
                    <p className={cn("text-sm truncate", !notification.read ? "font-medium text-foreground" : "text-muted-foreground")}>
                      {isGlobal && <WorkspaceTag notification={notification} />}
                      {notification.message}
                    </p>
                    <span className="text-xs text-muted-foreground">{formatTime(notification.created_at)}</span>
                    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                      {!notification.read && (
                        <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground px-2"
                          onClick={() => markAsRead.mutate(notification.id, { onError: () => toast.error("Failed") })}
                        >
                          Mark read
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Mobile card */}
                  <div
                    className={cn(
                      "md:hidden flex items-start gap-3 px-4 py-3 transition-colors",
                      !notification.read && "bg-[#eff6ff] dark:bg-indigo-950/20",
                      "hover:bg-[#f9fafb] dark:hover:bg-muted/30",
                      link && "cursor-pointer"
                    )}
                    onClick={handleClick}
                  >
                    <div className="mt-1 shrink-0">
                      {!notification.read
                        ? <div className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                        : <div className="h-1.5 w-1.5" />}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full shrink-0">
                          <Icon className="h-3 w-3" />
                          {cfg.label}
                        </span>
                        <span className="text-[11px] text-muted-foreground shrink-0">{formatTime(notification.created_at)}</span>
                      </div>
                      <p className={cn("text-sm", !notification.read ? "font-medium text-foreground" : "text-muted-foreground")}>
                        {isGlobal && <WorkspaceTag notification={notification} />}
                        {notification.message}
                      </p>
                    </div>
                    {!notification.read && (
                      <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground"
                          onClick={() => markAsRead.mutate(notification.id, { onError: () => toast.error("Failed") })}
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Footer */}
        {!isLoading && !!notifications?.length && (
          <div className="px-6 py-3 border-t border-border">
            <span className="text-xs text-muted-foreground">
              {notifications.length} notification{notifications.length !== 1 ? "s" : ""}
              {unreadCount > 0 ? ` · ${unreadCount} unread` : ""}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

/** Which workspace a notification belongs to (shown on the global page). */
function WorkspaceTag({ notification }: { notification: { metadata?: Record<string, unknown> | null } }) {
  const name = notification.metadata?.workspace_name
  if (typeof name !== "string") return null
  return <span className="mr-2 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">{name}</span>
}
