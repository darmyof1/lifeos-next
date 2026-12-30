# Status of work66 (handover 66: pounds, and the restore on his Mac)
- Done: the units, the Mac script, all checks. See REPORT-66.md. The new code runs on the test service with his units.
- **Blocks: one yes of the CEO.** The store of the test service differs from its log in more than the one known place (small things, no record). The rebuild is tried on a copy. Without it the Mac test ends with STOP.
- Next, after his yes: rebuild, start, one new backup. Then his Mac test (below). Stage 4 is not started.

## Your steps on the Mac (only after I say that the new backup is there)
In the Terminal, in your copy of the repo lifeos-next:
1. `git fetch && git checkout work66`
2. `npm ci --ignore-scripts --prefix bus`
3. `bash ops/restore-test-mac.sh`

It may ask for the address of your private backup repository. Then type your passphrase once. The end must say **RESTORE OK**. Send me the last lines, and delete the test folder with the command it shows.
