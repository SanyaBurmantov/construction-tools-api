#!/usr/bin/env python3
"""Рисует схемы инструмента для карточек без фото → frontend/public/schemes/*.svg.

Какая схема к какому названию — frontend/app/utils/product-scheme.ts.
Размеров в рисунке нет: места для них уходят в scheme-dims.ts, а числа
подставляет карточка из названия товара (scheme-sizes.ts). Подпись «L» вместо
числа покупателю ничего не говорит.
Запуск: python3 scripts/draw-schemes.py
"""
import json
import math
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'frontend'
OUT = ROOT / 'public/schemes'
DIMS = ROOT / 'app/utils/scheme-dims.ts'
VIEW_BOX = '-45 0 590 480'
STEEL, DARK, LIGHT = '#dbe2ea', '#b6c1ce', '#eef2f6'
CARBIDE, LINE, DIM = '#f0b23e', '#334155', '#2563eb'


def pts(points):
    return ' '.join(f'{round(x, 1)},{round(y, 1)}' for x, y in points)


def poly(points, fill=STEEL, w=4):
    return f'<polygon points="{pts(points)}" fill="{fill}" stroke="{LINE}" stroke-width="{w}" stroke-linejoin="round"/>'


def rect(x, y, w, h, fill=STEEL, r=0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{LINE}" stroke-width="4"/>'


def circle(x, y, r, fill=STEEL, w=4):
    return f'<circle cx="{round(x, 1)}" cy="{round(y, 1)}" r="{r}" fill="{fill}" stroke="{LINE}" stroke-width="{w}"/>'


def path(d, fill='none', w=4, color=LINE):
    return f'<path d="{d}" fill="{fill}" stroke="{color}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"/>'


def line(x1, y1, x2, y2, w=3, color=LINE):
    return path(f'M{round(x1, 1)} {round(y1, 1)}L{round(x2, 1)} {round(y2, 1)}', w=w, color=color)


def text(x, y, value):
    return (f'<text x="{x}" y="{y}" font-family="Arial,sans-serif" font-size="30" font-weight="700" '
            f'text-anchor="middle" fill="{DIM}">{value}</text>')


def label(x, y, key, anchor='middle', d=''):
    """Место под размер key: в файл схемы не попадает, см. конец скрипта."""
    return f'<dim>{json.dumps(dict(key=key, x=x, y=y, anchor=anchor, d=d))}</dim>'


def dim_h(x1, x2, y, key):
    """Размер по горизонтали со стрелками."""
    return label((x1 + x2) / 2, y - 10, key, d=(
        f'M{x1} {y}H{x2}M{x1 + 10} {y - 6}L{x1} {y}L{x1 + 10} {y + 6}M{x2 - 10} {y - 6}L{x2} {y}L{x2 - 10} {y + 6}'))


def dim_v(x, y1, y2, key, left=False):
    return label(x - 10 if left else x + 10, (y1 + y2) / 2 + 10, key, 'end' if left else 'start', (
        f'M{x} {y1}V{y2}M{x - 6} {y1 + 10}L{x} {y1}L{x + 6} {y1 + 10}M{x - 6} {y2 - 10}L{x} {y2}L{x + 6} {y2 - 10}'))


def leader(x, y, tx, ty, key):
    """Выноска: линия от точки (x, y) к подписи над полкой."""
    end = tx + 90 if tx >= x else tx - 90
    return label((tx + end) / 2, ty - 8, key, d=f'M{x} {y}L{tx} {ty}H{end}')


def spiral(x1, x2, y1, y2, step=44, lean=34):
    """Винтовые канавки на цилиндре."""
    out, x = '', x1
    while x + lean <= x2:
        out += path(f'M{x} {y2}C{x + lean * .3} {y2 - (y2 - y1) * .2} {x + lean * .7} {y1 + (y2 - y1) * .2} {x + lean} {y1}', w=4)
        x += step
    return out


def threads(x1, x2, y1, y2, step=13):
    out, x = '', x1
    while x <= x2:
        out += line(x, y1, x - 5, y2, 2.5)
        x += step
    return out


S = {}

# --- Резцы: вид сверху и сечение державки
def cutter(body, tip, extra=''):
    side = rect(70, 345, 70, 90) + dim_v(168, 345, 435, 'H') + dim_h(70, 140, 330, 'B')
    return poly(body) + poly(tip, CARBIDE) + dim_h(50, 430, 80, 'L') + side + extra


S['rezec-otreznoi'] = cutter(
    [(430, 150), (430, 250), (190, 250), (165, 215), (60, 215), (60, 178), (165, 178), (190, 150)],
    [(50, 174), (100, 178), (100, 215), (50, 219)])
S['rezec-prohodnoi-pryamoi'] = cutter(
    [(430, 150), (430, 250), (100, 250), (50, 200), (95, 150)],
    [(50, 200), (95, 150), (150, 150), (122, 222), (90, 241)])
S['rezec-prohodnoi-otognutyi'] = cutter(
    [(430, 140), (430, 230), (210, 230), (120, 300), (60, 225), (170, 140)],
    [(120, 300), (60, 225), (92, 200), (152, 275)])
S['rezec-prohodnoi-upornyi'] = cutter(
    [(430, 140), (430, 230), (215, 230), (130, 290), (50, 290), (100, 210), (180, 140)],
    [(50, 290), (130, 290), (150, 276), (106, 216), (96, 216)])
S['rezec-podreznoi'] = cutter(
    [(430, 150), (430, 240), (205, 240), (130, 300), (52, 265), (165, 150)],
    [(130, 300), (52, 265), (80, 236), (158, 278)])
S['rezec-chistovoi'] = cutter(
    [(430, 150), (430, 250), (190, 250), (150, 275), (60, 275), (60, 125), (150, 125), (190, 150)],
    [(50, 125), (100, 125), (100, 275), (50, 275)])
S['rezec-rezbovoi'] = cutter(
    [(430, 150), (430, 250), (170, 250), (120, 228), (50, 200), (120, 172), (170, 150)],
    [(50, 200), (118, 170), (118, 230)])


def boring(tip):
    return (rect(270, 150, 160, 100) + poly([(270, 172), (270, 228), (95, 228), (62, 262), (50, 262), (62, 172)])
            + poly(tip, CARBIDE) + dim_h(50, 430, 80, 'L') + rect(70, 345, 90, 90) + dim_v(188, 345, 435, 'H'))


S['rezec-rastochnoi'] = boring([(46, 266), (54, 214), (92, 214), (92, 232), (64, 266)])
S['rezec-rezbovoi-vnutrennii'] = boring([(68, 284), (48, 224), (96, 224)])
S['nozh-frezy'] = (poly([(150, 90), (330, 90), (330, 390), (150, 390)]) + poly([(150, 90), (225, 90), (205, 220), (150, 220)], CARBIDE)
                   + ''.join(line(330, y, 312, y, 3) for y in range(110, 390, 20)) + dim_v(362, 90, 390, 'L') + dim_h(150, 330, 430, 'H'))


# --- Пластины: форма по ISO 1832, вершина слева снизу
def rounded(points, r):
    d, n = '', len(points)
    for i, p in enumerate(points):
        a, b = points[i - 1], points[(i + 1) % n]
        def toward(q):
            k = math.dist(p, q)
            return p[0] + (q[0] - p[0]) * r / k, p[1] + (q[1] - p[1]) * r / k
        s, e = toward(a), toward(b)
        d += f'{"M" if i == 0 else "L"}{s[0]:.1f} {s[1]:.1f}Q{p[0]:.1f} {p[1]:.1f} {e[0]:.1f} {e[1]:.1f}'
    return d + 'Z'


def insert(points, shape, radius):
    def scale(k):
        return [(240 + (x - 240) * k, 215 + (y - 215) * k) for x, y in points]
    return (path(rounded(points, 20), CARBIDE) + path(rounded(scale(.8), 14), '#f7cf7f', 2.5)
            + circle(240, 215, 38, '#fff') + text(240, 434, shape) + label(240, 468, 'plate') + leader(*radius, 'R'))


def rhombus(angle, r=128):
    """Ромб с вписанной окружностью радиуса r."""
    a = math.radians(angle / 2)
    x, y = r / math.sin(a), r / math.cos(a)
    return [(240 - x, 215), (240, 215 - y), (240 + x, 215), (240, 215 + y)]


def regular(n, r, turn):
    return [(240 + r * math.cos(math.radians(turn + 360 / n * i)), 215 + r * math.sin(math.radians(turn + 360 / n * i))) for i in range(n)]


S['plastina-c'] = insert(rhombus(80, 118), 'Ромб 80°', (64, 208, 40, 110))
S['plastina-d'] = insert(rhombus(55, 92), 'Ромб 55°', (50, 208, 60, 110))
S['plastina-v'] = insert(rhombus(35, 62), 'Ромб 35°', (44, 208, 60, 120))
S['plastina-s'] = insert(regular(4, 185, 45), 'Квадрат', (114, 90, 80, 45))
S['plastina-t'] = insert([(x, y + 20) for x, y in regular(3, 200, -90)], 'Треугольник', (248, 48, 300, 60))
S['plastina-w'] = insert([p for i in range(3) for p in (
    (240 + 180 * math.cos(math.radians(-90 + 120 * i)), 215 + 180 * math.sin(math.radians(-90 + 120 * i))),
    (240 + 128 * math.cos(math.radians(-30 + 120 * i)), 215 + 128 * math.sin(math.radians(-30 + 120 * i))))], 'Тригон 80°', (248, 44, 310, 55))
S['plastina-r'] = circle(240, 215, 150, CARBIDE) + circle(240, 215, 118, '#f7cf7f', 2.5) + circle(240, 215, 38, '#fff') + dim_h(90, 390, 408, 'D') + text(240, 440, 'Круглая') + label(240, 470, 'plate')
S['plastina-rezbovaya'] = (path(rounded([(x, y + 20) for x, y in regular(3, 190, -90)], 10), CARBIDE)
                           + ''.join(poly([(240 + 190 * math.cos(t) * k1, 235 + 190 * math.sin(t) * k1) for t, k1 in
                                           ((a - .13, .93), (a, 1.16), (a + .13, .93))], '#f7cf7f', 3)
                                     for a in (math.radians(-90), math.radians(30), math.radians(150)))
                           + circle(240, 235, 38, '#fff') + text(240, 440, 'Резьбовая') + label(240, 470, 'pitch'))
S['plastina-otreznaya'] = (poly([(80, 170), (120, 160), (150, 185), (330, 185), (360, 160), (400, 170), (400, 260), (80, 260)], CARBIDE)
                           + line(150, 185, 150, 260) + line(330, 185, 330, 260) + poly([(200, 310), (280, 310), (272, 390), (208, 390)], CARBIDE)
                           + dim_h(200, 280, 300, 'width'))

# --- Державки
S['derzhavka'] = (poly([(440, 165), (440, 265), (190, 265), (120, 300), (60, 268), (110, 190), (170, 165)])
                  + poly([(46, 282), (62, 206), (138, 222), (122, 298)], CARBIDE) + circle(92, 252, 13, '#fff') + dim_h(46, 440, 100, 'L')
                  + rect(330, 330, 90, 90) + dim_v(448, 330, 420, 'H') + dim_h(330, 420, 318, 'B'))
S['derzhavka-rastochnaya'] = (rect(130, 185, 310, 80, r=8) + line(180, 200, 440, 200, 2.5) + poly([(130, 185), (130, 265), (80, 285), (60, 262), (80, 185)])
                              + poly([(46, 296), (56, 238), (112, 248), (102, 304)], CARBIDE) + circle(80, 272, 9, '#fff') + dim_h(46, 440, 120, 'L')
                              + circle(370, 375, 45) + dim_h(325, 415, 464, 'd'))
S['derzhavka-otreznaya'] = (poly([(440, 165), (440, 275), (200, 275), (200, 240), (70, 240), (70, 205), (200, 205), (200, 165)])
                            + poly([(46, 196), (110, 201), (110, 219), (50, 219)], CARBIDE) + circle(230, 192, 10, '#fff') + dim_h(46, 440, 110, 'L')
                            + label(130, 290, 'width') + rect(330, 330, 90, 90) + dim_v(448, 330, 420, 'H') + dim_h(330, 420, 318, 'B'))
S['derzhavka-rezbovaya'] = (poly([(440, 165), (440, 265), (150, 265), (90, 240), (90, 190), (150, 165)])
                            + poly([(46, 215), (128, 170), (128, 260)], CARBIDE) + circle(100, 215, 12, '#fff') + dim_h(46, 440, 110, 'L')
                            + rect(330, 330, 90, 90) + dim_v(448, 330, 420, 'H') + dim_h(330, 420, 318, 'B'))


# --- Осевой инструмент: режущая часть слева
def twist(tip, y1, y2, x2):
    mid = (y1 + y2) / 2
    return poly([(40, mid), (40 + tip, y1), (x2, y1), (x2, y2), (40 + tip, y2)]) + spiral(48 + tip, x2, y1, y2)


S['sverlo'] = twist(26, 205, 265, 300) + rect(300, 209, 140, 52) + dim_h(40, 300, 340, 'l') + dim_h(40, 440, 400, 'L') + dim_v(456, 209, 261, 'd') + leader(150, 205, 180, 160, 'D')
S['sverlo-konus'] = (twist(26, 200, 270, 270) + poly([(270, 190), (420, 206), (420, 264), (270, 280)]) + rect(420, 219, 24, 32)
                     + dim_h(40, 270, 340, 'l') + dim_h(40, 444, 400, 'L') + label(355, 170, 'cone') + leader(130, 200, 150, 160, 'D'))
S['sverlo-centrovochnoe'] = (poly([(60, 235), (72, 220), (120, 220), (160, 185), (320, 185), (360, 220), (408, 220), (420, 235), (408, 250), (360, 250), (320, 285), (160, 285), (120, 250), (72, 250)])
                             + path('M84 250C100 236 140 210 196 185M396 220C380 234 340 260 284 285') + dim_v(440, 185, 285, 'd') + leader(96, 220, 60, 160, 'D'))
S['sverlo-koronchatoe'] = (rect(60, 165, 250, 140) + ''.join(poly([(60, y), (38, y + 8), (60, y + 26)], CARBIDE) for y in (167, 205, 243, 277))
                           + spiral(70, 300, 165, 305, 62, 56) + rect(310, 185, 120, 100) + poly([(345, 185), (400, 185), (392, 202), (353, 202)], DARK)
                           + dim_h(38, 310, 360, 'l') + text(372, 166, 'Weldon') + leader(160, 165, 180, 130, 'D'))
S['sverlo-korpusnoe'] = (poly([(60, 185), (290, 185), (290, 285), (60, 285)]) + path('M60 215C130 200 190 285 290 262M130 185C170 190 220 240 290 232')
                         + poly([(42, 176), (92, 180), (92, 222), (46, 226)], CARBIDE) + circle(69, 201, 7, '#fff')
                         + poly([(42, 240), (88, 236), (92, 276), (48, 282)], CARBIDE) + circle(69, 259, 7, '#fff')
                         + rect(290, 160, 26, 150, DARK) + rect(316, 190, 124, 90) + poly([(350, 190), (405, 190), (398, 204), (357, 204)], DARK)
                         + dim_h(42, 290, 360, 'l') + leader(66, 180, 50, 130, 'plate') + leader(200, 185, 220, 130, 'D') + dim_v(456, 190, 280, 'd'))
S['bur-sds'] = (twist(20, 212, 258, 330) + poly([(32, 235), (50, 204), (74, 204), (74, 266), (50, 266)], CARBIDE) + rect(330, 206, 110, 58)
                + rect(352, 214, 34, 14, DARK, 6) + rect(396, 240, 34, 14, DARK, 6) + dim_h(32, 440, 330, 'L') + text(385, 190, 'SDS') + leader(150, 212, 180, 165, 'D'))
S['metchik'] = (poly([(50, 212), (90, 200), (230, 200), (230, 270), (90, 270), (50, 258)]) + threads(92, 228, 200, 270)
                + path('M58 236L250 236', w=9, color=DARK) + rect(230, 212, 150, 46) + rect(380, 218, 56, 34, DARK)
                + label(160, 175, 'thread'))
S['plashka'] = (circle(240, 225, 160) + ''.join(circle(240 + 72 * math.cos(math.radians(a)), 225 + 72 * math.sin(math.radians(a)), 34, '#fff') for a in (45, 135, 225, 315))
                + circle(240, 225, 46, '#fff') + ''.join(circle(240 + 160 * math.cos(math.radians(a)), 225 + 160 * math.sin(math.radians(a)), 9, DARK) for a in (0, 90, 180, 270))
                + dim_h(80, 400, 440, 'D') + label(240, 45, 'thread'))
S['razvertka'] = (poly([(50, 214), (64, 205), (250, 205), (250, 265), (64, 265), (50, 256)]) + ''.join(line(60, y, 250, y, 3) for y in (219, 235, 251))
                  + rect(250, 214, 140, 42) + rect(390, 220, 46, 30, DARK) + leader(150, 205, 180, 160, 'D'))
S['zenkovka'] = (poly([(60, 235), (170, 145), (220, 145), (220, 325), (170, 325)]) + path('M60 235C110 205 160 190 220 195M60 235C110 265 160 285 220 282')
                 + rect(220, 205, 210, 60) + dim_v(30, 145, 325, 'D', left=True) + label(70, 160, 'angle') + label(355, 190, 'cone'))


def mill(tip):
    return tip + spiral(66, 230, 195, 275, 40, 38) + rect(230, 200, 210, 70) + dim_h(50, 230, 340, 'l') + dim_h(50, 440, 400, 'L') + dim_v(456, 200, 270, 'd') + leader(140, 195, 170, 150, 'D') + label(350, 185, 'cone')


S['freza-koncevaya'] = mill(rect(50, 195, 180, 80))
S['freza-sfericheskaya'] = mill(path('M230 195H90A40 40 0 0 0 90 275H230Z', STEEL))


# Формы борфрез A–N: контур головки (хвостовик справа), её левый край, точка выноски диаметра.
BURRS = {
    'a': ('M40 190H210V280H40Z', 40, (125, 190)),
    'b': ('M40 190H210V280H40Z', 40, (125, 190)),
    'c': ('M210 190H85A45 45 0 0 0 85 280H210Z', 40, (140, 190)),
    'd': ('M210 212A58 58 0 1 0 210 258Z', 98, (152, 177)),
    'e': ('M210 215C180 180 60 165 40 235C60 305 180 290 210 255Z', 40, (125, 184)),
    'f': ('M210 190C150 188 90 200 52 217A19 19 0 0 0 52 253C90 270 150 282 210 280Z', 42, (185, 190)),
    'g': ('M210 190C150 188 85 205 40 235C85 265 150 282 210 280Z', 40, (185, 190)),
    'h': ('M210 208C170 172 105 180 40 235C105 290 170 298 210 262Z', 40, (150, 184)),
    'j': ('M210 180L115 235L210 290Z', 115, (205, 183)),
    'k': ('M210 175L150 235L210 295Z', 150, (205, 180)),
    'l': ('M210 188L58 216A19 19 0 0 0 58 254L210 282Z', 40, (185, 193)),
    'm': ('M210 190L40 235L210 280Z', 40, (185, 197)),
    'n': ('M60 180V290L210 260V210Z', 60, (75, 183)),
}


def burr(shape, single=False):
    """Насечка: двойная — крестом, одинарная (SC) — в одну сторону."""
    outline, x1, top = BURRS[shape]
    cuts = ''.join(line(x, 310, x + 70, 160, 2.5) + ('' if single else line(x + 70, 310, x, 160, 2.5)) for x in range(-20, 210, 22))
    end = ''.join(line(x1 - 9, y, x1, y, 4) for y in range(197, 280, 15)) if shape == 'b' else ''
    return (f'<clipPath id="head"><path d="{outline}"/></clipPath>' + path(outline, CARBIDE) + f'<g clip-path="url(#head)">{cuts}</g>'
            + path(outline) + end + rect(210, 215, 230, 40) + dim_h(x1, 210, 340, 'l') + dim_v(456, 215, 255, 'd')
            + leader(*top, top[0] + 30, 135, 'D'))


for shape in BURRS:
    S[f'borfreza-{shape}'] = burr(shape)
    S[f'borfreza-{shape}-sc'] = burr(shape, single=True)


def disc(teeth, r=165, hole=48):
    ring = []
    for i in range(teeth):
        a = 2 * math.pi * i / teeth
        ring += [(240 + r * math.cos(a), 225 + r * math.sin(a)),
                 (240 + (r - 20) * math.cos(a + .04), 225 + (r - 20) * math.sin(a + .04))]
    return poly(ring) + circle(240, 225, hole + 28, LIGHT, 2.5) + circle(240, 225, hole, '#fff') + rect(232, 225 - hole - 14, 16, 16, '#fff')


S['freza-diskovaya'] = disc(26) + dim_h(75, 405, 440, 'D') + label(240, 235, 'd') + label(240, 42, 'width')
S['freza-korpusnaya'] = (poly([(130, 110), (350, 110), (390, 300), (90, 300)]) + rect(200, 80, 80, 30, DARK)
                         + ''.join(poly([(x, 262), (x + 46, 262), (x + 46, 318), (x, 318)], CARBIDE) + circle(x + 23, 290, 7, '#fff') for x in (96, 217, 338))
                         + dim_h(90, 390, 380, 'D') + dim_h(200, 280, 64, 'd'))
S['koronka'] = (rect(110, 150, 210, 170) + ''.join(poly([(110, y), (84, y + 12), (110, y + 24)], CARBIDE) for y in range(152, 310, 28))
                + rect(190, 200, 80, 26, '#fff', 13) + rect(320, 210, 110, 50) + path('M300 235H40L28 235', w=8) + leader(200, 150, 220, 105, 'D'))


# --- Оправки и патроны: конус 7:24 справа
def taper(head):
    return (head + rect(205, 140, 40, 190, DARK) + rect(217, 140, 16, 190, STEEL) + poly([(245, 165), (400, 205), (400, 265), (245, 305)])
            + rect(400, 215, 22, 40, DARK) + poly([(422, 210), (450, 220), (450, 250), (422, 260)], DARK) + label(330, 360, 'cone') + label(110, 125, 'seat') + dim_h(46, 245, 410, 'L'))


S['patron-cangovyi'] = taper(rect(110, 185, 95, 100) + rect(60, 175, 60, 120, DARK, 6) + poly([(46, 205), (60, 200), (60, 270), (46, 265)], CARBIDE)
                             + ''.join(line(68, y, 112, y, 2.5) for y in (195, 215, 235, 255, 275)))
S['opravka-weldon'] = taper(rect(60, 170, 145, 130) + rect(110, 148, 40, 34, DARK) + line(120, 148, 140, 148, 6) + rect(60, 212, 100, 46, '#fff'))
S['opravka-torcevaya'] = taper(rect(110, 165, 95, 140) + rect(60, 208, 50, 54) + rect(96, 178, 20, 22, DARK) + rect(96, 270, 20, 22, DARK) + rect(46, 200, 16, 70, DARK))
S['opravka'] = taper(rect(90, 190, 115, 90) + poly([(50, 205), (90, 200), (90, 270), (50, 265)]))
S['rastochnaya-golovka'] = (rect(260, 170, 150, 130) + rect(180, 140, 80, 190) + poly([(180, 160), (110, 130), (90, 130), (90, 175), (180, 205)])
                            + poly([(74, 118), (110, 124), (106, 160), (78, 156)], CARBIDE) + circle(335, 235, 28, LIGHT) + line(335, 235, 335, 212, 4)
                            + label(110, 95, 'range') + label(335, 340, 'seat') + line(40, 235, 440, 235, 1.5, DIM))
S['canga'] = (poly([(90, 165), (130, 145), (150, 145), (150, 160), (170, 160), (170, 145), (390, 185), (390, 285), (170, 325), (170, 310), (150, 310), (150, 325), (130, 325), (90, 305)])
              + ''.join(line(90, y, 330, y, 3) for y in (200, 235, 270)) + leader(92, 217, 60, 110, 'd') + label(270, 370, 'seat'))
S['patron-tokarnyi'] = (circle(240, 225, 170) + circle(240, 225, 40, '#fff')
                        + ''.join(f'<g transform="rotate({a} 240 225)">' + rect(212, 72, 56, 118, DARK) + line(212, 105, 268, 105) + line(212, 140, 268, 140) + '</g>' for a in (0, 120, 240))
                        + dim_h(70, 410, 440, 'D'))
S['vtulka-cilindr'] = (rect(90, 150, 26, 160, DARK) + rect(116, 170, 270, 120) + rect(90, 200, 296, 60, '#fff')
                       + label(240, 240, 'd') + dim_v(402, 170, 290, 'D'))
S['patron-tokarnyi-4'] = (circle(240, 225, 170) + circle(240, 225, 40, '#fff')
                          + ''.join(f'<g transform="rotate({a} 240 225)">' + rect(212, 72, 56, 118, DARK) + line(212, 105, 268, 105) + line(212, 140, 268, 140) + '</g>' for a in (0, 90, 180, 270))
                          + dim_h(70, 410, 440, 'D'))
S['kulachki'] = ''.join(f'<g transform="translate({x} 0)">' + poly([(60, 330), (60, 250), (90, 250), (90, 190), (120, 190), (120, 130), (165, 130), (165, 330)])
                        + ''.join(line(60, y, 48, y, 4) for y in (262, 284, 306)) + '</g>' for x in (10, 140, 270)) + line(50, 330, 440, 330, 2) + label(245, 390, 'chuck')
S['patron-sverlilnyi'] = (poly([(120, 160), (300, 160), (300, 310), (120, 310), (70, 262), (70, 208)]) + ''.join(line(210, y, 300, y, 3) for y in range(172, 310, 16))
                          + poly([(40, 214), (70, 208), (70, 228)], DARK) + poly([(40, 256), (70, 262), (70, 242)], DARK) + poly([(300, 192), (420, 206), (420, 264), (300, 278)], LIGHT)
                          + label(365, 170, 'cone') + label(180, 350, 'range'))
S['vtulka'] = (poly([(70, 160), (380, 190), (380, 280), (70, 310)]) + path('M70 195L330 212V258L70 275', LIGHT, 3) + rect(380, 210, 44, 50, DARK)
               + rect(300, 222, 60, 26, '#fff') + dim_h(70, 424, 380, 'L') + label(230, 145, 'cone'))
S['centr'] = (poly([(40, 235), (130, 183), (130, 287)]) + rect(130, 165, 130, 140, STEEL, 8) + line(165, 165, 165, 305) + line(225, 165, 225, 305)
              + poly([(260, 195), (440, 208), (440, 262), (260, 275)]) + label(355, 180, 'cone') + leader(190, 165, 210, 125, 'D'))
S['tiski'] = (rect(60, 300, 330, 60) + rect(80, 170, 80, 130) + rect(250, 170, 70, 130) + rect(160, 180, 14, 60, DARK) + rect(236, 180, 14, 60, DARK)
              + path('M320 255H430', w=14, color=DARK) + path('M430 215V295', w=10) + rect(40, 360, 370, 24, DARK) + label(235, 425, 'jaw'))

# --- Измерительный инструмент
S['shtangencirkul'] = (rect(60, 190, 380, 44, LIGHT) + ''.join(line(x, 190, x, 190 + (20 if i % 5 == 0 else 12), 2.5) for i, x in enumerate(range(140, 436, 12)))
                       + poly([(60, 234), (60, 370), (76, 370), (116, 234)]) + poly([(60, 190), (84, 190), (68, 120)])
                       + rect(122, 180, 110, 70) + poly([(122, 250), (122, 370), (106, 370), (92, 330), (110, 250)], STEEL) + poly([(122, 180), (98, 180), (114, 120)])
                       + ''.join(line(x, 250, x, 234, 2.5) for x in range(136, 230, 13)) + circle(178, 168, 11, DARK) + dim_h(250, 440, 165, 'range'))
S['mikrometr'] = (path('M90 150V250A105 105 0 0 0 300 250V205H262V250A67 67 0 0 1 128 250V150Z', STEEL) + rect(128, 160, 26, 30, DARK) + rect(215, 163, 50, 24, LIGHT)
                  + rect(262, 145, 70, 60) + rect(332, 135, 80, 80, DARK, 4) + rect(412, 158, 28, 34) + ''.join(line(x, 175, x, 165, 2.5) for x in range(272, 330, 10))
                  + line(268, 175, 330, 175, 2.5) + ''.join(line(338, y, 350, y, 2.5) for y in range(145, 210, 12)) + label(195, 232, 'range'))
S['indikator'] = (circle(240, 185, 130, LIGHT) + ''.join(line(240 + 118 * math.cos(math.radians(a)), 185 + 118 * math.sin(math.radians(a)), 240 + 100 * math.cos(math.radians(a)), 185 + 100 * math.sin(math.radians(a)), 3) for a in range(0, 360, 18))
                  + line(240, 185, 300, 110, 6, '#dc2626') + circle(240, 185, 10, LINE) + circle(240, 245, 24, '#fff', 2.5) + rect(224, 315, 32, 70) + rect(233, 385, 14, 40, DARK) + circle(240, 430, 8, CARBIDE) + label(360, 390, 'range'))
S['ugolnik'] = poly([(110, 70), (160, 70), (160, 340), (400, 340), (400, 390), (110, 390)]) + path('M160 300H200V340', w=2.5, color=DIM) + text(230, 300, '90°') + dim_v(75, 70, 390, 'H', left=True) + dim_h(110, 400, 435, 'L')
S['lineika'] = rect(40, 195, 400, 80, LIGHT) + ''.join(line(x, 195, x, 195 + (36 if i % 10 == 0 else 26 if i % 5 == 0 else 16), 2.5) for i, x in enumerate(range(52, 432, 9))) + dim_h(40, 440, 330, 'L')

OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob('*.svg'):
    old.unlink()
dims = {}
for name, body in S.items():
    dims[name] = [json.loads(found) for found in re.findall(r'<dim>(.*?)</dim>', body)]
    body = re.sub(r'<dim>.*?</dim>', '', body)
    (OUT / f'{name}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VIEW_BOX}">{body}</svg>\n')
DIMS.write_text(f'''\
// Создан scripts/draw-schemes.py — руками не править.
export type SchemeDim = {{ key: string; x: number; y: number; anchor: string; d: string }}
export const SCHEME_VIEW_BOX = '{VIEW_BOX}'
export const SCHEME_DIMS: Record<string, SchemeDim[]> = {{
''' + ''.join(f'  {json.dumps(name)}: {json.dumps(marks)},\n' for name, marks in dims.items()) + '}\n')
print(len(S), 'схем')
