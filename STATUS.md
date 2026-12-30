# Status of work63 (handover 63: channels, voices, ideas)
- Done: A, B, C, D, E. See REPORT-63.md; the 40 answers of the five voices are in results/63/voices.md.
- The new code runs on the test service since 2026-12-30, early morning. It works in the two old channels now.
- Next: the CEO makes the three channels (below). The planning chat reads the voices. Stage 3 is not started.
- Blocks: nothing. To know: the real column names of the two vehicle files are not in the repo, see the report, D.

## Your steps in Slack (about 5 minutes)
1. Make three PRIVATE channels: `next-health`, `next-money`, `next-calendar`.
2. In each one write `/invite @` and the name of the app that is already in `next-inbox`.
3. Now it works, all under the app's name. Nothing to restart: it finds a new channel within a minute.
4. For the names and pictures of the chiefs: open api.slack.com/apps, choose the app, then "OAuth & Permissions". Under "Bot Token Scopes" press "Add an OAuth Scope" and add `chat:write.customize`.
5. At the top of that page press "Reinstall to Workspace", then "Allow".
6. The bot token (starts with xoxb-) on that page: compare it with the one you had. The same: you are done, and the names appear within an hour. Different, or you are not sure: open a terminal on the VM and run
   `python3 ~/lifeos-next-service/code/app/tokens.py`
   It asks for the bot token, the app token and your member ID. The app token (xapp-) and the member ID do not change with this. Then run `systemctl --user restart lifeos-next`.
Type tokens only there, never in a chat.
7. Try: "slept 5 hours" in next-health.
