# Next
**Now: nothing for Claude Code.** Handover 71 is checked and in `main`. The CEO tries `next-build` in the real Slack and opens his pages through the tunnel. The planning chat writes handover 72 from what he says.

Small things already noted for 72:
- The number of a new page must also be higher than every number in `results/`, not only in `orders/` (`build/records.mjs`): an old result must never answer a new order.
- **The first try in the real Slack (2026-12-31): the order and the draft were right (3 minutes, 22 numbers the same). Then "make the graph bigger", most likely written in the channel and not in the thread, became a NEW order, and the Builder asked "which graph?".** A change without the name of a page ("make the graph bigger", "add last year", "I don't like the colors", "it is too long") belongs to the newest page of this channel that he got a draft of or changed, when that was in the last 24 hours; the answer names it: "I'm on it: Spending by month." Two drafts at once and no name: ask which one, with the titles, and start nothing. "build me ...", "another page" stay new orders. The words "the graph", "it", "the page" never start a new page alone. Test it with 20 own wordings in the channel, 10 changes and 10 new orders, with one page, with two, and with none.
- "no" in the thread of a question about an order counts as an answer. "no" alone should stop it when the question is no yes-or-no question.
- On a phone a long word in the week table of the Monday page breaks in the middle ("appointme-nt"). House rule: no word is cut, a narrow table becomes a list.

- Model of Records: stays `gpt-6-luna`. The Builder: the CEO's Claude subscription only
- Invented data only. Open no port
