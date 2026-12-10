import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import test from 'node:test'

import { quotaPace } from '../src/quota-pace.js'

function launchFooter(t, reports) {
  const handlers = new Map()
  const rows = new Map([['zz-omp-trainer.hint.00000', 'Trainer hint']])
  let credentialId = 1
  const ctx = {
    mode: 'tui', hasUI: true, agent: { kind: 'main' },
    model: { provider: 'openai-codex', baseUrl: 'https://chatgpt.com/backend-api' },
    sessionManager: { getSessionId: () => 'session' },
    modelRegistry: { authStorage: {
      sessions: { sticky: () => ({ credentialId, type: 'oauth' }) },
      usage: { reports },
    } },
    ui: { setStatus(key, value) { if (value) rows.set(key, value); else rows.delete(key) } },
  }
  quotaPace({ on: (event, fn) => handlers.set(event, fn), registerCommand() {} })
  const emit = event => handlers.get(event)({}, ctx)
  emit('session_start')
  t.after(() => emit('session_shutdown'))
  return { rows, emit, useAccount(id) { credentialId = id; emit('after_provider_response') } }
}

function report(credentialId, remaining) {
  return {
    provider: 'openai-codex', fetchedAt: Date.now(), metadata: { credentialId },
    limits: [{ id: 'openai-codex:primary', scope: { provider: 'openai-codex', windowId: '7d', shared: true }, window: { id: '7d', durationMs: 604800000 }, amount: { unit: 'percent', remaining, remainingFraction: remaining / 100 } }],
  }
}

test('when the account switches, the previous row disappears before the new reading arrives', async t => {
  // Arrange
  const pending = []
  const footer = launchFooter(t, () => new Promise(resolve => pending.push(resolve)))
  // Act / Assert
  pending.shift()([report(1, 86)])
  await setImmediate()
  assert.deepEqual([...footer.rows.values()].sort(), ['Codex weekly · 86% left ℹ️', 'Trainer hint'])

  footer.useAccount(2)
  assert.deepEqual([...footer.rows.values()], ['Trainer hint'])
  pending.shift()([report(2, 40)])
  await setImmediate()
  assert.deepEqual([...footer.rows.values()].sort(), ['Codex weekly · 40% left ℹ️', 'Trainer hint'])
})

test('when the session closes, a late reading cannot recreate the row', async t => {
  // Arrange
  let resolve
  const footer = launchFooter(t, () => new Promise(done => { resolve = done }))

  // Act
  footer.emit('session_shutdown')
  resolve([report(1, 86)])
  await setImmediate()

  // Assert
  assert.deepEqual([...footer.rows.values()], ['Trainer hint'])
})
