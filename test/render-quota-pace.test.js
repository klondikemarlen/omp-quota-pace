import assert from 'node:assert/strict'
import test from 'node:test'

import { renderQuotaPace } from '../src/render-quota-pace.js'

function localTime(day, hours, minutes = 0) {
  return new Date(2026, 0, day, hours, minutes).getTime()
}

for (const [percentRemaining, expectedPace] of [
  [25, '🔥 1.25× pace'],
  [40, '1.00× pace'],
  [40.01, '<1.00× pace'],
  [39.99, '🔥 >1.00× pace'],
  [99.99, '<0.01× pace'],
  [100, '0.00× pace'],
]) {
  test(`when 24 work hours have elapsed with ${percentRemaining}% left, shows ${expectedPace}`, () => {
    // Arrange
    const reading = {
      label: 'Codex weekly',
      percentRemaining,
      startsAt: localTime(5, 9),
      resetsAt: localTime(12, 9),
    }

    // Act / Assert
    assert.equal(
      renderQuotaPace(reading, localTime(7, 17)),
      `Codex weekly · ${expectedPace} · ${percentRemaining}% left · resets in 4d 16h`,
    )
  })
}

test('when the weekly window resets Thursday afternoon, starts accrual at that instant', () => {
  // Arrange
  const reading = {
    label: 'Codex weekly',
    percentRemaining: 70,
    startsAt: localTime(8, 13),
    resetsAt: localTime(15, 13),
  }

  // Act / Assert
  assert.equal(
    renderQuotaPace(reading, localTime(9, 13)),
    'Codex weekly · 🔥 1.50× pace · 70% left · resets in 6d',
  )
})

test('when the weekend passes, the countdown falls but pace changes only with use', () => {
  // Arrange
  const reading = {
    label: 'Codex weekly',
    percentRemaining: 70,
    startsAt: localTime(8, 13),
    resetsAt: localTime(15, 13),
  }

  // Act / Assert
  assert.equal(
    renderQuotaPace(reading, localTime(9, 17)),
    'Codex weekly · 1.00× pace · 70% left · resets in 5d 20h',
  )
  assert.equal(
    renderQuotaPace(reading, localTime(12, 9)),
    'Codex weekly · 1.00× pace · 70% left · resets in 3d 4h',
  )
  assert.equal(
    renderQuotaPace({ ...reading, percentRemaining: 60 }, localTime(12, 9)),
    'Codex weekly · 🔥 1.33× pace · 60% left · resets in 3d 4h',
  )
})

test('when another provider has a partial-hour window start and read time, counts both partial hours', () => {
  // Arrange
  const reading = {
    label: 'Example weekly',
    percentRemaining: 80,
    startsAt: localTime(8, 13, 30),
    resetsAt: localTime(15, 13, 30),
  }

  // Act / Assert
  assert.equal(
    renderQuotaPace(reading, localTime(9, 13, 30)),
    'Example weekly · 1.00× pace · 80% left · resets in 6d',
  )
})

test('when daylight saving starts, work hours keep their local clock times', (t) => {
  // Arrange
  const previousTimeZone = process.env.TZ
  process.env.TZ = 'America/New_York'
  t.after(() => {
    if (previousTimeZone === undefined) {
      delete process.env.TZ
    } else {
      process.env.TZ = previousTimeZone
    }
  })

  const reading = {
    label: 'Codex weekly',
    percentRemaining: 67.5,
    startsAt: Date.parse('2026-03-05T13:00:00-05:00'),
    resetsAt: Date.parse('2026-03-12T14:00:00-04:00'),
  }

  // Act / Assert
  assert.equal(
    renderQuotaPace(reading, Date.parse('2026-03-09T10:00:00-04:00')),
    'Codex weekly · 1.00× pace · 67.5% left · resets in 3d 4h',
  )
})

for (const [percentRemaining, expectedPace] of [
  [99.99, '<0.01× pace'],
  [99.9, '0.04× pace'],
  [99, '0.40× pace'],
  [97.5, '1.00× pace'],
  [97, '🔥 1.20× pace'],
]) {
  test(`when work has not started and ${percentRemaining}% remains, shows ${expectedPace}`, () => {
    // Arrange
    const reading = {
      label: 'Codex weekly',
      percentRemaining,
      startsAt: localTime(5, 8),
      resetsAt: localTime(12, 8),
    }

    // Act / Assert
    assert.equal(
      renderQuotaPace(reading, localTime(5, 8, 32)),
      `Codex weekly · ${expectedPace} · ${percentRemaining}% left · resets in 6d 23h`,
    )
  })
}

test('when scheduled time passes one hour, replaces the minimum rather than adding it', () => {
  // Arrange
  const reading = {
    label: 'Codex weekly',
    percentRemaining: 99,
    startsAt: localTime(5, 8),
    resetsAt: localTime(12, 8),
  }

  // Act / Assert
  assert.equal(renderQuotaPace(reading, localTime(5, 9, 30)), 'Codex weekly · 0.40× pace · 99% left · resets in 6d 22h')
  assert.equal(renderQuotaPace(reading, localTime(5, 10)), 'Codex weekly · 0.40× pace · 99% left · resets in 6d 22h')
  assert.equal(renderQuotaPace(reading, localTime(5, 11)), 'Codex weekly · 0.20× pace · 99% left · resets in 6d 21h')
})

test('when a fact or verified weekly timing is missing, shows the known facts without pace', () => {
  // Arrange
  const now = localTime(5, 9)
  const reading = { label: 'Codex weekly', percentRemaining: 86, resetsAt: localTime(12, 1) }

  // Act / Assert
  assert.equal(renderQuotaPace({ ...reading, resetsAt: undefined }, now), 'Codex weekly · 86% left')
  assert.equal(renderQuotaPace({ ...reading, percentRemaining: undefined }, now), 'Codex weekly · resets in 6d 16h')
  assert.equal(renderQuotaPace(reading, now), 'Codex weekly · 86% left · resets in 6d 16h')
})

test('when some facts are invalid, shows only valid facts without pace', () => {
  // Arrange
  const now = localTime(5, 9)
  const reading = { label: 'Codex weekly', percentRemaining: 86, resetsAt: localTime(12, 1) }

  // Act / Assert
  assert.equal(renderQuotaPace({ ...reading, percentRemaining: 101 }, now), 'Codex weekly · resets in 6d 16h')
  assert.equal(renderQuotaPace({ ...reading, resetsAt: Infinity }, now), 'Codex weekly · 86% left')
  assert.equal(renderQuotaPace({ ...reading, startsAt: localTime(6, 9) }, now), 'Codex weekly · 86% left · resets in 6d 16h')
})

test('when the reading is missing or has no valid facts, omits the row', () => {
  // Arrange
  const now = localTime(5, 9)

  // Act / Assert
  assert.equal(renderQuotaPace(undefined, now), undefined)
  assert.equal(renderQuotaPace({ label: 'Codex weekly' }, now), undefined)
  assert.equal(renderQuotaPace({ label: 'Codex weekly', percentRemaining: -1, resetsAt: NaN }, now), undefined)
})

test('when the window resets, drops the expired reading and renders the next window once available', () => {
  // Arrange
  const resetsAt = localTime(12, 1)
  const reading = { label: 'Codex weekly', percentRemaining: 25, resetsAt }

  // Act / Assert
  assert.equal(renderQuotaPace(reading, resetsAt - 1), 'Codex weekly · 25% left · resets in <1m')
  assert.equal(renderQuotaPace(reading, resetsAt), undefined)
  assert.equal(
    renderQuotaPace({ ...reading, percentRemaining: 100, startsAt: resetsAt, resetsAt: localTime(19, 1) }, resetsAt),
    'Codex weekly · 0.00× pace · 100% left · resets in 7d',
  )
})
