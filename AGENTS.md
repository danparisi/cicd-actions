# AGENTS.md

Library of pluggable GitHub composite actions + Dagger module for local parity. No app code, no workflows in this repo. Consumers SHA-pin (`danparisi/cicd-actions/<tool>@<full-sha> # vX`); the moving `v1` tag is for reference, never float it where SHAs are used. Branch `main`.

## Board

Canonical contract: workspace-root `AGENTS.md` ## Board. This repo has no
dedicated board: cross-repo work uses **GitHub Repos** (`github-repos`, keys
`GR-N`) — `BOARD_TITLE="GitHub Repos"`, repo dir from task/cwd. Flow per
`openspec/sdlc.yaml`: merge-only on `main` (no In review column, merging rides
In progress, `review_floor: none`); worktree `.worktrees/feat/GR-<n>-<slug>`.
Verify: `bash scripts/verify.sh` (pins+parity+anatomy+`tsc`, no engine needed).

## Docker access

`docker` CLI/SDKs already target the engine — use directly, don't probe. Unix socket `/var/run/docker.sock`, or `$DOCKER_HOST` TCP proxy in containers. Rule: `$DOCKER_HOST` set → proxy; else socket.

## Layout + composite anatomy

- `<tool>/action.yml` ×6: `opengrep/`, `trivy-fs/`, `gitleaks/`, `biome/`, `zizmor/`, `osv-scanner/`
- `dagger/` TS-SDK module (`src/index.ts`): `backendTest`, `frontendTest`, `lint`, `ci`

Every action: `mkdir reports/sarif` → run → empty-SARIF fallback (`{"version":"2.1.0","runs":[]}`) → `upload-sarif` (`if: always()`, unique `category`). Inputs: `fail-on` + `output` everywhere; `version` everywhere except `trivy-fs` (version = upstream tag `aquasecurity/trivy-action@v0.24.0`). Extras: `severity` (trivy-fs), `working-directory` (biome), `workflows` (zizmor).

`fail-on` defaults (contract — never change silently): blocking `'true'` = `trivy-fs` (HIGH,CRITICAL), `gitleaks`; warn-only `'false'` = `opengrep`, `biome`, `zizmor`, `osv-scanner`.

## Pinning

No `latest`/floating tags. Third-party actions: full SHA + version comment (Dependabot tracks only npm in `/dagger`, not action SHAs — re-pin manually; `trivy-action@0.24.0` already pinned, leave). Tool versions are `version` inputs; containers by immutable tag (not digest — arch-specific; `docker buildx imagetools inspect` when promoting). Current pins: `README.md` “Pinned versions” + `dagger/src/index.ts` constants where they exist (opengrep, gitleaks) — update both on bump; action-only versions (zizmor, biome, osv-scanner) intentionally have no Dagger constant (`scripts/verify.sh` asserts dagger must not pin biome).

## Dagger module

- `dagger.json` engine `v0.21.12`; runs need Dagger CLI 0.21+ + Docker. First run `dagger develop` (generates gitignored `sdk/`; `call` fails without it). Typecheck needs no engine: `cd dagger && npm ci && npx tsc --noEmit`.
- Local: `dagger call lint --source /path/to/app` (<60s, typically ~15s) or `dagger call ci --source …` (prints `ci green`).
- Gotchas: `frontendTest` + lint's eslint step fail without `frontend/` (pnpm + `lint` script assumed); `backendTest` needs `pom.xml` at root (`generate-sources` then `test`); `lint()` SARIF is container-scoped, never uploaded.

## Add a tool / release

1. New `<tool>/action.yml` per anatomy (new `category`, `version`/`fail-on`/`output` inputs).
2. Catalog + pin rows in `README.md` (+ Dagger constant if used in `lint()`).
3. Move `v1` guardrail-friendly (no `--force`): `git tag -f v1 && git push origin :refs/tags/v1 && git push origin v1`
