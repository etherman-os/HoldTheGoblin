# Static Semgrep inputs only. Never import this file.
# ruleid: python-no-shell
subprocess.run(command, shell=True)
# ruleid: python-no-dynamic-code
eval(data)
# ruleid: python-no-unsafe-deserialization
pickle.loads(data)
# ok: python-no-shell
subprocess.run(args, shell=False)
