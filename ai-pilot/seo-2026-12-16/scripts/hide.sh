#!/bin/sh
# Прячет разделы из списка (isVisible=false) админским PATCH: страница остаётся
# живой, а из дерева, меню, фасетов и sitemap раздел уходит.
# Использование: G=<обёртка> BODY=<путь к {"isVisible":false}> scripts/hide.sh hide-candidates.json
set -eu
LIST="$1"
python3 -I -c "
import json
rows=json.load(open('$LIST'))
json.dump([{'id':r['id'],'slug':r['slug'],'name':r['name'],'isVisible':True} for r in rows],
          open('rollback-hide.json','w'), ensure_ascii=False, indent=1)
"
ok=0; fail=0
for id in $(python3 -I -c "import json;[print(r['id']) for r in json.load(open('$LIST'))]"); do
  out=$(sh "$G" patch "admin/categories/$id" "$BODY" 2>&1 | tail -1)
  case "$out" in
    *200*) ok=$((ok+1)) ;;
    *) fail=$((fail+1)); echo "FAIL $id $out" ;;
  esac
done
echo "скрыто: $ok, ошибок: $fail"
