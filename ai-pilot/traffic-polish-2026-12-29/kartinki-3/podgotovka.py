"""assign.json без отбракованного -> assign-final.json. Брак: pilka-sab-der (крупный зуб, а пилки по дереву с гвоздями)."""
import json, pathlib
H = pathlib.Path(__file__).resolve().parent; BRAK = {'pilka-sab-der'}
a = {i: k for i, k in json.load(open(H/'assign.json')).items() if k not in BRAK and (H/f'img/{k}.png').exists()}
json.dump(a, open(H/'assign-final.json', 'w'), indent=0); print(len(a), 'товаров', len(set(a.values())), 'картинок')
