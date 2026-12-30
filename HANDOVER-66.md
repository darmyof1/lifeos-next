# HANDOVER 66: pounds, and the restore on his Mac
From the planning chat, 2026-12-30. Invented data only. At most 0.50 USD of OpenAI credit and 2 hours of work. Tests first. Add nothing else.

## A. A number never gets the wrong unit
Seen in REPORT-65: "176 pounds" is stored as a weight of 176 kg. The CEO talks in pounds ("i lost 4 pounds"), so this would make wrong records.
1. When he says a unit, that unit is saved with his number, as he said it ("176 lb"). Code, not the model, finds the unit next to the number in his own words, in English and Spanish (lb, lbs, pound, pounds, libra, libras, kg, kilo, kilos; mi, mile, milla, km; in, inch, pulgada, cm, ft, pie; min, h, hora; mpg stays text).
2. For comparisons, averages and the week, code converts to one unit and shows HIS unit for the topic. Never an average over mixed numbers without converting.
3. When he says no unit: his standard unit, kept in one settings file (weight, gym weight, distance, length). His choice comes with his yes for this handover. Where he has not chosen, ask once and remember it.
4. The old column form stays readable for the import and the way back: the line says the number with its unit.
5. The model can not change a unit. A number that fits neither unit well (a weight of 176 when the last ones were near 80 kg) is saved with the unit he said, or, when he said none and his standard gives a jump of more than 20 percent, asked: "176 pounds or kg?".
6. An imported line keeps its own unit, word for word. A number without a unit in an old line is not guessed; it is not used in an average with others until its unit is known, and the report counts such lines.
Test: 20 wordings with and without units, 2 runs each: right number, right unit, right comparison with the last value.

## B. The restore on his Mac (stage 3)
The goal: he runs ONE command, types his passphrase once, and reads RESTORE OK or one clear sentence.
1. `ops/restore-test-mac.sh`, run from his clone of this repo on the Mac. It checks gpg, node and the key, and says in one line how to install what is missing (it installs nothing itself). It gets the newest archive from the branch `lifeos-next` of the private backup repository with the access he already has on the Mac, opens it in a new private folder, and runs `next-restore.sh`.
2. Then it proves that it is a working system, without Slack, without OpenAI and without any alert: it starts the program on the restored folder with the stub, asks for the counts, one search and one total by code, saves one invented record, takes it back, and compares log and store again.
3. It rebuilds everything a second time from the plain-text log ALONE in another new folder, and compares it with the first one.
4. It prints counts and yes or no only. At the end it says where the folder is and gives the one command to delete it. It never copies the key, never writes the passphrase, and does not leave opened data in a place that a cloud service copies (say so when the folder is under iCloud, Dropbox or Google Drive).
5. Works with the bash and the tools of a Mac (bash 3.2, BSD tools). Test it with `bash --posix` checks and with a throw-away key and a local "private repository" on Linux; say what could not be tested.
6. The address of the private repository is not written in this public repo. The script reads it from the settings he already has, or asks him for it.

The one known old difference of the test service (an old budget alert) would make this test fail. So, on the test service, with invented data: stop it, keep a safety copy of the whole folder, build the store again from the log (the log wins, manifest rule 7), check that log and store are now the same, start it, and make one new backup by hand. If more than that one known difference shows, change nothing and report.

Write his steps for the Mac in `STATUS.md`, as short as you can.

## The check
Unit tests, the 40 requests in their channels once, the cases of 59 for weights and workouts, his 15 messages once. Green: install on the test service, restart only that, then the backup. `REPORT-66.md`, one page. Then **"66 READY"** and one line.
