# omp-quota-pace

See whether the current account’s weekly quota is lasting through the workweek. The plugin adds one row below the OMP editor, after project time and above the working directory (`cwd/wt`) when those rows are present:

```text
Codex weekly · 🔥 1.25× pace · 25% left · resets in 2d 19h
```

Install with `omp plugin install github:klondikemarlen/omp-quota-pace`, then launch a fresh OMP session. `/quota-pace demo` posts a labeled sample in chat without a model request. The live footer stays in place.

**How to read it:** Pace compares reported usage with the budget for elapsed work hours. The week starts at the provider’s reset, not Monday. Only weekdays from 09:00 to 17:00 local time count toward the 40 hours. Weekend usage still counts. The reset countdown always uses calendar time.

**Starting early:** Until one scheduled hour has passed, pace uses one hour’s budget (2.5% of the week). With 99% left, you’ll see `0.40× pace` even before 09:00. After that first hour, only elapsed work hours count. After 24 hours of work, the budget is 60%; spending 75% is `1.25×`.

A flame means spending is ahead of budget. Exactly on budget is `1.00×`; a value close enough to round to `1.00×` shows `<` or `>`. Tiny reported usage that would round to zero shows `<0.01× pace`. `0.00× pace` means the provider reports no usage.

**What appears:** v1 reads OMP’s Codex weekly account report. Partial data shows only what is known. No row means no attributable, usable reading—not zero usage. A new session may need its first normal request before OMP identifies an account. The plugin never picks one, triggers a model request, or changes provider limits. Use `omp usage --provider openai-codex` for OMP’s per-account breakdown.

See [How the quota footer stays current](https://github.com/klondikemarlen/omp-quota-pace/blob/main/docs/README.md) for refresh timing, token use, and what to check when the row disappears.

**Development:** `npm test` runs the focused plugin tests. Quota integrations supply account attribution and normalized allowance facts; the footer and workweek calculation are shared.
