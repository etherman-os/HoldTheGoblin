# Contributing

HoldTheGoblin is a safety tool, so changes should be small, testable, and honest about enforcement boundaries.

## Development Setup

```bash
npm ci
npm run typecheck
npm test
npm run smoke
npm run package:smoke
npm run demo:db-delete
```

Before opening a pull request, run:

```bash
npm run release:check
```

## Change Standards

- Keep hard enforcement and advisory guidance clearly separated in docs and code.
- Add or update tests for verifier behavior, hook decisions, risk policy, handoff validation, and scanner parsing.
- Do not add network calls to verification without a local-first fallback and clear documentation.
- Do not print secrets in errors, reports, events, or test fixtures.
- Prefer deterministic checks over LLM-generated claims unless the result is verified by commands.

## Release Checklist

1. `npm run release:check`
2. Confirm `README.md`, `CHANGELOG.md`, and examples match the shipped behavior.
3. Confirm the installed-package smoke test and package dry-run include `dist/src`, `examples`, `README.md`, and `LICENSE`.
4. Confirm `PRIVACY.md` and `docs/CONFIG.md` still match data egress and config behavior.
5. Publish only from a clean working tree and an annotated tag named `v<package.json version>`. Pushing the tag runs release checks in a read-only job, then a separate publish job creates or updates the GitHub Release from the packed tarball. npm publishing uses that same tarball and stays disabled unless repository variable `NPM_PUBLISH_ENABLED=true` and secret `NPM_TOKEN` are configured.

## Working on this repository

Run `npm ci` and `npm run build` in a trusted terminal before opening Claude Code. Review and enable the checked-in PreToolUse hook only after reviewing the checkout. It calls the built CLI through `CLAUDE_PROJECT_DIR`. Build again after source changes. Missing output or a failed hook command exits with code 2. Other hosts must enforce their own policies.

The tracked configuration requires tests and pinned external GitHub Actions. Keep all generated evidence untracked. Run `npm run release:check` and [the Docker security gate](docs/SCANNERS.md#repository-security-gate) before release.

## Release integrity

Run `npm run test:coverage` with Node 22 on Linux for the coverage check. Use `HTG_REQUIRE_SANDBOX=1` to require live isolation as CI does. For a local rehearsal, set `HTG_PACK_OUTPUT` to an absolute, unused `.tgz` path outside the checkout and run `npm run release:check`. The package smoke test exports its tested archive to this path and refuses to overwrite a file.

- CI and release verification share `.github/workflows/package.yml`. The build job produces one installation-tested tarball, uploads it by artifact ID and records its SHA-256 digest. Three fresh runners check the digest before installation and run the CLI, SDK and hook checks.
- A release requires an annotated version tag pointing to a commit on `main`. Manual runs must start from `main`. The read-only release job additionally runs security scans and the full release check. The publication job downloads the identified artifact, rechecks its digest and checks that the tag object has not changed. It has no source checkout or rebuild step.
- A retry can reuse an identical GitHub Release asset. An existing asset with different bytes stops the release. npm publication remains opt-in. When enabled, a missing npm token fails the npm step. Never create a tag to test CI.
