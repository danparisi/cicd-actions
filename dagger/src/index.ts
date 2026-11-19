import { dag, Directory, func, object } from "@dagger.io/dagger"

/**
 * Pinned tool versions (immutable tags; resolve to digests for full
 * supply-chain pinning, e.g. `docker buildx imagetools inspect <ref>`):
 * - opengrep v1.30.0 (matches homeserver-runner baked binary;
 *   musl binary from GitHub Releases — no official opengrep image exists)
 * - gitleaks v8.30.1 (latest stable as of 2026-09-21)
 * NOTE: Dagger lint() is blocking and container-scoped (/tmp/*.sarif,
 * never uploaded); the JS lint step runs the consumer repo's own
 * `pnpm run lint` (eslint, blocking) instead of zero-config Biome —
 * Biome has no repo config in consumers and its defaults contradict
 * eslint-governed codebases (see biome/action.yml, warn-only there).
 * Opengrep configs mirror opengrep/action.yml.
 * Keep aquasecurity/trivy-action@0.24.0 as is (already pinned).
 */
const OPENGREP_VERSION = "1.30.0"
const OPENGREP_MUSL_URL = `https://github.com/opengrep/opengrep/releases/download/v${OPENGREP_VERSION}/opengrep_musllinux_x86`
const GITLEAKS_IMAGE = "zricethezav/gitleaks:v8.30.1"
const NODE_IMAGE = "node:24-alpine"

/**
 * Generated/vendored directories Opengrep must skip.
 *
 * The Dagger `lint()` mount has no `.git` (Dagger strips it), so Opengrep
 * falls back to a filesystem walk where `.gitignore` does not apply and its
 * built-in ignores do not skip `node_modules`. A dirty local working tree
 * (node_modules, dist, build output, worktrees) would then drown the blocking
 * pre-push gate in third-party findings that a clean CI checkout never has.
 *
 * Single source of truth: byte-identical to the `excludes` variable in
 * opengrep/action.yml; scripts/verify.sh asserts parity.
 */
const OPENGREP_EXCLUDES =
  "node_modules dist build out target coverage vendor .venv venv __pycache__ .next .nuxt .svelte-kit .turbo .cache .pytest_cache .mypy_cache .ruff_cache .parcel-cache bower_components .dart_tool htmlcov logs test-results playwright-report allure-results allure-report .worktrees .idea .vscode"

/**
 * App-agnostic CI pipeline.
 *
 * Intended usage from any app repo (local parity with GitHub workflows):
 *
 *   dagger -m github.com/danparisi/cicd-actions/dagger@v1 call ci --source .
 *
 * Or from a checkout of this repo:
 *
 *   cd dagger && dagger call ci --source /path/to/app
 *
 * NOTE: lint() findings fail the call (blocking), matching the
 * warn-only vs blocking contract documented in the repo README — except
 * the SARIF produced inside lint() containers is container-scoped and is
 * NOT uploaded anywhere on local runs (intended; upload happens only in
 * the GitHub composite actions via upload-sarif).
 */
@object()
export class Cicd {
  /**
   * Java backend: regenerate sources then run the full test suite.
   * Expects a Maven project at the source root (pom.xml).
   */
  @func()
  async backendTest(source: Directory): Promise<string> {
    return dag
      .container()
      .from("maven:3.9-eclipse-temurin-25")
      .withMountedDirectory("/app", source)
      .withMountedCache("/root/.m2", dag.cacheVolume("m2"))
      .withWorkdir("/app")
      .withExec(["mvn", "-B", "generate-sources"])
      .withExec(["mvn", "-B", "test", "-DskipTests=false"])
      .stdout()
  }

  /**
   * Node frontend: install, codegen, typecheck, build, unit tests.
   * Expects the app under `frontend/` (pnpm, Vitest).
   * Fail-fast: missing `frontend/` throws from source.directory() —
   * intentional (no silent skip); see README "App-agnostic limits".
   */
  @func()
  async frontendTest(source: Directory): Promise<string> {
    return dag
      .container()
      .from(NODE_IMAGE)
      .withExec(["corepack", "enable"])
      .withMountedDirectory("/app/frontend", source.directory("frontend"))
      .withWorkdir("/app/frontend")
      .withMountedCache("/root/.local/share/pnpm/store", dag.cacheVolume("pnpm"))
      .withExec(["pnpm", "install", "--frozen-lockfile"])
      .withExec(["pnpm", "run", "generate"])
      .withExec(["pnpm", "exec", "tsc", "--noEmit"])
      .withExec(["pnpm", "run", "build"])
      .withExec(["pnpm", "run", "test:run"])
      .stdout()
  }

  /**
   * Fast static analysis (<60s target for pre-push): Opengrep + Gitleaks
   * (blocking), then the repo's own `pnpm run lint` on `frontend/`
   * (blocking, stack-native eslint). Requires `frontend/` with pnpm and
   * a `lint` script; `ci()` additionally requires root `pom.xml`
   * (via `backendTest`); missing dirs/scripts fail fast — no fallback.
   *
   * The Opengrep binary lives in a named cache volume, downloaded once
   * per engine cache — not on every run (pre-push would pay the GitHub
   * release download each time otherwise).
   */
  @func()
  async lint(source: Directory): Promise<string> {
    // Opengrep SAST (musl release binary on alpine — no official
    // opengrep image exists; SARIF out)
    await dag
      .container()
      .from(NODE_IMAGE)
      .withMountedDirectory("/src", source)
      .withMountedCache("/opt/lint-tools", dag.cacheVolume("lint-tools"))
      .withWorkdir("/src")
      .withExec([
        "sh",
        "-c",
        `[ -x /opt/lint-tools/opengrep ] || { wget -O /opt/lint-tools/opengrep "${OPENGREP_MUSL_URL}" && chmod +x /opt/lint-tools/opengrep; }`,
      ])
      .withExec(["chmod", "+x", "/opt/lint-tools/opengrep"])
      .withExec([
        "/opt/lint-tools/opengrep",
        "scan",
        "--config",
        "p/security-audit",
        "--config",
        "p/java",
        "--config",
        "p/typescript",
        ...OPENGREP_EXCLUDES.split(" ").flatMap((dir) => ["--exclude", dir]),
        "--sarif",
        "--output",
        "/tmp/opengrep.sarif",
        "--error",
      ])
      .sync()

    // Gitleaks secret scan (fails on leaked secrets)
    await dag
      .container()
      .from(GITLEAKS_IMAGE)
      .withMountedDirectory("/src", source)
      .withWorkdir("/src")
      .withExec(["gitleaks", "detect", "--source", ".", "--no-git", "--redact"])
      .sync()

    // Repo-owned JS lint (blocking): the consumer's own eslint config
    // via `pnpm run lint`. Replaces zero-config `biome ci`, whose defaults
    // contradict eslint-governed codebases and lint build output.
    // CI=true: pnpm must not prompt about purging a mounted node_modules.
    return dag
      .container()
      .from(NODE_IMAGE)
      .withEnvVariable("CI", "true")
      .withExec(["corepack", "enable"])
      .withMountedDirectory("/app/frontend", source.directory("frontend"))
      .withWorkdir("/app/frontend")
      .withMountedCache("/root/.local/share/pnpm/store", dag.cacheVolume("pnpm"))
      .withExec(["pnpm", "install", "--frozen-lockfile"])
      .withExec(["pnpm", "run", "lint"])
      .stdout()
  }

  /**
   * Full local gate: backend + frontend + lint. Returns "ci green".
   */
  @func()
  async ci(source: Directory): Promise<string> {
    await this.backendTest(source)
    await this.frontendTest(source)
    await this.lint(source)
    return "ci green"
  }
}
