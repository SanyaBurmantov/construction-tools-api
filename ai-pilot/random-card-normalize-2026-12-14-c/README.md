# 10 случайных карточек · 14 декабря 2026

Опубликовано на gost.by 14.12.2026: краткое и полное описание, SEO-заголовок и метаописание,
флаг «изменено ИИ» на всех четырёх полях. Отбор — `export.js core 30 2026-12-14-r10`, из 30
оставлены карточки с фото и ≥ 3 характеристиками (22), из них взяты 10 разных.

| Карточка | Полное, знаков |
| --- | ---: |
| [Алмазный круг 125х22 мм турбо-сегментный GEPARD](https://gost.by/product/almaznyi-krug-125h22-mm-turbo-segmentnyi-gepard-gp0817-125) | 1084 |
| [Торцовочная пила комбинированная MAKITA LH 1040 в кор.](https://gost.by/product/torcovochnaya-pila-kombinirovannaya-makita-lh-1040-v-kor-lh1040) | 1074 |
| [Головка ударная Milwaukee 1/2" Shockwave HEX10 (4932478066)](https://gost.by/product/golovka-udarnaya-milwaukee-1-2-shockwave-hex10-4932478066) | 967 |
| [Станок шиномонтажный Nordberg 4638E полуавтомат 220В](https://gost.by/product/stanok-shinomontazhnyi-nordberg-4638e-poluavtomat-220v) | 1038 |
| [Licota F6046 Головка торцевая 12гр. 3/4" 46 мм](https://gost.by/product/licota-f6046-golovka-torcevaya-12gr-3-4-46-mm) | 962 |
| [Рулетка 10м/25мм STARTUL STANDART (ST3110-1025)](https://gost.by/product/ruletka-10m-25mm-startul-standart-st3110-1025) | 938 |
| [Ключ комбинированный 11 мм МАСТАК 021-10011H](https://gost.by/product/klyuch-kombinirovannyi-11-mm-mastak-021-10011h) | 961 |
| [Отвертка крестовая усиленная со сквозным стержнем JTC-7624 (PH 3,0х250 мм)](https://gost.by/product/otvertka-krestovaya-usilennaya-so-skvoznym-sterzhnem-jtc-7624-ph-3-0h250-mm) | 873 |
| [Licota E40SFOC Пневморазъём композитный 1/2" внутр. Резьба](https://gost.by/product/licota-e40sfoc-pnevmorazem-kompozitnyi-1-2-vnutr-rezba) | 952 |
| [Вороток шарнирный СТАНКОИМПОРТ CS-12.50.15](https://gost.by/product/vorotok-sharnirnyi-stankoimport-cs-12-50-15) | 951 |

## Отложено

**Кран шаровый 1 1/4" LD (LD.47.122.1.32.M02)**: в названии «нар.-вн.», в характеристиках
«внутренняя – внутренняя»; официальной страницы по артикулу нет, у LD Pride «вн.-нар.» —
другой артикул, 47.123.2.32.M02 (https://www.vseinstrumenti.ru/product/kran-sharovoj-latunnyj-ld-pride-47-32-v-n-r-du-32-ru-25-rychag-stalnoj-s-birkoj-ld-47-123-2-32-m02-26283283/).
Вид присоединения решает, подойдёт ли кран, — карточка ждёт выяснения.

## Сверка

- Milwaukee 4932478066 — по артикулу ничего не найдено; по фото (надпись «10mm» на корпусе)
  это ударная головка со вставкой-шестигранником 10 мм, а не головка под гайку на 10.
- Licota E40SFOC — профиль разъёма нигде не подтверждён; в тексте не назван, вместо него совет
  сверить штекер.
- Makita LH1040 — официального списка комплектации не найдено; комплект в тексте не описан.

## Проверки

`check.ts` 10/10 pass. Предупреждения прочитаны: общие цифры (30° у 12-гранника, PH2, брус
100×100, заходы по 15–20 с при сухом резе) и 65 г = «Вес 0.065» из характеристик. Очередь ИИ:
216 задач, активных нет. Запись — `apply.js`, сначала одна карточка и её HTML, затем остальные;
на проде 10/10 полей совпали, флаг ИИ на всех.
Откат: `node .claude/skills/claude-edit-products/scripts/https/apply.js cards.json rollback.json --rollback`.
