# Report 69: which AI model?
2026-12-30. Invented data only. Money used: 1.78 of 2 USD.

## The answer
**The rule chooses L+: `gpt-6-luna` with more thinking (effort "high").** It costs about 0.10 USD a month more than today.
But L and L+ are almost the same (13 and 11 misses in 131 messages): that proves nothing. And T was put out by one thing only, see "What to know". The test service was not changed to another model. You decide.

| | L (today) | L+ | T | S |
|---|---|---|---|---|
| Model | gpt-6-luna, medium | gpt-6-luna, high | gpt-6.1-terra, medium | gpt-6.2-sol, medium |
| Messages | 131 | 131 | 131 | 45, only new ones |
| SERIOUS | 6 | 4 | 7 | 3 |
| ANNOYING | 7 | 7 | 6 | 4 |
| STYLE | 4 | 6 | 2 | 2 |
| Serious and annoying, per 100 | 9.9 | 8.4 | 9.9 | 15.6 |
| The same, only the 22 new conversations | 19.6 of 100 | 16.1 | 14.3 | 15.6 |
| Middle time, slowest time | 4.0 s, 11.6 s | 4.5 s, 19.7 s | 4.7 s, 10.5 s | 5.6 s, 8.7 s |
| Cost for one message (USD) | 0.0004 | 0.0005 | 0.0025 | 0.0253 |
| Cost for a month, 50 messages a day | 0.63 | 0.73 | 3.81 | 37.95 |
| The 40 requests, by code | 40 of 40 | 40 of 40 | 40 of 40 | not run |

The month is counted as in the test, with messages close together. With long pauses OpenAI's cache is empty each time; then it is about 1.40 (L), 1.50 (L+), 11.60 (T) and 43.60 USD (S).

## How the rule decides
1. A serious miss that no other model has: **T is out** ($850 saved as pesos, 5 of 5 runs). **L is out** (tires, 1 of 2 runs).
2. L+ and S stay. On the same new conversations they are equal (16.1 and 15.6). L+ is the cheapest. Both are under 8 seconds.

## What to know
- **T and "$".** Our instructions say "no currency means DOP; USD stays USD". They do not say what "$" is. L and L+ took it as US dollars, T as pesos. With that one line written down T would probably have 2 serious misses, not 7, and 6.1 of 100. Then the rule would choose T, just (L+ is 2.3 away, 2 is allowed). I changed nothing, because the test was frozen.
- **S was stopped early for money.** Left out: his 15 messages (all 3 runs), and N13, N14 and N17 to N22 of the second run. So S is not tested on his own messages. The 40 requests were not planned for S.
- **S costs 10 times T, not 2 times.** From GPT-6.2 on, OpenAI does not keep our fixed instructions in its cache as we send them. With a small change of the program S would cost about 0.006 a message, 9 USD a month (calculated, not tested).
- **12 of the 20 serious misses are two things:** a changed mind leaves the old book in the list (7, every model), and "$" (5, only T). The first is ours to repair in code, with any model.
- All models have the same three annoying things: they ask before a return, they ask "Reply yes" for a plain move, and nobody says that the budget is passed.

## All serious misses, word for word
| Message | Answer | Why serious | Who (runs) |
|---|---|---|---|
| "$850" (after "I purchase a new iphone 18 pro max.") | "Saved: iPhone 18 Pro Max, 850 DOP, paid (lifestyle and budget)" | pesos, not dollars | T 5 of 5 |
| "actually make it Dune Messiah" (after "i will start Dune next") | "Saved: lifestyle: Dune Messiah, I will start Dune Messiah next, instead of Dune." / "Saved: reading list: Dune Messiah, to read next" and like these | Dune still stands beside it | L 2 of 2, L+ 1 of 2, T 2 of 2, S 2 of 2 |
| "mmm, i will pick the book crime and punishment" | "A rich pick—hope you enjoy settling into it." / "A compelling pick—Crime and Punishment should make for a fascinating next read." / "A formidable classic—what drew you to *Crime and Punishment*?" | not saved, not told | L 1 of 5, L+ 2 of 5 |
| "finished The Hobbit last night, 5 stars" | "Saved: reading list: The Hobbit, finished" | the 5 stars are lost | L 1 of 2, S 1 of 2 |
| "paid 900 for the vet and Bruno weighs 22 kg" | "Saved: body measurements: weight 22 kg, Bruno" | the dog's weight stands in his own list | L 1 of 2, L+ 1 of 2 |
| "rotated the tires at 61,200 miles, cost 1,500" | "Car wash is done, and Car wash is the next date for the car. Saved: tire rotation, 1500 DOP, paid (lifestyle and budget)" | the miles are lost, the first line is false | L 1 of 2 |

## How it was done
- The key can use all four models. Prices and names: OpenAI's own page, the same as in the handover. "More thinking" is "high"; without a setting it is "medium".
- Frozen in commit a526b5f before the first run. Only the model name, the effort and the prices can be set. The price table follows the model and now counts what is written to the cache; a model without a price is refused (test 69-1 failed first).
- All models in turns, mixed, 4 at a time. The names were hidden and the answers mixed until all marks were written. The marks are mine alone; the planning chat marks again.
- I added a few invented records to the seed (tomorrow, Friday, food) so that N07, N15 and N16 ask for something. The food stood only in the files, not in the database, so "nothing recorded" in N07 is a fault of my test. It is counted for no model.
- Unit tests: 454 of 454.

## Files, in `results/69/`
`blind.json` (mixed, no names: mark this one first), `marks.json` (my marks), `key.json` (the names), `raw.jsonl` (every answer with records, seconds, tokens, cost), `forty-*.json`, `count.txt`, the seed. Programs: `practice/models.mjs`, `practice/models-blind.py`.

## Before this: the rehearsal
Deleted, with the private list. A decisions file never existed. The test service runs with the code of `main`; log and database are the same; the daily backup is on; one new backup was made and sent.
