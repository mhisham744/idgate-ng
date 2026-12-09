#!/usr/bin/env python3
"""Regenerate IDGate browser/native artwork with Python 3, without dependencies.

Run: python3 scripts/generate-brand-assets.py
Geometry comes from public/brand-mark.svg; colors match public/gate.svg. The
canonical mark uses only straight SVG paths (M/L/H/V/Z). Unsupported commands
fail explicitly. Four-by-four coverage sampling keeps small icons crisp.
Full icons have opaque backgrounds; Android adaptive foregrounds are transparent.
Existing native PNG dimensions are preserved, including all splash variants.
"""

import math
from pathlib import Path
import re
import struct
import xml.etree.ElementTree as ET
import zlib

ROOT = Path(__file__).resolve().parents[1]
BACKGROUND = '#102337'
INKS = ('#F5F2EB', '#CEB78D')
SAMPLING = 4
COVERAGE = SAMPLING * SAMPLING
ADD_SAMPLE_ROW = bytes(min(255, value + SAMPLING) for value in range(256))
PNG_SIGNATURE = b'\x89PNG\r\n\x1a\n'


def rgb(hex_color):
    return tuple(bytes.fromhex(hex_color.removeprefix('#')))


def polygon_from_path(data):
    tokens = re.findall(r'[A-Za-z]|[-+]?(?:\d*\.\d+|\d+)', data)
    points, command, i = [], None, 0
    x = y = 0.0
    while i < len(tokens):
        if tokens[i].isalpha():
            command, i = tokens[i], i + 1
        if command == 'Z':
            if i != len(tokens):
                raise ValueError('Use one closed polygon per SVG path')
            return points
        if command not in ('M', 'L', 'H', 'V'):
            raise ValueError(f'Unsupported SVG command: {command}')
        if command in ('M', 'L'):
            x, y = float(tokens[i]), float(tokens[i + 1])
            i += 2
            command = 'L'
        elif command == 'H':
            x, i = float(tokens[i]), i + 1
        else:
            y, i = float(tokens[i]), i + 1
        points.append((x, y))
    raise ValueError('Brand paths must be explicitly closed with Z')


def read_mark():
    paths = ET.parse(ROOT / 'public/brand-mark.svg').getroot().findall('{*}path')
    if len(paths) != len(INKS):
        raise ValueError('Expected the two canonical mark paths')
    return [polygon_from_path(path.attrib['d']) for path in paths]


POLYGONS = read_mark()
POINTS = [point for polygon in POLYGONS for point in polygon]
MIN_X, MAX_X = min(x for x, _ in POINTS), max(x for x, _ in POINTS)
MIN_Y, MAX_Y = min(y for _, y in POINTS), max(y for _, y in POINTS)


def positioned_mark(width, height, mark_height):
    scale = mark_height / (MAX_Y - MIN_Y)
    center_x, center_y = (MIN_X + MAX_X) / 2, (MIN_Y + MAX_Y) / 2
    return [[((x - center_x) * scale + width / 2,
              (y - center_y) * scale + height / 2) for x, y in polygon]
            for polygon in POLYGONS]


def coverage_mask(polygon, width, height):
    mask = bytearray(width * height)
    edges = list(zip(polygon, polygon[1:] + polygon[:1]))
    for sample_y in range(height * SAMPLING):
        y = (sample_y + 0.5) / SAMPLING
        crossings = sorted(x1 + (y - y1) * (x2 - x1) / (y2 - y1)
                           for (x1, y1), (x2, y2) in edges
                           if (y1 <= y < y2) or (y2 <= y < y1))
        row = (sample_y // SAMPLING) * width
        for left, right in zip(crossings[::2], crossings[1::2]):
            first = max(0, math.ceil(left * SAMPLING - 0.5))
            end = min(width * SAMPLING, math.ceil(right * SAMPLING - 0.5))
            if first >= end:
                continue
            a, b = first // SAMPLING, (end - 1) // SAMPLING
            if a == b:
                mask[row + a] += end - first
            else:
                mask[row + a] += SAMPLING - first % SAMPLING
                mask[row + b] += end - b * SAMPLING
                lo, hi = row + a + 1, row + b
                mask[lo:hi] = mask[lo:hi].translate(ADD_SAMPLE_ROW)
    return mask


def png_chunk(kind, data):
    return (struct.pack('>I', len(data)) + kind + data
            + struct.pack('>I', zlib.crc32(kind + data) & 0xFFFFFFFF))


def render_png(width, height, mark_height, transparent=False):
    channels = 4 if transparent else 3
    pixel = bytes(4) if transparent else bytes(rgb(BACKGROUND))
    pixels = bytearray(pixel * (width * height))
    polygons = positioned_mark(width, height, mark_height)
    # Rasterize only the central mark, keeping large splash artwork inexpensive.
    left = max(0, math.floor(min(x for p in polygons for x, _ in p)) - 1)
    top = max(0, math.floor(min(y for p in polygons for _, y in p)) - 1)
    right = min(width, math.ceil(max(x for p in polygons for x, _ in p)) + 1)
    bottom = min(height, math.ceil(max(y for p in polygons for _, y in p)) + 1)
    tile_width, tile_height = right - left, bottom - top
    for polygon, color in zip(polygons, INKS):
        mask = coverage_mask([(x - left, y - top) for x, y in polygon],
                             tile_width, tile_height)
        ink = rgb(color)
        for pos, count in enumerate(mask):
            if not count:
                continue
            y, x = divmod(pos, tile_width)
            offset = ((top + y) * width + left + x) * channels
            if transparent:
                alpha = count / COVERAGE
                old_alpha = pixels[offset + 3] / 255
                result_alpha = alpha + old_alpha * (1 - alpha)
                for channel in range(3):
                    pixels[offset + channel] = round((ink[channel] * alpha
                        + pixels[offset + channel] * old_alpha * (1 - alpha))
                        / result_alpha)
                pixels[offset + 3] = round(result_alpha * 255)
            else:
                for channel in range(3):
                    pixels[offset + channel] = (ink[channel] * count
                        + pixels[offset + channel] * (COVERAGE - count)
                        + COVERAGE // 2) // COVERAGE
    compressor = zlib.compressobj(9)
    compressed = []
    stride = width * channels
    for row in range(height):
        compressed.append(compressor.compress(b'\0' + pixels[row * stride:(row + 1) * stride]))
    compressed.append(compressor.flush())
    header = struct.pack('>IIBBBBB', width, height, 8, 6 if transparent else 2, 0, 0, 0)
    return (PNG_SIGNATURE + png_chunk(b'IHDR', header)
            + png_chunk(b'IDAT', b''.join(compressed)) + png_chunk(b'IEND', b''))


def png_size(path):
    with path.open('rb') as source:
        header = source.read(24)
    if header[:8] != PNG_SIGNATURE:
        raise ValueError(f'Not a PNG: {path}')
    return struct.unpack('>II', header[16:24])


def main():
    cache = {}
    written = []

    def write(path, size, mark_height, transparent=False):
        key = (*size, mark_height, transparent)
        if key not in cache:
            cache[key] = render_png(*size, mark_height, transparent)
        path.write_bytes(cache[key])
        written.append(path.relative_to(ROOT))

    # 56.25% glyph height keeps every corner inside the PWA 80% safe circle.
    for name, size in [('apple-touch-icon.png', 180), ('icon-192.png', 192),
                       ('icon-512.png', 512), ('icon-1024.png', 1024)]:
        write(ROOT / 'public' / name, (size, size), size * 0.5625)
    ios = ROOT / 'ios/App/App/Assets.xcassets'
    for path in sorted((ios / 'AppIcon.appiconset').glob('*.png')):
        size = png_size(path)
        write(path, size, min(size) * 0.5625)
    for path in sorted((ios / 'Splash.imageset').glob('*.png')):
        size = png_size(path)
        write(path, size, min(size) * 0.16)
    android = ROOT / 'android/app/src/main/res'
    for path in sorted(android.glob('mipmap-*/*.png')):
        if path.name not in ('ic_launcher.png', 'ic_launcher_round.png',
                             'ic_launcher_foreground.png'):
            continue
        size = png_size(path)
        foreground = path.stem == 'ic_launcher_foreground'
        # Adaptive layers use a 108dp canvas displayed inside a 72dp mask.
        write(path, size, min(size) * (0.375 if foreground else 0.5625), foreground)
    for path in sorted(android.glob('drawable*/splash.png')):
        size = png_size(path)
        write(path, size, min(size) * 0.30)

    # Keep legacy drawable sources coherent with the active adaptive PNG layers.
    namespace = 'http://schemas.android.com/apk/res/android'
    xml_header = '<?xml version="1.0" encoding="utf-8"?>\n'
    background = android / 'drawable/ic_launcher_background.xml'
    background.write_text(xml_header + f'<shape xmlns:android="{namespace}" android:shape="rectangle">\n'
                          f'    <solid android:color="{BACKGROUND}" />\n</shape>\n')
    color = android / 'values/ic_launcher_background.xml'
    color.write_text(xml_header + '<resources>\n'
                     f'    <color name="ic_launcher_background">{BACKGROUND}</color>\n</resources>\n')
    vector = android / 'drawable-v24/ic_launcher_foreground.xml'
    paths = []
    for polygon, ink in zip(positioned_mark(108, 108, 108 * 0.375), INKS):
        data = 'M' + 'L'.join(f'{x:g},{y:g}' for x, y in polygon) + 'Z'
        paths.append(f'    <path android:fillColor="{ink}" android:pathData="{data}" />')
    vector.write_text(xml_header + f'<vector xmlns:android="{namespace}"\n'
                      '    android:width="108dp" android:height="108dp"\n'
                      '    android:viewportWidth="108" android:viewportHeight="108">\n'
                      + '\n'.join(paths) + '\n</vector>\n')
    written.extend(path.relative_to(ROOT) for path in (background, color, vector))
    print(f'Generated {len(written)} brand assets from public/brand-mark.svg.')
    for path in written:
        print(path)


if __name__ == '__main__':
    main()
