# Report 71: the CIO in its own channel
**It works.** One sentence gives a finished page with checked numbers in 2 to 9 minutes. Real Builder, his Claude subscription, invented data (14 months, 128 purchases, 143 nights, 83 workouts). I gave the orders through the same desk that hears next-build, on a private copy, not by writing in Slack.

| Order | From sentence to link | Numbers checked | Result |
|---|---|---|---|
| spending by month | 3.4 min | 185, all the same | good |
| ... make the graph bigger | 0.8 min | 185 | good |
| ... add last year | 0.4 min | - | **wrong answer, repaired (1)** |
| ... add last year, again | 1.5 min | 167, all the same | good |
| over budget | 2.8 min | 83 | good, but "Over by 0.00 DOP" (5) |
| ... no "Over by 0.00" | 1.1 min | 64 | good |
| sleep and training | 2.4 min | 90 | good; says "no clear difference" where it can be chance |
| ... make the graph bigger | 1.5 min | 90 | good (done twice, 2) |
| ... add last year | 1.9 min | 118 | good, after repair 1 (done twice, 2) |
| blood pressure with mood | 0.4 min | - | says honestly that neither is recorded; builds nothing |
| something for my Mondays | 3.3 min of work (8.9 with the wait for the count) | 13 | good: calendar, budgets, open things, last week |
| the books | 4.6 min | 8, and 15 it cannot check | good; it says so in the draft |

A third count of mine, from the raw records: 14 of 14 months of spending, last year's total, the nights and the last week on the Monday page agree. The planning chat looked at the first pages in a browser: good on a computer and on a phone.

**What went wrong**
1. "Add last year" was answered with dates of the *invented sample* ("your purchases begin on 9 January 2028"). False: his records hold last year. Now the guide says that the sample tells nothing about what he has, the sample holds two years, and a sentence with a number from the Builder is never shown to him. Tests 71-C14; the real order then worked.
2. My mistake: for some minutes two of my check programs ran, and two changes went out double. So the ten orders of the day were used up before the last two. I did not go around the limit; the CEO reset the count himself. It also showed that the limit works.
3. The setup script failed with the short path that I wrote in STATUS.md (the CEO found it). Repaired; test 71-F1 runs the whole script in a closed copy of a machine.
4. The rehearsal script did not copy `build/`. A unit test found it; repaired.
5. "Over by 0.00 DOP" at a budget that is not passed (found by the planning chat). Now a rule in the guide; test 71-C15; the new page has none.

**Rules.** Each has a test: private value, network, other folder, endless program, memory, disk, wrong numbers (back by name only), restart in the middle, two orders at once, limit of the subscription, paid use refused, 30 minutes, ten a day, 12 hours without an answer. 496 of 496 (Records) and 37 of 37 (build) pass. Failures are kept in `results/71/failed-first-*.txt`.

**Not known yet**
- The share of his Claude limit for each order: Claude Code gave no percentage in these runs, so I cannot measure it. In the pilot it was about 3% of a five-hour limit for each build; the limit was not reached in 14 builds.
- The four newest pages (Mondays, books, spending v3, over budget v2) in a browser: I read their text and code only.
- A draft posted by the real Slack: tested only with the fake one.

**Cost:** about 0.04 of 0.50 USD OpenAI credit. 14 real builds, 15 allowed.
Pages: `results/71/pages/`. Conversation: `results/71/conversation.txt`.
