# REPORT-62: backup, import, going back (stage 1, second part)
2026-12-30. About 1.2 hours of 5. About 0.58 USD of 1. Invented data only. Branch work62.
A, B, C and D are built and tested. E is NOT fully green (one miss in the last round), so by the handover the test service was left as it is: old code, no daily backup turned on, nothing sent to the backup repository. The five live agents, their weekly backup and its cron line were not touched (checked before and after).

## Numbers
| Part | Result |
|---|---|
| Unit tests, final code | 355 of 355 (324 before) |
| A, random cards / rows of round amounts | 20,000 cards, none missed / 20,000 rows, none stopped |
| C, 6,106 lines with an old store | 2.5 seconds, totals as known from the files, all lines found when read back, log and store the same |
| C, import killed and started again | 24 imports, each stopped up to twice, all end the same as a run without a stop |
| C, 20 questions, real model | first 18, then 19, 19, 19 (repairs), then 20 of 20 five times |
| D, whole circle; going back killed and started again | right; 30 copies, each stopped up to 3 times, every line once |
| E, last round: 40 requests / 15 purchases / hard cases | 40 of 40 / 15 of 15 / 30 of 30 |
| E, last round: cases of handover 59 / fixes after the Slack test | 69 of 70 / 80 of 80 |

## A. Filter
pw and psw count as password words; a PIN is also seen with the thing it opens ("pin del cajero"); a row of round amounts is no card.

## B. Backup
`app/backup.mjs`, `ops/next-restore.sh`, a timer for 02:40 AST, `app/deploy/backup-on.sh` to turn it on. Tested with a throw-away key and a local repository: a backup while messages are saved, restore, start on the restored copy, damaged archive, full disk (simulated), refused push, a missed day, the 26-hour alert.
- Growth, estimated from the packed size of the data: about 75 KB a day for the test service now, about 1.3 MB a day after an import of 6,000 lines, so near 0.5 GB a year. Git keeps every archive, also when the VM keeps only 14. To decide later: how old archives leave that branch.

## C. Import
`node app/import.mjs --from <old folder> --home <home> [--dry-run]`. All ten points of the handover have a test. Every line that is not understood is kept as text and can be found. The files are copied byte for byte.
- An amount without a currency is taken as DOP. A lone "$", "1.250" and "about 900" are not counted as money. A date that does not exist stays without a date. All are counted in the report.
- When the old places give different amounts for one purchase, the old store wins, then the owner's file, then the CFO's. Counted.
- Faults found by the questions, repaired with a test that failed first: "cafe mugs" did not find "cafe mug"; a very long line hid its end; the model answered from general knowledge instead of his records; and an OLD fault: of a long file only the first 20,000 characters were shown, without saying so, so the newest lines were missing. Now it shows the first and the newest lines and says what is left out.

## D. Way back
`node app/goback.mjs --home <home> --since "YYYY-MM-DD HH:MM" --to <copy> [--dry-run]`. It refuses the real folder, also through a link, without `--really`. What has no place goes to `from-the-new-system.md`.
What the old system cannot do with the new lines: its bus does not know the new purchases (its agents read them in the files, but it cannot count, correct or return them); corrections, budgets and moves are only in the files; its calendar job will bring the new calendar lines to its calendar at its next run.

## E. The rounds: every failure and its cause
Round 1: 1. Hard case 4, 1 of 5: "I paid 270 for a blue mug" went to the online orders. The MODEL, also seen in handover 61. FIXED in code: that topic needs a sign of an online order.
Round 2:
2. Request 25: an online order stood twice in the same file. FIXED: the purchase already holds it.
3. Request 10: "3 hours" counted as missing, because the topic is in minutes and 180 was "not his number". An old fault in the CODE. FIXED (24 runs: 17 right on the old code, 24 now; the last also had a day clock, see below).
4. "Watched Arrow", 1 of 5: a loose note under the topic lifestyle. FIXED.
5. "Traffic was insane", 1 of 5: he was asked again about the change of before, and his yes then changed it. FIXED.
6. Request 6, "finished season 2": the MODEL asked for the episode and saved nothing. Not repaired: 1 of 24 on both the old and the final code.
7. Request 38, no idea after a short night: does not count.
Round 3, final code:
8. "Watched Arrow", then "season 1, episode 3", 1 of 5: the MODEL left out the show, said "Not saved ... missing show" and asked "What show?". Nothing wrong was saved and he was told. Not repaired. This is the one miss that keeps E from being green.
To tell my changes from chance, six messages were run 24 times each on the old, the new and the repaired code: `results/62/compare/summary.txt`. The changes of C made nothing clearly worse.

## What differs from the handover
- Three rounds instead of one, because of repairs. Round 3 ran with the clock at 17:00: the rounds were run at night, and "today at 2 pm" was then in the future.
- E point 2 was not done, see above. My advice: install it. The old code on the test service has faults 1 to 5, and miss 8 loses nothing without telling him. This needs the CEO's decision.

## Not proven
- A backup to the real private repository, and a restore with the CEO's real key.
- The first real backup of the test service: its store has one known old difference with its log (handover 61). I expect the restore to report that and not end with "RESTORE OK". Not tried.
- The import on real files. Their forms may differ from my invented ones; the dry run shows how much is kept as text.
- Real Slack on the new code, and a power cut.
