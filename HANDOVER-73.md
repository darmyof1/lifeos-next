# HANDOVER 73: his pages on the phone
From the planning chat, 2026-12-31. NOT STARTED: it begins when the CEO says "start 73". Invented data only.

## The plan
The CEO wants his pages on his phone. The door is Tailscale: a private network of his own devices. No port is opened to the internet. The page server stays on 127.0.0.1; Tailscale on the VM hands its requests on. **You install nothing, change no network and use no sudo.** The CEO installs Tailscale by his own hand, with the planning chat, after this handover. You prepare our side.

## A. The address (Records)
1. One setting, `LIFEOS_BUILD_ADDRESS` (example: `http://pages:8471`), in a file of the service outside the repo, mode 600, such as `~/.config/lifeos-next/build.env`. Not set: everything as today (`http://localhost:8471`).
2. The server accepts the host of this setting, exactly, beside `localhost` and `127.0.0.1`. Every other host stays refused. A wrong setting (no http or https, a path, a space, a user name) is ignored with one line in the log. The long secret word stays in every address.
3. With the setting, every link that the CIO posts uses it. The port that Tailscale gives on can differ from our own port.
4. The real address never goes into the repo, a report or a log.
5. Give him one command to set it and one to take it back. Both restart only the test service.

## B. Easy on a phone
1. "Which pages do I have?" also gives the link of the start page: "All your pages: ...". He can keep it on his phone.
2. The start page uses the house style (`build/style/style.css`), newest page first, with the time each was made.
3. A kept page says when it was made: "Made from your records at 14:05 on 31 December". Code writes this line at the top, not the CIO.

## C. Small repairs of 72
1. `style.css` was changed by the planning chat: a number inside a sentence was as large as the main number (`.top>.num`, `.tile>.num`). Put it on the test service. Kept pages with the mark get it at their next making.
2. Shorter pages (house rules): on a phone the spending page is 6,000 to 7,000 points long. At most six cards, then `details`. Months or days without records: one line for all of them ("January to October 2025: nothing recorded"), never one line each.
3. "Spending by month" on his own test data has one month only: then no graph of months with a single bar, but the days or the biggest purchases.

## D. The check
1. Unit tests for A and B, also: another host, a host with another port, the setting with capital letters, no setting, the old addresses still work.
2. At most 3 real builds: spending by month, a change, and "use the house style" on a page with the old look (this was never tried with a real build). Pages in `results/73/pages/`.
3. Tonight the year changes: after midnight look whether the pages that are kept were made again and say "January 2027" and "2026" rightly. If you finish before midnight, test it with a set clock.

`REPORT-73.md`, one page; the two commands in `STATUS.md`. Then **"73 READY"**.

## Limits
2 hours, 3 builds, 0.10 USD of OpenAI credit. If a setup with sudo is needed, say "73 SETUP" and why.
