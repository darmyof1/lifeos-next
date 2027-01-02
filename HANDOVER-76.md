# HANDOVER 76: take the phrase rules out
From the planning chat, 2027-01-01. NOT STARTED: it begins when the CEO says "start 76". Invented data only.

## Why
The secret test (`REPORT-75.md`, part 3): today's program makes 9.8 serious mistakes in 100 new messages, version B makes 1.4, with the same model. So B becomes the program.

## A. B becomes the program
1. The meaning comes from the model, as in arm B. Take the switch `C_UNDERSTAND` out, and every rule of the group UNDERSTAND with its tests. No dead code stays.
2. The group PROTECT stays as it is.
3. Where a rule is used in part by something that stays, keep only that part, and say it in the report.
4. From now on a rule in `CLAUDE.md`: **no new pattern that guesses what he means.** A misunderstanding is repaired in the instructions, in the fields of a tool, or in what the model is shown. Code may only check, refuse or ask.

## B. Four faults that B still has, repaired in that way
1. A budget without a period was saved as "per week". The period is a required field and comes from his words; without it: "Per week or per month?" An amount for one thing that he wants to buy is a planned purchase, not a budget.
2. "Don't save anything yet" right after a save: it takes that record back and says so.
3. "Undo that, I finished it months ago": the old one goes AND the new fact is saved.
4. Something for the calendar after "remind me": it says that it cannot remind him.

Also "Undo that last weight", which failed in 1 of 2 tries before.

## C. The check
1. All tests. The 252 kills, the import of the old log, the filter: as before.
2. `practice/secret-test-75.json` is now a practice set. Run it twice. You may use it to find faults, but do not write its sentences or titles into the instructions. Its result is not a proof: say so in the report.
3. The practice sets of 69 and 70 once.
4. Report the size before and after: lines, characters, patterns, words of instructions.
5. Install it on the test service. Keep the version before, with one command to go back. Write that command in `STATUS.md`.

`REPORT-76.md`, one page. Then **"76 READY"**. A new secret test follows, with messages that nobody here has seen.

## Limits
4 hours, 1.00 USD. No new features. Only the test service is restarted.
