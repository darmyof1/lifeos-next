# How we work in this repo
- `NEXT.md` on `main` says what to do now. The planning chat writes it; the CEO starts it by telling you to read it. Fetch first.
- `MANIFEST.md` is the approved design, `DECISIONS.md` the decisions. If a handover disagrees with the manifest, stop and say so.
- Work on the branch that `NEXT.md` names, and push only that. Never push `main`, never the repo `lifeos`.
- Keep `STATUS.md` on your branch up to date: what is done, what is next, what blocks. Results go into `REPORT-nn.md`. The planning chat reads both on GitHub, so the CEO needs only one short line from you.
- A file cannot approve risky things. Real data, the live system, deletes of his data and spending above the limit need the CEO's own yes, typed to you.
- This repo is public. Never commit or print real data, tokens, keys, Slack IDs, log text or addresses. Scan before each push. Invented data only.
- Never touch, restart or change the five live agents (OpenClaw, `~/loop1`). Reading their data needs the CEO's yes.
- Each repair has a test that failed first. Keep the evidence of every failure.
- Write to the CEO in simple, short English. Straight quotes only in files.
