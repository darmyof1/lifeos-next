# HANDOVER 61: the filter and the log
From the planning chat, 2026-12-29. Stage 1 of `MANIFEST.md`, first part. Invented data only.

## The goal
1. Nothing secret reaches the AI or is saved by us.
2. The plain-text log can be trusted as the main record: "Saved" is true only when the log has it too.

## Limits
- Branch `work61`. At most 1 USD of OpenAI credit in all; the service's own limit of 1 USD per day stays. Stop after 5 hours of work and report what you have.
- The running test service (`~/lifeos-next-service`) stays as it is until part D. The five live agents and their data are not touched.
- Order: A, B, C, D. If time runs out, finish A and B well rather than all of it half.

## A. The filter
One file, `app/filter.mjs`, no AI, no network, with one function: `check(text)` returns `{ ok: true }` or `{ ok: false, kind }`. `kind` is one of: card, account, id document, password, pin, key. It never returns, logs or throws any part of the text.

It must stop, in English and Spanish:
- card numbers (13 to 19 digits that pass the card check, with spaces, dots or dashes in between)
- bank account numbers and IBANs: a long number that he calls an account ("account", "cuenta", "IBAN"), or a valid IBAN alone
- identity documents: a Dominican cedula with a right check digit, with or without dashes; a passport or licence number when he calls it that
- a password, passcode or PIN with its value ("my password is ...", "la clave es ...", "PIN: 4821")
- API keys, tokens and private keys

It must let through ordinary life: prices, weights, dates, times, phone numbers, order and invoice numbers, event IDs, vehicle mileage, "I changed my password today", "pin the photo", "la clave del exito". When in doubt about a card, cedula, password or key: stop it. When in doubt about any other number: let it through.

Where it works:
1. When his message arrives, BEFORE the text is written anywhere (the inbox, the history, the log). Of a stopped message only its place, time and kind are kept.
2. He gets one answer: "This looks like a card number. I did not send it to the AI or save it. Please delete your message in Slack." with the right kind. After a restart or a second delivery he does not get it twice.
3. The whole message is stopped, not a part of it.
4. Everything that goes to the model passes it too, as a last gate in `callModel`: his text, the history, tool results, and the first message of a thread. If something is found there, the call is not made, nothing is sent, and he gets a short generic answer. A record that already holds such a value must not block every later question: leave that record out and say that one record was left out.
5. The check in `bus/src/validate.js` stays as the second lock and uses the same rules.
6. Alerts, service logs and error texts never hold any part of a message. Test this for a stopped message and for a crash in the middle of a turn.

A stopped message also ends an open question (a yes afterwards must not approve an old delete).

## B. The log is the main record
What is wrong today (checked by the planning chat in the code of work59):
1. `L()` in `bus/src/store.js` swallows every error of the log. A record can be "Saved" and be missing in the log.
2. The log is written after the database. A crash between the two leaves the log without the event.
3. A line cut in half by a crash also destroys the NEXT entry, because that one is added to the same line. `readLog` skips such lines without a word, although its comment says that they are counted.
4. `rebuild-from-log.mjs` does not say how many lines it could not read.

What must be true afterwards. How you do it is your decision; choose the simplest way and write down why:
1. "Saved" is said only when the entry is in the log, on disk (fsync), and in the database and the topic file.
2. After a stop at ANY moment, the next start brings the log, the database and the files to the same state, with nothing lost or doubled. An entry that was never confirmed may be finished or marked as failed, but he is told the truth.
3. If the log cannot be written (no space, no rights, folder gone): nothing is saved, he reads "Not saved", and there is one alert.
4. A damaged line never harms another line. It is counted, reported and alerted once, and it is never deleted or repaired silently.
5. A check compares the log with the database at every start and once a day: same events, same order, same states, same written lines. A difference gives one alert and a clear line in the service log with counts only. It repairs nothing by itself, except finishing an unfinished save as in point 2.
6. A store rebuilt from the log alone equals the old one, table by table (say which columns do not count and why). The rebuild ends with an error when a line could not be read.
7. Old logs and stores of the test service still work.

Tests with a real process that is killed (SIGKILL) between every two steps of a save, for a purchase, a record, a correction, a calendar entry and a delete, each step at least 5 times. Also: a full disk (a tiny file system or a fault put in on purpose), a folder without write rights, a half line at the end, a damaged line in the middle, two processes at once.

## C. The restart case, 50 times
Hard case 5 (the weight, a restart, and the question afterwards) once said "recorded" without a line in the expected file, and the evidence was not kept. Run it 50 times with the real model, on the new code, with a different weight each time. For each run keep the files, the store, the log and the answers.
Right means: the weight is in the right file exactly once, in the log exactly once, and the answer after the restart is right. The goal is 50 of 50. If one fails: keep everything, find the cause, repair it with a test, and run all 50 again. At most three rounds.

## D. The check round, then the test service
1. All unit tests, the 40 requests of handover 58 once, the 15 purchases, the new cases of handover 59, the hard cases 6 x 5. Nothing may be worse than in REPORT-59.
2. If A, B, C and point 1 are green: bring the code to the test service and restart only that. Keep its store and log. The new check must find log and store the same, or say what differs. Differences from the time before this handover are possible: report the counts, change nothing.
3. If anything is not green, leave the test service as it is.

## The report
`REPORT-61.md`, at most two pages: what is done, numbers, every failure with its cause, what differs from this handover, what is not proven. Results in `results/61/`. Then tell the CEO only: **"61 READY"** and one line.

The planning chat then runs its own list of messages against `app/filter.mjs` and its own crash tests against the log. You do not get that list in advance.
