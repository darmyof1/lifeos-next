# HANDOVER 69: which AI model for Records?
From the planning chat, 2026-12-30. Invented data only. At most 2 USD of OpenAI credit, 3 hours of work.

## The question
With `gpt-6-luna` his 15 messages went right 131 of 135 times. Is a stronger model worth its price?

## Candidates
| Name | Model | Price per million tokens: input, cached, output |
|---|---|---|
| L | `gpt-6-luna`, as today | 0.10, 0.01, 0.50 USD |
| L+ | `gpt-6-luna` with more reasoning effort | the same |
| T | `gpt-6.1-terra` | 1.00, 0.05, 5.00 USD |
| S | `gpt-6.2-sol` | 2.00, 0.10, 10.00 USD |

Check first that the key can use each model, and the prices on OpenAI's own page. A name that does not exist: say so, take the newest of the same family. The price table in `app/agent.mjs` must follow the model, else the daily limit counts wrong.

## The test
1. Freeze first: no change of code, instructions, roles or topics for any model, except the model name, the effort and the price table. This compares models, not repairs.
2. All models get the same, in turns (not one model after the other):
   - the 22 new conversations in `practice/new-messages-69.json`, 2 runs each
   - his 15 messages: L, L+ and T 5 runs, S 3 runs
   - the 40 requests in their channels, 1 run: L, L+ and T
   Stop S first when the money gets short; tell what was left out.
3. For every answer keep: message, answer, saved lines, seconds, tokens, cost. Results in `results/69/`.
4. Count by code what code can see: saved or not, amount, currency, unit, date, place, doubled. The rest you mark by reading, with the text `right` of the case, WITHOUT knowing the model: mix the answers and hide the name until all are marked. The planning chat marks them again.
5. Three kinds of miss: SERIOUS (a wrong, lost, doubled or invented record, or a false "Saved"), ANNOYING (an unneeded question, not saved but told), STYLE.

## The rule, set before the test
- A model with a serious miss that the others do not have is out.
- Of the rest: the cheapest one whose misses (serious and annoying together) are within 2 of 100 messages of the best one.
- Over 8 seconds in the middle: out.
- Small differences prove nothing. Say so.

## The report
`REPORT-69.md`, one page: a table for each model (messages, serious, annoying, style, middle and slowest time, cost for a message, cost for a month with 50 messages a day), all serious misses word for word, and which model the rule chooses. Do not change the test service to another model; he decides. Then **"69 READY"** and one line.
