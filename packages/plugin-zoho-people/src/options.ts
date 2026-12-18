import type { ZohoPeopleOptions } from "./zoho.js"

export function resolveOptions(o: Record<string, unknown> = {}): ZohoPeopleOptions {
  const pick = (key: string, env: string, fallback = "") => String(o[key] ?? process.env[env] ?? fallback).trim()
  return {
    clientId: pick("clientId", "ZOHO_CLIENT_ID"),
    clientSecret: pick("clientSecret", "ZOHO_CLIENT_SECRET"),
    refreshToken: pick("refreshToken", "ZOHO_REFRESH_TOKEN"),
    accountsUrl: pick("accountsUrl", "ZOHO_ACCOUNTS_URL", "https://accounts.zoho.com").replace(/\/$/, ""),
    peopleUrl: pick("peopleUrl", "ZOHO_PEOPLE_URL", "https://people.zoho.com").replace(/\/$/, ""),
    timezone: pick("timezone", "ZOHO_TIMEZONE", "Asia/Kolkata"),
  }
}

export const isConfigured = (o: ZohoPeopleOptions) => Boolean(o.clientId && o.clientSecret && o.refreshToken)
