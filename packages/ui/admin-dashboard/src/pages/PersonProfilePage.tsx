import { useState } from "react"
import { useParams } from "react-router-dom"
import { format } from "date-fns"
import { toast } from "sonner"
import { useAuth, usePermission } from "@/stores/auth"
import {
  usePersonProfile, useUpdateProfileField, useSetAttendance, useClearAttendance,
  type AttendanceDay,
} from "@/api/hooks/usePeople"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { StatusBadge, CheckInOutButton, time } from "@/components/people/Attendance"

const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()
const dayLabel = (d: string) => format(new Date(`${d}T00:00:00`), "EEE, MMM d")

/** /people/:userId — anyone can view; org:settings edits designation, department and status. */
export function PersonProfilePage() {
  const { userId = "" } = useParams<{ userId: string }>()
  const { user: me } = useAuth()
  const canEdit = usePermission("org:settings")
  const { data, isLoading, isError, error } = usePersonProfile(userId)

  if (isLoading) return <div className="p-6"><Skeleton className="h-24 w-full" /></div>
  if (isError || !data) {
    return <div className="p-6 text-sm text-muted-foreground">{(error as Error)?.message ?? "Profile not found."}</div>
  }
  const { profile, today, history } = data
  const isSelf = me?.id === profile.id

  return (
    <div className="p-2 pb-24 md:pb-2 space-y-2">
      <div className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
        <div className="flex items-center gap-4 px-6 py-5 border-b border-border">
          <Avatar className="h-12 w-12 rounded-lg">
            {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.name} />}
            <AvatarFallback className="rounded-lg bg-foreground text-background text-sm font-medium">{initials(profile.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-semibold truncate">{profile.name}{!profile.is_active && <span className="ml-2 text-xs font-normal text-muted-foreground">(deactivated)</span>}</h1>
            <p className="text-xs text-muted-foreground truncate">{profile.email}{profile.app_role ? ` · ${profile.app_role}` : ""}</p>
          </div>
        </div>

        <Row label="Designation">
          {canEdit ? <FieldEditor userId={profile.id} field="designation" value={profile.designation} placeholder="e.g. Senior Designer" /> : <span className="text-sm">{profile.designation ?? "—"}</span>}
        </Row>
        <Row label="Department">
          {canEdit ? <FieldEditor userId={profile.id} field="department" value={profile.department} placeholder="e.g. Design" /> : <span className="text-sm">{profile.department ?? "—"}</span>}
        </Row>

        <Row label="Today">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={today.display} />
            {today.check_in_at && <span className="text-xs text-muted-foreground">In {time(today.check_in_at)}{today.check_out_at ? ` · Out ${time(today.check_out_at)}` : ""}</span>}
            {today.note && <span className="text-xs text-muted-foreground">“{today.note}”</span>}
            {isSelf && <CheckInOutButton day={today} size="xs" />}
          </div>
        </Row>
        {canEdit && (
          <Row label="Set status">
            <StatusEditor userId={profile.id} today={today} />
          </Row>
        )}
      </div>

      <div className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-6 py-3 border-b border-border text-sm font-semibold">Last 14 days</div>
        <div className="divide-y divide-border">
          {history.map((d) => (
            <div key={d.date} className="grid grid-cols-[140px_1fr_auto] items-center gap-4 px-6 py-2.5">
              <span className="text-sm text-muted-foreground">{dayLabel(d.date)}</span>
              <StatusBadge status={d.display} className="justify-self-start" />
              <span className="text-xs text-muted-foreground tabular-nums">
                {d.check_in_at ? `${time(d.check_in_at)} – ${time(d.check_out_at) ?? "…"}` : ""}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] items-center gap-2 md:gap-4 px-6 py-3.5 border-b border-border last:border-b-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div>{children}</div>
    </div>
  )
}

function FieldEditor({ userId, field, value, placeholder }: {
  userId: string
  field: "designation" | "department"
  value: string | null
  placeholder: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const update = useUpdateProfileField(userId, field)
  const name = field === "designation" ? "Designation" : "Department"
  const current = draft ?? value ?? ""
  const save = () =>
    update.mutate(current.trim() || null, {
      onSuccess: () => { toast.success(`${name} updated`); setDraft(null) },
      onError: (e: any) => toast.error(e?.message ?? `Failed to update ${name.toLowerCase()}`),
    })
  return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); save() }}>
      <Input aria-label={name} className="h-8 max-w-xs" maxLength={100} value={current} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} />
      {draft !== null && draft !== (value ?? "") && (
        <>
          <Button type="submit" size="sm" className="h-8" disabled={update.isPending}>Save</Button>
          <Button type="button" size="sm" variant="ghost" className="h-8" onClick={() => setDraft(null)}>Cancel</Button>
        </>
      )}
    </form>
  )
}

type Choice = "checked_in" | "checked_out" | "leave" | "half_day_leave" | "clear"

function StatusEditor({ userId, today }: { userId: string; today: AttendanceDay }) {
  const [note, setNote] = useState("")
  const set = useSetAttendance(userId)
  const clear = useClearAttendance(userId)
  const done = { onSuccess: () => { toast.success("Status updated"); setNote("") }, onError: (e: any) => toast.error(e?.message ?? "Failed to update status") }

  const apply = (choice: Choice) => {
    const now = new Date().toISOString()
    const n = note.trim() || undefined
    if (choice === "clear") return clear.mutate(today.date, done)
    if (choice === "leave") return set.mutate({ date: today.date, status: "leave", check_in_at: null, check_out_at: null, note: n }, done)
    if (choice === "half_day_leave") return set.mutate({ date: today.date, status: "half_day_leave", note: n }, done)
    const checkIn = today.check_in_at ?? now
    set.mutate({
      date: today.date,
      status: today.status === "half_day_leave" ? "half_day_leave" : "present",
      check_in_at: checkIn,
      check_out_at: choice === "checked_out" ? (today.check_out_at ?? now) : null,
      note: n,
    }, done)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value="" onValueChange={(v) => apply(v as Choice)} disabled={set.isPending || clear.isPending}>
        <SelectTrigger className="h-8 w-[180px]" aria-label="Set status"><SelectValue placeholder="Change status…" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="checked_in">Checked in</SelectItem>
          <SelectItem value="checked_out">Checked out</SelectItem>
          <SelectItem value="leave">On leave</SelectItem>
          <SelectItem value="half_day_leave">Half-day leave</SelectItem>
          <SelectItem value="clear">Clear (yet to check in)</SelectItem>
        </SelectContent>
      </Select>
      <Input aria-label="Note" className="h-8 max-w-xs" maxLength={500} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
    </div>
  )
}
