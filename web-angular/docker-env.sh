#!/bin/sh
TOKEN="${VITE_MAPBOX_TOKEN:-$MAPBOX_TOKEN}"
TOKEN=$(printf '%s' "$TOKEN" | tr -d '"\\\r\n ')
if [ -n "$TOKEN" ]; then
  printf 'window.__MBAY_CONFIG__ = { mapboxToken: "%s" };\n' "$TOKEN" > /usr/share/nginx/html/env.js
fi
