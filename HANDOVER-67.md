# HANDOVER 67: the rehearsal with a copy of the real data
From the planning chat, 2026-12-30. Stage 4 of `MANIFEST.md`.

## The goal
A private copy of his real data runs in the new system for a short time. Every old line is there, every total is equal, and he gets right answers to ten questions. Then the copy is deleted. His five live agents keep working the whole time and notice nothing.

## Rules for real data (they stand above everything else here)
1. Never open, print, quote or summarise the content of a real file, record, answer or message: not on the screen, not in a report, a test, a commit or a chat, and not for yourself. What you read goes to a cloud AI too. Programs read; you see counts, totals that match or not (yes or no, not the sums), file names, line numbers, checksums that match or not.
2. A fault is described by its form only: number of columns, kind of separator, length, letters turned into "a" and digits into "9", at most 40 characters of that. Then build an invented line of the same form for the test.
3. The live folders are only read. No live process is stopped, started or asked. Not between 03:55 and 04:10, not between 05:20 and 05:45. The live bus store is copied with SQLite's own backup, read only.
4. The copy lives in one folder, `~/lifeos-rehearsal`, mode 700, on this machine only. It is in no backup, no repository, no other folder. The daily backup of the test service is off while the rehearsal runs.
5. Nothing is written to the real calendar. The TEST calendar connection is off too during the rehearsal.
6. If one of these rules was broken by accident: stop, say it plainly, delete what came out.
7. The repo is still PUBLIC (the CEO makes it private later). So from the first `copy` of real data until `delete` is done: before EVERY push a program compares everything that would be pushed (all new commits, their messages and file names too) with the copy. No whole line and no value of the copy (item names, amounts with their item, notes, titles, names of people) may be in it. It prints only a count. Not zero, or the program cannot run: no push. Write and test this program in part A, with an invented copy and a commit that holds one of its lines on purpose. No results folder is pushed from part B on, only code, tests, `STATUS.md` and `REPORT-67.md`.

## A. Preparation (invented data)
1. One program, `ops/rehearsal.sh`, with the steps `copy`, `import`, `compare`, `start`, `stop`, `delete`. Every step prints only what rule 1 allows, says yes or no at the end, and can be repeated.
2. `copy`: takes the state files, the topic lists and the bus store of the five agents. Checksums before and after: when something changed in between, it copies again (three times at most).
3. `compare`: for each file lines there and lines arrived; for each topic records; for each currency and status the totals, worked out a second time by separate code directly from the old files; purchases in the old bus store against the new store; doubled or missing: 0. Lines the filter stopped: file and line number only. Lines kept as text: how many for each file, and the forms (rule 2) of the ten most frequent.
4. `start`: stops the test service, keeps its folder untouched, starts the same program with the rehearsal folder on the same Slack channels, with a clear line "REHEARSAL with a copy of your real data" in next-inbox. New saves are possible and go only into the copy. Ideas started by code only for new messages.
5. `stop` and `delete`: the test service comes back exactly as before (checksums), its backup is on again; the rehearsal folder, its temporary files and its logs are gone; the service journal holds no content (check it with a list of words made by a program from the copy, printing only the count).
6. Test all steps with your invented old folder of handover 62, also killed in the middle and repeated.
7. Stop here and tell him in one line when his yes for real data is missing.

## B. Copy, import, compare (real data, with his typed yes)
Run `copy`, `import`, `compare`. Everything must be: lines missing 0, doubled 0, totals equal, old files unchanged. When something differs: find the cause by its form, repair with an invented test, run again from the copy. At most five rounds, then report.

Lines with a private value stay out of the AI's reach. He gets a list with file name and line number only, and decides later.

## C. Ready for his questions
`start`. Then "67 READY" with: how many lines and records, everything equal yes or no, how many lines the filter stopped, how many are kept as text.

He asks at least ten questions whose answers he knows, first the old agents, then the same in the new channels: a price, a total, a date, the last time of something, a trend, a budget, "how was my week", something old, something handwritten, something that is not there. He tells the planning chat only right or wrong, and the form of the question when it is wrong. You do not read the conversations.

For a wrong answer: he may tell you the question in words that show nothing private. Repair with an invented case.

## D. The end
Only when he says "delete the rehearsal": `stop`, `delete`, check, and tell him. At the latest seven days after the start, remind him.

`REPORT-67.md`, one page, counts and yes or no only.

## Limits
At most 1 USD of OpenAI credit for part A to C; the limit of 1 USD a day in the service stays. 4 hours of work.
