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
#                               the state of its card (what is missing) → JSON;
#                               today's entry pages (and cards opened from our own
#                               pages, with `from`) first, then the week's, then 30 days
#   gost.sh neighbours SLUG...  read-only: every product the given cards link to
#                               (похожие, размерные сетки, «Подходит для»…), each
#                               with what its own card is still missing → JSON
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
# Сайт — только через прокси владельца (GOST_PROXY в env настроек, 17.12.2026): curl берёт его из https_proxy.
[ -n "${GOST_PROXY:-}" ] && export https_proxy="$GOST_PROXY" HTTPS_PROXY="$GOST_PROXY"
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
              'periods': m.get('periods'),
              'sources': m.get('sources'), 'robotVisits30': m.get('robotVisits30'),
              'note': 'с роботами, только после cookie-согласия'},
  'own': {'landings': o.get('landings'), 'pages': o.get('pages'),
          'transitions': o.get('transitions'), 'periods': o.get('periods'),
          'note': 'все посетители; landings/pages за 30 дней, periods — сегодня и 7 дней'},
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
EMPTY = {'mLandings': 0, 'oLandings': 0, 'mViews': 0, 'oViews': 0,
         'today': 0, 'week': 0, 'score': 0.0}
def row_of(path):
    return rows.setdefault(path, {'path': path, **EMPTY, 'from': {}})
def add(items, key, weight):
    for r in items or []:
        path = (r.get('path') or '').rstrip('/') or '/'
        if path in SKIP or not path.startswith(('/product/', '/catalog/', '/brand/')):
            continue
        row = row_of(path)
        v = r.get('visits') if 'visits' in r else r.get('views')
        row[key] += v or 0
        row['score'] += (v or 0) * weight
add(m.get('landings'), 'mLandings', 2.0)   # an entry page is the page that ranks
add(o.get('landings'), 'oLandings', 2.0)
add(m.get('pages'), 'mViews', 1.0)         # views: interest once inside
add(o.get('pages'), 'oViews', 1.0)
# Today's and this week's entries (both counters, summed) go first: texts are
# rewritten from each day's entries, and a page that brought people only
# today is lost under the 30-day leaders (owner, 2026-12-15). Cards opened
# from our own pages (a category listing, search) count too, with where from.
for c in (m, o):
    periods = c.get('periods') or {}
    for window in ('today', 'week'):
        p_ = periods.get(window) or {}
        add(p_.get('landings'), window, 0.0)
        add(p_.get('transitions'), window, 0.0)
for t in o.get('transitions') or []:
    if t.get('path', '').startswith('/product/'):
        row_of(t['path'])['from'][t.get('from')] = t.get('visits') or 0
popular = [r.get('slug') for r in (p.get('data') or [])]
for slug in popular:                        # orders×5 cart×3 search×2 visits×1
    row_of('/product/' + slug)['score'] += 1.0
for path, row in rows.items():
    row['popular'] = path.startswith('/product/') and path[9:] in popular
    row['window'] = ('today' if row['today'] else
                     'week' if row['week'] else '30d')
WINDOW = {'today': 0, 'week': 1, '30d': 2}
order = sorted(rows.values(), key=lambda r: (WINDOW[r['window']], -r['score']))
print(json.dumps(order[:n], ensure_ascii=False))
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
  neighbours)
    # The blocks of a polished page are links to other cards, and the visitor
    # follows them (owner, 2026-12-06). This lists what the given winners point
    # at and what each of those cards is still missing, so a run can take the
    # whole family instead of one card of it.
    [ -n "$2" ] || { echo "usage: gost.sh neighbours SLUG [SLUG...]" >&2; exit 1; }
    login; shift
    : > "$D/rec.jsonl"
    for slug in "$@"; do
      curl -sS "$BASE/api/products/$slug/recommendations" > "$D/r.json" || true
      python3 -I - "$D/r.json" "$slug" >> "$D/rec.jsonl" <<'PYREC'
import json, sys
try:
    d = json.load(open(sys.argv[1]))
except Exception:
    d = {}
# `accessories` and `fits` are paginated; the other blocks are plain lists.
for block in ('variants', 'similar', 'fits', 'accessories', 'compatibleTools',
              'consumables', 'packs'):
    value = d.get(block)
    rows = value.get('data') if isinstance(value, dict) else value
    for row in rows or []:
        slug = row.get('slug')
        if slug and slug != sys.argv[2]:
            print(json.dumps({'slug': slug, 'via': block, 'from': sys.argv[2]},
                             ensure_ascii=False))
PYREC
    done
    # One card per neighbour, however many winners pointed at it.
    python3 -I -c 'import json,sys
seen = []
for line in open(sys.argv[1]):
    s = json.loads(line)["slug"]
    if s not in seen: seen.append(s)
print("\n".join(seen))' "$D/rec.jsonl" > "$D/slugs.txt"
    i=0
    while read -r slug; do
      [ -n "$slug" ] || continue
      curl -sS "$BASE/api/products/$slug" > "$D/n-$i.json" || true
      id=$(python3 -I -c 'import json,sys
try: print(json.load(open(sys.argv[1])).get("id") or "")
except Exception: print("")' "$D/n-$i.json")
      [ -n "$id" ] && aget "admin/products/$id" > "$D/na-$i.json" || true
      i=$((i + 1))
    done < "$D/slugs.txt"
    python3 -I - "$D" <<'PYSUM'
import json, pathlib, sys
d = pathlib.Path(sys.argv[1])
# Specs that tell a buyer nothing — the same filter as `cards`.
PAPER = {'штрихкод', 'производитель', 'импортер/продавец', 'поставщик', 'код',
         'бренд', 'вес', 'единица измерения', 'артикул', 'гарантия'}
links = [json.loads(l) for l in (d / 'rec.jsonl').read_text().splitlines() if l]
order = [s for s in (d / 'slugs.txt').read_text().splitlines() if s]
def load(name):
    try: return json.loads((d / name).read_text() or '{}')
    except Exception: return {}
out = []
for i, slug in enumerate(order):
    card, adm = load(f'n-{i}.json'), load(f'na-{i}.json')
    mine = [r for r in links if r['slug'] == slug]
    via = sorted({r['via'] for r in mine})
    frm = sorted({r['from'] for r in mine})
    if not card.get('id'):
        out.append({'slug': slug, 'via': via, 'from': frm,
                    'missing': ['карточка не прочитана']})
        continue
    specs = card.get('productSpecs') or []
    short, full = card.get('descriptionShort') or '', card.get('descriptionFull') or ''
    title, desc = card.get('seoTitle') or '', card.get('seoDescription') or ''
    name = (card.get('name') or '').strip()
    missing = []
    if not short.strip(): missing.append('descriptionShort')
    if not full.strip(): missing.append('descriptionFull')
    # A seoTitle equal to the name is stored but counts as nothing.
    if not title.strip() or title.strip() == name: missing.append('seoTitle')
    if not desc.strip(): missing.append('seoDescription')
    if not (card.get('images') or []): missing.append('фото')
    out.append({
        'slug': slug, 'id': card.get('id'), 'name': card.get('name'),
        'via': via, 'from': frm,
        'stock': card.get('stockStatus'), 'price': card.get('priceValue'),
        'images': len(card.get('images') or []),
        'buyerSpecs': len([s for s in specs
                           if (s.get('name') or '').strip().lower() not in PAPER]),
        'shortLen': len(short), 'fullLen': len(full),
        'listingRank': card.get('listingRank'),
        'locked': adm.get('lockedFields'), 'aiLocked': adm.get('aiLockedFields'),
        'missing': missing,
    })
# Most to gain first: the cards missing the most, in stock before out of it.
out.sort(key=lambda r: (-len(r.get('missing') or []), r.get('stock') != 'in_stock'))
print(json.dumps(out, ensure_ascii=False, indent=1))
PYSUM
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
