# Report 70: repairs after the test of the models
2026-12-31. Invented data only. Money used: 0.65 of 0.75 USD. The model is the same: `gpt-6-luna`, today's effort.

## The result
**No serious mistake in 159 messages.** Handover 69 had 6 in 131, with the same model.

| | 69 (L) | 70 |
|---|---|---|
| Messages (22 new conversations, his 15 messages) | 131 | 159 |
| SERIOUS | 6 | **0** |
| ANNOYING | 7 | 4 |
| STYLE | 4 | 8 |
| Serious and annoying, per 100 | 9.9 | 2.5 |
| Middle time | 4.0 s | 4.0 s |
| My own wordings: 130, two times each | - | 259 of 260 as wanted |
| The 40 requests, the 15 purchases | 40 of 40, 15 of 15 | 40 of 40, 15 of 15 |
| Unit tests | 454 | 490 of 490 |

## What is repaired
1. **A changed mind.** "actually make it Dune Messiah" gives "Changed: Dune to Dune Messiah". The old one is gone. Also for shows, purchases, budgets, pains and dates. "also" and "and then" keep both.
2. **Money.** No word, "$" alone, RD$ and pesos are pesos. Dollars only when you say so. In doubt it asks: "850 pesos or US dollars?" and saves nothing before. "Those were dollars" changes it at once.
3. **Whose number.** The weight of a dog goes to the dog, never to your own list. An unknown name is asked once: "Who is Bruno: a pet or a person?"
4. **A choice is saved.** "I will pick the book ..." goes to the reading list. Not sure: "Not saved. Say 'save it' and I will."
5. **The budget of a purchase.** The steakhouse counts for eating out. It says when the budget is passed, with both numbers.
6. **What waits next** is only something else, and still to come. "Remind me to call the bank": it says that it cannot remind you, and keeps it on an open list that you see in "what is open?" and in the week.

The marks also showed new things, repaired too: a number you say that stands in no record ("5 stars", "61,200 miles") is asked back from the model once; the 18 of "iPhone 18" is no price; "remind me the author" is a question.

## What is still not perfect
- "Return it" still asks "Refund keyboard, 85 USD? Reply yes" (3 of the 4 annoying ones). I left it: it is money back.
- For the miles of a car it asks "Which vehicle was it?". The miles are kept when you answer (4 of 4). If you do not answer, only the price is saved.
- Once in 20 tries it saved a remark ("I like them", about poems) as a note.
- Your "$850" for the iPhone now gets the question. Your 15 messages hold no answer to it, so the phone is not saved in that test.

## How it was checked
- Each repair has a test that failed first: `results/70/failed-first*.txt`.
- The first full run had 5 serious misses by my marks. Four were one thing: the answer about the author of a book was hidden. All were repaired, then the full check was run again: that is the table.
- After the table I made three more small repairs. For these I ran again: his 15 messages (6 times), the choice wordings, the 40, the 15 and all unit tests. The 22 new conversations were not run again.
- The marks are mine alone. Names were hidden and the answers mixed with those of 69. But I had read the 69 answers before, so I could know some of them. Please mark again: `results/70/blind.json`, key in `key.json`.
- Changed in the test, not in the program: the food records were taken out of the seed (they were the test fault of N07 in 69), and the test clock is now also the clock of the database.
- Two older tests were changed for your new money rule: "40" with no word is now pesos, and "$850" there is now "850 dollars".
- The instructions are a little shorter: 11,388 bytes, before 11,392.
