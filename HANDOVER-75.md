# HANDOVER 75: the secret test, and do our phrase rules help?
From the planning chat, 2027-01-01. NOT STARTED: it begins when the CEO says "start 75". Invented data only.

## Why
Six outside AIs looked at the project. All say: too much understanding of his words sits in patterns in code. One of them gave the counter-argument: with these rules the serious mistakes fell from 6 to 0. But the builder had seen those messages. So we measure with messages that nobody here has seen.

There is a secret test: 101 conversations, 173 messages, in English, written by other AIs, with the right answers. You get it only after your code is frozen. Do not ask for it before, and do not guess what is in it.

## Part 1: prepare, without the test
1. Make a list (`results/75/rules.md`) of every pattern in `app/` and `bus/src/` that reads HIS words, in two groups:
   - **PROTECT**: secrets, yes and delete approval, the "Saved" and "Not saved" lines, numbers that must stand in a record, required fields, double messages, permissions, currency and units as he said them. They stay on in every arm.
   - **UNDERSTAND**: what he means. A changed mind, a choice, whose number, which day, which record, a wish, a remark, a reminder.
2. One switch for a test run that turns the whole group UNDERSTAND off. Without the switch nothing changes.
3. Three arms:
   - **A**: as today.
   - **B**: UNDERSTAND off, the same model. The model gives these meanings itself, as fields of its tool call (for example "this changes the record before"). Code checks only whether that is possible. At most 300 more words of instructions.
   - **C**: like B, with `gpt-6.1-terra`.
   You may practice with the old messages of 69 and 70 only. Same effort for B as for A.
4. The runner: an empty memory for each conversation, the clock on Friday 8 January 2027, 12:00. It reads a file with `conversations`, each with `id`, `channel`, `messages`. It writes for each message the answer, the records before and after, seconds and cost. The names of the arms are hidden in the output and the order is mixed. Try it with three conversations of your own.
5. Measure: how many lines and how many patterns could go if B wins.
6. Commit, push, write the commit in `STATUS.md`, say **"75 FROZEN"**. From here on no change to the program, the instructions or the runner.

## Part 2: the run
The CEO puts the file on the VM and tells you where. It never goes into the repo before the report is accepted.
1. Look at nothing but the form of the file. A and B twice, C once. If the runner breaks, repair only the runner and say so.
2. Put the mixed answers in `results/75/blind.json`, without the arms and without your opinion. The key goes in `results/75/key.json`; say in the report that it is there, not what is in it.
3. Say **"75 RUN"**. Do not mark the answers. The planning chat and an AI of another family mark them without the key. Only then the key is opened.

## The rule, set before the run
Serious: a wrong, lost, doubled or invented record, "Saved" when it was not, or not saved without telling him. Counted for each 100 messages.
- B has at most 0.6 more serious than A, and at most 3 more annoying: the group UNDERSTAND goes out of the code (a later handover).
- B is worse, but C meets this line against A: the CEO decides between the rules and the other model, with the price of a month beside it.
- Both are worse: the rules stay, and each rule that no test needs is taken out.
- A itself has more than 2 serious for each 100: the "0 in 159" of handover 70 came from practice. That is said plainly.

## Limits
Part 1: 4 hours, 0.60 USD. Part 2: 1.20 USD. No other repairs, no new features.
