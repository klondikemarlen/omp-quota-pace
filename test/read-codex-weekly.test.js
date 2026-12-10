import assert from 'node:assert/strict'
import test from 'node:test'

import readCodexWeekly, { codexAccountKey } from '../src/read-codex-weekly.js'

const PROVIDER = 'openai-codex'
const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

test('when several windows and accounts are reported, returns only the active weekly plan', async () => {
  // Arrange
  const now = Date.now()
  const resetsAt = now + DAY_MS
  const otherWorkspace = usageReport(10, [planLimit({
    remaining: 95,
    resetsAt,
  })])
  const activeWorkspace = usageReport(20, [
    planLimit({
      windowId: '5h',
      durationMs: 5 * HOUR_MS,
      remaining: 90,
    }),
    planLimit({
      id: `${PROVIDER}:secondary`,
      remaining: 25,
      resetsAt,
    }),
  ])
  const ctx = codexContext({
    credentialId: 20,
    reports: [otherWorkspace, activeWorkspace],
  })

  // Act
  const reading = await readCodexWeekly(ctx)

  // Assert
  assert.deepEqual(reading, {
    label: 'Codex weekly',
    percentRemaining: 25,
    resetsAt,
    startsAt: now - 6 * DAY_MS,
  })
})

test('when a merged report lists the active account, reads its primary weekly window', async () => {
  // Arrange
  const report = usageReport(10, [planLimit({ remainingFraction: 0.29 })])
  report.metadata.credentialIds = [10, 20]
  const ctx = codexContext({
    credentialId: 20,
    reports: [report],
  })

  // Act
  const reading = await readCodexWeekly(ctx)

  // Assert
  assert.deepEqual(reading, {
    label: 'Codex weekly',
    percentRemaining: 29,
  })
})

test('when the only report belongs to another account, returns no quota', async () => {
  // Arrange
  const ctx = codexContext({
    credentialId: 20,
    reports: [usageReport(10, [planLimit({ remaining: 25 })])],
  })

  // Act / Assert
  assert.equal(await readCodexWeekly(ctx), undefined)
})

test('when OMP has not selected an account, does not infer one from a single report', async () => {
  // Arrange
  const ctx = codexContext({
    reports: [usageReport(10, [planLimit({ remaining: 25 })])],
  })

  // Act / Assert
  assert.equal(await readCodexWeekly(ctx), undefined)
})

test('when the session uses an API key, does not show a saved OAuth quota', async () => {
  // Arrange
  const ctx = codexContext({
    credentialId: 10,
    reports: [usageReport(10, [planLimit({ remaining: 25 })])],
  })
  ctx.modelRegistry.authStorage.sessions.sticky = () => ({
    type: 'api_key',
    credentialId: 10,
  })

  // Act / Assert
  assert.equal(await readCodexWeekly(ctx), undefined)
})

test('when another provider is active, returns no Codex quota', async () => {
  // Arrange
  const ctx = codexContext({
    credentialId: 10,
    reports: [usageReport(10, [planLimit({ remaining: 25 })])],
  })
  ctx.model.provider = 'anthropic'

  // Act / Assert
  assert.equal(await readCodexWeekly(ctx), undefined)
})

test('when short plan and model-specific weekly windows are reported, returns no plan quota', async () => {
  // Arrange
  const shortWindow = planLimit({
    durationMs: 5 * HOUR_MS,
    remaining: 25,
  })
  const sparkWindow = planLimit({
    id: `${PROVIDER}:spark:secondary`,
    remaining: 90,
  })
  sparkWindow.scope.modelId = 'spark'
  const ctx = codexContext({
    credentialId: 10,
    reports: [usageReport(10, [shortWindow, sparkWindow])],
  })

  // Act / Assert
  assert.equal(await readCodexWeekly(ctx), undefined)
})

test('when the remaining allowance is unavailable, keeps a trustworthy reset clock', async () => {
  // Arrange
  const now = Date.now()
  const resetsAt = now + 2 * DAY_MS
  const ctx = codexContext({
    credentialId: 10,
    reports: [usageReport(10, [planLimit({
      remaining: Number.NaN,
      resetsAt,
    })])],
  })

  // Act
  const reading = await readCodexWeekly(ctx)

  // Assert
  assert.deepEqual(reading, {
    label: 'Codex weekly',
    resetsAt,
    startsAt: now - 5 * DAY_MS,
  })
})

test('when an exhausted weekly allowance has no reset clock, keeps zero remaining', async () => {
  // Arrange
  const ctx = codexContext({
    credentialId: 10,
    reports: [usageReport(10, [planLimit({ usedFraction: 1 })])],
  })

  // Act
  const reading = await readCodexWeekly(ctx)

  // Assert
  assert.deepEqual(reading, {
    label: 'Codex weekly',
    percentRemaining: 0,
  })
})

test('when no allowance or reset clock is available, returns no quota', async () => {
  // Arrange
  const ctx = codexContext({
    credentialId: 10,
    reports: [usageReport(10, [planLimit()])],
  })

  // Act / Assert
  assert.equal(await readCodexWeekly(ctx), undefined)
})

test('when the weekly reset is reached, discards the old percentage', async t => {
  // Arrange
  const resetsAt = Date.parse('2026-12-10T13:00:00Z')
  t.mock.method(Date, 'now', () => resetsAt)
  const ctx = codexContext({
    credentialId: 10,
    reports: [usageReport(10, [planLimit({
      remaining: 25,
      resetsAt,
    })])],
  })

  // Act / Assert
  assert.equal(await readCodexWeekly(ctx), undefined)
})

test('when OMP replays an old last-good snapshot, returns no quota', async () => {
  // Arrange
  const report = usageReport(10, [planLimit({ remaining: 25 })])
  report.fetchedAt -= HOUR_MS
  const ctx = codexContext({
    credentialId: 10,
    reports: [report],
  })

  // Act / Assert
  assert.equal(await readCodexWeekly(ctx), undefined)
})

test('when a usage poll fails, a later valid reading restores the quota', async () => {
  // Arrange
  const now = Date.now()
  const resetsAt = now + 3 * DAY_MS
  const ctx = codexContext({ credentialId: 10 })
  const usage = ctx.modelRegistry.authStorage.usage
  usage.reports = () => Promise.reject(new Error('Provider unavailable'))

  // Act
  const unavailable = await readCodexWeekly(ctx)
  usage.reports = async () => [usageReport(10, [planLimit({ resetsAt })])]
  const recovered = await readCodexWeekly(ctx)

  // Assert
  assert.equal(unavailable, undefined)
  assert.deepEqual(recovered, {
    label: 'Codex weekly',
    resetsAt,
    startsAt: now - 4 * DAY_MS,
  })
})

test('when an account switch supersedes a pending poll, discards the old account quota', async () => {
  // Arrange
  const ctx = codexContext({ credentialId: 10 })
  let finishRead
  ctx.modelRegistry.authStorage.usage.reports = () => new Promise(resolve => {
    finishRead = resolve
  })
  const pendingRead = readCodexWeekly(ctx)

  // Act
  ctx.modelRegistry.authStorage.sessions.sticky = () => ({
    type: 'oauth',
    credentialId: 20,
  })
  finishRead([usageReport(10, [planLimit({ remaining: 25 })])])

  // Assert
  assert.equal(await pendingRead, undefined)
})

test('when OMP selects another Codex account, the quota identity changes', () => {
  // Arrange
  const ctx = codexContext({ credentialId: 10 })
  const originalKey = codexAccountKey(ctx)

  // Act
  ctx.modelRegistry.authStorage.sessions.sticky = () => ({
    type: 'oauth',
    credentialId: 20,
  })
  const nextKey = codexAccountKey(ctx)

  // Assert
  assert.notEqual(nextKey, originalKey)
})

function codexContext({ credentialId, reports }) {
  return {
    model: {
      provider: PROVIDER,
    },
    sessionManager: {
      getSessionId: () => 'session',
    },
    modelRegistry: {
      authStorage: {
        sessions: {
          sticky: () => {
            if (credentialId === undefined) return

            return {
              type: 'oauth',
              credentialId,
            }
          },
        },
        usage: {
          reports: async () => reports,
        },
      },
    },
  }
}

function usageReport(credentialId, limits) {
  return {
    provider: PROVIDER,
    fetchedAt: Date.now(),
    metadata: {
      credentialId,
    },
    limits,
  }
}

function planLimit({
  id = `${PROVIDER}:primary`,
  windowId = '7d',
  durationMs = 7 * DAY_MS,
  resetsAt,
  remaining,
  remainingFraction,
  usedFraction,
} = {}) {
  return {
    id,
    scope: {
      provider: PROVIDER,
      shared: true,
    },
    window: {
      id: windowId,
      durationMs,
      resetsAt,
    },
    amount: {
      unit: 'percent',
      remaining,
      remainingFraction,
      usedFraction,
    },
  }
}
