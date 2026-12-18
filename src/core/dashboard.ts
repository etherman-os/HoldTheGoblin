import type { GuardEvent } from './types.js';
import type { ReadinessResult } from './readiness.js';
import { escapeHtml } from './output.js';

// Only count known values. Never copy event payloads, paths or commands into the page.
function countActivity(events: GuardEvent[]) {
  const decisions = { allow: 0, ask: 0, deny: 0 };
  const hosts = { 'claude-code': 0, cli: 0, mcp: 0, unknown: 0 };
  let verified = 0;
  let failed = 0;
  for (const entry of events) {
    if (entry.type === 'verify') {
      if (entry.ok === true) verified++;
      if (entry.ok === false) failed++;
    }
    if (entry.type !== 'policy') continue;
    const data = entry.data as { decision?: { decision?: string }; event?: { host?: string } } | undefined;
    const verdict = data?.decision?.decision;
    if (verdict !== 'allow' && verdict !== 'ask' && verdict !== 'deny') continue;
    decisions[verdict]++;
    const host = data?.event?.host;
    hosts[host === 'claude-code' || host === 'cli' || host === 'mcp' ? host : 'unknown']++;
  }
  return { decisions, hosts, verified, failed };
}

export function renderDashboard(result: ReadinessResult, events: GuardEvent[]): string {
  const { decisions, hosts, verified, failed } = countActivity(events);
  const checks = result.checks.map((check) => `
    <details ${check.status === 'pass' ? '' : 'open'}>
      <summary><span class="${escapeHtml(check.status)}">${escapeHtml(check.status)}</span>
        ${escapeHtml(check.label)} <b>${check.score} / ${check.maxScore}</b></summary>
      <p>${escapeHtml(check.message)}</p>
      ${check.remediation ? `<p><strong>Next step</strong> · ${escapeHtml(check.remediation)}</p>` : ''}
    </details>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>HoldTheGoblin · Readiness</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f5f6f1;color:#19332b;font:16px/1.55 system-ui,sans-serif}
main{max-width:1040px;margin:auto;padding:clamp(16px,5vw,56px)}
header,summary,.line{display:flex;align-items:center;gap:12px}
header,.line{justify-content:space-between;flex-wrap:wrap}
header{border-bottom:1px solid #becbc1;padding-bottom:16px}
small,footer,p{color:#50635b;font-size:14px;overflow-wrap:anywhere}
h1{font-size:clamp(30px,5vw,48px);letter-spacing:-.04em;line-height:1.2;margin:32px 0 8px}
h2{font-size:18px;margin:0 0 12px}
.score{font-size:clamp(42px,8vw,76px);font-weight:750;letter-spacing:-.06em}
.grid{display:grid;grid-template-columns:1.8fr 1fr;gap:24px;margin:22px 0}
section{background:white;border:1px solid #d6dfd8;padding:20px;border-radius:12px}
aside{display:grid;gap:16px;align-content:start}
details{border-top:1px solid #e0e6e0}
summary{cursor:pointer;list-style:none;padding:15px 0;font-weight:550;font-size:15px}
summary::before{content:'+'}details[open] summary::before{content:'−'}
summary b{margin-left:auto;white-space:nowrap;font-variant-numeric:tabular-nums}
summary span{font:700 11px monospace;text-transform:uppercase;padding:4px 7px;border-radius:5px}
.pass{background:#dcf5e6;color:#145438}.warn{background:#fff0c9;color:#804900}.fail{background:#ffe1df;color:#912525}
p{margin:0 0 14px}
aside .line{padding:6px 0}aside b{font-variant-numeric:tabular-nums}
@media(max-width:720px){.grid{grid-template-columns:1fr}section{padding:14px}summary{gap:7px;font-size:14px}}
</style>
</head>
<body><main>
<header><strong>HoldTheGoblin</strong><small>${escapeHtml(result.generatedAt)} · ${escapeHtml(result.mode)}</small></header>
<div class="line"><div><h1>Project readiness</h1>
<strong>${escapeHtml(result.status)}</strong> · ${result.summary.warnings} warnings · ${result.summary.failures} failures</div>
<div class="score">${result.score}<small> / 100</small></div></div>
<div class="grid">
<section><h2>Coverage</h2>${checks}</section>
<aside>
<section><h2>Policy decisions</h2>
<div class="line">Allowed <b>${decisions.allow}</b></div>
<div class="line">Approval required <b>${decisions.ask}</b></div>
<div class="line">Denied <b>${decisions.deny}</b></div>
</section>
<section><h2>Decisions by host</h2>
<div class="line">Claude Code <b>${hosts['claude-code']}</b></div>
<div class="line">MCP <b>${hosts.mcp}</b></div>
<div class="line">CLI <b>${hosts.cli}</b></div>
<div class="line">Unknown <b>${hosts.unknown}</b></div>
</section>
<section><h2>Verification runs</h2>
<div class="line">Passed <b>${verified}</b></div>
<div class="line">Failed <b>${failed}</b></div>
</section>
<small>Activity counts cover ${events.length} recent local events. Tests and demos can contribute events.</small>
</aside></div>
<footer>Local snapshot · Readiness is advisory. Expand each check to review the evidence.</footer>
</main></body></html>`;
}
