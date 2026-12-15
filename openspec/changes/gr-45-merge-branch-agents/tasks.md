# Tasks

## 1. cicd-actions flow + docs

- [ ] 1.1 In `openspec/sdlc.yaml`: add `merge_branch: main`; columns become [Backlog, Ready, In progress, Done] (drop Planned).
- [ ] 1.2 In `AGENTS.md`: fix ownership line for merge-only flow (no In review column; `board_require_owned` gates the In progress merge exit).
- [ ] 1.3 Run `bash scripts/verify.sh` and `openspec validate gr-45-merge-branch-agents --strict`; verify both pass.

## 2. nautica_core sibling commits (direct on develop)

- [ ] 2.1 In nautica_core `openspec/sdlc.yaml`: drop `Planned` from columns.
- [ ] 2.2 In nautica_core `AGENTS.md`: rewrite board/flow section to match its sdlc.yaml (shared NB board decision + merge-only flow + explicit BOARD_TITLE/BOARD_REPO_DIR rule).
- [ ] 2.3 Record both sibling commit SHAs in the card handoff.
