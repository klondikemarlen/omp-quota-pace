import { codexAccountKey, readCodexWeekly } from './read-codex-weekly.js'
import { renderQuotaPace } from './render-quota-pace.js'

// OMP sorts status keys: after project-time and before zz-omp-trainer.hint.*.
const statusKey = 'zz-omp-quota-pace'
const providers = new Map([
  ['openai-codex', { accountKey: codexAccountKey, read: readCodexWeekly }],
])

function watchFooter(ctx) {
  let accountKey, reading, request, lastText, demo
  let nextRead = 0

  function display(text) {
    if (text === lastText) return
    ctx.ui.setStatus(statusKey, text)
    lastText = text
  }

  function paint(now) {
    if (demo && now < demo.until) return display(demo.text)
    demo = undefined
    display(renderQuotaPace(reading, now))
  }

  function refresh() {
    const now = Date.now()
    const provider = providers.get(ctx.model?.provider)
    const key = provider?.accountKey(ctx)
    if (accountKey !== key) {
      request?.abort()
      request = undefined
      accountKey = key
      reading = undefined
      nextRead = 0
    }
    if (reading?.resetsAt <= now) {
      reading = undefined
      nextRead = 0
    }
    paint(now)
    if (!key || request || now < nextRead) return

    const controller = new AbortController()
    request = controller
    nextRead = now + 60_000
    async function read() {
      let result
      try {
        result = await provider.read(ctx, { signal: controller.signal })
      } catch {
        // Usage is optional: discard the old reading and retry on the next refresh.
      }
      if (controller.signal.aborted) return
      request = undefined
      if (provider.accountKey(ctx) !== key) return refresh()
      const completedAt = Date.now()
      if (result?.resetsAt <= completedAt) reading = undefined
      else reading = result
      paint(completedAt)
    }
    void read()
  }

  const timer = setInterval(refresh, 2_000)
  timer.unref()
  refresh()
  return {
    refresh,
    preview() {
      const startsAt = new Date(2026, 0, 5, 9).getTime()
      const now = new Date(2026, 0, 8, 9).getTime()
      const sample = { label: 'Sample weekly', startsAt, resetsAt: startsAt + 7 * 86_400_000, percentRemaining: 25 }
      demo = { text: renderQuotaPace(sample, now), until: Date.now() + 10_000 }
      display(demo.text)
    },
    close() {
      clearInterval(timer)
      request?.abort()
      display(undefined)
    },
  }
}

export function quotaPace(pi) {
  let footer
  function stop() {
    footer?.close()
    footer = undefined
  }
  function start(_event, ctx) {
    stop()
    if (ctx.mode === 'tui' && ctx.hasUI && ctx.agent.kind === 'main') footer = watchFooter(ctx)
  }

  for (const event of ['session_start', 'session_switch', 'session_branch', 'session_clear']) pi.on(event, start)
  pi.on('after_provider_response', () => footer?.refresh())
  pi.on('session_shutdown', stop)
  pi.registerCommand('quota-pace', {
    description: 'Preview the weekly quota footer for 10 seconds: /quota-pace demo',
    getArgumentCompletions: prefix => ['demo'].filter(value => value.startsWith(prefix)).map(value => ({ value, label: value })),
    handler(args, ctx) {
      if (args.trim() === 'demo') footer?.preview()
      else ctx.ui.notify('Usage: /quota-pace demo (10-second sample)', 'info')
    },
  })
}

export default quotaPace
