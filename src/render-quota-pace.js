const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const HOURS_PER_DAY = 24
const MAX_DATE_TIMESTAMP = 8.64e15
const PERCENT_BUDGET_PER_WORK_HOUR = 2.5

export function renderQuotaPace(reading, now = Date.now()) {
  if (!reading || typeof reading.label !== 'string' || !reading.label.trim()) return

  const { label, percentRemaining, resetsAt, startsAt } = reading
  const hasPercentage = Number.isFinite(percentRemaining) && percentRemaining >= 0 && percentRemaining <= 100
  const hasReset = isEpochTimestamp(resetsAt)
  if (hasReset && resetsAt <= now) return
  if (!hasPercentage && !hasReset) return

  const parts = [label]
  let icon = 'ℹ️'
  if (hasPercentage) parts.push(`${percentRemaining}% left`)
  if (hasReset) parts.push(`resets in ${formatCountdown(resetsAt - now)}`)

  // The integration supplies startsAt only when the window is known to be weekly.
  if (hasPercentage && hasReset && isEpochTimestamp(startsAt) && startsAt <= now) {
    const percentUsed = 100 - percentRemaining
    const elapsedWorkHours = scheduledOverlapHours(startsAt, now)

    if (elapsedWorkHours > 0) {
      const budget = PERCENT_BUDGET_PER_WORK_HOUR * elapsedWorkHours
      let pace = (percentUsed / budget).toFixed(2)
      if (percentUsed > budget) {
        if (pace === '1.00') pace = '>1.00'
        parts.push(`${pace}× pace`)
        icon = '🔥'
      } else {
        if (pace === '1.00' && percentUsed < budget) pace = '<1.00'
        parts.push(`${pace}× pace`, 'on track')
        icon = '✅'
      }
    } else if (percentUsed > 0) {
      parts.push('used before work hours')
      icon = '🔥'
    }
  }

  return `${parts.join(' · ')} ${icon}`
}

function isEpochTimestamp(value) {
  return Number.isFinite(value) && Math.abs(value) <= MAX_DATE_TIMESTAMP
}

function formatCountdown(remainingMs) {
  const hours = Math.floor(remainingMs / HOUR_MS)
  if (hours >= HOURS_PER_DAY) {
    const days = Math.floor(hours / HOURS_PER_DAY)
    const remainingHours = hours % HOURS_PER_DAY
    return remainingHours ? `${days}d ${remainingHours}h` : `${days}d`
  }

  const minutes = Math.floor(remainingMs / MINUTE_MS) % 60
  if (hours > 0) return minutes ? `${hours}h ${minutes}m` : `${hours}h`
  return minutes ? `${minutes}m` : '<1m'
}

function scheduledOverlapHours(startsAt, endsAt) {
  const day = new Date(startsAt)
  day.setHours(0, 0, 0, 0)

  let elapsedMs = 0
  while (day.getTime() < endsAt) {
    const weekday = day.getDay()
    if (weekday >= 1 && weekday <= 5) {
      const workStartsAt = day.setHours(9, 0, 0, 0)
      const workEndsAt = day.setHours(17, 0, 0, 0)
      elapsedMs += Math.max(0, Math.min(endsAt, workEndsAt) - Math.max(startsAt, workStartsAt))
    }

    day.setDate(day.getDate() + 1)
    day.setHours(0, 0, 0, 0)
  }

  return elapsedMs / HOUR_MS
}
