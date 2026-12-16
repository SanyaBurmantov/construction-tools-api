#!/bin/sh
# Записать тексты разделов на прод: scripts/pushcat.sh plan-cat/<файл>.json
# G — обёртка над gost.sh с прокси и кредами (живёт вне репозитория).
set -e
PLAN="$1"; RUN=$(cd "$(dirname "$0")/.." && pwd); cd "$RUN"
: "${G:?set G=<путь к обёртке gost.sh>}"
mkdir -p patches-cat
python3 -I - "$PLAN" <<'PY'
import json, sys, os
plan = json.load(open(sys.argv[1]))
rows = {r["slug"]: r for r in json.load(open("cat-batch.json"))}
rb = json.load(open("rollback-cat.json")) if os.path.exists("rollback-cat.json") else {}
lines = []
for slug, fields in plan.items():
    c = rows[slug]
    rb[slug] = {"id": c["id"], "name": c["name"], **{k: c.get(k) for k in fields}}
    json.dump(fields, open(f"patches-cat/{slug}.json", "w"), ensure_ascii=False)
    lines.append(f'{slug} {c["id"]}')
json.dump(rb, open("rollback-cat.json", "w"), ensure_ascii=False, indent=1)
open("/tmp/pushcat-todo.txt", "w").write("\n".join(lines) + "\n")
print("к записи разделов:", len(lines))
PY
ok=0; fail=0
while read -r slug id; do
  out=$(sh "$G" patch "admin/categories/$id" "patches-cat/$slug.json" 2>&1 | tail -1)
  case "$out" in
    *200*) ok=$((ok+1)) ;;
    *) fail=$((fail+1)); echo "FAIL $slug $out" ;;
  esac
done < /tmp/pushcat-todo.txt
echo "записано разделов: $ok, ошибок: $fail"
