# Linux command isolation

Use a reviewed checkout on Linux with a current, distribution-maintained `/usr/bin/bwrap` supporting `--disable-userns`. The host must allow creation of user, mount, PID and network namespaces. Run as an ordinary user. If the host denies namespace creation, use an approved runner. Keep host security settings enabled.

## Run a command

```sh
htg sandbox -- node --version
htg sandbox -- npm run typecheck
htg verify --sandbox-tests
```

The first two commands pass arguments directly to the executable in a fresh workspace copied from the current directory. The fixed bootstrap uses positional arguments. The calling shell still handles host redirection, pipes and expansions before HTG starts. The command receives no stdin. The CLI returns the child exit status, 124 for timeout, or a failure for setup errors. It retains the redacted tail of each output stream (up to 120,000 characters). Treat output as untrusted.

The third command isolates each detected test, typecheck, lint and configured test command separately. Each attempt starts from a new snapshot. The SDK equivalent is `verify({ root, sandboxTests: true })`. Missing tests, setup failures and unsuccessful tests block this mode even when project settings allow failures. Git discovery, change detection, security scanners and reports run on the host. Use a trusted checkout for verification.

## What is visible

- The guest sees read-only system executables and libraries under `/usr/bin`, `/usr/lib`, optional `/usr/lib64` and `/usr/share/nodejs`. Install tools in those paths. Version managers under a home directory are outside this environment.
- A private PID namespace, separate network namespace, fresh `/proc`, minimal `/dev`, dropped capabilities and a new session isolate the command. The guest uses UID and GID 1000. The launcher supplies only PATH, HOME, LANG and CI. Explicit project environment grants do not apply.
- A filtered read-only input appears at `/input`. The command works in a disposable 512 MiB tmpfs at `/work`, with 64 MiB available under `/tmp`. Install project dependencies before taking the snapshot. Generated files disappear when the guest exits.
- The host stages up to 50,000 entries and 256 MiB of regular files in a private temporary directory. It skips multiply linked files, special files, absolute or outward symlinks, version control metadata, HTG evidence and common credential paths. Relative internal symlinks are recreated. Work from a stable folder. Git-ignored files can be included. Keep secrets and private data out of the entire input tree.

## Limits

The default CLI timeout is 120 seconds for a standalone command. Test commands use the configured timeout and retries. Snapshot preparation occurs before the process timer. The launcher never retries outside the sandbox. A terminated parent or host crash may leave private staging files in `/tmp`.

The host kernel is shared. There are no cgroup CPU, memory or process-count quotas and no custom syscall filter. Use a dedicated VM or a managed worker with resource limits for hostile code. This feature applies only to explicit invocations. Claude Code hooks, MCP, deploy steps and ordinary verification retain their existing execution paths.

To require live integration assertions on a compatible runner, run `HTG_REQUIRE_SANDBOX=1 npm test`. Elsewhere the test checks refusal when the backend is unavailable.
