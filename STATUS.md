# Status of work73 (handover 73: his pages on the phone)
- Done: parts A to D, 3 real builds. See REPORT-73.md. The new code runs on the test service.
- Next: the planning chat looks at `results/73/pages/`; then the CEO installs Tailscale with the planning chat.
- Blocks: nothing. No setup is needed.

## For the CEO, after Tailscale is installed
Set the address (put your own in place of the example):

    bash ~/lifeos-next-service/code/build/address.sh http://pages:8471

Take it back:

    bash ~/lifeos-next-service/code/build/address.sh --remove

Each one restarts only the test service and ends with "DONE". Do not write your real address in this repo or in a report.
