# HANDOVER 71: the CIO in its own channel
From the planning chat, 2026-12-31. STARTED with work70 in `main`. Invented data only.

## The goal
He writes one sentence in `next-build`: "build me a dashboard of my spending by month". The CIO builds it alone and answers with a link to a finished page that shows the data of Records. He says yes, no, or what to change.

## The parts
| Part | Runs as | Does |
|---|---|---|
| Records service (exists) | his normal user | hears the channel, writes the order, shows progress, runs the finished program, serves the pages |
| Builder service (new) | user `builder` | takes one order at a time, builds with `claude -p` in the closed box of the pilot, hands back a program |
| Exchange folder (new) | `/srv/lifeos-build` | `orders/` written by Records only, `results/` written by the Builder only |

Both halves of the code live in `build/` in this repo, so that one session can write and test them. The box, the roles and the house rules come from the repo `lifeos-builder` (handover 60). The chosen version is one agent alone.

## Rules
1. The Builder never sees the records. It gets: his sentence (after the filter), the data guide, and an invented sample of the same form.
2. The finished program is strange code. Records runs it only in a closed box without network, with a read-only copy of the data, a time limit of 60 seconds and a limit of memory and disk.
3. The Builder has no right to anything of the normal user, and the normal user runs nothing in the Builder's home.
4. His Claude subscription only. Never an API key, never paid extra usage. At the limit: "My Claude limit is used up until 15:00. I start then."
5. One order at a time, 30 minutes for each, at most 10 orders a day.
6. Everything that he writes in a thread of this channel goes through the filter before the Builder gets it: answers and changes too. No number, name or line of the records goes to the Builder, also not in an error message of his program that ran on the real copy: only the kind of the error and the name of the fact.

## Part 0. Leftovers of handover 70 (first, at most 45 minutes, 0.10 USD)
1. "rotated the tires at 61,200 miles, cost 1,500": it asks which vehicle, but does not say that the miles are not saved yet. The program says it: "Not saved yet: 61,200 miles. Which vehicle?"
2. "schedule a meeting with boss at 10:30 am", right after "for today at 10 am": once in 5 it asked for the date and saved nothing. A time without a day is today when it is still to come, else tomorrow, and the Saved line shows the day.
3. "my back hurts since monday": the doctor and the pity come twice, 3 of 3. Once is enough.
4. Say in `STATUS.md` whether the automatic backup of 02:40 on 2026-12-31 ran (yes or no, nothing else from it).

## A. The data guide and the copy (Records)
1. A program writes the guide out of the topic definitions: files, columns, types, units, currencies, what a correction, a return and a taken-back record do, and names for the facts (as in `roles/data-guide.md` of the pilot). It changes when a topic changes.
2. `export`: a read-only copy of the current state in that form (what counts now, no history unless asked), plus `today.txt`. Test entries and taken-back records are not in it.
3. `sample`: an invented data set of the same form, with other names and numbers, corrections, returns, missing days, two currencies, an unfinished month.

## B. The Builder service
1. Takes the oldest order, makes a fresh box, runs the CIO, tests `make.py` on the sample and on a second sample that the CIO never saw. Not right: one more try with the error, then an honest "I could not do it", with the reason.
2. Questions: at most three, once, as one message in the thread. "Decide yourself" is a good answer; after 12 hours without an answer it decides itself and says what it assumed.
3. Survives a restart: an order is never lost and never done twice.

## C. The draft and his answer (Records)
1. At once: "I'm on it." Then only when something is worth saying: a question, the draft, a problem. The voice of the CIO: technical, careful, short (`app/roles/cio.md`, at most 150 words; take the pilot's role for the way of working).
2. Records runs the program on the real copy and checks: it ends well, the page opens without network, and every number in `facts.json` that Records can work out itself is the same (totals, counts, averages). Different: no draft for him; back to the Builder with the difference by name only, without his numbers. After a second time he is told.
3. The draft: one or two sentences (what it shows, what was assumed, "checked against your records: 14 numbers, all the same") and the link.
4. In the thread: "yes" keeps it: from now on the page is made again after each save and at least every hour, without AI. "no" puts it away. Anything else is a change: the same session goes on with its files; every version is kept; "go back to the first one" works.
5. "Which pages do I have?" lists them. "Remove the spending page" puts one away.
6. He may write anything in this channel. A fact ("paid 300 for lunch") is still saved by Records.

## D. The page server
1. A small server of our own, part of Records, that listens ONLY on 127.0.0.1. It serves only the finished pages, only reading, no list of folders, no path outside, no script from elsewhere (a strict Content-Security-Policy). Not `python3 -m http.server`.
2. A start page with all kept pages, their time and "made from your records at 14:05".
3. The door to it is NOT part of this handover. For now he uses an SSH tunnel from his Mac. Open no port, change no firewall and nothing in the cloud network.

## E. The setup he runs once
`build/setup-build.sh`, run by him with sudo: the group, the exchange folder with the right owners, the Builder's copy of the code at one fixed commit, its user service (with linger, so that it runs without a login). It can be run again, prints what it did, and has a way back (`--remove`). You do not use sudo yourself. Write his steps in `STATUS.md`: the channel, the setup, the tunnel command.

## The check
1. Unit tests for every rule above, also: an order with a private value, a program that tries the network or another folder, a program that never ends, a result with wrong numbers, a restart in the middle of a build, two orders at once.
2. Six real orders on the invented data of the test service: spending by month, over budget, sleep and training, "something for my Mondays", the books, and one that the data cannot answer ("compare my blood pressure with my mood"): there it says so and builds nothing false. For two of them two changes each ("make the graph bigger", "add last year").
3. The time from his sentence to the link; the share of his Claude limit for one order.

`REPORT-71.md`, one page, the pages as files in `results/71/`. Then **"71 READY"**.

## Limits
6 hours of work, at most 15 builds in the check, 0.50 USD of OpenAI credit.
