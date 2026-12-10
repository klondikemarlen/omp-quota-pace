export function codexAccountKey(ctx) {
  return codexQuotaSource(ctx)?.key
}

export async function readCodexWeekly(ctx, { signal } = {}) {
  const source = codexQuotaSource(ctx)
  if (!source || signal?.aborted) return

  const { modelRegistry } = ctx
  const usage = modelRegistry.authStorage.usage
  if (!usage?.reports) return

  let reports
  try {
    reports = await usage.reports({
      provider: CODEX_PROVIDER,
      baseUrlResolver: provider => modelRegistry.getProviderBaseUrl?.(provider),
      signal,
    })
  } catch {
    return
  }

  if (signal?.aborted || source.key !== codexAccountKey(ctx)) return

  const report = reports?.find(candidate => matchesCodexAccount(candidate, source.credentialId))
  if (!report) return

  const now = Date.now()
  if (!Number.isFinite(report.fetchedAt) || Math.abs(now - report.fetchedAt) > MAX_REPORT_AGE_MS) return

  const limit = findWeeklyPlanLimit(report.limits)
  if (!limit) return

  return weeklyReading(limit, now)
}

const CODEX_PROVIDER = "openai-codex"
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
// OMP normally refreshes usage every five minutes but can replay older data on failure.
const MAX_REPORT_AGE_MS = 10 * 60 * 1000

function codexQuotaSource(ctx) {
  if (ctx.model?.provider !== CODEX_PROVIDER) return

  const sessionId = ctx.sessionManager.getSessionId()
  const sticky = ctx.modelRegistry.authStorage?.sessions?.sticky?.(CODEX_PROVIDER, sessionId)
  // Without host-selected OAuth attribution, even a single report need not be the active account.
  if (sticky?.type !== "oauth" || !Number.isSafeInteger(sticky.credentialId)) return

  return {
    credentialId: sticky.credentialId,
    key: `${sessionId}:${sticky.credentialId}:${sticky.pinGeneration ?? ""}`,
  }
}

function matchesCodexAccount(report, credentialId) {
  if (report.provider !== CODEX_PROVIDER) return false

  const mergedIds = report.metadata?.credentialIds
  if (Array.isArray(mergedIds)) return mergedIds.includes(credentialId)

  return report.metadata?.credentialId === credentialId
}

function findWeeklyPlanLimit(limits) {
  let weeklyLimit
  for (const limit of limits) {
    if (limit.id !== "openai-codex:primary" && limit.id !== "openai-codex:secondary") continue
    if (limit.scope.provider !== CODEX_PROVIDER || !limit.scope.shared) continue
    if (limit.scope.modelId || limit.scope.tier || limit.window?.durationMs !== WEEK_MS) continue
    if (weeklyLimit) return

    weeklyLimit = limit
  }

  return weeklyLimit
}

function weeklyReading(limit, now) {
  const { resetsAt } = limit.window
  const hasReset = Number.isSafeInteger(resetsAt) && resetsAt > 0
  if (hasReset && resetsAt <= now) return

  const percentRemaining = remainingPercent(limit.amount)
  if (!hasReset && percentRemaining === undefined) return

  const reading = {
    label: "Codex weekly",
  }
  if (percentRemaining !== undefined) reading.percentRemaining = percentRemaining
  if (hasReset) {
    reading.resetsAt = resetsAt
    reading.startsAt = resetsAt - WEEK_MS
  }

  return reading
}

function remainingPercent(amount) {
  if (amount?.unit !== "percent") return
  if (isInRange(amount.remaining, 100)) return amount.remaining
  if (isInRange(amount.remainingFraction, 1)) return amount.remainingFraction * 100
  if (isInRange(amount.usedFraction, 1)) return 100 - amount.usedFraction * 100
  if (isInRange(amount.used, 100)) return 100 - amount.used
}

function isInRange(value, max) {
  return Number.isFinite(value) && value >= 0 && value <= max
}

export default readCodexWeekly
