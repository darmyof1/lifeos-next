# Status of work61 (handover 61: the filter and the log)
- Done: A (the filter, `app/filter.mjs`, and every place it works), B (the log is written first, the start takes over or marks a cut-off save, the daily check, the rebuild).
- C, round 1 of at most 3: 45 of 50. Failed: runs 1, 11, 21, 31, 41 (all the same wording, "Weight N this morning", and the first run of each part). In 1 and 31 the weight was not stored at all; in 11, 21 and 41 only the answer after the restart was wrong. Cause NOT yet looked at. Everything is kept in ~/handover/h61/restart/round-1.
- Next: find that cause, repair it with a test, run all 50 again. Then the kill runs 5 times each (practice/kill-saves.mjs), D, REPORT-61.md. practice/drive.sh, runner.py and slacktest.mjs still name h59.
- Paused by the CEO until 11:50. The test service is unchanged. Nothing is pushed yet.
- Blocks: nothing.
