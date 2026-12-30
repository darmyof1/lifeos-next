# Status of work66 (handover 66: pounds, and the restore on his Mac)
- Done: the units, the Mac script, all checks. See REPORT-66.md. The new code runs on the test service with his units.
- Done with the CEO's yes: the store of the test service is built again from its log and is the same as the log. A new backup is in the private repository (30 December, 18:12).
- Next: his Mac test (below). Stage 4 is not started; it needs its own yes.
- Blocks: nothing.

## Your steps on the Mac
In the Terminal, in your copy of the repo lifeos-next:
1. `git fetch && git checkout work66`
2. `npm ci --ignore-scripts --prefix bus`
3. `bash ops/restore-test-mac.sh`

It may ask for the address of your private backup repository. Then type your passphrase once. The end must say **RESTORE OK**. Send me the last lines, and delete the test folder with the command it shows.
