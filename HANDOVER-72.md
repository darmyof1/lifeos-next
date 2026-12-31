# HANDOVER 72: one style for every page, and a change reaches the right page
From the planning chat, 2026-12-31, after the CEO's first order in the real Slack. NOT STARTED: it begins when `NEXT.md` says so. Invented data only.

## What he found
The order worked: 3 minutes, 22 numbers the same. But:
1. "make the graph bigger", most likely written in the channel and not in the thread, became a new order, and the Builder asked "which graph?".
2. Every page has another look, because the CIO invents one each time. The CEO likes the look of the pages in `results/71/pages/` (lying bars, white cards, one large number). After "make the graph bigger" his page did not look like them.

## A. A change reaches the right page (Records)
1. A change without the name of a page ("make the graph bigger", "add last year", "it is too long") belongs to the newest page of this channel that he got a draft of or changed in the last 24 hours. The answer names it: "I'm on it: Spending by month."
2. Two pages in the last 24 hours and no name: it takes the newest only when he wrote within 30 minutes of its last draft or answer. Otherwise it asks which one, with the titles, and starts nothing.
3. "build me ...", "another page", "a page about ..." stay new orders. "the graph", "it", "the page" alone never start a new page.
4. "no" alone in the thread of a question stops the order when the question cannot be answered with yes or no.
5. The number of a new page is higher than every number in `orders/` AND in `results/`: an old result must never answer a new order.

## B. One style (Builder)
The planning chat wrote it and looked at it in a browser, wide and narrow:
- `build/style/style.css`: the one style. It goes unchanged into the `<style>` of every page.
- `build/style/example.html`: an example with invented numbers. `/*STYLE*/` stands where the style goes.
1. The CIO gets both files in its work folder. House rules, new: the style goes in unchanged; at most 15 more lines of CSS, only for something the style does not have, without new colors or letters. The most important number first and large. Graphs are lying bars with the name on the left and the number on the right; standing columns only when he asks for them. No word is cut in the middle: a narrow table becomes a list. "Bigger" means the class `large`, not another kind of graph.
2. Your program checks it: the style stands in the page unchanged. If not: back to the CIO once, like a wrong number. A page that he asked to look otherwise may add its own rules after it.
3. A change changes only what he asked for: same parts, same order, same kind of graph.
4. House rules, data guide, style and example travel with the order from Records (they are in the order folder), so that a new rule or style needs no new setup with sudo. The Builder reads them as data of the order.
5. Pages that he already kept: made again in the new style by one change order each ("use the house style"), only when he says so. Tell him in one line that he can.

## C. The check
1. Unit tests for each point. For A also 20 own wordings in the channel, 10 changes and 10 new orders: with no page, one page and two pages.
2. Real builds, at most 8: spending by month, "make the graph bigger", "add last year", a page about sleep, one about books. The spending pages before and after a change must have the same parts. Put the pages in `results/72/pages/`: the planning chat looks at them in a browser.
3. If the setup must run once more, write the exact command in `STATUS.md` and say "72 SETUP".

`REPORT-72.md`, one page. Then **"72 READY"**.

## Limits
3 hours, 8 builds, 0.20 USD of OpenAI credit. His limit of ten orders a day stays: if it stops the check, say so and wait for him.
