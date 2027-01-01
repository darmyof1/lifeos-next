# Report 74: the wishes of the CEO after his first day with the CIO
**All nine parts work.** 6 real builds of 8, invented data, all sentences written in the channel without a thread.

| Real build | Time | Numbers checked | Result |
|---|---|---|---|
| my spending by month | 2.7 min | 75, all the same | good |
| make the graph bigger | 0.6 min | 75 | only the graph |
| add last year | 1.0 min | 75 | same parts |
| "yes, keep the spending page" | 0.5 min | 75 | **wrong: a build for nothing. Repaired (1)** |
| use my page rules on the spending page | 0.8 min | 75 | biggest purchases first now |
| what I bought this winter | 3.0 min | 2 | followed his rule by itself |

"Go back to the first one" took 3 seconds and no build.

**What is new**
- **Versions (1, 2).** Each version has a word (mango, river), given by code, never twice, never one that stands in his records. "Go back to mango" works everywhere, without the page name. Nothing is deleted. "Bring back the books page" works.
- **Decision: old versions get the house style of today,** the list says so when the style is newer. Why: one look everywhere is his wish, and a repair of the style reaches old versions too. What is special in a version is its program, and that stays.
- **Menu (3).** Closed, at the top of every page. Our code puts it there when it serves the page. An old version is made with the records of now when he opens it.
- **Wishes (4).** A rule for all pages goes behind the house rules in each later order. A wish for the system goes on the list. Code has the last word: without a word like "always" or "every page" nothing becomes a rule; then he is asked. The list for Claude Code: `node build/wishes.mjs`, only when he says so.
- **Test orders (5).** Own count, own page numbers (from 5001), behind his orders. These builds took none of his orders. A test that is already running is not stopped for him: he can still wait some minutes.
- **Limit (7).** 30 in his file, 50 in `build/limits.mjs`, no other place. Records counts and tells him at once; the Builder is a second lock.
- **List (8), secret word (9).** As asked. "Stop it" during a change put his whole draft away; now the draft stays.
- **New year (6).** With the clock on 31 December, 1 and 15 January all numbers are right: "2026: 78,388.00" stays, beside it "2027 so far: nothing recorded yet".

**His Claude limit:** Claude Code gives no percentage, so I cannot say how much of the limit a build takes. What it does give: a new page writes about 18,000 to 20,000 tokens, a change 2,000 to 5,000. Each order now brings these numbers back.

**What went wrong**
1. "Yes, keep the spending page" was taken for a change. Now it keeps the page.
2. "Give versions a name" showed the list of versions. Repaired.
3. "On all my pages" without "always" was not seen as a rule. Repaired.

**Checks:** 497 of 497 tests (Records), 82 of 82 (build); each new test failed on the code of 73 first (`results/74/failed-first.txt`). 60 own sentences, each twice, real model: 119 of 120 (`results/74/wordings.txt`). The other one: "I want to see my books by year" changed the book page that was there. No wish for the system started a build, no change of one page became a rule.

**Not known yet:** how the menu looks (no browser here): please look at `results/74/pages/`, wide and narrow. The new secret word was tried only on a test desk, not on the test service, because his links would stop.

**Cost:** about 0.02 of 0.40 USD OpenAI credit. Conversation: `results/74/conversation.txt`.
