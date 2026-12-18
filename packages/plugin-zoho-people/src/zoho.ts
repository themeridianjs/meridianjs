// OAuth + paging ported from infeedo-data-export/src/zoho.js
export interface ZohoPeopleOptions {
  clientId: string
  clientSecret: string
  refreshToken: string
  accountsUrl: string
  peopleUrl: string
  timezone: string
}

const PAGE_SIZE = 100 // getUserReport returns at most 100 employees per call
const MAX_PAGES = 200 // 20k employees; reaching it means something is wrong, so we throw

let cached: { token: string; expiresAt: number; key: string } | null = null

export async function getAccessToken(opts: ZohoPeopleOptions): Promise<string> {
  const key = `${opts.accountsUrl}|${opts.clientId}`
  if (cached && cached.key === key && cached.expiresAt > Date.now()) return cached.token
  const params = new URLSearchParams({
    refresh_token: opts.refreshToken,
    client_id: opts.clientId,
    client_secret: opts.clientSecret,
    grant_type: "refresh_token",
  })
  const res = await fetch(`${opts.accountsUrl}/oauth/v2/token?${params}`, { method: "POST" })
  const body: any = await res.json().catch(() => ({}))
  if (!res.ok || !body.access_token) {
    throw new Error(`Zoho token refresh failed: HTTP ${res.status} ${body.error ?? ""}`)
  }
  // Zoho tokens last an hour; refresh a minute early.
  cached = { token: body.access_token, key, expiresAt: Date.now() + ((Number(body.expires_in) || 3600) - 60) * 1000 }
  return body.access_token
}

const isNoRecords = (e: any) => e && (e.code === 7024 || e.errorcode === 7024)

/** getUserReport `result` entries ({ employeeDetails, attendanceDetails }) for all employees, from..to (YYYY-MM-DD).
 *  Throws rather than return a partial list. */
export async function fetchAttendance(opts: ZohoPeopleOptions, from: string, to: string): Promise<unknown[]> {
  const token = await getAccessToken(opts)
  const all: unknown[] = []
  let startIndex = 0
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const qs = new URLSearchParams({ sdate: from, edate: to, dateFormat: "yyyy-MM-dd", startIndex: String(startIndex) })
    const res = await fetch(`${opts.peopleUrl}/people/api/attendance/getUserReport?${qs}`, {
      headers: { Authorization: `Zoho-oauthtoken ${token}` },
    })
    if (!res.ok) {
      // Zoho puts the useful part (e.g. 7218 "Invalid OAuth Scope.") in the body.
      const body: any = await res.json().catch(() => null)
      const e = body?.response?.errors ?? body?.errors
      const why = e?.message ? ` ${e.code ?? ""} ${e.message}`.trimEnd() : ""
      throw new Error(`Zoho attendance fetch failed at startIndex=${startIndex}: HTTP ${res.status}${why}`)
    }
    const payload: any = await res.json()
    const result = payload?.result
    if (!Array.isArray(result)) {
      const err = payload?.errors ?? payload?.response?.errors ?? payload
      if (isNoRecords(err)) return all // past the last page
      throw new Error(`Zoho attendance fetch error: ${JSON.stringify(err).slice(0, 500)}`)
    }
    all.push(...result)
    if (result.length < PAGE_SIZE) return all
    startIndex += result.length
  }
  throw new Error(`fetchAttendance hit ${MAX_PAGES} pages; refusing to return a partial list`)
}
