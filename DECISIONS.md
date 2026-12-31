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
- 2026-12-30: Handover 62 is accepted by the planning chat. Its own tests: an old folder made with the old bus code and untidy lines, 431 lines, none missing, totals right to the cent; the way back stopped at random moments, always right; a backup and restore with a throw-away key, all equal; the hidden filter list 43 of 43 with no false alarm. The one miss in the check round (the model asked "What show?") saved nothing wrong and does not block.
- 2026-12-30: The backup branch grows by about 0.5 GB a year after the import. To decide before stage 5: when old archives leave it.
- 2026-12-30: Handover 63 is accepted by the planning chat: the five voices, numbers checked by code, ideas started by code (24 of 24 after a short night). Its own tests again: no save lost or doubled, import totals right, filter 43 of 43. Five weak spots in the 40 answers go into handover 64 before the CEO tests.
- 2026-12-30: The real column names of the two old vehicle files are not needed now. The import keeps every line as it is; they are looked at in stage 4, with the CEO's yes.
- 2026-12-30: Handover 64 is accepted by the planning chat: all five weak spots are repaired. Its own tests again: 252 kills, 1,660 confirmed saves, none lost or doubled; import totals right; filter 43 of 43. Stage 2 ends when the CEO's 20 Slack messages have no wrong record.
- 2026-12-30: The CEO's first 15 messages in the five channels: names and voices work, every amount and appointment was saved right. Weak: the assistant does not know how its own memory works, a record cannot be taken back, and one idea after a short night made no sense (HANDOVER-65.md).
- 2026-12-30: The CEO's yes: a correction in his very next message is done at once. This is an exception to NAMED OR CONFIRMED.
- 2026-12-30: Handover 65 is accepted by the planning chat. Its own tests: a record taken back and put back changes the totals to the cent, also for imported purchases, and log and store stay the same; 252 kills, 1,742 confirmed saves, none lost or doubled. Open and important: "176 pounds" is stored as kg (HANDOVER-66.md).
- 2026-12-30: Stage 2 passed: 21 messages of the CEO in five channels, no wrong amount, date or place.
- 2026-12-30: Handover 66 is accepted: a number keeps the unit he says; his standards are pounds, pounds, km and inches. The test service's store was built again from its log with his yes.
- 2026-12-30: **Stage 3 passed.** The CEO restored the newest backup on his Mac with his own key: 127 files, 0 wrong; 55 events in store and log, the same; the program ran, saved and took back a record; the store built from the log alone was the same.
- 2026-12-30: The CEO leaves this repo public for now and makes it private later. Until then every push during the rehearsal is compared with the real copy by a program first (HANDOVER-67.md, rule 7). It must be private before stage 5.
- 2026-12-30: The CEO's first questions in the rehearsal: most answers right or as good as the old agents. Not passed yet: purchases of old live tests are counted as real spending (HANDOVER-68.md).
- 2026-12-30: The CEO: there is no production product yet. All data stays invented until he says that the design is final; then the product is built from zero with what we learned. The manifest's path is changed, and `LESSONS.md` collects what worked. The planning chat had planned a switch that he had not decided.
- 2026-12-30: Handover 68 is accepted. The rehearsal did its work and is deleted.
- 2026-12-30: The CEO approved a test of stronger AI models for Records, at most 2 USD.
- 2026-12-30: The CEO: Records keeps `gpt-6-luna` as it is. More power does not repair instructions. The test (REPORT-69.md) showed no real difference between four models; most misses come from our own code.
- 2026-12-30: The CEO: an amount without a currency is DOP. A currency he writes counts ("USD", "dollars", "US$", "EUR"). "$" alone is taken as US dollars, as in his "$850" for the phone; the Saved line always shows the currency, so he sees it.
- 2026-12-31: The CEO: "$" alone means pesos (DOP), like an amount without a currency. US dollars only when he says so. In doubt the assistant asks. This replaces the line of 2026-12-30 about "$".
- 2026-12-31: The CEO: he opens the pages of the CIO at a private web address (B). The page server listens only inside the VM; which door leads to it (an SSH tunnel first, then a private network or a public port with a login) is decided when the first page works.
- 2026-12-31: Handover 70 is accepted by the planning chat after its own check: filter 43 of 43 with 0 false alarms, 431 old lines with 0 missing and the known totals, 252 kills with nothing lost, 479 of 480 unit tests in its own workspace (the other one needs a slower machine; the 7 tests of the deleted rehearsal could not run there). Read again by the planning chat: 0 serious, 9 annoying in 159 messages (Claude Code had marked 4). The rest goes to HANDOVER-71.md, part 0.
- 2026-12-31: Handover 71 is accepted: the CIO builds from one sentence in his own channel. 14 real builds on invented data; one wrong answer ("add last year") found and repaired. The planning chat read the setup script and the code, and looked at the pages in a browser, wide and narrow. Still open: the first order in the real Slack, by the CEO.
- 2026-12-31: The CEO reset the count of ten orders a day once, for the check.
- 2026-12-31: The CEO's first order in the real Slack gave a right page. He likes the look of the pages in `results/71/pages/` and not that every page looks different: one fixed style for all (`build/style/`, HANDOVER-72.md).
