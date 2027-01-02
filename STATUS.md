# Status of work77 (handover 77: the day it happened)
- Done: parts A, B and C. See REPORT-77.md. **77 FROZEN: no change after this commit.**
- Installed on the test service: 99400824de4e, only that service restarted, log and database the same (56 events), old events keep their day: yes. The version before (94e1c94ea216) is kept in `code.before`; going back and forward was tried. A copy of the data is in `~/lifeos-next-service-backup-77-before`.
- Go back to the version before, one command on the VM (the same command again goes forward): `bash ~/lifeos-next-service/back.sh`
- The Builder needs no new setup.
- Second secret test: run twice with the frozen program, 2 x 80 conversations, 0 errors, 0.17 USD. Not marked, nothing repaired. Mixed answers: `results/77/secret-2/blind.json`; the key (open it after the marks): `results/77/secret-2/key.json`.
- Next: the planning chat marks the answers.
- Blocks: nothing.
