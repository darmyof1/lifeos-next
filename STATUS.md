# Status of work68 (handover 68: old tests are not his life)
- Done: parts A, B and C. Everything is equal: yes. See REPORT-68.md.
- Now: the rehearsal runs again in the five channels, with a new copy and the repairs. Old questions are not answered again.
- The test service and its daily backup are off until the rehearsal ends.
- Next: when he says "delete the rehearsal": stop, delete, check. At the latest on 6 January 2027 he is reminded.
- Stage 5 is not started.

## What the CEO does now
1. Read the list on the VM. Only you see it: `less ~/lifeos-rehearsal/look-at-this.txt` (arrow keys to move, q to close).
2. Part 1 has 29 lines that I am not sure about. No purchase is among them. Look at each: is it a test, or real?
3. Tell Claude Code only the numbers, for example: "3, 5 to 9 are tests, the rest is real". No names.
4. Part 2 has the lines that I take for tests. If one is real, say its number: "35 is real". Else say nothing about it.
5. Then ask your questions again in the new channels. Until you answer, the lines of part 1 count as real.

## What happens with the answer
- `ops/rehearsal.sh tests "<his answer>"`, then pause, import, compare, start.
- The answer is kept in `~/.lifeos-decisions/old-tests.json` on the VM: checksums and the word test or real, no text. `delete` leaves it there, and the import of the switch day uses it again.
