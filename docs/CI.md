# Continuous integration

Mechatron Prime CI, the project's self-hosted Nix continuous-integration
service, builds every pushed commit on `master`. It builds the flake
attributes listed in `.mechatron-prime/targets`:

- `packages.x86_64-linux.default`: the `es` binary.
- `checks.x86_64-linux.test`: builds `es`, then runs `make testrun` and the
  full `suite/tests` corpus inside the Nix sandbox.
- `checks.x86_64-linux.elm` checks formatting, Elm tests and elm-review offline.
- `checks.x86_64-linux.browser` exercises the optimized site in Chromium.

## Retired configuration kept in place

Two earlier CI configurations remain in the tree for reference.
Neither one runs.

- `.github/workflows/ci.yml` (GitHub Actions) is disabled in the repository's
  Actions settings. It tested on x86_64 and ARM64 Linux and on macOS and
  uploaded per-platform build artifacts.
- `garnix.yaml` configured Garnix CI, a hosted service that shut down on
  2026-07-15. With no service to read it, the file has no effect.

## Supported platforms

This fork supports Linux only for now; macOS is out of scope, a decision the
BDFN (Benevolent Dictator For Now) made on 2026-10-14. Mechatron Prime CI
builds and tests x86_64 Linux. ARM64 Linux is not yet tested, and CI does not
publish build artifacts. The flake still declares macOS outputs, but nothing
builds or tests them, so they may stop working. Re-enabling the GitHub Actions
workflow would restore macOS and ARM64 runs if that decision changes.

## Interactive README

Run `nix build .#site -o result-site` to produce a standalone
`result-site/README.html`. The generator reads the opening and code blocks
from README.md and compares the transcript with native es. Emscripten
compiles the same interpreter sources with a memory-only filesystem.
The application creates a disposable worker for each request. The pinned
ghostty-web package supplies the terminal. Its Ghostty submodule at
`5714ed07a1012573261b7b7e3ed2add9c1504496` supplies the accompanying
MIT notice. No font files are distributed.

The root URL, `index.html` and `README.html` serve the same document.
The initial HTML includes all the examples, output and reference sections.
Elm mounts into the playground, owns editor drafts, prompt editing and run
state, and passes requests to the browser adapters. Ghostty owns the
terminal canvas. Each worker receives a bounded script, argument vector and
standard input. It has no host filesystem mounts. The project’s Nix pin
supplies the Elm compiler and tools. The application and review project
each have an `elm-srcs.nix` beside their manifest.

The top-level `./test` runs the native, Elm and browser checks. Chromium
exercises the optimized page at 320, 390, 1360 and 3440 pixels, including
keyboard editing, clipboard selection, cursor pixels, error recovery and
script-free rendering. The Interactive README workflow publishes only the
site output to GitHub Pages after the Elm and browser checks pass.
