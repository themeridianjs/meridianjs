import { useState } from "react"
import { format } from "date-fns"
import { toast } from "sonner"
import { FileCheck } from "lucide-react"
import { usePendingChangeRequests, useDecideChangeRequest, type ChangeRequest } from "@/api/hooks/useProjectFinance"
import { useUserMap } from "@/api/hooks/useUsers"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { RequestStatus } from "@/pages/ProjectFinancePage"

const money = (n: number | null | undefined) => (n == null ? "—" : `₹${n.toLocaleString("en-IN")}`)

/** Budget change requests from Project Managers, approved or rejected by Management (finance:manage). */
export function BudgetRequestsPage() {
  const { data = [], isLoading, isError, refetch } = usePendingChangeRequests()
  const { data: users } = useUserMap()
  const [deciding, setDeciding] = useState<{ r: ChangeRequest; decision: "approved" | "rejected" } | null>(null)
  const pending = data.filter((r) => r.status === "pending")
  const decided = data.filter((r) => r.status !== "pending")

  const row = (r: ChangeRequest) => (
    <li key={r.id} className="px-6 py-4 hover:bg-muted/30 transition-colors flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">
          <span className="font-mono text-xs text-muted-foreground mr-1.5">{r.project_identifier}</span>{r.project_name ?? "Deleted project"}
        </p>
        <p className="text-xs text-muted-foreground">
          {users?.get(r.requested_by)?.name ?? "Unknown"} · {format(new Date(r.created_at), "MMM d, yyyy")} · {r.reason}
        </p>
        {r.decision_note && <p className="text-xs text-muted-foreground">Note: {r.decision_note}</p>}
      </div>
      <span className="text-sm tabular-nums whitespace-nowrap">{money(r.current_amount)} → <strong>{money(r.requested_amount)}</strong></span>
      {r.status === "pending" ? (
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => setDeciding({ r, decision: "rejected" })}>Reject</Button>
          <Button size="sm" onClick={() => setDeciding({ r, decision: "approved" })}>Approve</Button>
        </div>
      ) : <RequestStatus status={r.status} />}
    </li>
  )

  return (
    <div className="p-2 pb-24 md:pb-2">
      <div className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <h1 className="text-base font-semibold">Budget requests</h1>
          <p className="mt-1 text-sm text-muted-foreground">Approving a request sets the project's budget to the requested amount.</p>
        </div>
        {isLoading ? (
          <div className="p-6 space-y-2">{[1, 2].map((i) => <Skeleton key={i} className="h-4 w-64" />)}</div>
        ) : isError ? (
          <div className="flex flex-col items-center py-12 gap-2">
            <p className="text-sm">Couldn't load requests</p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        ) : (
          <>
            {pending.length === 0
              ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-3">
                    <FileCheck className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-medium mb-1">No requests waiting</p>
                  <p className="text-sm text-muted-foreground">Requests from Project Managers appear here.</p>
                </div>
              )
              : <ul className="divide-y divide-border">{pending.map(row)}</ul>}
            {decided.length > 0 && (
              <>
                <div className="px-6 py-2 border-y border-border bg-muted/20">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Decided</span>
                </div>
                <ul className="divide-y divide-border">{decided.map(row)}</ul>
              </>
            )}
          </>
        )}
      </div>
      {deciding && <DecideDialog {...deciding} onClose={() => setDeciding(null)} />}
    </div>
  )
}

function DecideDialog({ r, decision, onClose }: { r: ChangeRequest; decision: "approved" | "rejected"; onClose: () => void }) {
  const decide = useDecideChangeRequest()
  const [note, setNote] = useState("")
  const approve = decision === "approved"
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{approve ? "Approve" : "Reject"} budget change</DialogTitle></DialogHeader>
        <p className="text-sm">
          {r.project_name}: {money(r.current_amount)} → <strong>{money(r.requested_amount)}</strong>
          {approve && <span className="block text-xs text-muted-foreground mt-1">The project's budget will change to {money(r.requested_amount)}.</span>}
        </p>
        <Textarea rows={3} placeholder="Note for the Project Manager (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <DialogFooter>
          <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            size="sm" variant={approve ? "default" : "destructive"} disabled={decide.isPending}
            onClick={() => decide.mutate({ id: r.id, decision, note: note.trim() || undefined }, {
              onSuccess: () => { toast.success(approve ? "Approved, budget updated" : "Request rejected"); onClose() },
              onError: (err: any) => toast.error(err?.message ?? "Failed"),
            })}
          >{approve ? "Approve" : "Reject"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
