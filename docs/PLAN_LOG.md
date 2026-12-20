# PLAN log

Completed PLAN.md items retired by plan-retire, oldest retirement first.

## Retired 2026-10-14

- [x] [Recently completed] Preserve historical fork state on `legacy-attempt-to-add-readline-and-jc` and re-point `yolo` to upstream `master` (completed 2026-02-18 09:57 EST).
- [x] [Recently completed] Add `flake.nix` + `flake.lock` for reproducible local development (completed 2026-02-18 09:57 EST).

## Retired 2026-12-20

- [x] [Recently completed] Expose a real Nix package/check output for `es` so CI and Garnix can build it (completed 2026-02-18 09:57 EST).
- [x] [Recently completed] Add GitHub Actions workflow with downloadable build artifacts across Linux/macOS architectures (completed 2026-02-18 09:57 EST).
- [x] [Recently completed] Add `garnix.yaml` and README badges for GitHub Actions + Garnix status (completed 2026-02-18 09:57 EST).
- [x] [Open] Commit `share/capture.es` and `test/tests/capture.es` after a clean out-of-tree build and full suite pass (54/54) (done 2026-10-14 16:50 EDT).
- [x] [Open] Mechatron Prime CI passes on e40377f (badge PASSING); coverage gaps reported to mechatron-prime; es-shell declared Linux-only for now (done 2026-10-14 19:40 EDT).
- [x] [Open] Posted the reviewed comment closing XS issue #18 (declined XS maintenance, pointed to varehus/XS) and closed it as not planned (done 2026-10-14 20:12 EDT).
- [x] [Open] Build and test out of tree with Nix wrappers, moving the test sources to suite/ to free the command name. (impact: 5, exposure: 10, upfront: 3, carrying: 1, id: 01a293ce5a72797ea357ac5b9b920d7a, done: 2026-12-20T09:15:04.604502968-05:00)
- [x] [Open] Investigate and harden against host `AWK` overrides (e.g., `frawk`) in non-Nix local workflows. (done: 2026-12-20T09:15:05.188502091-05:00, id: 01a293ce5efe7b03aa4530d13aa292a3)
- [x] [Open] Make `share/capture.es` run its helper with `bash -c` instead of `bash -lc`, so the login profile cannot leak stderr noise or state into captures (prove with a failing test using a noisy temporary HOME). (done: 2026-12-20T09:18:36.383267473-05:00, id: 01a293d19ab97c56a945566bb6ff8fdf)
- [x] [Recently completed] Add GitHub Actions test matrix (Linux + macOS, x86_64 + aarch64) with artifact gating (completed 2026-02-18 10:22 EST).
- [x] [Recently completed] Harden `test/tests/wait.es` for Darwin process visibility/`ps` behavior so macOS can run the full unfiltered suite (completed 2026-02-18 10:38 EST).
- [x] [Recently completed] Add seeded deterministic benchmark workloads (`es` vs `bash`, with optional `awk` baseline) via `./bm` + `bench/dprng.awk` (completed 2026-02-22 00:40 EST).
- [x] [Recently completed] Add `WHY_ES.md` onboarding/sales guide with examples validated by `test/tests/why_es_doc.es` (completed 2026-02-22 00:29 EST).
