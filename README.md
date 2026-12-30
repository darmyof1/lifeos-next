# lifeos-next

A test of a simpler LifeOS. Public repo. The running system is in the repo `lifeos` and does not change because of anything here.

## Goal
The CEO tells the system something once, in plain words in Slack. It is recorded correctly, every part of his life that needs it can use it, and he can ask about it later. It proposes useful links between areas (short sleep: a lighter day). It never acts on a proposal without his yes. He owns the data in plain text.

## The question this repo answers
On the same bus and the same requests, which is best: five agents, one agent on OpenClaw, or one agent in a small program of our own? See HANDOVER-58.md.

## Rules
1. Code writes records, never the model. The agent says "recorded" only after code has read the line back.
2. History is only added to. A correction is a new line.
3. Nothing is deleted from the calendar without the CEO's approval.
4. No real data in this repo, in a test or in a report: synthetic items only. No key, token, Slack ID or phone alert ID.
5. Test calendar only.
6. The agent has no shell, no web access and no file writing.
7. A rule for the model must replace another rule or be impossible to do in code.
8. A real failure becomes a permanent test.

## What is here
- bus/: the event bus with the changes of handover 57 (not live)
- app/filter.mjs: the filter in front of the AI and in front of everything that is saved
- bus/src/dailylog.js: the plain-text log, the main record. bus/rebuild-from-log.mjs makes the database from it; `node app/agent.mjs --home <folder> --check` compares the two
- calendar/: the Google calendar scripts
- ops/: backup, restore, kill switch and alert scripts, for reference
- app/: the one program (agent.mjs), its instruction file (INSTRUCTIONS.md), the topic definitions (topics/) and its tests
- practice/: the runner, the check scripts and requests. They have been practised on, so they never count as a score.
- Tests: `node --test bus/tests/*.test.js app/tests/*.js` (first `npm ci` in bus/)
