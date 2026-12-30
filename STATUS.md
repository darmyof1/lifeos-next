# Status of work64 (handover 64: five weak spots in the answers)
- Done: parts 1 to 5 and the check. See REPORT-64.md; all answers of the five voices are in results/64/voices.md.
- The new code runs on the test service since 2026-12-30, 05:37. It works in the two old channels now.
- Next: the CEO makes the three channels (below) and sends the 20 messages. Stage 3 (restore with his key) is not started; it needs his yes.
- Blocks: nothing.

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
8. Try: "delete all my appointments" in next-calendar. You get one list; "approve all" as your next message deletes exactly this list.
