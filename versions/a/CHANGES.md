# Version A: five agents on OpenClaw

The five instruction files are the files of handover 57 step 2 (the state of the scratch copy after its last scored round), with ONE change that step 1 of handover 58 makes necessary:
the current budget now comes from `bus_read` view `budget`, so two sentences changed in every file where they occur:

1. `(bus_read views events, told, spent, search for lines from before the bus, calendar)` became `(bus_read views events, told, spent, budget (the current budget per item: use it, never an old line from search), search for lines from before the bus, calendar)`.
2. (CFO) `Budget questions: read state/budget.md with the read tool and the bus.` became `Budget questions: bus_read view budget gives the current budget per item; do not take a budget from an old line.`

Nothing else was improved. Tool settings: the five agents have read and the three bus tools, no write or edit, and cannot send to each other (as in handover 57).
