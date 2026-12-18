#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Semgrep 1.190.0 and Trivy 0.77.0. Review the registry digests on upgrades.
semgrep=semgrep/semgrep@sha256:7addb2e70ff1a67e571b3b5ace219c6148b3cb0ba533008a6e1cf5d6ef164402
trivy=aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36
options=(--rm --cap-drop ALL --security-opt no-new-privileges --volume "$PWD:/src:ro" --workdir /src)

npm audit --audit-level=high
docker run "${options[@]}" --network none "$semgrep" semgrep scan \
  --metrics=off --disable-version-check --test --strict --config .github/semgrep test/fixtures/semgrep
docker run "${options[@]}" --network none "$semgrep" semgrep scan \
  --metrics=off --disable-version-check --config .github/semgrep --strict --error src scripts integrations examples
docker run "${options[@]}" "$trivy" fs --no-progress --exit-code 1 \
  --scanners vuln,misconfig,secret --include-dev-deps --severity HIGH,CRITICAL \
  --skip-dirs .git --skip-dirs node_modules --skip-dirs dist --skip-dirs .holdthegoblin .
