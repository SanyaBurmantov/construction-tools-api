#!/bin/bash
# Ждёт выгрузку и флаг пачек: ./start.sh astra|agy <поток>
cd /workspace/construction-tools-api/ai-pilot/traffic-polish-2026-12-29/astra; F=/tmp/claude-1000/s/334846678601/scratchpad
while pgrep -f 'https/export.js list' >/dev/null; do sleep 5; done
( flock 9; [ -e $F/pachki.ok ] || { python3 pachki.py && touch $F/pachki.ok; } ) 9>$F/pachki.lock
exec bash $1.sh $2
