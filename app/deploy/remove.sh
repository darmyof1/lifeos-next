#!/usr/bin/env bash
# remove.sh : removes the test service completely: units, code, its store and invented data, and the file with your Slack tokens. Nothing else.
# The Slack app and the two channels stay: delete those in Slack.
systemctl --user disable --now --quiet lifeos-next-watch.timer lifeos-next.service
rm -f "$HOME/.config/systemd/user/lifeos-next.service" "$HOME/.config/systemd/user/lifeos-next-watch.service" "$HOME/.config/systemd/user/lifeos-next-watch.timer"
systemctl --user daemon-reload
rm -rf "$HOME/lifeos-next-service" "$HOME/.config/lifeos-next"
echo removed
