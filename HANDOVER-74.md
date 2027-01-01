# HANDOVER 74: the wishes of the CEO after his first day with the CIO
From the planning chat, 2026-12-31. STARTED when `NEXT.md` says so. Invented data only.

## The order of work
1. First parts 7, 8 and 5: his limit, the forgotten page, tests that use up his orders. They bother him today.
2. Then 1, 2 and 3 together: versions, their words, the menu.
3. Then 4: his wishes. Then 9 and 6.
If the time runs out, stop after a finished part and say what is missing. Push after each of the three steps.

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
- When an order has to wait, he is told at once, not nine minutes later (the words: part 7).

## 6. Left over from 73
- On 1 January the spending page made before the new rule loses its total of 2026. Build one page with the new rule and look at it with a set clock on 31 December and on 1 January.

## 7. His limit of orders a day: 30, at most 50, and he can change it in Slack (the CEO, 2026-12-31)
Ten was a guess of the planning chat, made before the first real build. His words: "change the limit to 30 now and cap 50 in code, the agent should tell me when he is at this limit, so I remember this is exactly the limit it hit, and should tell me which file in the system have this 30 and 50."
1. **The 30** stands in one small file of his normal user that he can read: `~/.config/lifeos-next/build-limit` (one number, nothing else). Missing or not a number from 1 to 50: 30, and one line in the log. **The 50** stands in the code: `build/limits.mjs`, one line with a comment; the Builder's copy is `/usr/local/lib/lifeos-build/current/limits.mjs`. No other place holds either number.
2. Each order carries his limit; the Builder takes the smaller of it and 50. A change counts at once, also for an order that waits.
3. When an order meets the limit he is told at once: "Your daily limit is reached: 30 of 30 orders today. I start this one at 00:01. To start it now, write: set my daily limit to 40 (at most 50). The 30 is in ~/.config/lifeos-next/build-limit, the 50 in build/limits.mjs." Once in the day with the files, later in the day without them.
4. At the 25th of 30 (five left) one line in the next answer: "5 orders left today."
5. In `next-build`: "set my daily limit to 40", "what is my daily limit?" (the limit, used, left, the two files). Code reads the number, not the model, from his own message only. Above 50: "50 is the most I can set from Slack."
6. Paid extra usage, the 30 minutes for one order and the 50 can NOT be changed from Slack.
7. Tonight he set 30 by hand, in `~builder/.config/systemd/user/lifeos-builder.service.d/limit.conf` (`BUILDER_PER_DAY=30`). The new setup script removes that file and the variable, so that only one place is left.
8. Measure how much of his Claude limit a new page and a change use, as far as it can be seen, and write it in the report.

## 8. "Which pages do I have?" must not forget a page (found by the CEO on 2026-12-31, 23:08)
He had one page, not kept yet, with a change that waited for the next day. The answer was "You have no pages yet." The list takes only kept pages and pages in the state `draft`; a page in the states `building`, `check` or `questions` is missing, although its last draft can still be opened.
- The list shows every page that can be opened, and says what is going on: "Spending by month, a draft. Your change starts at 00:01."
- An order without any page yet is in the list too: "Being made now: ..." or "Waits until 00:01: ...".
- The same look at every other place that asks "which pages are there" (away, change, the menu of part 3, the start page: drafts in a list of their own).

## 9. A new secret word for the page addresses
One command on the VM that makes a new secret word (`secret` in the desk's database) and restarts only the test service. Old links stop working at once; "which pages do I have?" gives the new ones. Nothing prints the word. It is run before real data comes, and whenever he wants.

## The check
1. Unit tests for every part; the tests of the faults (5, 7, 8) fail on the code of today first.
2. 30 own wordings in the channel for: limit, versions ("go back to mango", "which versions do I have?"), a taste for all pages, a wish for the system, a change of one page, a new page. Each twice, with the real model. A wish for the system must never start a build, and a change of one page must never become a standing wish.
3. At most 8 real builds, with their own count: a page, two changes, back to the first, a standing wish and a new page that follows it, the year page of part 6. Pages with the menu in `results/74/pages/`, also one old version: the planning chat looks at them, wide and narrow.
4. The address of his private network, his real limit file and the secret word never go into the repo, a report or a log.

The Builder changes, so a setup with sudo is needed: when it is ready, write the command in `STATUS.md` and say "74 SETUP". `REPORT-74.md`, one page. Then **"74 READY"**.

## Limits
6 hours, 8 builds, 0.40 USD of OpenAI credit.
