# Handover 58 to Claude Code: five agents or one?

SCRATCH ONLY. Nothing live is read for content, changed, restarted or installed. The CEO's approval to start is his message "start 58". Going live is a separate decision.

Read first: README.md here, and the planning-chat review at the end of ops/handover-2026-12-27-claude-code-report-57.md in ~/lifeos-ro (pull it; the tag before-58 must exist).

## Limits
- Work in ~/lifeos-next on the branch work58. Push only that branch. Never push to main and never to the repo lifeos.
- Own folders, ports, database and test state. One test script at a time per gateway. The live gateway keeps running and is not touched.
- Money: under 0.05 USD per request, 5 USD per day, 6 USD in total for this handover.
- Time: at most 8 hours of work until the freeze (step 4). If the three versions are not ready by then, stop, push and report what is missing. Do not cut a corner to make it.
- Synthetic data only. Never print or commit a key, token, Slack ID, alert ID, log text or a real line.
- Phone alert (generic text) when you need the CEO and when a step marked ALERT ends.
- Stop and ask when: something would touch the live system, a limit is reached, or a point cannot work as written. A plain bug is not a stop.

## Step 1. Fix the bus once (all versions use it), each with a test that fails first
1. All-day entries: the code always adds a day to the end. "2027-05-20 to 2027-05-21 00:00" must be one day; "2027-05-20" alone one day; start and end given as plain days, 20 to 22, are three days. State the rule in the tool description, and return the days in the answer.
2. Topics kept in a .csv file: the bus reads the header line of the file, checks the column names, and appends one correctly quoted row. The event ID goes in its own column when the header has one, otherwise only in the store. The read-back check works for these files too.
3. Current budget: a bus_read view that returns the newest budget per item from old lines and bus events together. The search for old lines says so when a newer record exists.
4. The sleep reaction: one place for the wording. Defaults in code and the installed config file must not differ; a test compares them.
5. The 15-second check: if it throws or has not finished for 5 minutes, one phone alert. Today its errors are swallowed.
6. Files are closed after reading in every Python script you touch (no ResourceWarning). Scripts for the CEO's Mac use nothing that exists only on Linux.

## Step 2. The three versions
Same bus code, same model (openai/gpt-6-luna), same synthetic state at the start, same tools for records, and a new session for every request unless the request says otherwise.
- A. Five agents on OpenClaw: the files of handover 57 step 2, changed only where step 1 makes it necessary. Do not improve them further.
- B. One agent on OpenClaw. One instruction file of at most 1,000 words, written new, not merged from the five. The channel (inbox, calendar, health, money, life) comes with the message and only sets the default area. No agent messages.
- C. One agent in our own program, without OpenClaw. Node, because the bus is Node. It takes a message with its channel and session, calls the model API, runs the tool calls (several per message must work), and returns one answer. The instruction text is the same file as B, except lines that are about OpenClaw. Conversation history: the last messages of that channel or thread, kept in SQLite. Retry a failed model call; after the last try say that nothing was recorded. At most 700 lines without the bus and the tests; if it needs more, say why. No Slack in this handover.
In B and C a file can be read only inside the state folder, and nothing can be written except through the bus. The key for the model is read from where the scratch gateway reads it and is never printed.
Reactions work in all three. In B and C the same agent writes the proposal; no second agent is woken. Set the quiet hours off in scratch, so that a run can start at any time; quiet hours get a unit test with a fixed clock.

## Step 3. One runner, one scorer
One runner sends the same request to A, B or C and scores the files, the store and the answer. It is the same code for all three; what differs is only how a message is sent. In A each request names the agent, in B and C the matching channel: coo = inbox, cos = calendar, cho = health, cfo = money, clo = life.
Scoring rules: times and amounts are compared by value, not by spelling ("3:00-4:00 PM" holds 15:00). A right answer that also names the old value is right. Files and store decide whether something was recorded; the answer decides only what the CEO is told.
Measure per request: seconds, USD, model calls, tokens.
Practise on the requests in practice/ and on your own. Give the three versions the same amount of practice, and write down how many rounds each one got.

## Step 4. Freeze (ALERT)
Commit and push. Write the hash of every file that a version uses. Send the CEO: "58 is frozen" with the commit ID, words and rules of the instructions per version, lines of code of C, and the money and time used. Then STOP. The planning chat holds 40 new requests that nobody has practised on. The CEO brings them as one file.

## Step 5. The scored round, once
Check the hashes. Run the 40 requests three times per version, 120 per version, in turn (A, B, C, then again), so that a slow hour hits all three. No change to any version, runner or check after the first request. If the runner itself breaks, say so, and show the results before and after.
Then the hard cases 5 times per version: crash in the middle, same message twice, two processes, a changed older line, a restart, a rebuild from the readable log. Keep the files, the store and the log of every failure before a reset; never write over a result.
There is no second round and no fix to reach a mark.

## Step 6. Report (ALERT)
REPORT-58.md, at most 150 lines: a table of A, B and C with right of 120, the first run of 40, hard cases, lost or doubled or wrongly confirmed records, wrong area, seconds (middle and slowest), USD per request, words of instructions, lines of code we must maintain; every request that failed, with its cause: bus, instructions, model, platform or test; what the test cannot show (Slack, threads, long conversations); what each version would still need before it could go live, including moving the real data.
The decision rule, set before the test:
- One agent (the better of B and C) wins if it is at most 3 of 120 behind A and is clearly simpler, faster or cheaper.
- Five agents stay if one agent is 6 or more of 120 behind, or records things in the wrong area more often.
- In between, the CEO decides. Between B and C, also the CEO: a difference under 4 of 120 counts as equal, and then the one with less to maintain is the better one.
- A lost or doubled record, or "recorded" when it was not, caused by a version's own code, rules that version out until it is fixed.
Do not recommend an install. Push the branch with report, results and evidence. Write the last commit ID in the message to the CEO, and stop.
