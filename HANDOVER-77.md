# HANDOVER 77: the day it happened
From the planning chat, 2027-01-02. NOT STARTED: it begins when the CEO says "start 77". Invented data only.

## Why
"Spent 1200 at the pharmacy yesterday" is saved as a purchase of today, and the Saved line does not say so. Purchases and records have only the time he wrote it. So a run of Monday told on Tuesday, or a purchase of 31 December told on 1 January, counts in the wrong day, month and budget. A record of a life needs the day. This is no new feature: it is a wrong record. It was seen in the secret test of 75 and not repaired in 76.

## A. The day
1. Every purchase, return and record (workout, sleep, weight, pain, book, show, pet, car) has the day it happened, beside the time he wrote it. No day said: today. Sleep belongs to the day he woke up.
2. The model gives the day and copies his words for it ("yesterday", "on Monday", "last night", "the 3rd"). Code checks only: the words stand in a message of his, the day is real, not in the future, the weekday fits. Not possible: it asks. No new pattern that guesses.
3. A day that he leaves vague ("last week", "months ago"): a purchase, a weight, a workout or a sleep asks which day; a book or a show keeps his words.
4. Older than 60 days: it is saved, and the line shows the day with the year.
5. The Saved line names the day when it is not today: "Saved: pharmacy, 1200 DOP, paid, on Thu 7 January". Between midnight and 04:00 it always names the day, because he often writes late at night and may mean the day before.
6. "That was yesterday" or "no, Monday" right after a save changes the day at once. A correction of something else keeps the day. A return counts on its own day.
7. The plain-text log holds the day in clear words. A rebuild from the log gives it back. Old lines without a day: the day they were written, as now.
8. Every view, total, average, budget and week or month uses the day it happened. Also the data guide, the export, the sample and the check of numbers of the Builder.
9. The import of the old log: a line with its own date keeps that date.

## B. Four small ones from report 76
1. "Remove X" when X is not there: it says so, also when it saved something else from the same message.
2. Something to buy that gets a price: the planned purchase takes the place of the open item.
3. "Slept late", then the hours of the same night: one record.
4. "The car", and no vehicle is recorded yet: it asks which one, once. One vehicle is recorded: it takes that one.

## C. The check
1. Tests for each point of A, also: a purchase of 31 December told on 1 January (the month, the year, the budget of both), a week that begins on Monday, a message at 00:30, a stop in the middle of a change of the day, a rebuild, a restore.
2. All tests, the kills, the import with its totals, the filter.
3. 40 own wordings with a day, each twice, with the real model. The practice sets of 69, 70 and 75 once.
4. Install on the test service, with the way back. Look with yes or no only whether its old events keep their day.

`REPORT-77.md`, one page, then freeze: **"77 FROZEN"**, with the commit. No change after that. A new secret test follows, with the runner of 75 (one arm, two runs). Its clock must be settable: the file says the day and the hour.

## Limits
5 hours, 1.00 USD. No new features. Say "77 SETUP" if the Builder needs its setup again.
