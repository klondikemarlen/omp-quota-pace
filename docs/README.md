# How the quota footer stays current

**Leaving the footer open does not consume model tokens.** It reads usage metadata through OMP and computes pace locally. It does not send prompts, add text to the model’s context, or start model turns. A quota lookup may use the network, but it is not an inference request. `/quota-pace demo` uses a local sample, not a model.

## Why can pace change while the percentage stays the same?

The two numbers run on different clocks. The footer checks the active account and recalculates the row every two seconds in the main interactive OMP session. It also checks after a provider response. It writes the row only if the text changed. Pace uses a minimum budget of one scheduled hour from the weekly reset. Once that hour has elapsed, the budget grows during scheduled work hours, so the multiplier can fall even without a new usage report. Over the weekend that budget clock stops, but the reset countdown keeps moving.

The percentage comes from OMP’s account usage report, not the timer. For the same account and quota window, the plugin requests a report at most once per minute per running footer and does not start a second lookup while one is pending. OMP may serve a cached report: a completed prompt need not immediately change the percentage, and a minute between lookups does not guarantee a minute between network requests. Starting or switching sessions, changing accounts, or reaching a known reset can trigger an earlier lookup.

## Why did the row disappear?

A missing row means **no usable reading**, not “quota exhausted” or “on budget.” On an account change or known reset, the footer drops the previous reading rather than attributing it to the next account or week. The Codex adapter accepts only a matching weekly report for the selected OAuth account and rejects reports more than ten minutes old. A valid percentage alone is still useful: the footer shows it without a pace verdict.

Use `omp usage --provider openai-codex` to inspect the available account reports. Seeing an account there does not establish that the current session is using it. To see how to read a quota warning, run `/quota-pace demo`. Its sample appears in chat even when the live footer is absent. It neither changes the footer nor verifies that live data is available.

The [footer lifecycle](../src/quota-pace.js) owns local timing and refresh triggers. The [Codex reader](../src/read-codex-weekly.js) owns attribution and freshness; the [pace renderer](../src/render-quota-pace.js) owns work-hour arithmetic and which facts to show.
