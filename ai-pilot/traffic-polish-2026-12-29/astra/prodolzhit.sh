#!/bin/bash
# Лимит Антигравити сбрасывается около 11:43 29.12: дождаться и продолжить вычитку двумя потоками.
cd "$(dirname "$0")"; T=$(date -d '2026-12-29 11:45' +%s); while [ $(date +%s) -lt $T ] || pgrep -f 'bash agy.sh' >/dev/null; do sleep 60; done
python3 - <<'P'
import os, re
for n in '01':
    f = f'agy-{n}.log'; s = open(f).read()
    # пачки, у которых вычитка оборвалась лимитом, снова ставим в очередь
    s = re.sub(r'(== \S+) (proverka|dannye) (\w+)$', lambda m: m[0] if os.path.exists(('zamechaniya-' if m[2] == 'proverka' else 'dannye-') + m[3] + '.md') else m[0] + ' (оборвано)', s, flags=re.M)
    open(f, 'w').write(s)
P
bash agy.sh 0 & bash agy.sh 1 & wait
