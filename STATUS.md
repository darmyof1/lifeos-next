# Status of work74 (handover 74: the wishes of the CEO after his first day with the CIO)
- Done: all parts are built and tested. The Records half runs on the test service: the limit, versions, menu, wishes and the full list of pages work in `next-build` now.
- **Waits for the CEO: the setup of the Builder half** (the 50 in code, a count of their own for the orders of a check):

      sudo bash ~/lifeos-next/build/setup-build.sh --commit d438ad4c27c1

  It ends with "SETUP DONE". It also removes the limit file of the night of 31 December (`limit.conf`). Run it when no page is being made.
- Next: the real builds (at most 8, with their own count), the year page, the report.
- Blocks: only the setup.

## Commands for the CEO, when he wants
- A new secret word for the page addresses (old links stop at once): `bash ~/lifeos-next-service/code/build/new-secret.sh`
- The address of his pages: `bash ~/lifeos-next-service/code/build/address.sh http://pages:8471`, and back with `--remove`
