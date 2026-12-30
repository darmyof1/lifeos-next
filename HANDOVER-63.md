# HANDOVER 63: the chiefs come back
From the planning chat, 2026-12-30. Stage 2 of `MANIFEST.md`. Invented data only. It needs the CEO's typed yes for stage 2.

## The goal
He writes in the channel of an area and the right chief answers, in his own way. Links between areas are noticed every time, not by luck. Nothing about recording gets worse.

## Limits
- Branch `work63`. At most 1.50 USD of OpenAI credit. Stop after 5 hours of work and report what you have.
- The five live agents and their data are not touched. The real Google calendar is not touched.
- Order: A, B, C, D, E.

## A. Channels
1. Three more channels: `next-health`, `next-money`, `next-calendar`, next to `next-inbox` and `next-life`. A channel that is not there yet is no error: the service starts, says in its log which one is missing, and finds it later without a restart (or say clearly when a restart is needed).
2. The same rules everywhere: no mention needed, only his own user, answers where he wrote, threads.
3. A fact in the "wrong" channel is still recorded in the right place. The chief of the channel answers, not the owner of the record.

## B. The voices
1. The five files in `app/roles/` are written by the planning chat. Do not change them; say so when one does not work.
2. The channel decides which ONE file is loaded. The recording rules stay the same for all and stay outside these files. A voice never changes what is saved, asked or refused.
3. The program's own lines ("Saved:", "Not saved:", the filter, delete questions) stay as they are, without a voice.
4. After a plain fact the answer stays short: the Saved line, and at most ONE sentence of the chief, only when it says something new from his records. Otherwise nothing. No sentence that only repeats what he said.
5. A number in a chief's sentence comes from the records of this turn. Check it by code: a number that is in no tool result and not in his message is not sent (dates, times and small counts need care; say how you did it). A total or an average is worked out by code, not by the model: add what is missing to `bus_read`, simple.
6. Name and picture: post with the name of the chief ("COO", "CHO", ...) and an emoji as picture, in the same Slack app. This needs the right `chat:write.customize`. Without it everything works under the app's name, without an error. Catch-up after a stop, updates of the first sign ("Working on it...") and the search for its own answers must also work with these names.

## C. Ideas started by code
The model decides nothing about WHEN. Code sees the event after a save and starts it; the model only words it, from facts that code gives it.
1. A night under 6 hours: every time, the answer holds one idea for a lighter day, from what is really in the calendar and the training of today and tomorrow. If nothing is booked, it says so and names one thing to keep light.
2. A budget is passed: said once for each budget and period, with the numbers.
3. A new calendar entry overlaps another: the overlap and one way out.
4. Three short nights within seven days: said once in seven days, with the average.
Rules: an idea never changes anything; at most one idea in an answer (the order: 3, 2, 1, 4); no idea twice for the same event, also after a restart; the event is saved and confirmed also when the idea fails. The limit of three a day and the quiet hours are for messages nobody asked for, not for an answer to his own message.
Test: "only slept 4.5 hours, feel terrible" and four other wordings, 24 runs in all: 24 of 24 with an idea that fits the calendar of the test, and saved every time.

## D. Topics and leftovers
1. Definitions for the topics that have none: investments (owner cfo: what, action [bought, sold, value, dividend], units, amount, currency, note; required: what, action, amount) and lifestyle and health plan as free notes. Check the ones for vehicles against the old columns in the repo `lifeos`.
2. "Watched Arrow", then "season 1, episode 3": code completes the open message with what he already said, so the show is not asked again.
3. "Corrected to 950" when it is already 950: say that it is already 950 and add no line.
4. A picture together with a question about his records: answer the question and say that the picture was not read.
5. "I changed my password today" was saved as a lifestyle record. That is right; leave it.

## E. The check round
1. All unit tests; the 40 requests twice, once in `inbox` and once with each request in the channel where he would write it; the 15 purchases; the cases of 59; the hard cases 6 x 5. Compare the saved lines with and without the voices on the same 40 requests: a voice that makes recording worse is made smaller, not the test.
2. For each voice 8 invented messages (a fact, a question, bad news, a good result, a plan, a chat remark, something outside the area, something it must refuse). Put the 40 answers with the message and the chief into `results/63/voices.md`, as they are. The planning chat and the CEO read them.
3. Speed and cost for each message, before and after. More than 8 seconds in the middle, or more than twice the cost, is a fault to explain.
4. If everything is green: install on the test service and restart only that. A miss that saves nothing wrong and is told to him does not block; list it.

## What he must do in Slack
Write the exact steps for him in `STATUS.md`, in simple English, as short as you can: make the three channels, invite the app, add the right `chat:write.customize`, install the app again, and whether the token changes. He types tokens only on the VM.

## The report
`REPORT-63.md`, at most two pages, results in `results/63/`. Then tell the CEO only: **"63 READY"** and one line.
