# Report 77: the day it happened
**Result: every purchase, return and record now has the day it happened, and the line says it.** "Spent 1200 at the pharmacy yesterday" gives "Saved: pharmacy, 1200 DOP, paid, on Thu 7 January". All tests pass. The practice numbers below are no proof: the new secret test is.

## 1. The day
| Point | Now |
|---|---|
| Who finds the day | The model gives it and copies your words. Code checks: the words are yours, the day is real, not in the future, the weekday fits. If not, it asks |
| No day said | Today. Sleep: the day you woke up. A message of 23:59 that is handled after midnight keeps its own day |
| "Last week", "months ago" | A purchase, weight, workout or sleep: "Not saved yet: fan, 2400 DOP. Which day was it?" A book or show keeps your words |
| Older than 60 days | Saved, and the line shows the year |
| Between 00:00 and 04:00 | The line always names the day |
| "That was yesterday", "no, Monday" | Changes only the day, at once. Another correction keeps the day |
| Log, rebuild, restore | The day stands in the log in clear words and comes back. Old lines: the day they were written |
| Totals, budgets, weeks, months, export, guide, samples | All use the day it happened. A thing with only "months ago" counts in all time, in no month |
| Import | An old line keeps its own date |

## 2. The four small ones
1. "Remove X", X is not there: "Nothing recorded about X, so nothing was removed", also beside another save.
2. A price for something to buy: the planned purchase takes the place of the open item.
3. "Slept late", then the hours: one record. Another night stays a record of its own.
4. "The car": with no vehicle it asks once; with one vehicle it takes that one.

## 3. Found in practice and repaired
- "Last week", then "Wednesday", became this week's Wednesday. The model now sees the days of last week.
- "Watched it last night" became today. Only a sleep belongs to the morning after.
- "The 28th" was taken as a day to come. "A lamp for 1500 on Monday" was taken as a plan.
- "Next day I got 7h50m" went into the night before. "My back hurts after yesterday" became yesterday.
- "Finished it today" took the day of an unfinished message before it.

## 4. The check
| | |
|---|---|
| New tests | 24. The first 20 and the import test failed on the old code (`results/77/before-*.txt`) |
| All tests | Records 512 of 512, build 82 of 82. The import with its totals and the filter are in them |
| Kills | 1220, at every step of 10 kinds of save, two of them a change of the day: 0 wrong |
| 40 own wordings with a day, twice, final program | 79 of 80 have the right day |
| Practice set 75, final program | 101 conversations, 0 errors, no wrong day |
| Practice sets 69 and 70, once | 153 conversations, 0 errors. Run before my last changes of the instructions. 13 of 130 are not as the old list wants: see below |

Still weak, by my own reading:
- "A lamp for 1500 on Sunday", said on a Friday, can be a plan. When the lamp came back, one of two runs put the purchase on today.
- A title alone ("I will start Emma next", "finished The Long Hall"): sometimes it asks book or show, sometimes it guesses "show". The line says which, and "the book" repairs it. I did not change this: it is not about the day.
- "Legs 45 min, squats and lunges": one of four runs gave both exercises the full minutes after a correction.
- The other differences of the 13 are another wording of the line, or a question.

## 5. The clock of the runner
The file can say the day and the hour: `"day": "2027-01-10", "hour": "00:30"`, or `"now": "2027-01-10 00:30"`. It can stand for the whole file, one conversation or one message, and stays until the next one. Without it: Friday 2027-01-08 12:00. A clock that cannot be read stops the run. The mixed answers show the clock of each message.

## 6. Place and money
- On the test service: 99400824de4e, only that service restarted. Do its old events keep their day? **Yes.** All totals and lists are the same as before. Going back and forward was tried; the command is in `STATUS.md`.
- The Builder needs no new setup: only the side of Records changed.
- OpenAI: 0.59 of 1.00 USD. Time: about 1 hour.

# The second secret test (planning chat, 2027-01-02): NOT passed
322 new answers. Serious: 13, that is 4.0 in 100. The mark set before the run was 2 in 100, no lost record, and no wrong day that the line does not show. No second marker was asked: the result is clear without one.

| Fault | Times |
|---|---|
| Something about a pet is saved as its "weight", and the day is lost ("Max threw up yesterday") | 7 |
| "80 kg", "no, I meant lbs": says Changed, and 80 kg stays | 2 |
| A yoga and a walk not saved, and he is not told | 2 |
| An open item (buy a cable) closed by a message about a show | 1 |
| "Slept 8h last night" put on the day before (the line shows it) | 1 |

Good: every purchase, budget, calendar move, undo and correction of an amount was right, and every purchase had the right day.
