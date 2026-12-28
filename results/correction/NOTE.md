# Correction to the freeze summary (2026-12-28)

The freeze message said the practice lists scored 14 of 14 and 9 of 9 everywhere in the last round. That was wrong. In the last practice2 round (pr4) version C scored 8 of 9:
request 1 (a refund) was written as a health note. A and B scored 9 of 9. The first line of results/practice/pr4-c-practice2-1.log shows it.

The freeze was reopened once, before any scored request, at the CEO's request: version C now gets a line with the weekday, date and time in AST on every turn (made by code, tested with a fixed clock including 21:00 AST);
the host zone of the VM is already America/Santo_Domingo, so A and B already get the date in AST and nothing was changed for them. "Add a call with Jorge tomorrow at 10:00" gave the right date in all three versions.
