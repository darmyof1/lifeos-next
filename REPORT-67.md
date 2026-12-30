# REPORT-67: the rehearsal with a copy of the real data (parts A to C)
2026-12-30. Counts and yes or no only. Branch work67. The five live agents were only read; their process is the same as before.

| Part | Result |
|---|---|
| Unit tests | 444 of 444 (434 before) |
| Copy | 28 files and the store, first try; checksums before, after and of the copy the same: yes |
| Lines there and arrived | 445 and 445; missing 0; doubled 0 |
| Records | 352, of these 34 purchases, 1 budget; the same number for every list: yes |
| Totals, worked out twice by separate code | equal for every status: yes |
| Old store | 20 events, all tests of the old system, so none taken over |
| Stopped by the filter | 56 lines |
| Kept as text | 133 lines, of these 37 headings |
| Left out on purpose | 93 test lines, 368 lines of send logs |
| 40 requests and his 15 messages, invented data, real model | 40 of 40; 45 of 45 |
| Cost | 0.04 USD of 1 |

## What the real copy showed (two rounds of five), each repaired with an invented test that failed first
1. **Six lists were written over with empty ones** when the new lists were added, because the old index writes their names with a hyphen. A list that is there is never written over now, and both names find it.
2. **The calendar answer was empty for the AI.** Google's number of an entry looks like a key: 55 of the 56 stopped lines are that. The number is not sent any more, the entry is. The filter is unchanged.
3. **A long list was thrown away as a whole** when all its entries together looked like a card number. Now only the entry that breaks the rule is left out, and he is told how many. For the whole calendar: 77 of 79 entries go out, 2 are left out.
4. A budget written by hand without a date is a budget now.
5. In a table with tabs, a found line says the names of its columns.

## What differs from the handover
- The comparison said "equal" before faults 2 and 3 were repaired. It compares records, not answers. I found them with a separate look at what reaches the AI (counts only).
- There is no TEST calendar connection in the new service; its code has no way to any calendar but its own file.
- After `stop` the test service passes over what was written during the rehearsal. Else it would fetch his real questions from Slack. For this, two time marks in its inbox change after the checksums are compared.
- His questions and the answers stay in his Slack channels after `delete`. Only he can delete them there.
- The check before a push does not count words that stand in the public main branch already.

## My own mistake
My tests called the real service manager once and stopped the rehearsal for a few minutes, before the CEO was told that it is ready. The test service, its folder and the live agents were not touched. The tests now use only the fake one.

## Now
The rehearsal runs in the five channels; the test service and its backup are off. Not tested on the real copy: his questions (they are his part), `stop` and `delete` (tested with invented data). A reminder comes to his phone after seven days.
