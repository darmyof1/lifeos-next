# Status of work71 (handover 71: the CIO in its own channel)
- Done: part 0 (the small leftovers of 70).
- Backup of 02:40 on 2026-12-31 ran: yes.
- Done: the build half: data guide, copy, invented samples, Builder service, closed box, second check of the numbers, drafts, page server, setup script. All unit tests pass (496 of Records, 34 of the build part).
- Not tested yet: a real build. It needs the setup below.
- Next, after "setup done": the six real orders and the changes, then REPORT-71.md.
- Blocks: your three steps below.

## Your steps (about 5 minutes)

**1. The channel (Slack)**
Make a private channel with the name `next-build`. Then write in it: `/invite @` and choose the app of the test service (the same app as in next-inbox).

**2. The setup (on the VM, one time)**

    cd ~/lifeos-next && sudo bash build/setup-build.sh --commit 1ac658a00a77

The last line must say: SETUP DONE. If a line says STOP, copy that line to Claude Code.
It opens no port and touches none of the five agents. To take it away again: `sudo bash build/setup-build.sh --remove`

**3. The tunnel (on your Mac, in the Terminal)**

    ssh -N -L 8471:127.0.0.1:8471 YOUR-USUAL-LOGIN

YOUR-USUAL-LOGIN is what you always type after `ssh` to reach the VM. The window stays quiet: that is right. While it is open, the links of the CIO work in the browser of your Mac. On the phone they do not work yet.

**Then say in Claude Code: setup done**
Please order nothing in next-build before I say "71 READY": I use the first builds for my check.
