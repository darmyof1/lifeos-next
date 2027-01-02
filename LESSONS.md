# What worked and what did not
For the final product, which starts from zero. Short, with the evidence.

## Worked
- One AI per message, code writes: as right as five agents, faster and cheaper (handover 58).
- The plain-text log as the main record: more than 1,000 forced stops, nothing lost (61 to 68).
- The filter before the AI (61, 62).
- One memory, five voices by channel (63).
- Ideas started by code, not by the model: 24 of 24 instead of 1 in 3 (63).
- One agent that builds, then plain code that runs: 24 of 24 (60).
- Handovers and reports through GitHub; tests written by somebody else than the builder.
- The CEO's own messages in Slack: they found what no test had found (64, 65, 67).

## Did not work
- Agents that pass records to each other by messages (the old system).
- Rules in long instructions instead of in code.
- Test data in the same place as real data: later nobody could tell them apart (68). In the final product tests have their own place from the first day.
- Planning a switch before the product was decided.
- A total that leaves something out without saying so (68).

- **The same test, repaired again and again, shows practice and not skill.** 0 serious in 159 known messages; 9.8 in 100 new ones (handover 75). Only messages that the builder never saw count as proof, and each such set counts once.
- **Rules in code that guess what he means did harm.** The same cheap model, allowed to say "this replaces that record" and shown his last saves, made seven times fewer serious mistakes than with our 220 patterns.
