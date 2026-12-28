# Handover 59 to Claude Code: make version C correct, then try it in Slack

Two parts. Part 1 is scratch only and starts when the CEO writes "start 59". Part 2 is a separate Slack TEST channel with invented data and starts only when he writes "start 59 part 2", after the planning chat has read the result of Part 1.
Read first: README.md, DECISIONS.md, REPORT-58.md.

## Limits
- Work in ~/lifeos-next on the branch work59, made from main. Push only that branch, and only after a clean scan for keys, tokens, Slack IDs, the phone alert ID, log text and real data (the repo is PUBLIC).
- Nothing live is read for content, changed, restarted or installed: not ~/loop1, not the five agents, not their Slack apps, not the calendar. Allowed: reading the model key and the CEO's Slack ID from where they are, without printing them, and calling the phone alert script.
- Money: under 0.05 USD per request, 5 USD per day, 5 USD in total. A billing or limit error: stop, alert, wait.
- Time: Part 1 at most 5 hours, Part 2 at most 3. At the limit: stop, push, report what is missing.
- Packages: only yaml, @slack/socket-mode and @slack/web-api, exact versions, with the lock file. Anything else: ask.
- Every fix has a test that fails first. Keep the files, the store and the log of EVERY failed run before a reset, and never write over a result.
- Stop and ask when something would touch the live system, a limit is reached, or a point cannot work as written. A plain bug is not a stop.

# Part 1. Make it correct (scratch)

## 0. Tidy up
The tag h58-end holds everything of handover 58. Move versions/c to app/, the instruction file to app/INSTRUCTIONS.md (without the OpenClaw lines), and remove versions A and B and every script in practice/ that only they or handover 57 used. The runner and the hard cases keep working for this one program. Tests stay green.

## 1. Deletes
Add delete_of, ceo_words, approved, order and reason to the tool definition. The model must not be able to approve by itself; code checks against the CEO's message of this turn:
- approved: his message holds the word approve and that event ID.
- order: ceo_words stands word for word in his message, and his message holds a delete word.
- Otherwise the result is a pending request, and he is asked.
Test also: a message that only quotes or mentions an approval, a wrong ID, and an approve for an entry with no pending request.

## 2. The same fact twice in one message
- The same item and owner as a purchase AND as a record without a topic: only the purchase is stored. A record in a topic with its own fields stays allowed ("changed the oil on the Honda, paid 3200" is a purchase and a maintenance record).
- Two records with the same owner, topic and numbers: the second is a duplicate, unless the agent says it is a second real one (new true). "Walked 30 minutes in the morning and 30 in the evening" must give two.
The result tells the agent what was stored and what was not.

## 3. Topics with fields that code checks
A topic is described by one small YAML file a person can read:

    name: tv shows
    owner: clo
    fields:
      - {name: show, type: text, required: true}
      - {name: season, type: integer, required: true}
      - {name: episode, type: integer, required: true}
      - {name: status, type: choice, choices: [planned, watching, finished, dropped], default: watching}
      - {name: rating, type: number, min: 1, max: 10}
      - {name: notes, type: text}
    required_when:
      planned: [show]
      finished: [show]
      dropped: [show]

- Code checks required fields, types and choices BEFORE anything is stored. Something missing: nothing is stored, and the result names the missing fields, so the agent asks for exactly those. The answer completes the first message; he does not have to repeat it.
- "Arrow, s1e2" in the life channel is complete. "Watched Arrow" stores nothing and asks for season and episode. "I dropped Arrow" is complete.
- Field names match without looking at capitals, spaces, hyphens and underscores.
- The store keeps the values by field, with their types, so a dashboard can read them later. The Markdown or CSV line is made from them.
- Write definitions for the topics in the synthetic seed. Body measurements get real number fields (weight in kg, waist in cm, body fat in percent, and so on) that code puts in the existing "measurement details" column; at least one is required. A measurement never goes to the notes when it has a field.
- A new topic: the agent proposes the fields and says which are required, he can change them, and after his yes code writes the definition. If he gives the fields in his first message, it is made at once and the agent says which fields it took as required.
- A definition can get a new optional field later. Old lines stay as they are.
- A symptom is stored under what it is (left knee pain), not under "sleep". Correct the instruction that causes it.

## 4. The answer cannot claim more than what happened
The program, not the model, adds one short line per stored event at the end of the answer: "Saved: tv shows: Arrow, season 1, episode 2, watching" and where it went when that is not the topic he would expect. For something refused: "Not saved: ..." with the reason. The lines come from the read-back result. The model is told not to repeat them. No event ID unless he needs it (an approval).

## 5. Privacy of the model call
Check in the API documentation whether the calls keep the conversation at the provider (previous_response_id needs stored responses). If so, send the turn's items yourself and switch storing off. Report what is still kept and for how long, with the source.

## 6. Check
- All unit tests, on this machine's Node.
- The 40 requests of handover 58 once (practised now, so this is a regression check, not a score): at least 38, with the delete question right.
- The 15 purchases once: 15.
- Hard cases 5 times each: all right. Case 5 must look for the weight in every file and report where it landed.
- New cases, 5 times each: the delete question, approve with the ID, a false approval, "Ordered a mechanical keyboard on Amazon, 89 usd, already paid", oil change with a price, a corrected weight in one conversation, Arrow complete, Arrow incomplete and then completed, dropped, a new topic with fields.
One round. A real fault may be fixed, with a test, and then only the affected cases run again. No tuning of the instructions to reach a number: report what failed and why.

## 7. Report (phone alert), then STOP
REPORT-59.md, at most 80 lines: each point done or not, the results as x of y, every failure with its cause, words of instructions and lines of code before and after, cost and time, and what you would remove. Push. Do not start Part 2.

# Part 2. A Slack test channel (only after "start 59 part 2")

1. One new Slack app, "LifeOS Next", in socket mode. Give the CEO the app manifest to paste and the steps, one at a time. Only the rights it needs: read and write messages in the channels it is invited to. He makes two private channels, next-inbox and next-life, and invites the app.
2. Tokens: he types them himself into a file on the VM that only this user can read, with a command that does not show them. They never go into the chat, the repo or a log.
3. A separate service with its own folder, store and synthetic state, started by systemd for this user. It uses nothing of the five agents.
4. Rules of the connector, each with a test against a fake Slack:
   - Only the CEO's own messages in those two channels count. Bots, other people, edits and deletions are ignored.
   - A message is written to an inbox table before Slack gets its confirmation. Slack sending it again changes nothing.
   - One message at a time, in order. A message that was being worked on when the service stopped is done after the restart, once.
   - After a start or a reconnect, messages missed in the meantime are fetched and done.
   - The answer goes where he wrote: in the thread or in the channel. A thread is its own conversation; an open question can be answered in either.
   - He sees within 3 seconds that the message arrived. One answer per message.
   - A failed model call gives a plain "not saved" answer, never silence.
5. A check outside the program sends one phone alert when the service is down or the 15-second check has not run for 5 minutes.
6. The calendar only writes its journal in the test folder. No push to Google.
7. Tests before the CEO: stop the service in the middle of a message, stop it for 2 minutes and send messages, the same message twice, three messages quickly one after the other. Then alert him. The planning chat has a list of 20 messages for him to type.
8. Leave the service running for his test. Give him one command to stop it and one to remove it completely. Add the result to REPORT-59.md, push, stop.
