# HoldTheGoblin

[![CI](https://github.com/etherman-os/HoldTheGoblin/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/etherman-os/HoldTheGoblin/actions/workflows/ci.yml)
[Releases](https://github.com/etherman-os/HoldTheGoblin/releases) · [CLI reference](docs/CLI.md) · [MIT license](LICENSE)

HoldTheGoblin runs your project's checks after a coding agent makes changes. It records the commands, their results, and anything it skipped. You can also use it to review a proposed command before an agent runs it.

The [database deletion demo](examples/db-delete-block/) passes a proposed `dropdb` command to a Claude Code hook. The hook denies the request before a shell gets involved. You can run the demo without a database.

## Try it without connecting an agent

With Node.js 22, 24 or 26, install the [v0.2.0 release](https://github.com/etherman-os/HoldTheGoblin/releases/tag/v0.2.0) from GitHub. The package includes both `htg` and `holdthegoblin`.

```sh
npm install --global --ignore-scripts https://github.com/etherman-os/HoldTheGoblin/releases/download/v0.2.0/holdthegoblin-0.2.0.tgz
htg --version
```

From a project directory, ask what the policy would do with a force push. The command inside the quotes is only input to the policy. The CLI logs the decision locally.

```sh
htg risk assess --command "git push --force origin main"
```

```text
HoldTheGoblin DENY: Force push is blocked.
```

The exit code is `4` for a denial, `3` when someone needs to decide, and `0` when no rule objects. Your shell can still run a command directly. A host must act on the decision to block it.

## Check a change

In a repository you trust, run `htg doctor` first. It lists the commands HoldTheGoblin found and the scanners available on your machine. Review that list before running `htg verify`, which executes project scripts with your user permissions.

```sh
htg doctor
htg verify
```

For example, a JavaScript project with one test script and no external scanners produced these results.

| Check | Result |
| --- | --- |
| `npm run test` | Passed |
| Built-in secret scan | No matches |
| Semgrep | Skipped · CLI missing |
| Trivy | Skipped · CLI missing |

**This run passed.** The default policy permits missing scanners. It also warns if it finds no test command. If either should stop a merge, review the [policy settings](docs/CONFIG.md) and [scanner setup](docs/SCANNERS.md).

Open `.holdthegoblin/latest.html` in a browser or read `.holdthegoblin/latest.md` in your editor. Each run also has its own JSON, Markdown and HTML files under `.holdthegoblin/runs/`. Keep these reports out of Git and review them before sharing.

## Where to use it

| Workflow | What to do |
| --- | --- |
| Claude Code | Run `htg wrap --agent claude-code .` and inspect the changes to `.claude/settings.json` before enabling hooks. `PreToolUse` can deny a call. `Stop` can request another round of fixes. |
| Codex, Cursor or Warp | Run `htg wrap --agent codex .` for Codex. Substitute `cursor` or `warp` for the other hosts. The agent decides whether to follow them. |
| Pull requests | Start with the [GitHub Actions example](examples/github-action/). Require the check in your branch rules to block merges on failure. |
| MCP clients | Start `htg mcp` in the intended project. The [client example](examples/mcp/) lists the tools and their effects. |

`wrap` also writes local configuration and updates `.gitignore`. You can use `doctor`, `verify` and `risk assess` without installing any hooks.

## Review recent activity

After running `htg verify`, generate a local dashboard.

```sh
htg readiness --format html > .holdthegoblin/readiness.html
```

Open `.holdthegoblin/readiness.html` to review the project's safeguards and counts from recent local events. Tests and demos can contribute events. The score describes your setup. Review the patch itself separately.

## Run an isolated command on Linux

On a [supported Linux host](docs/SANDBOX.md), `htg sandbox -- npm run typecheck` runs in a disposable workspace without external networking. With `htg verify --sandbox-tests`, only the test commands run there. Git and scanners still run on the host. Both commands stop if Bubblewrap cannot create the sandbox.

## Working from source

```sh
git clone https://github.com/etherman-os/HoldTheGoblin.git
cd HoldTheGoblin
npm ci --ignore-scripts
npm run build
node dist/src/cli.js --version
```

## Further reading

- [CLI and integrations](docs/CLI.md) covers checkpoints, deployment plans, test generation and exports.
- [Security policy](SECURITY.md) and [privacy notes](PRIVACY.md) explain the boundaries and what gets recorded.
- [Contributing](CONTRIBUTING.md) describes the test matrix and how to verify a release.
