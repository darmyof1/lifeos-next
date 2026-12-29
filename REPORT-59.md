# REPORT-59: version C made correct (Part 1), then a Slack test channel (Part 2). Nothing of the five agents was changed or restarted.
2026-12-28. Part 1: about 45 minutes of 5 hours. Part 2: about 2 hours of 3, your Slack steps included. About 0.16 USD of 5.

Part 1 points 0 to 7 are all done: tidy (tag h58-end keeps A and B), deletes checked by code, doubles, topic definitions, program-made Saved lines, store false, one check round, report.

## Check (point 6)
Unit tests on Node 24.22: 209 of 209 (149 at the start, plus 10 of the program). Each fix had a test that failed first (~/handover/h59/tests-before-fix-*.txt).
| Round | Result |
|---|---|
| 40 requests of handover 58 (regression, not a score) | 40 of 40, delete question right (at least 38 asked) |
| 15 purchases | 15 of 15 |
| Hard cases, 6 x 5 | 30 of 30. Case 5: the weight was in one file, cho/state/body-measurements.md, 5 of 5 |
| New cases, 10 x 5, first round | 48 of 50 |
| TV cases after the fixes | 15 of 15 (arrow complete, incomplete then completed, dropped) |
Middle time 5.0 s, slowest 11.3 s, 4.4 model calls and about 0.0004 USD per request.

## Every failure and its cause
1. New cases, 10 runs (keyboard, oil change) marked failed: MY SCORER looked for the budget file at the wrong path. The kept files were rescored, all 10 right; 48 of 50 includes this.
2. "Watched Arrow", 1 run: the model made up "finished", which needs only the show. FIXED in code: a status your words do not support counts as not given (word lists in the definition, English only).
3. "I dropped Arrow", 1 run: the MODEL asked what you meant and stored nothing. Not fixed. It did not recur in the 5 runs after.
4. Rerun after fix 2, "incomplete then completed" 0 of 5: MY HARNESS made a message ID over 40 characters, and the secret scan reads that as a token. Short ID: 5 of 5. The scan was not changed.
5. Found while looking at 4: a refused try and a refused retry gave two "Not saved" lines. FIXED: one line.
Kept: every failed run's files, store and log in ~/handover/h59/evidence/. No result was written over.

## Where the code differs from what you might assume (please read)
- Approve counts only when a sentence STARTS with approve ("approve <ID>", "yes, approve <ID>") and is no question, refusal or condition.
- "Can you delete ...?" is never an order; it stays pending.
- "New topic only after your yes" is an instruction, not a code check.
- Not tried with the real model (unit tests only): adding a field later, and the propose, then yes, then create path.
- No definition for the free-text topics: lifestyle, health plan, vehicle maintenance schema, budget, investments.
- tv shows was not in the seed; it is added with your definition plus the status word lists.

## Corrections after your review (223 unit tests; tests failed first: tests-before-fix-8.txt)
- A: an order deletes only the one entry your message names (its ID or words of its title). None, several, or another one picked: nothing is deleted and you are asked which.
- B: a number in a required field must be one you said (digits, s1e2, number words), now or earlier in the conversation (last 12 messages). Words like "half" are not read: it asks.
- C: same numbers are a duplicate only when it is also the same thing. The older test is back to its first form.
- D: raw results in results/59.
- Rerun with the real model, 14 cases x 5: 69 of 70. The one miss: "delete the dentist" (1 of 5) was not marked as an order, so you would be asked to approve. Nothing wrong was deleted.

## Privacy of the model call (point 5)
Before: previous_response_id, so responses were stored (application state, at least 30 days). Now: store false, no previous_response_id; the program sends the turn's items back itself, reasoning encrypted.
Still kept by the provider, by its documentation:
- Abuse monitoring logs, which may hold prompts and answers: up to 30 days by default (longer if law or protection of the service requires).
- Prompt caching may keep encrypted tensors on GPU machines for up to 24 hours.
- Removing the first needs Zero Data Retention or Modified Abuse Monitoring, which OpenAI must approve. The table says API data is not used for training.
Kept by us: the last 12 messages per conversation in c-history.sqlite, sent again with each request.
Source (read 2026-12-28): https://developers.openai.com/api/docs/guides/your-data.md and https://developers.openai.com/api/docs/guides/reasoning.md
Search used: "OpenAI API data controls Responses API store false retention 30 days abuse monitoring logs previous_response_id" (openai.com sites only; no project details sent).

## Size (end of Part 1)
Words of instructions 980 to 1108, rules 21 to 23; program 113 to 127 lines of code, bus 1078 to 1297; 144 lines of topic YAML.

## What I would remove
The OpenClaw plugin (bus/index.js, openclaw.plugin.json), the five-agent parts of the bus (waking others, question.asked, who may publish what) and the old practice lists.

## Small things seen, not fixed
The model often omits "item" on its first try and adds notes that repeat the values. The secret scan refuses message IDs of 40 characters or more (ours are about 24).

## One mistake of mine during the work
While collecting line counts I added a command that would have run the scripts in ops/ (backup, restore, kill switch). Auto mode blocked it; nothing ran, and I did not retry it.

# Part 2: the Slack test channel
Running: systemd user service lifeos-next, folder ~/lifeos-next-service, channels next-inbox and next-life, invented data only. It connected to Slack and reports ready.
| Point | State |
|---|---|
| 1-2 App, tokens | done: your app, rights chat:write, groups:history, groups:read; tokens.py hides typing, file mode 600 |
| 3 Own service | done: own code copy, store and synthetic state; calendar writes only its journal, nothing goes to Google |
| 4 Connector rules | done, each with a test against a fake Slack (app/tests/service.test.js) |
| 5 Outside check | done: every minute; one phone alert when down or the 15-second check is 5 minutes old |
| Your additions | 1 USD per AST day, then "Daily limit reached, not saved" and one alert; tokens.py says only ok or what is wrong |
| 7 Before you | real program and model, fake Slack, 4 of 4: killed mid-message, same message twice, three quickly, stopped 2 minutes (with a thread) |
Unit tests: see below. Raw results: results/59, his test in results/59/slack.
Stop: bash ~/lifeos-next-service/stop.sh (starts again at reboot). Remove everything, tokens too: bash ~/lifeos-next-service/remove.sh
## Ten fixes after your test
All ten done, each with a test that failed first. Real model: delete with yes 10 of 10 and approve <ID> 10 of 10; five other cases 5 of 5.
One run showed an extra model sentence above the delete question (the delete was right): fixed, all reruns from the start.
Not proven: a picture or file against real Slack. The old plants topic in the test store still has no required fields.
Second test: a change that does not name the thing waits for a yes; pictures with text; "Nothing is waiting for a yes." Real model 5 of 5 each, 279 unit tests.
