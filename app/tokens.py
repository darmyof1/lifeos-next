#!/usr/bin/env python3
"""tokens.py : you type the two Slack tokens and your member ID; nothing is shown while you type. They go to ~/.config/lifeos-next/slack.env, readable only by your user.
It prints only "ok" or what is wrong, never a value. Run it in your own terminal, never through a chat."""
import getpass, os, re, stat, sys
path = os.environ.get("LIFEOS_NEXT_ENV") or os.path.expanduser("~/.config/lifeos-next/slack.env")   # the variable is for the test
ASK = (("SLACK_BOT_TOKEN", "bot token (starts xoxb-)", r"xoxb-[A-Za-z0-9-]{20,}", "bot token: it must start xoxb- and be complete (OAuth & Permissions)"),
       ("SLACK_APP_TOKEN", "app token (starts xapp-)", r"xapp-[A-Za-z0-9-]{20,}", "app token: it must start xapp- and be complete (Basic Information, App-Level Tokens)"),
       ("SLACK_CEO_ID", "your member ID (starts U)", r"[UW][A-Z0-9]{8,}", "member ID: it starts with U and has only capital letters and digits (your profile, Copy member ID)"))
def fail(what): print(what); sys.exit(1)
if not sys.stdin.isatty(): fail("run this in your own terminal: here what you type could be seen")
try: values = [getpass.getpass(label + ": ").strip() for _, label, _, _ in ASK]
except (KeyboardInterrupt, EOFError): fail("stopped: nothing was written")
wrong = [why for (_, _, rx, why), v in zip(ASK, values) if not re.fullmatch(rx, v)]
if wrong: fail("wrong, nothing was written: " + "; ".join(wrong))
folder = os.path.dirname(path); os.umask(0o077); os.makedirs(folder, exist_ok=True); os.chmod(folder, 0o700)
tmp = path + ".new"
with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f: f.write("".join("%s=%s\n" % (k, v) for (k, _, _, _), v in zip(ASK, values)))
os.chmod(tmp, 0o600); os.replace(tmp, path)
st = os.stat(path)
if st.st_uid != os.getuid() or stat.S_IMODE(st.st_mode) & 0o077: fail("wrong: the file can be read by others than your user")
print("ok")
