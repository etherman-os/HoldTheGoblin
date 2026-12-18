# Check a pull request with HoldTheGoblin

Copy [the workflow](holdthegoblin-verify.yml) into `.github/workflows/holdthegoblin.yml` in the repository you want to check. Run it once and select the `verify` check in your branch rules if a failure should block merging.

The workflow downloads the [v0.2.0 GitHub release](https://github.com/etherman-os/HoldTheGoblin/releases/tag/v0.2.0) and checks the archive against a pinned SHA-256 digest. Update the release URL and digest together. Node runs the verifier even if your project uses another language.

## Adapt the workflow

1. Replace the npm dependency step if your project uses another package manager. The example disables installation scripts. Review any scripts your build requires before enabling them.
2. Add [Semgrep and Trivy](../../docs/SCANNERS.md) before verification if you need those checks. By default the verifier reports missing scanners as skipped.
3. Review the [project policy](../../docs/CONFIG.md). To fail a run that finds no tests, set `failPolicy.failOnMissingTests` to `true`.
4. Decide whether the reports belong in CI artifacts. The example keeps the latest Markdown and HTML reports for seven days. Remove the upload step for sensitive projects.

The job runs code from the pull request. It uses a read-only repository token and does not need deployment credentials. The exit code of `htg verify` determines whether the verification step passes. Annotations and the step summary help reviewers locate the failure.
