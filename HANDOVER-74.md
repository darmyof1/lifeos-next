# HANDOVER 74: wishes collected for after 73
From the planning chat, 2026-12-31. NOT STARTED, and not finished being written. Claude Code: do not read this as an order.

## 1. Go back to an earlier page (the CEO, 2026-12-31)
"It could be useful if he conserves the previous dashboard, if I want to go back."
Today every version is kept and "go back to the first one" works, but he cannot see that. Wanted:
- After each change the CIO says it in one short line: "The version from before is kept. Say 'go back' to have it again."
- "Which versions do I have of the spending page?" gives a list: number, time, what he had asked for, and a link to look at each one without changing anything.
- "Go back", "go back to version 2", "the one from this morning" work in the thread and in the channel, like every other change (rule of handover 72).
- Going back deletes nothing: the newer version stays in the list too.
- A page that was put away can come back: "bring back the books page".
- An old version is shown with the records of now and says so.
- A change of the house style changes old versions that carry the mark of the style. The list says so, or the old style is kept with the version. Decide and write why.

## 2. A name for each version that he can remember (the CEO, 2026-12-31)
"It should generate a key for me to remember the setup, an id that is rememberable."
- Code gives every version that he sees one simple English word from a fixed list (mango, river, piano ...): easy to spell, never a word that his records or pages use often, never used twice. The CIO does not choose it.
- It stands small at the top of the page and in the message: "Spending by month, version mango".
- "Go back to mango", "show me mango", "use mango" work in the channel and in every thread, without the name of the page.
- It is a name, not a secret. It opens nothing by itself: the long secret word in the address stays.

## 3. A menu on every page (the CEO, 2026-12-31)
"In the dashboards there should be a part for me to select which dashboard I want, like a dropdown."
- At the top of every page a closed menu "My pages" (`details`, no JavaScript, house style): all kept pages, the open one marked. Under it "Versions of this page": word, date, what he had asked for.
- Our code puts it there when it serves the page, so it is always up to date, also on old pages and versions. The program of the CIO knows nothing of it.
- It only opens pages. To look at an old version changes nothing; on it stands: "You look at an old version. To use it again, write in Slack: go back to mango."
- Easy to touch on a phone. The links keep the address he came by (localhost or the phone address).

## 4. He tells his wishes to the CIO, not to the planning chat (the CEO, 2026-12-31)
"I wonder if this is something I need to ask him directly, since you are not always going to be the changing agent."
Three kinds of wishes, all said in `next-build`:
- **About one page** ("make the graph bigger"): works today.
- **About all pages, his taste** ("I always want the biggest purchases first", "never use orange"): the CIO keeps it as a standing wish and repeats it in one line. It travels with every later order, beside the house rules. "What are my page rules?" lists them, "forget the one about orange" removes one. Pages that are there change only when he says so. A standing wish never goes above safety, right numbers or reading well on a phone: then the CIO says so.
- **About the system itself** ("put a menu on every page", "give versions a name"): the CIO cannot change the system that he runs in, and must not. He says so in one line and writes it on the wish list in the CEO's own words: "I can't change that myself. It is on your wish list, number 4." "Show my wish list" works, and "take number 4 off". Claude Code reads the list (only when he says so) and builds from it after his yes.
- Not sure which kind: the CIO asks one short question.
- The wishes go through the filter like every message.

## 5. Tests never use up his orders (found by the CEO on 2026-12-31)
At 22:36 he wrote "use the house style on my spending by month page". The answer came at 22:45: "That is all for today: ten orders." Seven builds of check 72 and three of check 73 had used his ten, and his order waited nine minutes behind a test.
- Orders of a check have a count of their own and never touch his ten a day. They keep the limit of their handover.
- His order always goes before a waiting test order.
- When an order has to wait, he is told at once, with the time it starts, not nine minutes later: "Ten orders are used for today. I start this one at 00:01."

## 6. Left over from 73
- On 1 January the spending page made before the new rule loses its total of 2026. Build one page with the new rule and look at it with a set clock on 31 December and on 1 January.

## 7. His limit of orders a day: 30, and he can change it in Slack (the CEO, 2026-12-31)
Ten was a guess of the planning chat, made before the first real build. Now:
- 30 orders a day for him. Tests have their own count (part 5).
- In `next-build` he can write "set my daily limit to 40" and "what is my daily limit?" (answer: the limit, used today, left). It counts at once, also for an order that waits, and stays after a restart.
- Code reads the number, not the model, from his own message only. Allowed: 1 to 50. Above that the CIO says: "50 is the most I can set from Slack." The 50 stands in the code of the Builder, so that no message and no mistake can take it away.
- The limit travels with the order; the Builder takes the smaller of it and 50.
- The rules for paid extra usage and the 30 minutes for one order can NOT be changed from Slack.
- Measure how much of his Claude limit a new page and a change use, as far as it can be seen, and write it in the report.

## 8. "Which pages do I have?" must not forget a page (found by the CEO on 2026-12-31, 23:08)
He had one page, not kept yet, with a change that waited for the next day. The answer was "You have no pages yet." The list takes only kept pages and pages in the state `draft`; a page in the states `building`, `check` or `questions` is missing, although its last draft can still be opened.
- The list shows every page that can be opened, and says what is going on: "Spending by month, a draft. Your change starts at 00:01."
- An order without any page yet is in the list too: "Being made now: ..." or "Waits until 00:01: ...".
- The same look at every other place that asks "which pages are there" (away, change, the menu of part 3, the start page: drafts in a list of their own).

## 9. A new secret word for the page addresses
One command on the VM that makes a new secret word (`secret` in the desk's database) and restarts only the test service. Old links stop working at once; "which pages do I have?" gives the new ones. Nothing prints the word. It is run before real data comes, and whenever he wants.
