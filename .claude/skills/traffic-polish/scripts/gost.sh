#!/bin/sh
# One entry point for /traffic-polish, over HTTPS (the admin API) — not SSH:
# the prod box bans our address often enough that the SSH path of
# /claude-edit-products cannot be relied on, and every signal this skill needs
# is an admin endpoint. One permission rule covers the whole run:
#   Bash(.claude/skills/traffic-polish/scripts/gost.sh *)
#
# Credentials come from the user's own settings env — never the repo, never a
# command line: GOST_ADMIN_LOGIN / GOST_ADMIN_PASS (an ADMIN or SEO account).
#
#   gost.sh signals [DAYS]      read-only: both counters + search journal + popular → JSON
#   gost.sh cards N [DAYS]      read-only: the N pages that bring traffic, each with
#                               the state of its card (what is missing) → JSON
#   gost.sh get PATH            read-only: GET /api/PATH  (e.g. admin/products/<id>)
#   gost.sh post PATH [FILE]     WRITES: POST /api/PATH (FILE as the body, or empty)
#   gost.sh patch PATH FILE     WRITES: PATCH /api/PATH with FILE as the JSON body
#   gost.sh logout              ends the cached session and removes its cookie jar
#
# The session is **cached between calls** (the jar below, mode 600) and reused
# while `GET /auth/me` still answers 200: `POST /auth/login` allows 10 attempts
# per 5 minutes per address, so a loop of 20 calls that each logged in got a
# 429 halfway through (2026-12-05) and the rest of the batch silently did
# nothing. Log in once, then work.
set -e
BASE=${GOST_BASE:-https://gost.by}
[ -n "$GOST_ADMIN_LOGIN" ] && [ -n "$GOST_ADMIN_PASS" ] || {
  echo "set GOST_ADMIN_LOGIN and GOST_ADMIN_PASS (user settings env)" >&2; exit 1; }
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT INT TERM
JAR=${GOST_JAR:-${TMPDIR:-/tmp}/gost-session-$(id -u).jar}

# Reuse the cached session; log in only when there is none.
login() {
  if [ -s "$JAR" ] && [ "$(curl -sS -b "$JAR" -o /dev/null -w '%{http_code}' \
      -H 'X-Requested-With: XMLHttpRequest' "$BASE/api/auth/me")" = 200 ]; then
    return 0
  fi
  fresh_login
}

fresh_login() {
  python3 -I -c 'import json,os;print(json.dumps({"login":os.environ["GOST_ADMIN_LOGIN"],"password":os.environ["GOST_ADMIN_PASS"]}))' > "$D/l.json"
  # Into a scratch jar: a failed attempt must not clobber a working session
  # (that is how a 429 on one call killed the rest of a batch, 2026-12-05).
  code=$(curl -sS -c "$D/jar" -o "$D/l.out" -w '%{http_code}' -X POST "$BASE/api/auth/login" \
    -H 'Content-Type: application/json' -H 'X-Requested-With: XMLHttpRequest' \
    --data-binary @"$D/l.json")
  rm -f "$D/l.json"
  [ "$code" = 200 ] || { echo "login: HTTP $code" >&2; head -c 300 "$D/l.out" >&2; exit 1; }
  install -m 600 "$D/jar" "$JAR"
}
# GET as the admin session; $1 = path under /api
aget() { curl -sS -b "$JAR" -H 'X-Requested-With: XMLHttpRequest' "$BASE/api/$1"; }

case "$1" in
  signals)
    login; days=${2:-30}
    aget "admin/traffic/metrika"            > "$D/m.json"
    aget "admin/traffic/report"             > "$D/o.json"
    aget "admin/search/report?days=$days"   > "$D/s.json"
    curl -sS "$BASE/api/storefront/popular-products" > "$D/p.json"
    python3 -I - "$D" <<'PY'
import json, sys, pathlib
d = pathlib.Path(sys.argv[1])
j = lambda n: json.loads((d / n).read_text() or '{}')
m, o, s, p = j('m.json'), j('o.json'), j('s.json'), j('p.json')
print(json.dumps({
  'metrika': {'landings': m.get('landings'), 'pages': m.get('pages'),
              'sources': m.get('sources'), 'robotVisits30': m.get('robotVisits30'),
              'note': 'с роботами, только после cookie-согласия'},
  'own': {'landings': o.get('landings'), 'pages': o.get('pages'),
          'note': 'все посетители, 30 дней'},
  'popular': [r.get('slug') for r in (p.get('data') or [])],
  'search': {'totals': s.get('totals'), 'top': s.get('top'), 'zero': s.get('zero'),
             'picked': [ (e.get('product') or {}).get('slug')
                         for e in (s.get('recent') or []) if e.get('product') ]},
}, ensure_ascii=False, indent=1))
PY
    ;;
  cards)
    login; n=${2:-30}; days=${3:-30}
    aget "admin/traffic/metrika"          > "$D/m.json"
    aget "admin/traffic/report"           > "$D/o.json"
    curl -sS "$BASE/api/storefront/popular-products" > "$D/p.json"
    # Rank the paths, then read each card. Products: the public card (name,
    # texts, specs, photos) plus the admin row for the locks. Categories: the
    # public category. Service pages are not content — they are skipped.
    python3 -I - "$D" "$n" <<'PY' > "$D/plan.json"
import json, sys, pathlib
d, n = pathlib.Path(sys.argv[1]), int(sys.argv[2])
j = lambda f: json.loads((d / f).read_text() or '{}')
m, o, p = j('m.json'), j('o.json'), j('p.json')
SKIP = {'/', '/cart', '/catalog', '/brand', '/login', '/register', '/account',
        '/checkout', '/favorites', '/compare', '/contacts', '/delivery', '/about',
        '/privacy', '/usloviya', '/garantiya', '/organizaciyam', '/sales',
        '/spravochnik', '/stati', '/search'}
rows = {}
def add(items, key, weight):
    for r in items or []:
        path = (r.get('path') or '').rstrip('/') or '/'
        if path in SKIP or not path.startswith(('/product/', '/catalog/', '/brand/')):
            continue
        row = rows.setdefault(path, {'path': path, 'mLandings': 0, 'oLandings': 0,
                                     'mViews': 0, 'oViews': 0, 'score': 0.0})
        v = r.get('visits') if 'visits' in r else r.get('views')
        row[key] += v or 0
        row['score'] += (v or 0) * weight
add(m.get('landings'), 'mLandings', 2.0)   # an entry page is the page that ranks
add(o.get('landings'), 'oLandings', 2.0)
add(m.get('pages'), 'mViews', 1.0)         # views: interest once inside
add(o.get('pages'), 'oViews', 1.0)
popular = [r.get('slug') for r in (p.get('data') or [])]
for slug in popular:                        # orders×5 cart×3 search×2 visits×1
    rows.setdefault('/product/' + slug, {'path': '/product/' + slug, 'mLandings': 0,
        'oLandings': 0, 'mViews': 0, 'oViews': 0, 'score': 0.0})['score'] += 1.0
for path, row in rows.items():
    row['popular'] = path.startswith('/product/') and path[9:] in popular
print(json.dumps(sorted(rows.values(), key=lambda r: -r['score'])[:n], ensure_ascii=False))
PY
    # Read each card (sequential and unhurried — it is our own site, but the
    # API runs on two cores beside the shop).
    i=0
    while [ $i -lt "$(python3 -I -c 'import json,sys;print(len(json.load(open(sys.argv[1]))))' "$D/plan.json")" ]; do
      path=$(python3 -I -c 'import json,sys;print(json.load(open(sys.argv[1]))[int(sys.argv[2])]["path"])' "$D/plan.json" "$i")
      case "$path" in
        /product/*) slug=${path#/product/}
          curl -sS "$BASE/api/products/$slug" > "$D/card-$i.json" || true
          id=$(python3 -I -c 'import json,sys
try: print(json.load(open(sys.argv[1])).get("id") or "")
except Exception: print("")' "$D/card-$i.json")
          [ -n "$id" ] && aget "admin/products/$id" > "$D/adm-$i.json" || true ;;
        /catalog/*) slug=${path#/catalog/}
          curl -sS "$BASE/api/categories/$slug" > "$D/card-$i.json" || true ;;
        *) echo '{}' > "$D/card-$i.json" ;;
      esac
      i=$((i + 1))
    done
    python3 -I - "$D" <<'PY'
import json, sys, pathlib
d = pathlib.Path(sys.argv[1])
plan = json.loads((d / 'plan.json').read_text())
# Specs that tell a buyer nothing (same spirit as export.sql's filter).
PAPER = {'штрихкод', 'производитель', 'импортер/продавец', 'поставщик', 'код',
         'бренд', 'вес', 'единица измерения', 'артикул', 'гарантия'}
def load(name):
    f = d / name
    try: return json.loads(f.read_text() or '{}')
    except Exception: return {}
out = []
for i, row in enumerate(plan):
    card, adm = load(f'card-{i}.json'), load(f'adm-{i}.json')
    r = dict(row)
    if row['path'].startswith('/product/'):
        specs = card.get('productSpecs') or []
        r.update(kind='product', id=card.get('id'), name=card.get('name'),
                 brand=(card.get('brand') or {}).get('name'),
                 category=(card.get('category') or {}).get('name'),
                 status=card.get('status'), unavailable=card.get('unavailable'),
                 price=card.get('priceValue'), stock=card.get('stockStatus'),
                 listingRank=card.get('listingRank'), images=len(card.get('images') or []),
                 specs=len(specs),
                 buyerSpecs=len([s for s in specs
                                 if (s.get('name') or '').strip().lower() not in PAPER]),
                 shortLen=len(card.get('descriptionShort') or ''),
                 fullLen=len(card.get('descriptionFull') or ''),
                 seoTitle=card.get('seoTitle'), seoDescription=card.get('seoDescription'),
                 locked=adm.get('lockedFields'), aiLocked=adm.get('aiLockedFields'))
    elif row['path'].startswith('/catalog/'):
        c = card.get('category') or card
        r.update(kind='category', id=c.get('id'), name=c.get('name'),
                 products=c.get('productCount'),
                 descriptionLen=len(c.get('description') or ''),
                 seoTitle=c.get('seoTitle'), seoDescriptionLen=len(c.get('seoDescription') or ''))
    else:
        r.update(kind='other')
    out.append(r)
print(json.dumps(out, ensure_ascii=False, indent=1))
PY
    ;;
  get)  [ -n "$2" ] || { echo "usage: gost.sh get PATH" >&2; exit 1; }; login; aget "$2" ;;
  post)
    [ -n "$2" ] || { echo "usage: gost.sh post PATH [BODY.json]" >&2; exit 1; }
    if [ -n "$3" ]; then
      python3 -I -c 'import json,sys;json.load(open(sys.argv[1]))' "$3" 2>/dev/null \
        || { echo "$3 is not JSON" >&2; exit 1; }
      body="--data-binary @$3"
    else body='--data-binary {}'; fi
    login
    # shellcheck disable=SC2086
    curl -sS -b "$JAR" -X POST "$BASE/api/$2" \
      -H 'Content-Type: application/json' -H 'X-Requested-With: XMLHttpRequest' \
      $body -w '\nHTTP %{http_code}\n' ;;
  patch)
    [ -n "$3" ] || { echo "usage: gost.sh patch PATH BODY.json" >&2; exit 1; }
    # A broken body never leaves here, and never as a traceback.
    python3 -I -c 'import json,sys;json.load(open(sys.argv[1]))' "$3" 2>/dev/null \
      || { echo "$3 is not JSON" >&2; exit 1; }
    login
    curl -sS -b "$JAR" -X PATCH "$BASE/api/$2" \
      -H 'Content-Type: application/json' -H 'X-Requested-With: XMLHttpRequest' \
      --data-binary @"$3" -w '\nHTTP %{http_code}\n' ;;
  logout)
    [ -s "$JAR" ] && curl -sS -b "$JAR" -X POST "$BASE/api/auth/logout" \
      -H 'X-Requested-With: XMLHttpRequest' -o /dev/null || true
    rm -f "$JAR"; echo "session ended" ;;
  *) sed -n '2,26p' "$0"; exit 1 ;;
esac
