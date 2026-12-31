# Status of work72 (handover 72: one style, and a change reaches the right page)
- Done: parts A and B with their tests. All unit tests pass (496 of Records, 49 of the build part). 40 own wordings with the real model, 160 tries: 159 right (results/72/wordings.txt); the other one starts nothing wrong.
- Not done yet: the real builds (part C.2). They need the setup below, because the Builder reads its rules and style in a new way. After this one, a new rule or style needs no setup.
- The new Records half goes on the test service right after the setup; until then `next-build` works as before.
- Today's orders: by my count 7 of 10 are used. My check needs 5, so 3 can run today and 2 after midnight.
- Blocks: the step below.

## Your step: the setup once more (on the VM)

    cd ~/lifeos-next && sudo bash build/setup-build.sh --commit e893b5958677

The last line must say: SETUP DONE. If a line says STOP, copy it to Claude Code. Then say: setup done.
Please order nothing in next-build until "72 READY".
