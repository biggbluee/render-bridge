#!/bin/bash
cd "$(dirname "$0")"
if curl -s -o /dev/null http://127.0.0.1:8790/api/jobs; then echo "sudah jalan"; exit 0; fi
nohup node server.js > bridge.log 2>&1 &
sleep 1; curl -s http://127.0.0.1:8790/api/jobs; echo
