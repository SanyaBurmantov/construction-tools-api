#!/usr/bin/env bash
set -euo pipefail

START_NUM="${1:-17}"
END_NUM="${2:-165}"
WORKERS="${3:-2}"
MODEL="${4:-sonnet}"
PROFILE="${5:-9934607a-f363-450c-bb48-64e501808606}"

ROOT="/workspace/construction-tools-api"
DIR="$ROOT/ai-pilot/stanochnye-kartochki-2026-12-24-c"
STATE_DIR="/tmp/drain_claude_$$"
mkdir -p "$STATE_DIR"
QUEUE_FILE="$STATE_DIR/queue.txt"
LOCK_FILE="$STATE_DIR/queue.lock"
STOP_FILE="$STATE_DIR/STOP"
SUMMARY="$DIR/claude/drain-summary.log"

cleanup() { rm -rf "$STATE_DIR"; }
trap cleanup EXIT

# Build queue of pending batches
: > "$QUEUE_FILE"
for ((n=START_NUM; n<=END_NUM; n++)); do
  b=$(printf "b%03d" "$n")
  cards="$DIR/batches/${b}.json"
  out="$DIR/claude/out-${b}.json"
  skip="$DIR/claude/skipped-${b}.json"
  [ -f "$cards" ] || continue
  # Skip already completed valid batches
  if [ -f "$out" ] && python3 "$DIR/check_dups.py" "$cards" "$out" "$skip" >/dev/null 2>&1; then
    continue
  fi
  echo "$b" >> "$QUEUE_FILE"
done

TOTAL=$(wc -l < "$QUEUE_FILE")
echo "=== DRAIN START $(date -u +%FT%TZ) range=b$(printf '%03d' "$START_NUM")..b$(printf '%03d' "$END_NUM") pending=$TOTAL workers=$WORKERS model=$MODEL ===" | tee -a "$SUMMARY"
if [ "$TOTAL" -eq 0 ]; then
  echo "Nothing to process." | tee -a "$SUMMARY"
  exit 0
fi

pop_batch() {
  local batch=""
  exec 9>"$LOCK_FILE"
  flock -x 9
  if [ ! -f "$STOP_FILE" ] && [ -s "$QUEUE_FILE" ]; then
    batch=$(head -n 1 "$QUEUE_FILE")
    tail -n +2 "$QUEUE_FILE" > "$QUEUE_FILE.tmp" && mv "$QUEUE_FILE.tmp" "$QUEUE_FILE"
  fi
  flock -u 9
  exec 9>&-
  echo "$batch"
}

worker() {
  local wid="$1"
  while true; do
    [ -f "$STOP_FILE" ] && break
    local b
    b=$(pop_batch)
    [ -n "$b" ] || break

    echo "[W$wid] START $b $(date -u +%FT%TZ)" | tee -a "$SUMMARY"
    local log="$DIR/claude/log-${b}.txt"
    local out="$DIR/claude/out-${b}.json"
    local skip="$DIR/claude/skipped-${b}.json"
    local cards="$DIR/batches/${b}.json"

    set +e
    "$DIR/run_claude_batch.sh" "$b" "$MODEL" "$PROFILE" >/dev/null 2>&1
    local rc=$?
    set -e

    # Detect quota / auth stop
    if grep -Eqi "hit your.*limit|rate_limit|rate limit|payment is past due|OAuth session expired|out of extra usage" "$log" 2>/dev/null; then
      local msg
      msg=$(grep -Ei "hit your.*limit|rate_limit|rate limit|payment is past due|OAuth session expired|out of extra usage" "$log" | head -n 1)
      echo "$msg" > "$STOP_FILE"
      echo "[W$wid] LIMIT_HIT on $b rc=$rc :: $msg" | tee -a "$SUMMARY"
      # Remove partial/unvalidated output if check_dups fails
      if [ -f "$out" ] && ! python3 "$DIR/check_dups.py" "$cards" "$out" "$skip" >/dev/null 2>&1; then
        rm -f "$out" "$skip"
      fi
      break
    fi

    # Verify results
    local check_ok="NO_OUT" dups_ok="NO_OUT" fact_cnt="-"
    if [ -f "$out" ]; then
      if (cd "$ROOT/backend" && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
          npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts "$cards" "$out" --brief) >/dev/null 2>&1; then
        check_ok="PASS"
      else
        check_ok="FAIL"
      fi
      if python3 "$DIR/check_dups.py" "$cards" "$out" "$skip" >/dev/null 2>&1; then
        dups_ok="PASS"
      else
        dups_ok="FAIL"
      fi
      fact_cnt=$(python3 "$DIR/factcheck.py" "$b" 2>/dev/null | wc -l | tr -d ' ')
    fi

    echo "[W$wid] DONE $b $(date -u +%FT%TZ) rc=$rc check=$check_ok dups=$dups_ok fact_lines=$fact_cnt" | tee -a "$SUMMARY"
  done
}

pids=()
for ((w=1; w<=WORKERS; w++)); do
  worker "$w" &
  pids+=($!)
done

for p in "${pids[@]}"; do
  wait "$p" || true
done

if [ -f "$STOP_FILE" ]; then
  echo "=== DRAIN STOPPED BY LIMIT $(date -u +%FT%TZ): $(cat "$STOP_FILE") ===" | tee -a "$SUMMARY"
else
  echo "=== DRAIN FINISHED RANGE $(date -u +%FT%TZ) ===" | tee -a "$SUMMARY"
fi
