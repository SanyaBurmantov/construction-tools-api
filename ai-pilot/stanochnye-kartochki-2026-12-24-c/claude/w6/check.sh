#!/bin/sh
# check.sh b093 …: сборка и валидатор сайта
cd "$(dirname "$0")" && python3 build.py "$@" && cd ../../../../backend || exit 1
D=../ai-pilot/stanochnye-kartochki-2026-12-24-c
for b in "$@"; do (TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts $PWD/$D/batches/$b.json $PWD/$D/claude/w6/out-$b.json --brief 2>&1 | grep -v ^WARN) & done; wait
