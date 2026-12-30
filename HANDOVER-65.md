# HANDOVER 65: what the CEO found in Slack
From the planning chat, 2026-12-30. Invented data only. At most 0.75 USD of OpenAI credit and 2 hours of work. Tests first. Add nothing else.

## 1. It must know how it works itself
Seen, in next-health: he asked about a book ("thinking of reading The Trial, remind me the author"), and then "I meant to send this to the clo ... will that channel have the info? or should I post there?". Answer: "it stays here, but it isn't separately sent to CLO". That is wrong in two ways: there is one memory for all channels, and nothing had been saved at all.
- Put a short, true description of the system into the instructions, in simple words: one memory for all channels; the channel decides only who answers; what has a "Saved" line is known everywhere; chat without a "Saved" line is remembered only in this conversation and for a short time; nobody has to send anything again; what it cannot do (see pictures, change its name or picture, move money, use the internet).
- When he asks whether something was saved or is known elsewhere, code looks it up; the model does not guess. When it was not saved, it says so and offers to save it now, with the right topic.
- Test with 12 questions about itself, 2 runs each, with something saved and with something not saved.

## 2. Taking a record back
Seen: a test sentence was saved as "sleep, bad night", and there is no way to remove it. "I can't delete weight records" is no answer for a system that keeps a true record.
- He can take back any record, also a purchase: "remove the bad night entry", "that was a mistake", "forget the last one". As in the manifest it is a NEW line ("taken back"); the old line stays in the history. After that it does not count in totals, averages, the week, "what waits next", ideas or answers, unless he asks for what was taken back.
- His rule NAMED OR CONFIRMED holds: he names it and exactly one fits: done at once. A guess, or more than one: show it and wait for his yes. "All my weight records": one list and "approve all", as for the calendar.
- "Undo that" right after a Saved line means everything this one message saved, and is done at once.
- Taking back twice does nothing. "Put it back" works.
- It goes through the log, the rebuild, the check, the import (an imported record can be taken back too), the backup and the way back (`goback.mjs`: a new line, nothing removed).
- Kill tests as for the other kinds of save.

## 3. An idea must make sense
Seen: after three hours of sleep, with the question "should I skip the gym today", the answer was "keep the Dentist appointment easy and make today a recovery day".
- Code gives only things that can be made lighter: training, long or free work, errands. A dentist, a doctor, a flight or a meeting with others is never "kept easy"; at most: leave more time before it.
- When he asks something in the same message, that question is answered first and directly ("Yes, skip it today"), and this answer is the idea. No second one.
- Add these cases to the 24 short nights: only a dentist today; a question about the gym in the message, with and without training in the calendar.

## 4. Two small things
- After a delete he reads "Deleted from the calendar: CCO - Meeting with boss - 12302026-0002". He should read: "Deleted: Meeting with boss, 2026-12-30 10:30". No codes in any line of the program; the ID stays in the log.
- A sentence that only lists kinds of things ("a bad night, a workout, your weight, a pain") tells no fact. Nothing is saved; ask what he means.

## 5. A correction right after the Saved line (ONLY with the CEO's typed yes)
Seen: "$850", saved, and one minute later "sorry i meant to say 860" was answered with "Change ...? Reply yes".
With his yes the rule becomes: when his very next message in the same conversation, within 10 minutes, clearly corrects what was just saved ("sorry, I meant 860", "no, 860"), exactly one record was saved, and exactly one value can be meant, then it is changed at once and shown: "Changed: iPhone 18 Pro Max, 850 to 860 USD". In every other case it asks, as today. Without his yes: leave it as it is.

## The check
All unit tests, the 40 requests in their channels, 15 purchases, the cases of 59, hard cases 6 x 2, the short nights with the new cases, and his 15 messages in the order he sent them (put them into a test, with an invented clock). The answers to his messages as they are in `results/65/his-messages.md`.
Green: install on the test service, restart only that. `REPORT-65.md`, one page. Then **"65 READY"** and one line.

## His 15 messages (2026-12-30, 05:49 to 05:58)
health: "a bad night, a workout, your weight, a pain" / money: "a purchase, a budget, "how much did I spend on...?", a correction" / life: "a show or book, something for a pet or the car, "what's next?"" / calendar: "Schedule a dentist appointment for today at 10 am" / "schedule a meeting with boss at 10:30 am" / "delete boss meeting" / health: "i slept only three hours, wondering if i should skip the gym today, also i lost 4 poind recently" / "my knee hurts" / money: "I purchase a new iphone 18 pro max." / "$850" / "sorry i meant to say 860" / life: "mmm, i will pick the book crime and punishment" / inbox: "how was my week so far? hey i like your slack image, do you have the ability to change it for a moment and then roll back or that is a system level you can't change" / health: "I'm thniking on reading the book the trial, remind me the author" / "I meant to send this to the clo, is it ok to acept your answer, that channel will have the info? or should i post tthere?"
