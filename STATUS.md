# Status of work78 (handover 78: the five faults of the second secret test, and the smaller ones)
- Done: parts A, B and C. See REPORT-78.md. **78 FROZEN: no change after this commit.**
- Installed on the test service: bd5bb74b5b54, only that service restarted, log and database the same (56 events). The version before (99400824de4e) is kept in `code.before`; going back and forward was tried. A copy of the data is in `~/lifeos-next-service-backup-78-before`.
- Go back to the version before, one command on the VM (the same command again goes forward): `bash ~/lifeos-next-service/back.sh`
- The Builder needs no new setup.
- Next: a new secret test, by the planning chat.
- Blocks: nothing.
