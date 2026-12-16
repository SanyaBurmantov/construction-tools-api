#!/bin/sh
# Записать батч на прод: scripts/push.sh plan/batchN.json
# G — обёртка над gost.sh с прокси и кредами (живёт вне репозитория).
set -e
PLAN="$1"; RUN=$(cd "$(dirname "$0")/.." && pwd); cd "$RUN"
: "${G:?set G=<путь к обёртке gost.sh>}"
python3 -I - "$PLAN" <<'PY'
import json, sys, glob, os, collections
plan = json.load(open(sys.argv[1]))
cards = {}
for f in glob.glob("cards/*.json"):
    for c in json.load(open(f)).get("data", []): cards[c["slug"]] = c
rb = json.load(open("rollback.json")) if os.path.exists("rollback.json") else {}
order = json.load(open("write-order.json")) if os.path.exists("write-order.json") else []
lines, groups = [], collections.defaultdict(list)
for slug, fields in plan.items():
    c = cards[slug]
    rb[slug] = {"id": c["id"], "name": c["name"], **{k: c.get(k) for k in fields}}
    json.dump(fields, open(f"patches/{slug}.json", "w"), ensure_ascii=False)
    order.append({"slug": slug, "id": c["id"], "fields": sorted(fields)})
    lines.append(f'{slug} {c["id"]}')
    groups[tuple(sorted(fields))].append(c["id"])
json.dump(rb, open("rollback.json", "w"), ensure_ascii=False, indent=1)
json.dump(order, open("write-order.json", "w"), ensure_ascii=False, indent=1)
open("/tmp/push-todo.txt", "w").write("\n".join(lines) + "\n")
tag = os.path.basename(sys.argv[1]).replace(".json", "")
for i, (fields, ids) in enumerate(groups.items(), 1):
    json.dump({"ids": ids, "fields": list(fields)}, open(f"mark/mark-{tag}-{i}.json", "w"), ensure_ascii=False)
print("к записи:", len(lines))
PY
ok=0; fail=0
while read -r slug id; do
  out=$("$G" patch "admin/products/$id" "patches/$slug.json" 2>&1)
  if echo "$out" | grep -q "\"id\":\"$id\""; then ok=$((ok+1)); else fail=$((fail+1)); echo "FAIL $slug :: $(echo "$out" | head -c 150)"; fi
  sleep 0.3
done < /tmp/push-todo.txt
echo "записано: $ok, ошибок: $fail"
TAG=$(basename "$PLAN" .json)
for f in mark/mark-$TAG-*.json; do "$G" post admin/products/ai-fields "$f" | head -c 90; echo; sleep 0.3; done
