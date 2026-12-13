# RATIKKA contributor guide

Read [the backlog](docs/roadmap.md), [known issues](docs/issues.md) and [recent progress](docs/progress.md) when resuming work. Record new owner requests, later corrections and their acceptance checks as they arrive. Update status when a change reaches the main branch. Distinguish work in progress, local builds and the public edition.

- Keep the optional local reference game in `.local/reference/ratikka`. It includes hand-written production files. Never edit, stage or publish that directory, its archive, its assets, the host configuration or its generated data. The new game must build without it.
- Use isolated Git worktrees and focused pull requests. Check every outgoing commit with `python3 qa/check_tree.py HEAD`. Validate before merging. Do not deploy the site or distribute builds without the project owner's approval.
- Keep source archives, commercial or unresolved assets, tool installations, screenshots, logs and compiled city bundles out of Git. Track acquisition scripts, licences, source metadata, overrides and tests. Preserve stable feature IDs and live source hashes.
- Use EPSG:3879 easting/northing metres and N2000 heights at ingestion. Convert to local coordinates before float32 packing. The compiler owns alignment, surfaces, clearances and elevations. A renderer may decorate compiled features without moving them.
- Focus on line 12 first. Validate both directions, including at a lower frame rate. Any visual change needs a real render, a repeatable camera and a human-readable description of what remains wrong. Keep measured numbers separate from goals.
- The owner completed the encounter consultation. Design and implement future encounters as discoveries. Keep descriptions spoiler-free in progress reports, previews, commits and PR summaries unless the owner asks for details. The optional local archive lives under the ignored design directory. Delegated work uses GPT-6.3 Astra only. Keep the workstreams disjoint and ask low-effort Astra reviewers to critique actual captures.
- Update the relevant source inventory and docs/progress.md as milestones land. Record gaps and download failures explicitly.
