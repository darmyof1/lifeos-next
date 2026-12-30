# HANDOVER 62: backup, import, going back
From the planning chat, 2026-12-30. Stage 1 of `MANIFEST.md`, second part. Invented data only.

## The goal
When the real data moves later, nothing can be lost: there is a daily copy outside the VM, every old line arrives, and there is a tested way back.

## Limits
- Branch `work62`. At most 1 USD of OpenAI credit. Stop after 5 hours of work and report what you have.
- Do not read the real files in `~/loop1/workspaces`, not even to count or to look at their form. What you may read: the code, tests and templates in the repo `lifeos` that show how the old lines were written.
- The five live agents, their weekly backup and its cron line stay exactly as they are.
- Order: A, B, C, D, E. If time runs out, finish fewer parts well.

## A. Three gaps in the filter (short)
Found by the planning chat: "netflix pw is ..." (also "pwd", "psw") and "pin del cajero 7788" or "pin de la tarjeta 5599" without "es" are not stopped; "budget 2026: 1000 2000 3000 4000" is stopped as a card, although it is a row of round amounts. Tests first. A real card number in groups of four must still be stopped with any words around it.

## B. The daily backup of the new system
1. Once a day, by a systemd user timer, at 02:40 AST; after a missed time it runs at the next start.
2. It holds everything needed to start again on an empty machine: the store, the log, the topic files and definitions, the inbox, the conversation history, the reactions, the version of the code, and a short RESTORE.md in simple English. No tokens, no keys.
3. All parts are from the same moment, also while the service is saving.
4. Encrypted to the CEO's existing PUBLIC backup key. The secret key must not be on this machine; if it is, stop.
5. Sent to the existing private backup repository, on its own branch `lifeos-next`, from its own clone, with its own archive name (`lifeos-next-backup-...`), so it never meets the weekly backup. Never forced.
6. The last 14 stay on the VM. Report how fast the repository grows.
7. One phone alert when a backup or its sending fails, and when the newest one that was really sent is older than 26 hours. The outside check of the service looks at this, so a dead timer is seen too.
8. `ops/next-restore.sh <archive> <empty folder>`: works on a Mac and on Linux, checks every file, rebuilds the store from the log alone and compares it with the store in the archive, prints counts only.

Test it on the VM with a throw-away key pair: backup while messages are being saved, restore into an empty folder, start the service's program on it with the model stub, and compare. Also: a damaged archive, a full disk, no network, a refused push. The restore with the CEO's real key is stage 3 and is done with him.

## C. The import program
`node app/import.mjs --from <folder> --home <home of the new system> [--dry-run]`. The folder has the form of the old workspaces: `<coo|cos|cho|cfo|clo>/state/*` and `<agent>/topics.md`, plus, when it is there, `bus/bus.sqlite`. It is code, not AI, and sends nothing anywhere.

What must be true:
1. The old folder is never changed. Test: the same checksums before and after.
2. EVERY line that is not empty arrives, word for word, and can be found again by a question. A line the program understands also becomes a record of the kind "imported", with its old date, old event ID if it has one, file and line number. A line it does not understand is kept as text and counted. A line is never dropped and never "corrected".
3. Purchases that are in the old bus store and in the files are one record, not two. A purchase has a line with its owner and a line with the CFO: that is one purchase too. Planned, paid, corrected and returned keep their meaning, so the totals are right.
4. A second run adds nothing. A run that is killed and started again ends in the same state as a run without a stop.
5. The topic files of the new system start as the old files, byte for byte. New lines go below.
6. It goes through the log like everything else, so a rebuild from the log alone holds the imported records too.
7. The filter looks at every line. A line with a private value is not given to the model and is reported as file name and line number only, never its text. The CEO decides later what happens with it.
8. The report shows only counts and totals: lines per file, understood, kept as text, stopped by the filter; records per topic; totals per currency and status. No text of any line, no names of items.
9. Test items (`test-...`) and the send logs of the old agents are counted but not imported.
10. Old data must not start anything: no reaction, no alert, no calendar entry, no question to the CEO.

Make the invented old folder yourself, in all forms the old writers and the old agents produced: Markdown lines with `|`, tables, CSV with and without quotes, commas and line breaks inside quotes, old lines without an event ID, lines written by hand, empty files, files without a last line break, Windows line ends, accents, very long lines, doubled lines that are both real, wrong dates, and a file that is no text. The planning chat has its own folder and will run your program on it. Use at least 5,000 lines once and report the time.

Then ask with the real model, on the imported invented data: 20 questions whose answers you know from the files (a price, a total, a date, a count, the last time of something, and something that is only in a line kept as text).

## D. The way back
`node app/goback.mjs --home <home> --since <time of the switch> --to <copy of the old folder>`

1. Everything recorded in the new system since the switch is added below the old files, in the form the old agents read, once. Corrections, refunds and deletes too, as new lines.
2. Nothing in the old files is changed or removed. A second run adds nothing.
3. It works only on a copy, unless `--really` is given.
4. What has no place in an old file is written to one extra file and counted, never dropped.
5. It says what the old system cannot do with these lines afterwards (for example a correction of a purchase that the old store does not know).

Test the whole circle with invented data: old folder, import, 40 new saves of all kinds in the new system while the "old" folder also got 3 lines of its own after the switch, then go back. Every line of both sides is there exactly once, and the totals are right.

## E. The check round, then the test service
1. All unit tests, the 40 requests once, the 15 purchases, the cases of handover 59, the hard cases 6 x 5. The short-night idea (request 38) does not count as a failure; it is known.
2. If everything is green: bring the code to the test service, restart only that, and turn on its daily backup if the CEO said yes. It holds invented data. Make one backup by hand and check that it arrived.
3. If anything is not green, leave the test service as it is and say why.

## The report
`REPORT-62.md`, at most two pages: what is done, numbers, every failure with its cause, what differs from this handover, what is not proven. Results in `results/62/`. Then tell the CEO only: **"62 READY"** and one line.
