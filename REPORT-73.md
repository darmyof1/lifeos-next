# Report 73: his pages on the phone, our side
**Ready for Tailscale.** 3 real builds of 3, invented data. Nothing installed, no port opened, no sudo, no setup needed.

**A. The address.** One setting in `~/.config/lifeos-next/build.env` (mode 600). Every link of the CIO uses it. The server takes exactly this host and port beside `localhost` and `127.0.0.1`; all others get 403. A wrong setting, or a file that others can read, is ignored with one line in the log, without the address. Both commands (in `STATUS.md`) were tried for real on the test service with an invented name: before 403, set 200, taken back 403.
For Tailscale: it must pass on the host name as the phone sends it, and the setting must have the port that the phone uses (none for 80 or 443).

**B. On a phone.** "Which pages do I have?" ends with "All your pages: ...". The start page has the house style, the newest page first, each with its time. A kept page says "Made from your records at 14:05 on 31 December"; code writes it.

**C. Repairs of 72.** The new `style.css` is on the test service; kept pages get a changed style at the next round. New rules: six cards, one line for everything empty, no graph with one bar.

| Real build | Time | Numbers checked | Result |
|---|---|---|---|
| my spending by month | 2.6 min | 16, all the same | one month only: shows the days, no single bar |
| put the budgets first | 0.5 min | 16 | only the order is different |
| use the house style (Monday page, old look) | 2.3 min | 10 | same parts; worked the first time |

The same spending program with a year of data: 355 words open on the page, 513 in 72; 21 bars, 33 in 72. The rest is in `details`.

**D. The new year.** Finished before midnight, so tested with a set clock (1 January 2027, 00:10): five programs run, all numbers checked are right, "January 2027: nothing recorded yet" and "December 2026" are right.

**What went wrong**
1. On 1 January the spending page loses its total of 2026: "2026 so far" goes and nothing comes in its place. The numbers are right, one is missing. Now a rule: a total never goes away. **No build was left to try it.** His pages that exist keep this fault until they are changed.
2. An order as the very first message of an empty new home never went out (database folder missing). Found by a new test, repaired.

**Tests:** 497 of 497 (Records), 58 of 58 (build). The new tests failed first, except the one that reads the setting file (that file is new) (`results/73/failed-first.txt`).

**Not known yet**
- The look, and the length in points: no browser here. Please look at `results/73/pages/`, wide and narrow.
- A real phone through Tailscale.
- The sleep and book pages of 72 keep 8 and 7 cards until he changes them.

**Cost:** below 0.01 of 0.10 USD OpenAI credit. Conversation: `results/73/conversation.txt`.
