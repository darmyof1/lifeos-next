# The rules that read his words (handover 75, part 1)
Made from the code by `node practice/rules75.mjs`. A pattern is one regular expression in the code. One line of this code can be long, so the characters are counted too.

## What could go if B wins
| | Lines | Patterns | Characters |
|---|---|---|---|
| All code of `app/` and `bus/src/` | 4670 | 1031 | 582143 |
| UNDERSTAND | 337 (7.2%) | 220 (21.3%) | 63709 (10.9%) |
| PROTECT (stays) | 582 | 336 | 69250 |

This is the most that could go. Some entries of UNDERSTAND are still used in part by a rule that stays; it is said there.
What B needs in their place: the function `meant` in `bus/src/bus.js`, `bus/src/meaning.js`, and two small functions in `app/back.mjs` (82 lines, 9 patterns, 12713 characters).

## UNDERSTAND: off in arm B and C
| Where | Patterns | Lines | What it reads | Arm B has instead |
|---|---|---|---|---|
| app/mind.mjs:7 | 20 | 16 | changed mind: another name in the place of the last one ("actually X", "no, Y", "not A but B") | field replaces |
| app/mind.mjs:24 | 9 | 10 | changed mind: another day or time for the last calendar entry | field replaces, weekday |
| app/mind.mjs:35 | 26 | 34 | which part of the last record the new words change (title, budget, pet, body part, left or right) | field replaces with the whole new record |
| app/mind.mjs:70 | 3 | 6 | changed mind in other words: the new record takes the place of the last one | field replaces |
| app/mind.mjs:78 | 3 | 1 | his answer to "Who is Luna?" | the model asks and reads the answer |
| app/mind.mjs:82 | 8 | 6 | a wish to be reminded, and the thing | field reminder |
| app/mind.mjs:91 | 7 | 6 | a choice or a plan, and the thing he chose | the model saves it, or says that it did not |
| app/mind.mjs:110 | 2 | 2 | "save it" after a line "Not saved" | the model |
| app/back.mjs:10 | 4 | 4 | "undo that", "put it back", "the last one" | record.takenback with follows |
| app/back.mjs:28 | 1 | 17 | which record "undo that" means | record.takenback with follows; the last saves stand under his message |
| app/back.mjs:53 | 7 | 7 | a corrected number, time, unit or currency as his next message ("sorry, 860"). One pattern is still used for an answer about the currency | corrected with follows, or replaces |
| app/back.mjs:62 | 15 | 49 | the same: which value of the last record he corrects, and how | corrected with follows, or replaces |
| app/back.mjs:113 | 3 | 7 | a question whether something was saved or is known in another channel | the last saves always stand under his message |
| app/back.mjs:128 | 8 | 4 | a sentence that only names kinds of things | the model |
| app/program.mjs:20 | 1 | 1 | "change 900 to 950" | corrected with follows |
| app/program.mjs:116 | 1 | 13 | which purchase "change 900 to 950" means | corrected with follows |
| app/program.mjs:47 | 0 | 3 | his answer to "Who is Luna?" | the model |
| app/ideas.mjs:21 | 4 | 1 | he also asks something; he asks whether to train or to rest | field asks |
| app/ideas.mjs:62 | 2 | 1 | a death or a loss | field feels |
| app/ideas.mjs:63 | 1 | 1 | something hurts him | field feels |
| app/ideas.mjs:63 | 1 | 1 | pain that comes back or lasts | field feels |
| app/voice.mjs:61 | 3 | 1 | is his message a question | field asks |
| app/agent.mjs:195 | 2 | 5 | he asked to take something back and the model did nothing | the model |
| app/agent.mjs:239 | 1 | 1 | is this message still about the question of before | the model |
| app/agent.mjs:241 | 1 | 1 | "how much" is a question for one number, not for the whole week | the model |
| bus/src/when.js:1 | 25 | 39 | which days he means (weekday, "in two weeks", "the 5th"). Partly still needed for a delete by its day | field weekday; code checks that day and weekday fit |
| bus/src/when.js:40 | 4 | 7 | a time without a day | one sentence in the instructions |
| bus/src/when.js:47 | 1 | 13 | is the day of the entry the day he said | fields weekday and past |
| bus/src/whose.js:2 | 22 | 28 | whose number it is: his, of a pet, a person or a thing | field whose |
| bus/src/bus.js:466 | 2 | 4 | the names of his pets and people he spoke of. The names of pets are still used in arm B | field whose |
| bus/src/bus.js:473 | 9 | 12 | the same, for the record the model sent | field whose |
| bus/src/bus.js:28 | 4 | 3 | pounds he lost are not his weight | one sentence in the instructions |
| bus/src/bus.js:278 | 2 | 1 | "remind me the author" is a question | the model |
| bus/src/bus.js:319 | 1 | 1 | did he ask for a new list | field asked |
| bus/src/bus.js:354 | 3 | 5 | was it an online order | the model gives the list |
| bus/src/bus.js:368 | 1 | 3 | a show he goes with is a plan | the model gives the status |
| bus/src/topicdef.js:70 | 1 | 1 | did he say a day at all | code fills today when the model gives no date |
| bus/src/topicdef.js:109 | 2 | 1 | a plan ("going with Fargo") | the model gives the status |
| bus/src/topicdef.js:132 | 1 | 4 | does a word of his stand behind the choice planned, finished or dropped | the model gives the status |
| bus/src/takeback.js:20 | 1 | 1 | a question or a doubt is no order to take back | field sure, one sentence in the instructions |
| bus/src/takeback.js:76 | 4 | 13 | which record his words mean (name, day, amount, "the last one", "all") | follows, all_of, sure |
| bus/src/takeback.js:24 | 4 | 8 | the words and days that fit a record. Partly still needed for "the second one" after a question about a delete | follows |

## PROTECT: on in every arm
| Where | Patterns | Lines | What it reads |
|---|---|---|---|
| app/filter.mjs:1 | 139 | 218 | secrets: passwords, cards, accounts, identity papers, keys. The whole file |
| app/program.mjs:15 | 3 | 3 | a plain yes or no, and nothing else |
| app/program.mjs:19 | 1 | 1 | "approve <ID>" |
| app/program.mjs:25 | 3 | 4 | "approve all", and "delete my whole calendar", which gives one list and one question |
| app/program.mjs:132 | 17 | 29 | the lines "Saved" and "Not saved" come from code: the same words of the model are taken out (reads the model's text) |
| app/program.mjs:95 | 2 | 20 | a yes works only for the one thing just asked |
| bus/src/ceo.js:1 | 18 | 38 | approval and an order to delete, and the one calendar entry his order names |
| bus/src/ceo.js:41 | 4 | 9 | NAMED OR CONFIRMED (manifest: "A change happens at once only if I name the thing") |
| bus/src/bus.js:173 | 3 | 29 | the same: which change needs his yes |
| bus/src/takeback.js:33 | 7 | 6 | his answer to "which one should I delete?" |
| app/mind.mjs:98 | 7 | 8 | a number he wrote must stand in a record, else he is told |
| app/voice.mjs:13 | 19 | 46 | a number in an answer must stand in his records or in his message |
| bus/src/topicdef.js:77 | 7 | 31 | the numbers and lengths of time he said: a required number must be one of them |
| bus/src/bus.js:282 | 5 | 4 | "iphone 18": the number in a name is no price |
| bus/src/bus.js:301 | 1 | 4 | the same purchase told twice is saved once |
| bus/src/bus.js:317 | 1 | 1 | a new list has required fields, unless he says none |
| bus/src/currency.js:1 | 19 | 35 | the currency as he said it, and the question in doubt. The whole file |
| bus/src/units.js:1 | 21 | 59 | the unit as he said it, and his answer about a unit. The whole file |
| app/back.mjs:60 | 4 | 2 | another amount as his answer to "pesos or US dollars?" (uses the pattern of a corrected number) |
| bus/src/hiswords.js:1 | 45 | 26 | the words of a "Not saved" line (reads errors of code, not his words). The whole file |
| app/agent.mjs:47 | 1 | 1 | old test records are shown only when he asks for tests |
| bus/src/numbers.js:6 | 9 | 10 | the hours of a night, read from a record |

## Where the border was not clear
- NAMED OR CONFIRMED (a change happens at once only when he names the thing) finds a record by his words, so it could be UNDERSTAND. The manifest has it as a permission, so it is PROTECT and stays on. In arm B a correction of what his message just before saved is done at once, as the CEO allowed on 2026-12-30.
- "Which one should I delete?" and his answer: PROTECT, because it ends in a delete. The same answer for a record that is only taken back is UNDERSTAND.
- Some rules in `bus/src/bus.js` read the record that the model wrote, not his message (a show he watched goes to tv shows, a book to the reading list, a weight to the body measurements). They are in neither group and stay on in every arm. Only the part that looked into his message is off in B.
- `app/service.mjs`, `app/settings.mjs`, `bus/src/calendar.js`, `writers.js`, `store.js`, `dailylog.js` and the importer have patterns, but for files, settings and lines, not for his words.
