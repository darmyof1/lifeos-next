# LifeOS Manifest, version 3

Status: APPROVED by the CEO on 2026-12-29. Every piece of work is checked against it.
Older versions stay as they are: version 1 (SOVEREIGN_LIFE_OS.md, April 2026) and version 2 (a draft that was never approved).
Words used here: PROVEN = tested, with numbers. TO BUILD = decided, not there yet. TO PROVE = an idea that needs a test.

## 1. The purpose
A permanent system, owned and controlled by me, that keeps a true record of my life, shows how its areas affect each other, and builds what I ask for. I am the CEO: it proposes and does the work, I decide.

Kept from version 1: the eight life areas; the chiefs and their personalities; history is only added to; plain text that is readable in decades; nothing is deleted without my approval; start small; it holds me to my own goals.

Honest limit: my data lives on my server, but the text the AI needs goes to a cloud provider. Owning my data is not the same as nobody else processing it.

## 2. The two halves
| | RECORDS | BUILDER |
|---|---|---|
| Job | Write down what happened and answer questions about it | Turn one sentence into a finished result |
| Example | "I paid 900 for creatine" | "CIO, build me a page for my Mondays" |
| A mistake | Damages my history | Gives a draft I reject |
| How | One AI understands. Code checks, saves and confirms | One AI agent plans, builds and tests. Then the result runs as code, without AI |
| May change my records | Only through the recorder | Never |
| Repo | lifeos-next | lifeos-builder |
| AI today | OpenAI, small model, paid per use | Claude Code, my subscription |

They need each other: Records gives the Builder clean data and an exact guide to it. The Builder makes the records useful.

## 3. Why this design (the evidence)
- PROVEN, records: one agent in our own program had 118 of 120 right; the five agents 117; one agent on OpenClaw 114. It was more than twice as fast as the five agents and cost about a fifth (handover 58).
- PROVEN, builder: 24 of 24 builds right, about 2 minutes each for one agent. A team of agents was not better, took twice as long and cost three times as much (handover 60).
- Limits: all data was invented, and the planning chat wrote the requests and the data guide. Neither half has worked with my real data yet.

## 4. How I use it
I write in a Slack channel, without a mention. The channel decides who answers.

| Channel | Who | Way of speaking |
|---|---|---|
| inbox | COO | crisp, direct, short |
| health | CHO | energetic coach; data first, tells me straight |
| money | CFO | conservative, analytical |
| life | CLO | intentional, about experiences |
| calendar | CoS | diplomatic, settles conflicts |
| build | CIO | technical, careful; builds what I ask for |

- The voices are TO BUILD. The build channel is TO BUILD, after the real data is in. Until then I ask the CIO through Claude Code.
- A role changes how I am answered, never what is recorded or allowed.
- Something said in the wrong channel is still saved in the right place.
- Every role may use every area, because the links between areas are the point. But each question loads only the records it needs.
- A different name and picture for each role in one Slack app: TO PROVE.

## 5. The chiefs
| Chief | What it is now |
|---|---|
| COO, CHO, CFO, CLO, CoS | Voices of the one Records assistant |
| CIO | The Builder: a real agent that works on a project from start to end |
| CFO and CMO in projects | A short list of questions the CIO can use, not separate agents. A team is tested again only for a harder kind of project |
| CMO | Later: a weekly look for links between areas |
| CISO, CKO | Code: filter, limits, approvals; files, log, backup, restore |
| CSTO (Aurelius) | Later: a regular review against my own goals |
| CSP, CDO, CFA, CSO, CCO | Later, one at a time: a voice, its topics and a channel |

The spirituality rule stays: one question, no task lists, no scores. A journal goes to a cloud AI only if I allow it.

## 6. Rules for Records
1. The program, not the AI, says "Saved", after reading the line back.
2. The same message is never saved twice.
3. Each topic has a small definition with required fields. If something is missing, it asks and saves nothing.
4. A change happens at once only if I name the thing. If it guesses, it asks.
5. Corrections, refunds and deletes are new lines. The old line stays in the history.
6. Deletes need my order or my yes, checked by code.
7. The plain-text log is the history and wins. The database and the topic files are copies that can be rebuilt from it. If they differ, it alerts me and nothing is repaired silently.
8. My own later dashboard entries go through the same checks.

TO BUILD for rule 7: today the log is written after the database, and a failed log write is ignored without a warning. It must stop the "Saved" and alert me.

## 7. Rules for the Builder
1. It works in its own user and a closed box, with invented data of the same shape as mine and the data guide.
2. It never writes to my records. Its finished program may only read them.
3. My real numbers are read by the finished program on my server, not by the AI that built it. If I ask the AI to explain real numbers, that is a separate step and the filter applies.
4. It asks only what it cannot work out, at most three short questions.
5. Every number is checked a second way before I see the page. I prefer graphs, with the numbers also as text.
6. I see a draft first. Nothing runs regularly, goes live or uses the internet without my yes.
7. Changes such as "make that graph bigger" must be as easy as the first request (TO PROVE).

## 8. Privacy
- TO BUILD, before any real data: a filter in front of the AI. It also covers what is read from the records, logs, alerts and error messages.
- Never to the AI (proposal, I still have to confirm): passwords, PINs, card and bank account numbers, identity document numbers, keys and tokens.
- A filter finds patterns such as card numbers. It cannot recognise a private matter told in plain words. So whole subjects are allowed or not by my decision, not by the filter.
- Health and money go to the cloud AI, as today. I decide on that again when better hardware makes a local AI possible, and at the latest at stage 6.
- Real data is never in GitHub, in a test, in a report or in a chat.

## 9. Where everything lives
- GitHub: `lifeos-next` (Records) and `lifeos-builder` (Builder). Design, code and invented data only. `lifeos` is the old system and becomes a read-only archive when the final product runs.
- VM, my normal user: the running Records system, my data and its backups.
- VM, user `builder`: the Builder, with no access to my home folder.
- From Records to the Builder, one way: the data guide, made from the topic definitions, and invented data of the same shape.
- Mac: the repos and the backup key.
- Where I open finished pages that show my real numbers: to be decided before the first one. They are private and never on GitHub.

## 10. The path
Changed by the CEO on 2026-12-30: there is no production product yet. We prove and test, with invented data only. When he says that the design is final, the product is built and started from zero, with what we learned.

| Stage | What | State |
|---|---|---|
| 0 | I approve this manifest | done, 2026-12-29 |
| 1 | Records, safety: filter, log, backup, import, way back | passed, 2026-12-30 |
| 2 | Records, daily use: channels, voices, topics | passed, 2026-12-30 |
| 3 | Restore from the backup alone, on my Mac with my key | passed, 2026-12-30 |
| 4 | Rehearsal with a private copy | done: import and totals right; it showed that the old files hold mostly tests. The copy is deleted |
| 5 | Proving with invented data: the right AI model, daily use of Records, the Builder working from the data of Records | now |
| 6 | My decision: this is the final design, or not | |
| 7 | The final product, from zero: empty data, a clean repo, only the parts that proved themselves, a new manifest | |
| 8 | Real data, entered by me. Old lists only when I ask for one by name | |

- Real data needs my own yes again. Until then the five old agents stay as they are.
- What is kept from the tests: the rules, the tests, the evidence, and the list of what worked and what did not (`LESSONS.md`).
- Check date: 28 February 2027.

## 11. How we work
- Small handovers with one goal and one end time. Handovers and reports go through GitHub, so I do not carry long messages.
- My approval is needed for: the start of a stage, real data, anything live, deletes, money above the limit, privacy, a change of this manifest.
- Not needed for: wording, repairs with a test, tidying.
- The one who builds does not write the final test. Failure evidence is always kept.

## 12. The rule against changing course
After my yes, the direction and the scope are frozen until my decision in stage 6. Allowed before that: repairs, safety and privacy, a failed restore, or an assumption that a test proves wrong. New ideas, tools and articles go on a list. No new life areas and no more outside reviews until then.

## 13. Still open for me
1. Anything else that may never reach the AI?
2. (no longer needed: there is no switch, the product starts from zero)
3. The real Google calendar: after commitment (proposed).
4. The final product gets a private repo from its first day (proposed).
