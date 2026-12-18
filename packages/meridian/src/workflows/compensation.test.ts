import { describe, it, expect } from "vitest"
import { createStep, createWorkflow, StepResponse } from "@meridianjs/workflow-engine"
import { parseLogDate } from "../api/utils/log-date.js"

const container: any = { resolve: () => ({}) }

function wf(compensationThrows: boolean) {
  const write = createStep("write", async () => new StepResponse(1, 1), async () => {
    if (compensationThrows) throw new Error("undo failed")
  })
  const boom = createStep("boom", async () => { throw new Error("step failed") })
  return createWorkflow("t", async (input: unknown) => { await write(input); await boom(input); return 1 })
}

describe("workflow compensation status", () => {
  it("is reverted when every undo succeeded", async () => {
    expect((await wf(false)(container).run({ input: {} })).transaction_status).toBe("reverted")
  })
  it("is failed (with both errors) when an undo threw", async () => {
    const r = await wf(true)(container).run({ input: {} })
    expect(r.transaction_status).toBe("failed")
    expect(r.errors.map((e) => e.message)).toEqual(["step failed", "undo failed"])
  })
})

describe("parseLogDate", () => {
  it("stores the day at noon UTC", () => expect(parseLogDate("2026-12-01")?.toISOString()).toBe("2026-12-01T12:00:00.000Z"))
  it("keeps the date of a full ISO string", () => expect(parseLogDate("2026-12-01T23:30:00+05:30")?.toISOString()).toBe("2026-12-01T12:00:00.000Z"))
  it("is undefined when missing", () => expect(parseLogDate(undefined)).toBeUndefined())
  it("is null for junk or impossible dates", () => {
    expect(parseLogDate("x")).toBeNull()
    expect(parseLogDate("2026-02-30")).toBeNull()
  })
})
