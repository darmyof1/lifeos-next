# Report 72: one style for every page, and a change reaches the right page
**Both work.** 7 real builds of 8 allowed, invented data, all changes written in the channel without a thread.

| Sentence | Time | Numbers checked | Result |
|---|---|---|---|
| build me a dashboard of my spending by month | 2.4 min | 109, all the same | good |
| ... make the graph bigger | 0.6 min | 109 | right page, but almost nothing to see: **repaired (1)** |
| the same order again | 2.5 min | 111 | good |
| ... make the graph bigger | 0.6 min | 111 | only the class of one card is different |
| ... add last year | 1.0 min | 113 | one new part, the other nine as before, same order |
| build me a page about my sleep | 2.6 min | 53 | good |
| a page about my books | 2.3 min | 4 | good |

Times are from the sentence to the link. "Numbers checked": worked out a second time by Records.

**A. The right page.** An unnamed change goes to the newest page of the last 24 hours, and the answer names the page. Two pages: the newest within 30 minutes, else he is asked, and his answer ("the spending one", "2") goes on with the change. "the graph", "it" or "the page" never start a page. "No" alone stops a question that has no yes or no. New numbers are above all in `orders/` and `results/`.
40 own wordings, with no page, one page and two pages, each twice, with the real model: 159 of 160 right (`results/72/wordings.txt`). The other one: "only this year please" with no page at all went to Records as a remark; nothing started.

**B. One style.** The program of the CIO writes only the mark; my code puts `style.css` there, so it is always the same text. Code refuses: a changed style, more than 15 own lines, own colors or letters, cut words. Then it goes back to the CIO once. When he asks for other colors or letters, that page may have them. Of the five pages, none had colors or letters of its own; own lines: one each.
Role, rules, style and example now travel with each order. The repair below needed no new setup.
A page that he kept in the old look stays. He is told in one line: say "use the house style".

**What went wrong**
1. "Make the graph bigger" changed almost nothing: the first page already had the large bars, as in the example. Now a new page starts with normal bars, and a graph that is large already gets higher ones. The second real try shows it.

**Tests:** 496 of 496 (Records), 50 of 50 (build). The 12 new tests for A and B failed on the code of 71 first (`results/72/failed-first.txt`).

**Not known yet**
- How the pages look: no browser here. Please look at `results/72/pages/`, wide and narrow.
- "Use the house style" with a real build: only tested with the stand-in.
- Small: the 2025 part names every empty month in a line of its own ("nothing recorded"). It is long.

**Cost:** about 0.04 of 0.20 USD OpenAI credit. Conversation: `results/72/conversation.txt`.
