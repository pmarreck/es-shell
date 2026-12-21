# PLAN

Open work in priority order; completed items retire to `docs/PLAN_LOG.md`.
This repository is a fork of upstream `es`; `master` is the working branch.

## Open

## Recently completed

- [x] Pin the corrected Ghostty renderer and check stale cells, glyph rendering and fractional scales with the shared Chromium tests. (impact: 5, exposure: 10, upfront: 1, carrying: 1, id: 01a2961542d079faa65a5ec2334a231b, done: 2026-12-20T20:14:36.838527470-05:00)

- [x] Adopt the published Ghostty adapter and cursor pulse. Verify scrollback, responsive row counts, editing across resize and immediate blur with the pinned renderer. (impact: 5, exposure: 10, upfront: 5, carrying: 2, id: 01a294eced2d767abe9f8987dc6087aa, done: 2026-12-20T19:40:44.060257964-05:00)

- [x] Adopt the pinned shared Elm LineEditor v1, include its MIT license and verify editing and resize through es. (impact: 5, exposure: 10, upfront: 2, carrying: 1, id: 01a295bbfac8752594ca3628177188fa, done: 2026-12-20T18:46:56.425635481-05:00)

- [x] Migrate both interactive README URLs to optimized Elm. Verify the editor, command lifecycle, history, insertion point, cursor pulse, layouts and offline behavior. (impact: 5, exposure: 10, upfront: 7, carrying: 3, id: 01a294ecece2734fb7d0749e65a08067, done: 2026-12-20T15:10:17.478198946-05:00)

- [x] Keep a scrolled terminal in place during mouse selection and verify the copied text. (impact: 5, exposure: 10, upfront: 2, carrying: 1, id: 01a294c141d67c20b8965b7cadc93c7a, done: 2026-12-20T14:27:21.188089242-05:00)

- [x] Show a single Ghostty block at the prompt. Blink only while the terminal and document have focus, and verify the painted cursor in Chromium. (impact: 5, exposure: 10, upfront: 2, carrying: 1, id: 01a2948458347c96b99a181ea71f6eb7, done: 2026-12-20T13:31:20.321027189-05:00)

- [x] Show runnable examples, interactive prompts and the history of es in both README views. Provide a blank browser editor. (impact: 5, exposure: 10, upfront: 3, carrying: 1, id: 01a2940a0807711783d90ebd37f1df92, done: 2026-12-20T10:24:47.158095294-05:00)

- [x] Publish and verify an editable es README on GitHub Pages. Preserve existing formats and the upstream documentation. (impact: 5, exposure: 10, upfront: 6, carrying: 3, id: 01a293cb4273783982d21a292a18c748, done: 2026-12-20T09:40:04.180081972-05:00)
