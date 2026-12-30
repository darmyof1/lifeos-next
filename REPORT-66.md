# REPORT-66: pounds, and the restore on his Mac
2026-12-30. About 40 minutes of 2 hours. 0.08 USD of 0.50. Invented data only. Branch work66. The five live agents, their data and the real calendar were not touched.

## Numbers
| Part | Result |
|---|---|
| Unit tests, final code | 434 of 434 (423 before) |
| 20 wordings with and without units, 2 runs each | first round 39 of 40; after one repair 40 of 40 |
| 40 requests in their channels | 40 of 40 |
| Cases of 59: weight corrected, yoga and stretching | 5 of 5 each |
| His 15 messages, 3 runs | 45 of 45 |
| The Mac script with a real bash 3.2.57, built for this test | passes, also with bash 5 |

## A. Units
1. Code finds the unit next to the number in his words, English and Spanish, also "one hundred seventy six pounds", "5 ft 11", "5k". It is saved as he said it: "weight 176 lb". When the model converts or writes another unit, his number and unit are put back.
2. His standards (his yes of today): body weight and gym weight in pounds, distance in km, body length in inches. One file, `coo/state/settings.md`; a change is an event in the log. The model can not change it. Set on the test service.
3. Comparisons, averages and the week are converted to his unit. "80 kg" after "178 lb" counts as 176.4 lb.
4. No unit and a jump of more than 20 percent: "80 pounds or kg?". Not chosen yet: asked once, then remembered. The answer counts only as his next message.
5. Old lines stay word for word. A number without a unit is not used in an average, and it is counted in the answer and in the import report.
6. "no, cm" as his next message corrects the unit.

## B. The restore on the Mac
`ops/restore-test-mac.sh`: one command, the passphrase once. It gets the newest backup, checks every file, starts the program with a stub (no Slack, no OpenAI, no alert), saves one invented record, takes it back, and builds the store a second time from the log alone. It prints counts and yes or no. Every fault is one sentence. It refuses a folder that iCloud, Dropbox, Google Drive or OneDrive copies. Tested with a throw-away key with a passphrase, a local repository, and only the tools a Mac has (`shasum`, no `sha256sum`).

**Could not be tested here:** a real Mac (its own awk, sed, tar and grep), the passphrase window of the Mac, the sign-in to GitHub from there.

## The old difference of the test service: gone
On a copy I compared every table and found more than the one known difference, so I changed nothing and asked:
- the known one: one old alert (a sleep alert, not a budget alert as I wrote in REPORT-61);
- seven time stamps of 29 December, 1 or 2 milliseconds apart;
- four line counters of files, which the log does not hold.

No record, order, state or written line was different. The CEO accepted these differences. Then, on 2026-12-30 at 18:11: service stopped, fresh safety copy (compared, the same), the differences counted again (exactly these), store built again from the log with `ops/next-rebuild-store.mjs`, every table compared: the same (55 events, 65 written lines). Service started: "log check: the same", "ready". New backup made by hand: log and store the same, and it arrived in the private repository.

## What differs from the handover
- For gym weight and distance it asks only when the jump is over 20 percent AND the other unit fits better. Else it would ask at every longer run.
- A time is saved as he says it too: "3 hours" is now "3 h", no longer "180 min". Lists compare in minutes.
- "5 ft 11" is saved as 71 in.
- The 40 requests ran with kg as his standard, because their invented data is in kg. The 20 wordings ran with pounds.

## Test service
Installed; only `lifeos-next` and its watch timer restarted. It says "ready". Four new events: his four units. All else is as before. The daily backup is on, next run 02:40. Safety copies: `~/lifeos-next-service-backup-66-before` (before the install) and `-66-rebuild` (before the rebuild).
