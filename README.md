# omp-quota-pace

See whether the current account’s weekly quota is lasting through the workweek. The plugin adds one row below the OMP editor, just above Trainer when installed:

```text
Codex weekly · 25% left · resets in 2d 19h · 1.25× pace 🔥
```

Install with `omp plugin install github:klondikemarlen/omp-quota-pace`, then launch a fresh OMP session. Use `/quota-pace demo` for a labeled 10-second preview without making a model request.

**How to read it:** ✅ means on or under budget; 🔥 means over budget; ℹ️ means quota facts are available without a pace verdict. After 24 of 40 scheduled hours, 60% of the allowance is budgeted; spending 75% is `1.25×`. Exactly on budget is `1.00×`; a value close enough to round to `1.00×` shows `<` or `>` so the verdict stays clear. The week starts at the provider’s reset, not Monday. Only weekdays from 09:00 to 17:00 local time accrue budget. Weekend usage still counts. The reset countdown always uses calendar time.

**What appears:** v1 reads OMP’s Codex weekly account report. Partial data shows only what is known. No row means no attributable, usable reading—not zero usage. A new session may need its first normal request before OMP identifies an account. The plugin never picks one, triggers a model request, or changes provider limits. Use `omp usage --provider openai-codex` for OMP’s per-account breakdown.

**Development:** `npm test` runs the focused plugin tests. Quota integrations supply account attribution and normalized allowance facts; the footer and workweek calculation are shared.
