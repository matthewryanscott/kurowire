#!/bin/sh
# Caddy is the site. What counts visits runs beside it and is started again if it stops: the site never waits for it.
while :; do
	node --max-old-space-size=48 /opt/collect.ts
	sleep 1
done &
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
