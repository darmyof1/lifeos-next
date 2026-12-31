# HANDOVER 68: old tests are not his life
From the planning chat, 2026-12-30. Stage 4 goes on. The rules for real data in HANDOVER-67 stay in force. This file names no real value; ask nobody for one.

## What he found
He asked 12 questions in the new channels and 4 to the old agents.
1. **Serious: tests counted as real.** The month and the week hold purchases that come from our own live tests of December. The old CFO leaves them out and answers that there was no real spending. Our import only knows names that start with `test-`.
2. The list of single purchases came without item names ("the records don't give clear item names").
3. For purchases in the online list the new system says that the currency is not recorded; the old CLO gives one. It must stand somewhere in the file (a heading, a column name, a note).
4. Purchases without a date are left out of "this month" without a word.
5. A question about a thing that exists only as a test: first "did you mean the planned entry?", then "these are test records". He should hear only: nothing recorded.

## A. Find the tests
1. Find out by form (rule 2 of HANDOVER-67) how the test lines of the old system look when they do not start with `test-`: the word test anywhere in the name or note, run IDs of our scenarios and practice runs, IDs of handovers and batches, seed lines, names that the public repo `lifeos` itself uses for its live tests (compare by program; print only counts). Use what the old agents' files say about tests, and the send logs, as further signs.
2. A line that is a test for certain is imported as a test: kept, findable only when he asks for tests, never counted, never named in an answer, an idea, the week or "what waits next". The same for every kind: purchases, workouts, sleep, records, calendar, budgets.
3. When it is not certain: do not decide. Write ONE private list for him, `~/lifeos-rehearsal/look-at-this.txt` (mode 600): a number, date, file, the line, and your guess (test or real), the uncertain ones first. You do not open it; a program writes it. He reads it himself on the VM and tells you only numbers ("3, 5 to 9 are tests, the rest is real"). A program applies the numbers. Put the one command to read it, and the form of his answer, into `STATUS.md`.
4. His decision is kept in a small file by checksum of the line, not by content, so that the real import on the day of the switch uses it again. It is his data: it stays on the VM, outside the repo, and must survive `delete` (say where it is).

## B. The other four
1. A list of purchases always names the item. Find out why the names were lost: in the import, in the read, or by the model.
2. The currency of a line without one comes from its column name or the heading of its list, when that is clear; the source is kept with the record. Not clear: "currency not recorded".
3. Every total for a time says how many entries could not be counted because their date or currency is missing ("3 online purchases have no date and are not in this").
4. Only tests found: "Nothing recorded about ...", without the word test.
5. "I can't find a paid purchase named X. Which one do you mean?" for a thing that is nowhere: say plainly that nothing is recorded. No question back.

## C. Again
1. Each repair with an invented test that failed first.
2. `compare` gets one more part: how many lines are real, tests, not certain, for each file; and the totals again WITHOUT tests, worked out by the separate code too.
3. Stop the running rehearsal, copy, import, compare, start. His old questions in Slack are not answered again.
4. `STATUS.md`: his steps, in simple English.
5. "68 READY" with one line: how many purchases are real, how many tests, how many he must look at.

## Limits
At most 0.50 USD more of OpenAI credit, 3 hours of work. `REPORT-68.md`, one page, counts and yes or no only.
