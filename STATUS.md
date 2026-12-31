# Status of work71 (handover 71: the CIO in its own channel)
- Done: part 0; the build half; the setup by the CEO; 8 of the 10 real orders and changes. See REPORT-71.md.
- Backup of 02:40 on 2026-12-31 ran: yes.
- Waiting: two orders ("something for my Mondays", the books). The ten orders of today are used; they start by themselves just after midnight.
- Next: these two, then the last report and "71 READY".
- Blocks: nothing. One small step for the CEO, best before midnight:

## Your step: the setup once more (the Builder gets the repaired rules)

    cd ~/lifeos-next && sudo bash build/setup-build.sh --commit b85339417f49

The last line must say: SETUP DONE. If a line says STOP, copy it to Claude Code.

## The tunnel (on your Mac)

    ssh -N -L 8471:127.0.0.1:8471 YOUR-USUAL-LOGIN

Please order nothing in next-build before "71 READY".
