# Ещё 10 случайных карточек · 14 декабря 2026

Опубликовано на gost.by 14.12.2026: краткое и полное описание, SEO-заголовок и метаописание,
флаг «изменено ИИ» на всех четырёх полях. Отбор — `export.js core 30 2026-12-14-r10b`, из 30
оставлены карточки с фото и ≥ 3 характеристиками (21), из них взяты 10 разных.

| Карточка | Полное, знаков |
| --- | ---: |
| [Цилиндр гидравлический двойного действия Forsage F-YG25050S](https://gost.by/product/cilindr-gidravlicheskii-dvoinogo-deistviya-forsage-f-yg25050s) | 1052 |
| [Набор ключей Г-образных 6-гранных длинных, 8пр.(7-14мм)в пластиковом держателе](https://gost.by/product/nabor-klyuchei-g-obraznyh-6-grannyh-dlinnyh-8pr-7-14mm-v-plastikovom-derzhatele) | 977 |
| [Клещи переставные 250мм EXPERT STARTUL (SE4230-25)](https://gost.by/product/kleshchi-perestavnye-250mm-expert-startul-se4230-25) | 916 |
| [Метчики ручные GARWIN INDUSTRIAL GM-TF180100 (Mf18x1,0, DIN 2181, HSS, 6H, комплект из 2 штук)](https://gost.by/product/metchiki-ruchnye-garwin-industrial-gm-tf180100-mf18x1-0-din-2181-hss-6h-komplekt-iz-2-shtuk) | 1105 |
| [Термоклеевой пистолет P.I.T. PEC100-C](https://gost.by/product/termokleevoi-pistolet-p-i-t-pec100-c) | 1050 |
| [Заклепочник для вытяжных заклепок 2,4-4,8 мм. VR50286](https://gost.by/product/zaklepochnik-dlya-vytyazhnyh-zaklepok-2-4-4-8-mm-vr50286) | 980 |
| [Архивный металлический стеллаж СТФ 765-2,0](https://gost.by/product/arhivnyi-metallicheskii-stellazh-stf-765-2-0) | 1006 |
| [Набор фиксаторов валов Mercedes-Benz M271 Vertul VR50655](https://gost.by/product/nabor-fiksatorov-valov-mercedes-benz-m271-vertul-vr50655) | 1055 |
| [Молоток P.I.T. HHAM01-M500 0.5кг](https://gost.by/product/molotok-p-i-t-hham01-m500-0-5kg) | 942 |
| [Головка торцевая глубокая шестигранная 1/2" 27 мм TOLSEN TT16577](https://gost.by/product/golovka-torcevaya-glubokaya-shestigrannaya-1-2-27-mm-tolsen-tt16577) | 882 |

## Сверка

- Стеллаж СТФ 765-2,0 — нагрузка на полку в данных 145 и 150 кг; в тексте 145 кг из технических
  данных (меньшая).
- Vertul VR50655 — страницы производителя не найдено; состав — перечень из данных карточки с
  номерами Mercedes, без слов о полноте комплекта.

## Проверки

`check.ts` 10/10 pass. Сайт считает «лучш…» превосходной степенью, а в SEO-полях принимает
только обозначение из данных (`Mf18×1,0`, не `M18×1,0`) — исправлено до записи. Предупреждения
прочитаны: шаг M18×2,5, отверстие +0,1 мм под заклёпку, 12-гранная головка для сравнения, 1,6 л
из кода мотора E16ML. Очередь ИИ: 216 задач, активных нет. Запись — `apply.js`, сначала одна
карточка, затем остальные; на проде 10/10 полей совпали, флаг ИИ на всех. Страницы обновляются
через кэш (s-maxage 900).
Откат: `node .claude/skills/claude-edit-products/scripts/https/apply.js cards.json rollback.json --rollback`.
