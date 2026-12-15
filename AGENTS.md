# AGENTS.md

Library of pluggable GitHub composite actions + Dagger module for local parity. Consumers pin `@v1`. No app code, no test suite, no workflows in this repo.

## Board (issue tracker — `flowpilot-board-*` skills, never `gh`)

Cross-repo hygiene and pipeline work is tracked on the support board (dev stage
`https://lenovo-m80q.tailc0ff69.ts.net/flowpilot-hub/dev`), board
**`GitHub Repos`** (slug `github-repos`, keys `GR-N`) — this repo has no dedicated
board and no GitHub Issues flow.

- **Env:** the runtime provides host vars (`BOARD_BASE_URL`, `BOARD_AGENT` default) — never hand-export them. If host vars are unset, report broken provisioning instead of working around it with a manual export. The task provides ticket vars (`BOARD_TITLE="GitHub Repos"`) per ticket; the skills resolve the rest. Transport lives in `~/.config/flowpilot-cli/config.json` (vault backup `support.BOARD_TOKEN`; never print or commit it). Prove with `flowpilot-cli health` +
  `flowpilot-cli boards find "GitHub Repos"`.
- **Skills** (global links): `~/.agents/skills/flowpilot-board-create-backlog-issue`,
  `-handle-backlog-issue`, `-create-ready-issue`, `-implement-issue`, `-review-issue`,
  `-dispatch`, backed by `flowpilot-hub/skills/`. All move entrypoints are
  flow-guarded (`openspec/sdlc.yaml` governs every move; this repo already has
  its own — merge-only flow on `main`, merging rides In progress). Claim before writing (`board_claim_card`),
  `board_require_owned` gates the In progress merge exit (this flow has no In review
  column); only an `LLM` user is assignable.
- **Work here:** branch `main`, worktree `.worktrees/feat/GR-<n>-<slug>`, merge at
  `In progress→Done` only (this repo's flow has no In review column — merging
  rides In progress). Verification is this repo's: `cd dagger && npm ci && npx
  tsc --noEmit` for typecheck, `dagger call lint --source <app>` when the engine is
  available, and the consuming repo's gates for anything shipped to `v1`.

## Docker access

`docker` CLI/SDKs already target the engine — use them directly, don't probe.
- Unix socket: `/var/run/docker.sock` (host or privileged container).
- TCP proxy inside containers: `$DOCKER_HOST` set (e.g. `tcp://<ip>:2375`) → docker-in-docker gateway; `docker info` confirms it works.
- Rule: `$DOCKER_HOST` set → TCP proxy; else socket.

## Layout

- `<tool>/action.yml` — one composite action each: `opengrep/`, `trivy-fs/`, `gitleaks/`, `biome/`, `zizmor/`, `osv-scanner/`
- `dagger/` — Dagger TS-SDK module (`src/index.ts`): `backendTest`, `frontendTest`, `lint`, `ci`

## Composite action anatomy (all 6 follow it)

`mkdir reports/sarif` → run tool → empty-SARIF fallback (`{"version":"2.1.0","runs":[]}` if file missing) → `upload-sarif` with `if: always()` and unique `category`.
Standard inputs: `fail-on` (`'true'`/`'false'`) + `output` (default `reports/sarif/<tool>.sarif`) everywhere; `version` everywhere except `trivy-fs` (tool version is the upstream tag `aquasecurity/trivy-action@v0.24.0`, not an input). Per-action extras: `severity` (trivy-fs), `working-directory` (biome), `workflows` (zizmor).

`fail-on` defaults (contract — never change silently, `description` states it):
- Blocking `'true'`: `trivy-fs` (HIGH,CRITICAL), `gitleaks`
- Warn-only `'false'`: `opengrep`, `biome`, `zizmor`, `osv-scanner`

## Pinning rules

- No `latest`/floating tags. Third-party actions pinned to full commit SHA with version in trailing comment (re-pin manually — `.github/dependabot.yml` tracks only npm in `/dagger`, not GH Action SHAs). `trivy-action@0.24.0` stays as-is (already pinned).
- Tool versions are `version` inputs with defaults; containers pinned by immutable tag (not digest — digests are arch-specific; resolve via `docker buildx imagetools inspect <ref>` when promoting).
- Current pins live in `README.md` "Pinned versions" + the `dagger/src/index.ts` constants where they exist (opengrep, gitleaks) — update both when bumping those; action-only versions (zizmor, biome, osv-scanner) intentionally have no Dagger constant (`scripts/verify.sh` asserts dagger must not pin biome).

## Dagger module

- `dagger.json` engine `v0.21.12`; requires Dagger CLI 0.21+ + Docker daemon for runs.
- First `dagger develop` in `dagger/` (generates gitignored `sdk/` bindings; `call` fails at load without it). Typecheck needs no engine/Docker (`node_modules/` not vendored): `npm ci && npx tsc --noEmit`.
- Local runs: `cd dagger && dagger call lint --source /path/to/app` (<60s budget, typically ~15s) or `dagger call ci --source /path/to/app` (prints `ci green`).
- Gotchas: `frontendTest` + the eslint step of `lint()` mount `source.directory("frontend")` and fail without `frontend/` (pnpm + a `lint` script assumed); `backendTest` needs `pom.xml` at source root (`mvn -B generate-sources` then `mvn -B test -DskipTests=false`); `lint()` is blocking but its SARIF is container-scoped (`/tmp/opengrep.sarif`) and never uploaded — upload happens only in composite actions.
- Pre-push check (no engine/Docker): `bash scripts/verify.sh` (pins + parity + anatomy + `tsc`).

## Add a tool / release

1. New `<tool>/action.yml` following anatomy above (new `category`, `version`/`fail-on`/`output` inputs).
2. Add catalog + pin rows in `README.md` (and Dagger constant if used in `lint()`).
3. Move `v1` tag guardrail-friendly (no `--force`):
   `git tag -f v1 && git push origin :refs/tags/v1 && git push origin v1`
