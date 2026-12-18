import { format } from "date-fns"
import { Link } from "react-router-dom"
import { LogIn, LogOut } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useAuth } from "@/stores/auth"
import { cn } from "@/lib/utils"
import {
  DISPLAY_LABELS, useCheckIn, useCheckOut, useMyAttendance,
  type AttendanceDay, type DisplayStatus,
} from "@/api/hooks/usePeople"

const TONE: Record<DisplayStatus, string> = {
  checked_in: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800",
  checked_out: "bg-muted text-foreground border-border",
  yet_to_check_in: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800",
  on_leave: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-800",
  half_day_leave: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-800",
  not_recorded: "bg-transparent text-muted-foreground border-dashed border-border",
  off_day: "bg-muted text-muted-foreground border-border",
}

export const time = (iso: string | null) => (iso ? format(new Date(iso), "HH:mm") : null)

export function StatusBadge({ status, label, className }: { status: DisplayStatus; label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", TONE[status], className)}>
      {label ?? DISPLAY_LABELS[status]}
    </span>
  )
}

/** Check in / check out for yourself. */
export function CheckInOutButton({ day, size = "sm" }: { day: AttendanceDay; size?: "sm" | "xs" }) {
  const checkIn = useCheckIn()
  const checkOut = useCheckOut()
  const run = (m: typeof checkIn, ok: string) =>
    m.mutate(undefined, { onSuccess: () => toast.success(ok), onError: (e: any) => toast.error(e?.message ?? "Failed") })
  const cls = size === "xs" ? "h-7 px-2.5 text-xs" : undefined
  if (day.status === "leave" || day.check_out_at) return null
  if (day.check_in_at) {
    return (
      <Button size="sm" variant="outline" className={cls} disabled={checkOut.isPending} onClick={() => run(checkOut, "Checked out")}>
        <LogOut className="h-3.5 w-3.5" /> Check out
      </Button>
    )
  }
  return (
    <Button size="sm" className={cls} disabled={checkIn.isPending} onClick={() => run(checkIn, "Checked in")}>
      <LogIn className="h-3.5 w-3.5" /> Check in
    </Button>
  )
}

/** Top-bar attendance: a check-in button, or today's status linking to your profile. Hidden on off days. */
export function HeaderAttendance() {
  const { user } = useAuth()
  const { data: day } = useMyAttendance(!!user)
  if (!day || !user || day.display === "off_day") return null
  if (day.display === "yet_to_check_in" || day.display === "half_day_leave") {
    return <span className="hidden md:inline-flex"><CheckInOutButton day={day} size="xs" /></span>
  }
  const label = day.display === "checked_in" ? `Checked in ${time(day.check_in_at)}` : DISPLAY_LABELS[day.display]
  return (
    <span className="hidden md:inline-flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Link to={`/people/${user.id}`}><StatusBadge status={day.display} label={label} className="py-1" /></Link>
        </TooltipTrigger>
        <TooltipContent>Your attendance today</TooltipContent>
      </Tooltip>
      {day.display === "checked_in" && <CheckInOutButton day={day} size="xs" />}
    </span>
  )
}
