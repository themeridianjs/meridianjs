import {
  useOrgCalendar,
  useUpdateOrgCalendar,
} from "@/api/hooks/useOrgSettings"
import type { WorkingDays } from "@/api/hooks/useOrgSettings"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { useState } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const DAY_ENTRIES: { key: keyof WorkingDays; label: string; short: string }[] = [
  { key: "mon", label: "Monday", short: "Mon" },
  { key: "tue", label: "Tuesday", short: "Tue" },
  { key: "wed", label: "Wednesday", short: "Wed" },
  { key: "thu", label: "Thursday", short: "Thu" },
  { key: "fri", label: "Friday", short: "Fri" },
  { key: "sat", label: "Saturday", short: "Sat" },
  { key: "sun", label: "Sunday", short: "Sun" },
]

const DEFAULT_WORKING_DAYS: WorkingDays = {
  mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false,
}

export function WorkingDaysTab() {
  const { data: calendar, isLoading } = useOrgCalendar()
  const updateCalendar = useUpdateOrgCalendar()

  const workingDays = calendar?.working_days ?? DEFAULT_WORKING_DAYS

  const handleToggle = (key: keyof WorkingDays, checked: boolean) => {
    const updated = { ...workingDays, [key]: checked }
    updateCalendar.mutate(
      { working_days: updated },
      {
        onSuccess: () => toast.success("Working days updated"),
        onError: () => toast.error("Failed to update working days"),
      }
    )
  }

  return (
    <>
      {/* Section header */}
      <div className="px-6 py-2 border-b border-border bg-muted/20 min-h-[45px] flex items-center">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          Working days
        </span>
      </div>

      <div className="px-6 py-2 border-b border-border bg-muted/10">
        <p className="text-xs text-muted-foreground">
          Configure which days count as business days. This affects duration calculations across the app.
        </p>
      </div>

      {/* Day rows */}
      {isLoading ? (
        <div className="px-6 py-4 space-y-3">
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      ) : (
        DAY_ENTRIES.map(({ key, label }) => {
          const isWorking = workingDays[key]
          return (
            <div
              key={key}
              className="grid grid-cols-[180px_1fr_auto] items-center gap-4 px-6 py-3.5 border-b border-border"
            >
              <span className="text-sm text-muted-foreground">{label}</span>
              <span
                className={cn(
                  "text-xs font-medium",
                  isWorking ? "text-foreground" : "text-muted-foreground/60"
                )}
              >
                {isWorking ? "Working day" : "Not a working day"}
              </span>
              <Switch
                checked={isWorking}
                onCheckedChange={(v: boolean) => handleToggle(key, v)}
                disabled={updateCalendar.isPending}
              />
            </div>
          )
        })
      )}
      <CostSettings />
    </>
  )
}

/** Inputs for hourly cost: monthly salary / (working days in month x hours per day). */
function CostSettings() {
  const { data: calendar } = useOrgCalendar()
  const update = useUpdateOrgCalendar()
  const [hours, setHours] = useState<string | null>(null)
  const [fixed, setFixed] = useState<string | null>(null)
  if (!calendar) return null
  const mode = calendar.working_days_mode

  const save = (data: Parameters<typeof update.mutate>[0], done?: () => void) =>
    update.mutate(data, {
      onSuccess: () => { toast.success("Cost settings updated"); done?.() },
      onError: (e: any) => toast.error(e?.message ?? "Failed to update cost settings"),
    })
  const commitInt = (raw: string | null, current: number | null, key: "hours_per_day" | "fixed_working_days", reset: () => void) => {
    if (raw === null) return
    const n = Number(raw)
    if (raw === "" || !Number.isInteger(n) || n === current) return reset()
    save({ [key]: n }, reset)
  }

  return (
    <>
      <div className="px-6 py-2 border-y border-border bg-muted/20 min-h-[45px] flex items-center mt-6">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Cost settings</span>
      </div>
      <div className="px-6 py-2 border-b border-border bg-muted/10">
        <p className="text-xs text-muted-foreground">
          Hourly cost = monthly salary ÷ (working days in the month × hours per day).
        </p>
      </div>
      <label className="grid grid-cols-[180px_1fr] items-center gap-4 px-6 py-3 border-b border-border">
        <span className="text-sm text-muted-foreground">Hours per day</span>
        <Input
          type="number" min={1} max={24} className="w-24 h-8"
          value={hours ?? calendar.hours_per_day}
          onChange={(e) => setHours(e.target.value)}
          onBlur={() => commitInt(hours, calendar.hours_per_day, "hours_per_day", () => setHours(null))}
        />
      </label>
      <div className="grid grid-cols-[180px_1fr] items-center gap-4 px-6 py-3 border-b border-border">
        <span className="text-sm text-muted-foreground">Working days per month</span>
        <div className="flex items-center gap-3">
          {(["calendar", "fixed"] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={update.isPending}
              onClick={() => m !== mode && save(m === "fixed"
                ? { working_days_mode: m, fixed_working_days: calendar.fixed_working_days ?? 22 }
                : { working_days_mode: m })}
              className={cn(
                "text-xs px-2.5 py-1 rounded-md border",
                m === mode ? "border-foreground text-foreground" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {m === "calendar" ? "From calendar (minus holidays)" : "Fixed number"}
            </button>
          ))}
          {mode === "fixed" && (
            <Input
              type="number" min={1} max={31} className="w-20 h-8" aria-label="Fixed working days"
              value={fixed ?? calendar.fixed_working_days ?? ""}
              onChange={(e) => setFixed(e.target.value)}
              onBlur={() => commitInt(fixed, calendar.fixed_working_days, "fixed_working_days", () => setFixed(null))}
            />
          )}
        </div>
      </div>
    </>
  )
}
