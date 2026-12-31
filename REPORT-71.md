# Report 71: the CIO in its own channel (interim: two orders are still to come)
**It works.** One sentence gives a finished page with checked numbers in 2 to 4 minutes. Real Builder, his Claude subscription, invented data (14 months, 128 purchases, 143 nights, 83 workouts). I gave the orders through the same desk that hears next-build, on a private copy, not by writing in Slack.

| Order | From sentence to link | Numbers checked | Result |
|---|---|---|---|
| spending by month | 3.4 min | 185, all the same | good |
| ... make the graph bigger | 0.8 min | 185 | good |
| ... add last year | 0.4 min | - | **wrong answer, repaired (1)** |
| over budget | 2.8 min | 83 | good |
| sleep and training | 2.4 min | 90 | good; says "no clear difference" where it can be chance |
| ... make the graph bigger | 1.5 min | 90 | good (done twice, 2) |
| ... add last year | 1.9 min | 118 | good, after repair 1 (done twice, 2) |
| blood pressure with mood | 0.4 min | - | says honestly that neither is recorded; builds nothing |
| something for my Mondays | waits | | 2027-01-01, just after midnight (2) |
| the books | waits | | the same |

A third count of mine, from the raw records: 14 of 14 months of spending and the nights agree with the pages.

**What went wrong**
1. "Add last year" was answered with dates of the *invented sample* ("your purchases begin on 9 January 2028"). False: his records hold last year. Now the guide says that the sample tells nothing about what he has, the sample holds two years, and a sentence with a number from the Builder is never shown to him. Tests 71-C14; the real order then worked.
2. My mistake: for some minutes two of my check programs ran, and two changes went out double. So the ten orders of the day were used up before the last two. I did not go around the limit. It also showed that the limit works.
3. The setup script failed with the short path that I wrote in STATUS.md (the CEO found it). Repaired; test 71-F1 runs the whole script in a closed copy of a machine.
4. The rehearsal script did not copy `build/`. A unit test found it; repaired.

**Rules.** Each has a test: private value, network, other folder, endless program, memory, disk, wrong numbers (back by name only), restart in the middle, two orders at once, limit of the subscription, paid use refused, 30 minutes, ten a day, 12 hours without an answer. 496 of 496 (Records) and 36 of 36 (build) pass. Failures are kept in `results/71/failed-first-*.txt`.

**Not known yet**
- The share of his Claude limit for each order: the Builder keeps it in its own home, where I may not look. After the new setup it stands in each result.
- How the pages look on a screen: this machine has no browser. I read their text and code only. He should look.
- A draft posted by the real Slack: tested only with the fake one.

**Cost:** about 0.04 of 0.50 USD OpenAI credit. 10 real orders, 15 allowed.
Pages: `results/71/pages/`. Conversation: `results/71/conversation.txt`.
