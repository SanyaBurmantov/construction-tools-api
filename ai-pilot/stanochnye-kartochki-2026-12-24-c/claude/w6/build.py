"""Тексты волны 6: <пачка>.txt (id8 | кратко | seoTitle | seoDescription, ниже абзацы) → out-<пачка>.json."""
import json, pathlib, sys
here = pathlib.Path(__file__).parent
for batch in sys.argv[1:]:
    cards = {c['id'][:8]: c for c in json.loads((here.parent.parent / f'batches/{batch}.json').read_text())}
    out = []
    fixes = here / f'{batch}.fix'
    fix = {line.split('|')[0]: line.split('|')[1:] for line in fixes.read_text().splitlines()} if fixes.exists() else {}
    for block in (here / f'{batch}.txt').read_text().strip().split('\n@'):
        head, *paragraphs = block.lstrip('@').strip().split('\n')
        key, short, title, description = [part.strip() for part in head.split('|')]
        card = cards.pop(key)
        if key in fix:
            description = fix[key][0]
            paragraphs[-1] += ' ' + fix[key][1]
        description += ' Оплата по безналу для организаций.'
        out.append(dict(id=card['id'], slug=card['slug'], descriptionShort=short,
                        descriptionFull='\n\n'.join(p.strip() for p in paragraphs if p.strip()),
                        seoTitle=title, seoDescription=description))
    (here / f'out-{batch}.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(batch, len(out), 'без текста:', [c['name'] for c in cards.values()])
