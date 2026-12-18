import { Link } from "react-router-dom"
import { Bell, Settings } from "lucide-react"
import { ThemeToggle } from "@/components/theme/ThemeToggle"
import { GlobalTimer } from "@/components/layout/GlobalTimer"
import { Button } from "@/components/ui/button"
import { useUnreadCount } from "@/api/hooks/useNotifications"
import { usePermission } from "@/stores/auth"

/** Right side of every top bar: timer, theme, all-notifications bell, settings gear. */
export function HeaderActions() {
  const { data: unreadCount = 0 } = useUnreadCount()
  const canOpenSettings = usePermission("org:settings", "role:assign")
  return (
  <div className="ml-auto flex items-center gap-2">
    <GlobalTimer />
    <span className="hidden md:flex"><ThemeToggle /></span>
    <Button
      variant="ghost"
      size="icon"
      asChild
      className="relative size-8 text-muted-foreground hover:text-foreground"
    >
      <Link to="/notifications" aria-label="All notifications" title="All notifications">
        <Bell className="h-4 w-4" strokeWidth={1.5} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-indigo text-[9px] font-bold text-white flex items-center justify-center leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </Link>
    </Button>
    {canOpenSettings && (
      <Button
        variant="ghost"
        size="icon"
        asChild
        className="size-8 text-muted-foreground hover:text-foreground"
      >
        <Link to="/settings" aria-label="Settings" title="Settings">
          <Settings className="h-4 w-4" strokeWidth={1.5} />
        </Link>
      </Button>
    )}
  </div>
  )
}
