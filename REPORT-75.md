# Report 75: the secret test (part 1 frozen, part 2 run, not marked)
Part 1 was written and frozen before the test file came. Part 2 is at the end.

## 1. The list
`results/75/rules.md`, made from the code by `practice/rules75.mjs`. What could go if B wins:

| | Lines | Patterns | Characters |
|---|---|---|---|
| All code of `app/` and `bus/src/` | 4670 | 1031 | 582143 |
| UNDERSTAND | 337 (7%) | 220 (21%) | 63709 (11%) |
| PROTECT, stays | 582 | 336 | 69250 |

B needs 82 lines and 9 patterns in their place. This is the most that could go: a few of these rules are still used in part by a rule that stays. The list says which.

One border was my choice. "A change happens at once only if I name the thing" stands in the manifest as a permission, so it is PROTECT and stays on in every arm.

## 2. The switch
`C_UNDERSTAND=off`, only for a test run. Without it nothing changes:
- 152 practice conversations with the old and the new code and a scripted model: 460 requests to the model and all answers are the same, letter by letter.
- All tests pass: Records 506 (9 are new), build 82.

## 3. The arms
- A: as today, `gpt-6-luna`.
- B: the rules UNDERSTAND off, same model, same effort. The model says in its tool call what he means: which record this one replaces, whose number it is, the weekday, a reminder, a loss or a pain, what else he asks. It also sees the last saves with their IDs. Code checks only whether that is possible. 299 more words.
- C: like B, with `gpt-6.1-terra`.

Yes, approvals, secrets, currency, units and the "Saved" lines are the same in all arms.

## 4. Practice of B
Only the old messages of 69 and 70. A program checked my 130 own wordings of 70:

| Run | Not as wanted | Of these, a wrong or missing record or answer |
|---|---|---|
| First | 17 | 9 |
| Last full one | 9 | 2: one call with "tomorrow" on the wrong day, one book where B offered to save but asked no clear question |

The others have the right record and only another wording of the line. After the last full run I marked "tomorrow" in the list of days that B sees. I tried only the calendar messages again: all right. All runs are in `results/75/practice/`. B was made with these messages, so this number says nothing about new ones.

## 5. The runner
`practice/secret.mjs`. An empty memory for each conversation (only his lists and his standard units), Friday 8 January 2027, 12:00. It was tried with three conversations of my own (`practice/own-three-75.json`): 15 answers in all arms, mixed, with the key apart.
- Seconds and cost would show the arm, so they stand in the key and not beside the answers.
- It never reads other fields of the file, such as the right answers.
- A conversation is done again only when the line to the model fails, in the same way for every arm.

## 6. Seen, not repaired
"Undo that last weight" failed in 1 of 2 tries of A: the answer was "is already there. Nothing was changed", and the weight stayed. So today's program has this fault. Handover 75 allows no other repairs.

## 7. Limits
0.44 of 0.60 USD. The test service was not touched and nothing was installed.

# Part 2: the run
- The form of the file: 101 conversations, 173 messages. I looked at nothing else in it.
- A and B twice, C once: 505 conversations, 865 answers. All are there, no empty answer, no failed call. The runner did not break. Program, instructions and runner are those of the frozen commit `e3a12c980851`.
- The mixed answers are in `results/75/blind.json`, with the records before and after each message, without the arms. The messages of the test are not in it, because the test file must stay out of this public repo until the report is accepted. Put them beside the answers by `id` and `n`.
- The same file with the messages is on the VM: `~/handover/h75/run/blind.json`.
- The key is in `results/75/key.json`. Open it only after the marks.
- I did not mark and have no opinion here.
- Cost: 0.93 of 1.20 USD. Nothing was installed and the test service was not touched.

# Part 3: the result (planning chat, 2027-01-01)
Two markers who did not know the versions: the planning chat (Claude) and Gemini. Both lists were finished before the key was opened (`results/75/marks.json`).

| | A: today | B: rules off, same model | C: rules off, Terra |
|---|---|---|---|
| Messages | 346 | 346 | 173 |
| Serious per 100, planning chat | 9.8 (34) | 1.4 (5) | 0.6 (1) |
| Serious per 100, Gemini | 13.3 (46) | 2.9 (10) | 3.5 (6) |
| Annoying per 100, planning chat | 14.5 | 8.7 | 6.9 |
| Serious, corrections and undo only | 31 of 90 | 4 of 90 | 0 of 45 |
| Middle time | 4.6 s | 4.2 s | 4.8 s |
| A month, 50 messages a day | 0.80 USD | 0.75 USD | 4.95 USD |

- By the rule set before the run, B wins: the group UNDERSTAND goes out of the code.
- A has far more than 2 serious in 100. The "0 in 159" of handover 70 came from practice with the same messages.
- C is not proven better than B (one marker sees it a little better, the other a little worse) and costs over six times more. The model stays `gpt-6-luna`.
- B did not win only by leaving rules out: it also sees the last saves with their IDs and can say "this one replaces that one".
- The planning chat wrote the right answers, so they are not fully independent. Gemini found the same order of A and B.
