# REPORT-68: old tests are not his life
2026-12-30. Counts and yes or no only. Branch work68. The live agents were only read; the gateway is the same process as before.

| Part | Result |
|---|---|
| Unit tests | 453 of 453 (444 before) |
| New copy | 28 files and the store, first try; checksums the same: yes |
| Lines | 445: tests 194, not certain 28, stopped by the filter 56, the rest real; missing 0, doubled 0 |
| Old store | 20 events, all tests |
| Purchases | real 16, tests 73 (19 of them were counted as real before), not certain 0 |
| Tests found twice, by separate code | the same lines: yes |
| Totals without tests, worked out twice | the same: yes |
| His list | 29 lines to decide, 211 taken for tests |
| New questions, invented data, real model | 20 of 20 |
| 40 requests | 40 of 40 |
| His 15 messages | 131 of 135; old code on the same evening 127 of 135 |
| Cost | about 0.20 USD of 0.50 |

## Causes and repairs, each with an invented test that failed first
1. **Tests counted as real:** the old lines say "date - test-name" in one cell. The import looked only at the start of the cell. Certain now: a name with test- behind a date or an area, a file of that kind, the number of a test run, a heading over invented data, a line that stands in our public test files. Such a line is kept as a test and is in no number, list, week, idea, topic or file that the AI reads. It is found only when he asks for tests.
2. **Names lost:** the same cell. The import took a technical note as the name. It was the import, not the model. A list also stopped at 15 purchases without a word; now 40, and it says when there are more.
3. **Currency:** the online list has an amount without a currency, and a column with "cost DOP" in its name. The import had counted the first number as DOP. Now all 16 use the whole cost from that column, and the record says so. Not clear: "not recorded", and in no total.
4. **Entries without a date:** every total for a time says how many are not in it. The program adds the sentence when the model leaves it out. All 16 real purchases have no date, so a total for "this month" is empty and says so.
5. **Only a test, or nowhere:** "Nothing recorded about ...", no question back. A name with a small slip is still found.

## Good to know
- The only budget of the old files stands in our public files, word for word. So it is taken for a test. It is in part 2 of his list; he can say that it is real.
- Until he answers, the uncertain lines count as real.
- His 15 messages are not steady with this model, before and after this change: sometimes it asks "paid or planned?" for the phone, or does not save the book. The 45 of 45 in REPORT-67 was a lucky round. Not repaired here; a point for the next handover.
- An import that was stopped in the middle of a log line and started again said "different", though nothing was lost (old fault, seen once in a kill test). Repaired, with a test.
- One older test failed once by chance: the fake model had random digits in an ID. Repaired in the test; nothing private was sent.
- Not tested on the real copy: his questions (his part), his answer in numbers, `stop` and `delete` (tested with invented data).
