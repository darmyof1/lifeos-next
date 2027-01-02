# Report 78: the five faults, and the smaller ones
**Result: all points of A and B are repaired. In both old secret tests I found no wrong number, day or unit of the five kinds any more. Four other serious faults showed up there, three of them right in 77, so from my change. They are repaired, and checked with other sentences only.** The practice numbers are no proof: a new secret test is.

## A. The five faults
| Point | Now |
|---|---|
| 1. A pet is not a weight | "Max threw up twice yesterday" gives "Saved: pet care: threw up, Max, twice, on Mon 11 January". The model says what it is. Code only moves it to the right list; your words, the day and a correction stay. It fills in no word: does it not know what it is, it refuses |
| 2. Only the unit | "80 kg", "no, lbs": "Changed: bench press, weight 80 kg to bench press, weight 80 lb". If nothing changed, it says "Nothing was changed". Also for yards, which it did not know |
| 3. Nothing in silence | "Not saved: ..." in your own words, also beside a question. The model says what is left; code checks that the words are yours. If the model does not say what is left, the program asks it once, for every message. That costs about 1 second more per message. The second test set cost about 20 percent more than in 77 (0.11 against 0.09 USD). The program's own questions (currency, unit, period of a budget) now say "Not saved yet:" too |
| 4. An open item | Closed only when your words name it. "Did it" right after it: closed. "Did it" later: it asks. Else it stays open |
| 5. Last night and a sleep | Is today. "Sunday night" is Monday. Code refuses another day |

## B. The smaller ones
1. "Sorry 4k" after "ran": at once, 4 km, no yes. 2. "Call the bank tomorrow": all day, no question. An appointment without a time: it still asks. 3. Stretching goes to the workouts, a rest day is a note. 4. "I do not record income yet.", also after a correction. 5. "Slept" or "the new series" alone: it asks. 6. A correction keeps the other details. 7. The shop stays in the note of a purchase.

## C. Other leftovers I looked for
| Found in the code | Done |
|---|---|
| A "yes" took the unit of the list, not yours | Repaired |
| A note was lost when the list has no field for it, or its note was already filled | Repaired: added, or refused with the right field |
| A book without a state became "to read" | Repaired: the model must say it |
| A purchase that is put in the place of another lost its note | Repaired |
| A plan for the whole day could land on a day that is over ("haircut on thursday" became yesterday) | Repaired |
| "Got the batteries, 250" for an open item could become a planned purchase (my instructions said so) | Repaired |
| A change did not always show the new value in its line | Repaired |
| A show without a state becomes "watching" | Left: the line shows it, and "season 1, episode 3" needs it |
| No currency said: pesos | Left: your rule |
| "The car", after it asked once and you have no vehicle | Left: your own word |
| A purchase without an area goes to lifestyle | Left: only the area, and the line shows it |

## The check
| | |
|---|---|
| New tests | 25, all failed on the code of before (`results/78/before-tests.txt`) |
| All tests | Records 537 of 537, build 82 of 82. The import and the filter are in them |
| Kills | 1220, at every step of 10 kinds of save: 0 wrong |
| Second secret test, once, as practice | 80 conversations, 0 errors. The sentences that had the 13 serious faults are now right, or it asks and says "Not saved". One new serious fault: "finish renewing ..." was saved as done |
| First secret test, once, as practice | 101 conversations, 0 errors. Three serious faults that 77 did not have: a task ("open task: ...") not saved and not told; "needs his shots" saved as if done; "dont save anything" did not take it back |
| My own wordings, near the end | 58 conversations with two messages or one: 57 as I want, 1 had a clumsy question for a book. Repaired, then 12 more: 10 right, 2 asked "which season?" for a book |

These four serious faults are repaired in the instructions, and right with other sentences of mine. I ran each secret test only once, as you said, and **before** my last repairs. So these sets do not show how the final program does.

Still weak, by my own reading:
- A title alone ("started Glass River yesterday"): it may ask for a season, as if it is a show. It says "Not saved", so nothing is lost.
- "Remind me at 9", said at 20:00, went to 9 the next morning. I did not change it.
- "Friday at 9": once it asked morning or evening.
- "Stomach is better now": in 1 of 6 runs a second note, not a change of the first.

## Place and money
- On the test service: bd5bb74b5b54, only that service restarted. Log and database are the same (56 events), all old totals and lists too. Going back and forward was tried; the command is in `STATUS.md`.
- The Builder needs no new setup.
- OpenAI: 0.59 of 0.80 USD. Time: 1 hour and 45 minutes of 4 hours.
