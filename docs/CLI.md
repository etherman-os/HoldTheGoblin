# Command reference

This guide follows `main`. See the [README](../README.md) for release installation and a first run. All commands accept `htg` as the executable name.

[Commands](#commands) · [Agent setup](#agent-integrations) · [Test generation](#test-generation) · [Deployments](#deploy-guard) · [Exports](#observability-export) · [MCP](#mcp-server) · [Reports](#evidence-reports)

## Commands

```text
holdthegoblin --version
holdthegoblin wrap --agent claude-code|cursor|codex|warp|all [path]
holdthegoblin init --agent claude-code|cursor|codex|warp|all [--mode relaxed|balanced|strict]
holdthegoblin sandbox -- executable [arguments...]
holdthegoblin verify [--sandbox-tests] [--format text|json|markdown|html] [--github-step-summary] [--github-annotations]
holdthegoblin readiness [--format text|json|html] [--verify]
holdthegoblin hook claude
holdthegoblin checkpoint create|list|rollback [--id latest] [--delete-new]
holdthegoblin handoff validate --schema schema.json --input payload.json
holdthegoblin risk assess --command "rm -rf /" [--format json]
holdthegoblin risk assess --tool Read --path .env [--format json]
holdthegoblin config validate [--path .holdthegoblin/config.json] [--format json]
holdthegoblin config schema
holdthegoblin events [--limit 20] [--format text|json]
holdthegoblin doctor
holdthegoblin mcp
holdthegoblin mcp-http [--host 127.0.0.1] [--port 3333] [--allowed-host localhost] [--auth-token token]
holdthegoblin deploy init [--output holdthegoblin.deploy.json]
holdthegoblin deploy run --plan holdthegoblin.deploy.json [--dry-run] [--allow-dangerous] [--format json]
holdthegoblin observability export --provider langfuse|agentops|all [--send] [--timeout-ms 15000]
holdthegoblin tests generate [--provider deterministic|ollama|ollama-cloud|openai-compatible|openai|groq|openrouter|anthropic|minimax|zai|kimi|deepseek] [--model model] [--base-url url] [--timeout-ms 60000]
holdthegoblin models providers [--format json]
holdthegoblin demo
```

`verify --format` changes stdout only. Verification reports are still written under `.holdthegoblin/`.

`readiness` estimates project readiness. It returns `release-ready`, `guarded`, `partial`, or `at-risk` from local evidence, and non-passing checks include a concrete remediation. `--verify` runs verification first and writes fresh `.holdthegoblin/` reports before scoring.

`verify --github-step-summary` appends a concise Markdown job summary to the GitHub Actions `GITHUB_STEP_SUMMARY` file. The `verify` exit code determines whether the job passes.

`verify --github-annotations` emits redacted GitHub Actions workflow command annotations for failed checks, failed commands, warnings/skips, and scanner findings. It is log-only report output and cannot be combined with `--format json` or `--format html`.

## Agent integrations

Choose the host you use. Run `wrap` from your repository root and review the resulting diff before committing configuration.

| Host | Project files and behavior |
| --- | --- |
| [Claude Code](https://code.claude.com/docs/en/hooks) | `.claude/settings.json` contains commands for `PreToolUse`, `PostToolBatch` and `Stop`. Check which events your installed client supports. The generated commands reference the local CLI path. |
| [Cursor](../examples/cursor-rule/) | `.cursor/rules/holdthegoblin.mdc` describes when to run verification. |
| [Codex](../examples/codex-rule/) | `AGENTS.md`, `.agents/skills/` and `.codex/skills/` provide project guidance. |
| [Warp](../examples/warp-rule/) | `AGENTS.md`, `WARP.md` and shared or Warp-specific skills provide project guidance. |

For automation, check the exit status of `holdthegoblin verify --format json`. A normal result returns 0 for a pass and 1 for a failure. A command or configuration error can also return 1. Check the output before consuming it as a verification report.

The SDK exports [LangGraph helpers](../examples/langgraph/) and [CrewAI helpers](../examples/crewai/). Python projects can use the [CrewAI adapter](../integrations/crewai/holdthegoblin_guard.py).

See [the Actions workflow](../examples/github-action/) for a pull request check and [scanner setup](SCANNERS.md) for the external tools.

## Test Generation

```bash
holdthegoblin tests generate
holdthegoblin tests generate --provider ollama --model glm-5.1:cloud
holdthegoblin tests generate --provider ollama-cloud --model gpt-oss:120b
holdthegoblin tests generate --provider openrouter --model openrouter/auto
holdthegoblin tests generate --provider kimi --model kimi-k2.6
holdthegoblin tests generate --provider zai --model glm-5.1
holdthegoblin tests generate --provider minimax --model MiniMax-M2.7
holdthegoblin tests generate --provider deepseek --model deepseek-v4-flash
```

The default deterministic provider writes `.holdthegoblin/generated-tests.md` from risky changed code paths. LLM providers expand that into richer test drafts and fall back to the deterministic plan if the provider fails. It does not silently modify your test suite.

### Provider settings

- `ollama`: local Ollama daemon, including signed-in `:cloud` models through `ollama run/pull`.
- `ollama-cloud`: direct Ollama Cloud API with `OLLAMA_API_KEY`.
- `openai-compatible`: any OpenAI-compatible endpoint through `OPENAI_COMPATIBLE_BASE_URL`, `OPENAI_COMPATIBLE_API_KEY`, and `OPENAI_COMPATIBLE_MODEL`.
- `openai`, `groq`, `openrouter`, `anthropic`: user-supplied API keys and model names.
- `minimax`: MiniMax native subscriptions through `MINIMAX_API_KEY`, with `MINIMAX_BASE_URL` available for regional or legacy endpoints.
- `zai`: z.ai / GLM native subscriptions through `ZAI_API_KEY` or `GLM_API_KEY`.
- `kimi`: Kimi / Moonshot native subscriptions through `KIMI_API_KEY` or `MOONSHOT_API_KEY`.
- `deepseek`: DeepSeek native subscriptions through `DEEPSEEK_API_KEY`.

Use:

```bash
holdthegoblin models providers
```

to print the current provider registry and required environment variables.

## Deploy Guard

```bash
holdthegoblin deploy init --output holdthegoblin.deploy.json
holdthegoblin deploy run --plan holdthegoblin.deploy.json
```

A deploy plan can define `shadow`, `shadowHealth`, `canary`, `canaryHealth`, `promote`, and `rollback` commands. HoldTheGoblin runs verification first, creates a local checkpoint by default, and restores checkpoint-tracked files if a guarded deploy phase fails.

Commands that match destructive or human-approval risk rules are blocked by default. Hard-deny rules cannot be bypassed by deploy-plan JSON. Human-approval `ask` rules require both `allowDangerous: true` in the reviewed plan and an explicit `--allow-dangerous` run flag.

Use `argv` arrays for new deploy plans so commands run without a shell.

```json
{
  "shadow": { "argv": ["npm", "run", "deploy:shadow"], "env": ["DEPLOY_TOKEN"] },
  "shadowHealth": { "argv": ["npm", "run", "health:shadow"] }
}
```

Spawned commands inherit only a small safe environment by default. Use `.holdthegoblin/config.json` `execution.env` for verification/scanner commands and deploy command `env` lists for deploy phases that need reviewed environment variable names from the current process. Keep secret values out of config and plans.

Disabling deploy verification, checkpoint creation, checkpoint rollback, or required health gates is blocked unless the reviewed plan sets `allowPolicyDowngrade: true` and the run also passes `--allow-dangerous`.

## Observability Export

```bash
holdthegoblin observability export --provider all
holdthegoblin observability export --provider langfuse --send
```

Local exports are written to `.holdthegoblin/exports/`. `--send` is opt-in. Langfuse send mode uses `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and optional `LANGFUSE_BASE_URL`. AgentOps send mode expects `AGENTOPS_API_KEY` and `AGENTOPS_INGEST_URL` for an OpenTelemetry relay you control.

## MCP Server

Run `htg mcp` from a trusted project to use stdio. For local HTTP clients, use `htg mcp-http --host 127.0.0.1 --port 3333`. The [MCP example](../examples/mcp/) includes the client configuration and full tool list.

Start with `doctor` to inspect the project and `config_validate` to check its configuration. `policy_evaluate` records a decision. Your client must enforce that decision. The `verify` tool executes project checks and writes reports. Request `format: "html"` for a page as text or `format: "json"` for structured results and report paths.

For remote HTTP access, set `HOLDTHEGOBLIN_MCP_HTTP_TOKEN` in the server environment, specify `--allowed-host` and protect the endpoint with TLS and network controls.

## Evidence Reports

Each verification writes the following local files.

```text
.holdthegoblin/latest.md
.holdthegoblin/latest.html
.holdthegoblin/runs/<run-id>.json
.holdthegoblin/runs/<run-id>.md
.holdthegoblin/runs/<run-id>.html
.holdthegoblin/events.jsonl
```

In GitHub Actions, pass `--github-step-summary` to add a short Markdown summary to the workflow run page. The summary contains counts, failed checks, warnings/skips, findings, and root-relative evidence paths; it does not include raw command stdout or stderr.

Pass `--github-annotations` to add workflow UI annotations for failed checks, failed commands, warnings/skips, and scanner findings. Annotation messages are redacted and escaped before printing, and command annotations point to the evidence report instead of embedding raw stdout or stderr.

Exports, deployment and test generation can also create these files.

```text
.holdthegoblin/exports/*.json
.holdthegoblin/deploy-latest.json
.holdthegoblin/generated-tests.md
```

Use:

```bash
holdthegoblin events --limit 10
```

to review recent init, verification, and guard events.

## Policy and limits

The [configuration reference](CONFIG.md) lists the default blocking severities. In strict mode, missing tests and scanner warnings can also fail verification. `readiness` reports the current setup. Its HTML output summarizes up to 100 local events.

Give MCP access only to trusted clients. Several tools execute commands and change files. Restricting the project root alone cannot isolate subprocesses.

Review deployment commands before running them. Restoring local files does not reverse remote operations. Test your rollback plan separately and use least-privilege credentials.

See the [example directory](../examples/) for sample payloads and integration configurations.
