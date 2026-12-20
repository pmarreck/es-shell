# Continuous integration

Mechatron Prime CI, the project's self-hosted Nix continuous-integration
service, builds every pushed commit on `master`. It builds the flake
attributes listed in `.mechatron-prime/targets`:

- `packages.x86_64-linux.default`: the `es` binary.
- `checks.x86_64-linux.test`: builds `es`, then runs `make testrun` and the
  full `suite/tests` corpus inside the Nix sandbox.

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

The top-level `./test` runs both the native corpus and
`checks.x86_64-linux.browser` on x86-64 Linux. Chromium checks the generated
page at desktop and phone widths inside the Nix sandbox. The separate
Interactive README workflow publishes only the site output to GitHub Pages
after the browser check passes. The two retired configurations above stay
disabled.
