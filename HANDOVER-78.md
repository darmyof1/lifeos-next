# HANDOVER 78: the five faults of the second secret test
From the planning chat, 2027-01-02. NOT STARTED: it begins when the CEO says "start 78". Invented data only.
Read the last part of `REPORT-77.md`, and `practice/secret-test-77.json` with `results/77/secret-2/marks.json`.

## A. The faults
1. **A pet is not a weight.** In `bus/src/bus.js`, `meant()`, the part for `whose`: it builds the record again and takes the label "weight" when it finds no measure, and it drops day and day_words. It is a guess in code that should have gone in 76. The model says what it is (a cough, threw up, a pill, a weight); code keeps his words, the day and the day words. Look for every other place where code builds a record again from parts: none may drop a field or fill in a word that he did not say.
2. **Only the unit is corrected** ("no, I meant lbs"): the number stays, the unit changes, in the same record, at once. The line never says "Changed" when before and after are the same.
3. **Nothing is left out in silence.** When he tells a fact and nothing is saved for it, he reads so, also when the answer is a question or a friendly word. The model says at the end of its turn which facts of his message it did not save (a field of `bus_finish`); code writes "Not saved: ...". No pattern that looks for facts.
4. **An open item is closed only when his message is about it.** The model gives his words for it; code checks that they stand in the message. Otherwise it stays open.
5. **"Last night" and a sleep is today.** Code checks it like the other days. "Sunday night" stays Monday.

## B. Smaller ones, in the same way
1. "sorry 4k" after "ran": done at once, with its unit, no yes asked.
2. An open task with a day and no time ("call the bank tomorrow"): all day on the calendar, no question for the time.
3. Stretching and other exercise without a topic name goes to the workouts. A rest day is a note, never a workout.
4. Income ("got paid 45000"): "I do not record income yet." No record under investments. If he corrects it, the same sentence.
5. "Slept" or "the new series" alone: ask for the hours, or the name, first.
6. A correction keeps the details that he did not correct (the headache: since last night, took pills).
7. The name of a shop stays in the note of a purchase.

## C. The check
1. A test for each point that fails on the code of today first.
2. Look through `bus/src` and `app` for other leftovers like A1: a default word, a guessed kind, a record built again. List them in the report with what you did.
3. All tests, the kills, the import, the filter. Both old secret tests once, as practice; do not write their sentences into the instructions.
4. Install on the test service with the way back.

`REPORT-78.md`, one page, then **"78 FROZEN"**, with the commit. No change after that.

## Limits
4 hours, 0.80 USD. No new features.
