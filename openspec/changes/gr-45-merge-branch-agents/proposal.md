# Proposal

## Why

GR-45 (SDLC audit): cicd-actions merges to `main` (its only branch) but `openspec/sdlc.yaml` declares no `merge_branch`, so the engine default `develop` would target a nonexistent branch; its AGENTS.md also mentions `board_require_owned` "before In review/Done" although this merge-only flow has no In review column. Sibling drift in nautica_core: AGENTS.md describes a superseded flow (dated `docs/superpowers` specs -> Ready -> Planned -> In progress -> In review -> merge at In review->Done, "missing sdlc = default six columns") contradicting its own merge-only `openspec/sdlc.yaml`, and nautica_core shares board+prefix NB with nautica2019 with no recorded rule.

## What Changes

cicd-actions (this repo, on the card branch):

- `openspec/sdlc.yaml`: add `merge_branch: main`; drop the orphaned `Planned` column (Ready -> In progress direct). Sequencing note: the drop rides this branch because `flow_guard` reads the worktree flow copy for sequence — Ready->In progress is otherwise refused. Hub-side seed/server removal stays HUB-871.
- `AGENTS.md`: ownership line corrected for the merge-only flow (no In review column; `board_require_owned` gates the In progress merge exit).

nautica_core (sibling checkout, direct docs/flow commits on its `develop` — open authorship for docs-only edits; commit SHAs recorded in the handoff):

- `openspec/sdlc.yaml`: drop `Planned` (Ready -> In progress direct, mirroring cicd-actions).
- `AGENTS.md` board section rewritten to match its `sdlc.yaml`: shared `nautica2019` board (slug nautica-2019, NB keys) by documented decision — core work ALWAYS resolves board explicitly (`BOARD_TITLE=nautica2019` + `BOARD_REPO_DIR=<nautica_core checkout>` per task; never resolve board from the NB prefix alone, it is ambiguous with nautica2019's own NB keys). Flow text: merge-only (merge rides In progress exit), `openspec: false`, no dated spec artifacts, worktree before Ready->In progress. Own-board creation deferred (admin board + registry change is a separate decision; revisit if NB collision bites in practice).

Out of scope: hub seed defaults / server Planned handling (HUB-871), any code, board creation.

## Capabilities

### New Capabilities
- (none)

### Modified Capabilities
- (none)

## No behaviour change

Flow-file declarations + docs prose only: `merge_branch` declares the branch the merge gate already must target, `Planned` removal deletes a column no engine machinery supports, AGENTS texts corrected. No tool/action behavior changes; `scripts/verify.sh` untouched.

## Impact

- Affected code: `openspec/sdlc.yaml`, `AGENTS.md` (this repo); `openspec/sdlc.yaml`, `AGENTS.md` (nautica_core sibling commits).
- GLOSSARY terms: none-new
- ADR: none — no hard call
