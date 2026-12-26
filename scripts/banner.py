#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["brotli", "fonttools", "numpy", "pillow"]
# ///
"""Draws the banner of the README: a red blood cell made only of routes.

	uv run scripts/banner.py [output.webp]
	uv run scripts/banner.py --social [output.jpg]

With --social it draws the image that GitHub shows for the repository, and that a link to it has in a chat. That one is
taller, because GitHub cuts its top and its base at the head of the page. Upload it in Settings > General > Social preview.

Without uv: pip install brotli fonttools numpy pillow && python scripts/banner.py

The fonts and the routes are those of the site. To change the texts, the colors or
the angle of the cell, edit the constants below.
"""
import io
import math
import re
import sys
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
THEME = ROOT / 'docs/.vitepress/theme'
SOCIAL = '--social' in sys.argv
OUTPUT = ROOT / '.github/assets' / ('social.jpg' if SOCIAL else 'banner.webp')

# Rows added above and below the banner.
MARGIN = 160 if SOCIAL else 0
WIDTH, HEIGHT = 2560, 960 + 2 * MARGIN
CORNER = 36
TITLE = 'url-ast'
LINES = [('/users/:id.number', (255, 74, 92)), ('{ id: number }', (248, 236, 232))]
CREAM = (248, 236, 232)

# Center, size, angles (x, y, z), height of a line of text, opacity and blur.
# The first three are far away; the last one is the cell in focus.
CELLS = [
	((1130, 110), 130, (1.0, 0.5, 0.3), 0.09, 0.8, 4),
	((2470, 860), 170, (0.5, 0.8, 0.4), 0.085, 0.8, 5),
	((900, 890), 80, (0.4, -0.9, 0.2), 0.11, 0.6, 3),
	((1800, 500), 690, (0.86, -0.30, 0.20), 0.047, 1, 0),
]
LIGHT = np.array([-0.35, -0.62, 0.70]) / np.linalg.norm([-0.35, -0.62, 0.70])

# A letter is drawn once in a box of this size, then bent into its place.
GLYPH_WIDTH, GLYPH_HEIGHT = 44, 80


def font(name, size):
	"""Pillow does not always read WOFF2, so the font is unpacked in memory."""
	source, plain = TTFont(THEME / 'fonts' / f'{name}.woff2'), io.BytesIO()
	source.flavor = None
	source.save(plain)
	plain.seek(0)
	return ImageFont.truetype(plain, size)


def read_routes():
	"""The routes of the ring of the home page, one after the other. `{}` marks their values there."""
	found = set(re.findall(r'''/[a-z][^'"`\n]{8,60}''', (THEME / 'routes.ts').read_text()))
	ordered = sorted(found, key=lambda route: (re.sub(r'[\W_]', '', route).lower(), route))
	return '   '.join(re.sub('[{}]', '', route) for route in ordered)


def rotate(point, angles):
	x, y, z = point
	ax, ay, az = angles
	y, z = y * math.cos(ax) - z * math.sin(ax), y * math.sin(ax) + z * math.cos(ax)
	x, z = x * math.cos(ay) + z * math.sin(ay), -x * math.sin(ay) + z * math.cos(ay)
	return x * math.cos(az) - y * math.sin(az), x * math.sin(az) + y * math.cos(az), z


def thickness(r):
	"""Half the thickness of a red blood cell at the distance `r` from its center (Evans and Fung)."""
	return 0.5 * math.sqrt(max(0, 1 - r * r)) * (0.23 + 2.0 * r * r - 1.12 * r ** 4)


def background():
	y, x = np.mgrid[0:HEIGHT, 0:WIDTH]
	glow = np.exp(-(((x - 1830) / 900) ** 2 + ((y - 500 - MARGIN) / 560) ** 2))
	color = np.stack([0.027 + 0.17 * glow, 0.012 + 0.012 * glow, 0.016 + 0.03 * glow], -1)
	# A little noise hides the bands of the gradient.
	color += np.random.default_rng(1).normal(0, 0.006, (HEIGHT, WIDTH, 1))
	return Image.fromarray((np.clip(color, 0, 1) * 255).astype('uint8')).convert('RGBA')


def place_letters(angles, line, tape):
	"""Position, directions and normal of each letter, from the back to the front."""
	# Half of a slice of the cell: middle of the top, rim, middle of the bottom.
	top = [(r, thickness(r)) for r in np.linspace(0.03, 1, 400)]
	profile = top + [(r, -z) for r, z in reversed(top)]
	lengths = [0]
	for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
		lengths.append(lengths[-1] + math.hypot(r1 - r0, z1 - z0))

	letters, used = [], 0
	for row in range(1, int(lengths[-1] / line)):
		at = min(np.searchsorted(lengths, row * line), len(profile) - 1)
		r, z = profile[at]
		(r0, z0), (r1, z1) = profile[max(0, at - 2)], profile[min(len(profile) - 1, at + 2)]
		size = math.hypot(r1 - r0, z1 - z0) or 1
		dr, dz = (r1 - r0) / size, (z1 - z0) / size
		count = int(2 * math.pi * r / (line * 0.56))
		if count < 6:
			continue
		for i in range(count):
			turn = -2 * math.pi * i / count - row * 0.7
			cos, sin = math.cos(turn), math.sin(turn)
			letters.append((
				rotate((r * cos, r * sin, z), angles),
				rotate((sin, -cos, 0), angles),
				rotate((dr * cos, dr * sin, dz), angles),
				rotate((-dz * cos, -dz * sin, dr), angles),
				tape[used % len(tape)],
			))
			used += 1
	return sorted(letters, key=lambda letter: letter[0][2])


def shade(normal, opacity):
	"""Color and opacity of a letter by the side it faces."""
	if normal[2] < 0:
		return (70, 8, 18), 0.30 * opacity
	light = max(0, float(np.dot(normal, LIGHT)))
	shine = max(0, 2 * light * normal[2] - LIGHT[2]) ** 14
	base = 0.20 + light
	color = (255 * base * 0.92 + 153 * shine, 46 * base + 152 * shine, 62 * base + 144 * shine)
	return tuple(int(min(255, channel)) for channel in color), opacity * (0.55 + 0.45 * min(1, normal[2] * 1.7))


def draw_cell(image, tape, glyphs, center, size, angles, line, opacity, blur):
	layer = Image.new('RGBA', (WIDTH, HEIGHT))
	for point, right, down, normal, letter in place_letters(angles, line, tape):
		if letter == ' ':
			continue
		near = 1 / (1 - point[2] * 0.22)
		x, y = center[0] + point[0] * size * near, center[1] + MARGIN + point[1] * size * near
		if not (-60 < x < WIDTH + 60 and -60 < y < HEIGHT + 60):
			continue
		color, alpha = shade(normal, opacity)

		# The matrix that takes the box of the letter to the surface, and its inverse for Pillow.
		across = line * size * near * 0.56 / GLYPH_WIDTH * 1.02
		along = line * size * near / GLYPH_HEIGHT
		a, b, c, d = right[0] * across, down[0] * along, right[1] * across, down[1] * along
		scale = a * d - b * c
		if abs(scale) < 1e-5:
			continue
		width = int(max(abs(a) * GLYPH_WIDTH + abs(b) * GLYPH_HEIGHT, 3)) + 3
		height = int(max(abs(c) * GLYPH_WIDTH + abs(d) * GLYPH_HEIGHT, 3)) + 3
		a, b, c, d = d / scale, -b / scale, -c / scale, a / scale
		left, top = x - width / 2, y - height / 2
		fx, fy = x - left, y - top
		matrix = (a, b, GLYPH_WIDTH / 2 - a * fx - b * fy, c, d, GLYPH_HEIGHT / 2 - c * fx - d * fy)
		mask = glyphs(letter).transform((width, height), Image.AFFINE, matrix, Image.BILINEAR)
		layer.paste(color + (255,), (int(left), int(top)), mask.point(lambda value: int(value * alpha)))
	image.alpha_composite(layer.filter(ImageFilter.GaussianBlur(blur)) if blur else layer)


def main():
	letter_font, cache = font('openmono-700', 64), {}

	def glyphs(letter):
		if letter not in cache:
			cache[letter] = Image.new('L', (GLYPH_WIDTH, GLYPH_HEIGHT))
			ImageDraw.Draw(cache[letter]).text((3, 2), letter, font=letter_font, fill=255)
		return cache[letter]

	image, tape = background(), read_routes()
	for cell in CELLS:
		draw_cell(image, tape, glyphs, *cell)

	draw = ImageDraw.Draw(image)
	draw.text((120, 215 + MARGIN), TITLE, font=font('anton', 330), fill=CREAM)
	small = font('openmono-400', 46)
	for i, (text, color) in enumerate(LINES):
		draw.text((128, 640 + 66 * i + MARGIN), text, font=small, fill=color)

	if SOCIAL:
		image = image.convert('RGB').resize((WIDTH // 2, HEIGHT // 2), Image.LANCZOS)
	else:
		corners = Image.new('L', image.size)
		ImageDraw.Draw(corners).rounded_rectangle((0, 0, WIDTH - 1, HEIGHT - 1), CORNER, fill=255)
		image.putalpha(corners)
	paths = [argument for argument in sys.argv[1:] if argument != '--social']
	output = Path(paths[0]) if paths else OUTPUT
	image.save(output, quality=93 if SOCIAL else 88)
	print(f'{output}: {output.stat().st_size} bytes')


if __name__ == '__main__':
	main()
