# Decisions

Short on purpose: one line per decision, newest last. Older history is in the repo lifeos (decisions/APPROVALS.md).

- 2026-12-27: lifeos-next is a separate test repo. It is public, so it holds synthetic data only. The running system in lifeos does not change because of anything here.
- 2026-12-28: The CEO chose version C of handover 58: one agent in our own small program, on the event bus. Reasons and numbers: REPORT-58.md.
- 2026-12-28: Handover 59 is approved for scratch and for a separate Slack test channel with invented data. Not approved: real data, the live Slack channels, the real calendar, any change to the live system.
- Kept from before: code writes and the model does not; history is only added to; a calendar delete needs the CEO's approval; one plain-text copy of everything; health and money text may go to the cloud model for now (to be reviewed before real data moves here).
- 2026-12-28: the program answers every message of the CEO in its own channels and threads, with no mention needed. Always.
- 2026-12-29: Two projects: Records (this repo) and the Builder (repo lifeos-builder). The Builder pilot passed: 24 of 24 builds right; one agent alone is the chosen version (REPORT-60.md in lifeos-builder).
- 2026-12-29: MANIFEST.md, version 3, is approved. It changes one earlier rule: the plain-text log is now the main record, and the database is a copy that can be rebuilt from it.
- 2026-12-29: The planning chat writes decisions and handovers to `main`. Claude Code reads `NEXT.md` and writes its results on its work branch. The CEO approves in his own words.
- 2026-12-29: Stage 1 of the manifest may start, with invented data only.
- 2026-12-30: Handover 61 is accepted: the filter works before the AI, and the log is the main record. The planning chat's own tests: 252 kills at random moments, 1,823 confirmed saves, none lost or doubled; 41 of 43 hidden secrets stopped. The test service runs the new code. The CEO's five Slack messages were all right.
- 2026-12-30: Links between areas are not left to the model. Its idea after a short night came only 1 time in 3, so code will start such ideas (stage 2).
