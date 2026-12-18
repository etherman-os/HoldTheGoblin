// Static Semgrep inputs only. Never import this file.
// ruleid: no-dynamic-code
eval(input);
// ruleid: no-shell-spawn
spawn(tool, args, { shell: true });
// ruleid: no-disabled-tls-verification
const options = { rejectUnauthorized: false };
// ruleid: no-untrusted-html-sinks
panel.innerHTML = input;
// ruleid: no-exec-shell
execSync(input);
// ruleid: no-tls-environment-override
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
// ruleid: no-vm-code-evaluation
vm.runInNewContext(input);
// ruleid: no-weak-hash
createHash('md5');
// ruleid: no-wildcard-cors
res.setHeader('Access-Control-Allow-Origin', '*');
// ok: no-shell-spawn
spawn(tool, args, { shell: false });
// ok: no-weak-hash
createHash('sha256');
