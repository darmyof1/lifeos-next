#!/usr/bin/env bash
# stop.sh : stops the test service and its outside check (they start again at the next boot; remove.sh takes them away).
systemctl --user stop lifeos-next-watch.timer lifeos-next.service && echo stopped
