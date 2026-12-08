"""Иконки приложения (PWA): «TS» на фиолетовом фоне.

Только стандартная библиотека Python. Запуск из корня проекта:
    python scripts/make_icons.py
Пишет public/icons/icon-192.png, icon-512.png, apple-touch-icon.png (180).
Фон заполняет весь квадрат, буквы — в центральной безопасной зоне, поэтому
иконку можно обрезать кругом или скруглённым квадратом (purpose: maskable).
"""

import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'public' / 'icons'
VIOLET = (124, 92, 255)  # --violet из src/styles.css
PINK = (255, 93, 143)  # --pink
WHITE = (255, 255, 255)
W = 0.075  # толщина линии буквы, доля стороны

# Прямоугольники букв в долях стороны: (x0, y0, x1, y1).
RECTS = [
    # T
    (0.22, 0.32, 0.48, 0.32 + W),
    (0.35 - W / 2, 0.32, 0.35 + W / 2, 0.68),
    # S
    (0.52, 0.32, 0.78, 0.32 + W),
    (0.52, 0.32, 0.52 + W, 0.50 + W / 2),
    (0.52, 0.50 - W / 2, 0.78, 0.50 + W / 2),
    (0.78 - W, 0.50 - W / 2, 0.78, 0.68),
    (0.52, 0.68 - W, 0.78, 0.68),
]
SS = 4  # сглаживание: подвыборок на пиксель по каждой оси


def inside(x, y):
    return any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in RECTS)


def pixel(px, py, size):
    t = (px + py) / (2 * size)  # диагональный градиент
    bg = [round(v + (p - v) * t * 0.35) for v, p in zip(VIOLET, PINK)]
    hits = sum(
        inside((px + (i + 0.5) / SS) / size, (py + (j + 0.5) / SS) / size)
        for i in range(SS)
        for j in range(SS)
    )
    a = hits / (SS * SS)
    return bytes(round(b + (w - b) * a) for b, w in zip(bg, WHITE))


def png(size):
    rows = b''.join(b'\x00' + b''.join(pixel(x, y, size) for x in range(size)) for y in range(size))

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

    header = struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)  # RGB, 8 бит
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, size in [('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180)]:
        (OUT / name).write_bytes(png(size))
        print(OUT / name)


if __name__ == '__main__':
    main()
