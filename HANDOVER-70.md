# HANDOVER 70: our own mistakes, not the model's
From the planning chat, 2026-12-30. Invented data only. At most 0.75 USD of OpenAI credit, 3 hours of work. Each repair: first a test that fails. Where code can decide, code decides; the instructions get shorter, not longer.

## 1. A changed mind
Seen with every model: "i will start Dune next", then "actually make it Dune Messiah": both stay in the list.
- His very next message that replaces what was just saved ("actually make it ...", "no, X", "I meant X", "change that to X") changes that one record, also its name, for every kind of record: one new line, the old one no longer counts. He reads "Changed: Dune to Dune Messiah".
- The same for a move: "haircut friday at 4", then "make it saturday same time" is done at once, without "Reply yes". It is his rule from 2026-12-30 (his very next message, one thing saved, one value possible).
- Not a replacement: "also Dune Messiah", "and then Dune Messiah". Both stay.

## 2. Currency (CHANGED by the CEO on 2026-12-31)
- No currency, "$" alone, "RD$", pesos: DOP. He uses pesos most of the time.
- USD, US$, dollars, dolares, EUR, euros and so on: as he says. Code reads it from his own words and corrects the model.
- In doubt it asks, once, and saves nothing before: "850 pesos or US dollars?". Doubt means: no currency word, and the amount in pesos makes no sense for the thing ("$850" for a new phone), or the last price of the same thing was in another currency. The model says that it doubts; code asks. An everyday amount is never asked ("tea 500", "$300 for parking").
- The Saved line always shows the currency. "Those were dollars" as his very next message changes it at once.
- Test: his "$850" for the iPhone asks. Ten everyday amounts with "$" and ten without do not ask.

## 3. Whose number is it?
"Bruno weighs 22 kg" once became a line in his own body list. A measurement with the name of a pet, a person or a thing never goes into his body list, his averages or his week. Code knows the names of the pets from the pet list. A name it does not know: ask once who that is.

## 4. A choice is a fact
"mmm, i will pick the book crime and punishment" got a kind answer and was not saved in 3 of 10 runs. A stated choice or plan for a list (a book, a show, a trip, a purchase) is saved as "to read", "to watch", "planned". When the answer talks about a new thing that is in no list and nothing was saved, code adds one line: "Not saved. Say 'save it' and I will."

## 5. The budget
"set my eating out budget to 6000 a month", then "spent 6500 at the steakhouse": nobody said that the budget is passed. When a purchase is saved and budgets exist, the model names the budget it belongs to, out of the list of existing budgets, or none; the category is kept with the purchase and he can correct it. Code adds up and says once that it is passed, with both numbers.

## 6. Two small ones
- "Car wash is done, and Car wash is the next date for the car" was false. "What waits next" may only name something else than what he just did, and only things that are still ahead.
- "remind me to call the bank": it cannot remind. It says so in one sentence and saves it as an open item without a date in the calendar's list of open things, so that "what is open?" and "how was my week?" show it. Real reminders come later.

## The check
1. All unit tests.
2. The 22 new conversations, 3 runs: no serious miss. His 15 messages, 5 runs. The 40 requests once. The 15 purchases once.
3. For each of the six repairs ten more wordings of your own, 2 runs. Also ten that look alike and must NOT trigger it.
4. Mark blind as in handover 69, and compare with L there: serious 6 of 131, annoying 7 of 131.
5. Green: install on the test service, restart only that.

`REPORT-70.md`, one page. Then **"70 READY"** and one line.
