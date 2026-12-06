"""
Medium-Poly-Blumenbeet für den Lawnmower Simulator – komplett prozedural in Blender gebaut.

Aufruf (Blender headless, aus dem Projektordner):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/build_flowerbed.py
  ... -- --w 3 --d 1.4 --seed 12      # andere Beetgröße / anderer Bepflanzungs-Seed
  ... -- --no-render                   # nur GLBs + JSON, keine Vorschaubilder
  ... -- --density 0.7                 # lockerer bepflanzen (weniger Dreiecke), 1.0 = Standard

Ausgabe:
  public/models/flowerbed_parts.glb   Einzelteile, jeweils im Ursprung (Kantensteine, Ecke, Erde, 7 Pflanzen + LOD1)
  public/models/flowerbed_<W>x<D>.glb fertig bepflanztes Beet (teilt die Meshes mit den Einzelteilen)
  public/models/flowerbed_<W>x<D>_lod1.glb dasselbe Beet mit LOD1-Pflanzen (für Distanz/Mobile)
  assets-src/flowerbed/layout_<W>x<D>.json  Pflanzplan in Spielkoordinaten (x, z, Drehung, Skalierung)
  assets-src/flowerbed/stats_<W>x<D>.json Dreiecke je Teil, Beet LOD0/LOD1, Dateigrößen
  assets-src/flowerbed/previews/*.png Vorschau-Renders (Hero, Draufsicht, Front, Pflanzen, Drahtgitter)

Konventionen:
  Meter, glTF Y-up, Ursprung = Beetmitte auf Bodenhöhe (y = 0), keine Texturen.
  Farbe steckt in Vertex-Farben (COLOR_0) -> nur 2 Materialien:
    M_Plants    doppelseitig, für alle Pflanzen
    M_Hardscape einseitig, für Erde, Kiesel, Kantensteine
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_MODELS = os.path.join(ROOT, 'public', 'models')
OUT_DOCS = os.path.join(ROOT, 'assets-src', 'flowerbed')
OUT_PREV = os.path.join(OUT_DOCS, 'previews')

CURB_LEN = 0.5      # Länge eines Kantensteins
CURB_T = 0.06       # Stärke
CURB_H = 0.16       # sichtbare Höhe über Rasen
CURB_SINK = 0.04    # steckt so tief im Boden (keine Lücke bei unebenem Rasen)
SOIL_EDGE = 0.105   # Erdhöhe am Rand
SOIL_MOUND = 0.025  # zusätzliche Wölbung zur Mitte


# ---------------------------------------------------------------- Argumente

def get_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    a = {'w': 2.0, 'd': 1.0, 'seed': 7, 'density': 1.0, 'render': True}
    i = 0
    while i < len(argv):
        k = argv[i]
        if k in ('--w', '--d', '--seed', '--density'):
            a[k[2:]] = (int if k == '--seed' else float)(argv[i + 1])
            i += 2
        elif k == '--no-render':
            a['render'] = False
            i += 1
        else:
            i += 1
    return a


# ---------------------------------------------------------------- Farben

def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def mul(c, f):
    return tuple(min(1.0, x * f) for x in c)

# Hinweis: Farben sind linear. Zum Aufhellen mul() nehmen, nicht mix() mit Weiß –
# 20 % Weiß linear entspricht ~48 % in sRGB und macht jede Blüte pastellig.


def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


# Farben auf das Spiel abgestimmt (ACES-Tonemapping, Sonne 3.1): sehr helle, satte Töne bleichen dort aus,
# deshalb Blüten eher mittelhell und gesättigt.
PAL = {
    'stem': lin('#4C7A2C'),
    'leaf': lin('#3F7A2A'),
    'leaf_dark': lin('#24461A'),
    'leaf_grey': lin('#7E9C7A'),
    'hosta': lin('#3F7F45'),
    'hosta_edge': lin('#E4E2B8'),
    'tulip_red': lin('#D81E2C'),
    'tulip_yellow': lin('#F7C200'),
    'daisy': lin('#F6F3EA'),
    'daisy_center': lin('#E8A81E'),
    'allium': lin('#A465DC'),
    'lavender': lin('#8468D6'),
    'marigold': lin('#F98512'),
    'marigold_dark': lin('#D0500C'),
    'soil': lin('#3B281C'),
    'soil_light': lin('#5C412C'),
    'pebble': lin('#6E675E'),
    'curb': lin('#A8A398'),
}


# ---------------------------------------------------------------- Mesh-Baukasten

class MB:
    """Sammelt Vertices, Vertex-Farben und Faces; wird am Ende zu einem Blender-Mesh."""

    def __init__(self):
        self.v, self.c, self.f = [], [], []

    def add(self, verts, faces, cols, M=None):
        o = len(self.v)
        if M is not None:
            verts = [M @ Vector(p) for p in verts]
        self.v.extend(Vector(p) for p in verts)
        self.c.extend(cols if isinstance(cols, list) else [cols] * len(verts))
        self.f.extend(tuple(i + o for i in f) for f in faces)

    def tris(self):
        return sum(len(f) - 2 for f in self.f)

    def to_mesh(self, name, material, sharp=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in self.v], [], self.f)
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        flat = []
        for c in self.c:
            flat.extend((c[0], c[1], c[2], 1.0))
        ca.data.foreach_set('color', flat)
        me.color_attributes.active_color = ca
        me.color_attributes.render_color_index = 0
        me.materials.append(material)
        me.shade_smooth()
        if sharp is not None:
            me.set_sharp_from_angle(angle=sharp)
        me.validate()
        me.update()
        return me


def sheet(fn, colfn, nl, nw, apex=True):
    """Gekrümmtes Blatt/Blütenblatt: u in [-1,1] quer, v in [0,1] längs, optional spitz zulaufend."""
    verts, cols, faces, rows = [], [], [], []
    for i in range(nl + 1):
        v = i / nl
        if apex and i == nl:
            idx = len(verts)
            verts.append(fn(0.0, v))
            cols.append(colfn(0.0, v))
            rows.append([idx] * (nw + 1))
            continue
        row = []
        for j in range(nw + 1):
            u = -1 + 2 * j / nw
            row.append(len(verts))
            verts.append(fn(u, v))
            cols.append(colfn(u, v))
        rows.append(row)
    for i in range(nl):
        a, b = rows[i], rows[i + 1]
        for j in range(nw):
            if b[j] == b[j + 1]:
                faces.append((a[j], a[j + 1], b[j]))
            else:
                faces.append((a[j], a[j + 1], b[j + 1], b[j]))
    return verts, cols, faces


def blade(L, W, cup=0.3, bulge=0.0, curl=0.0, prof=None):
    """Form eines Blattes. Lokal: wächst entlang +Z, Breite entlang X, Außenseite +Y."""
    prof = prof or (lambda v: max(0.0, math.sin(math.pi * (0.12 + 0.88 * v))) ** 0.75)

    def f(u, v):
        p = prof(v)
        return Vector((
            u * W * 0.5 * p,
            -cup * W * u * u * p + bulge * L * math.sin(math.pi * v) + curl * L * v * v,
            v * L,
        ))
    return f


def tube(points, radii, sides, cap=False):
    verts, faces = [], []
    n = len(points)
    t = Vector((0, 0, 1))
    for i, p in enumerate(points):
        t = (points[min(i + 1, n - 1)] - points[max(i - 1, 0)]).normalized()
        ref = Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0))
        a = t.cross(ref).normalized()
        b = t.cross(a)
        for k in range(sides):
            ang = 2 * math.pi * k / sides
            verts.append(p + (a * math.cos(ang) + b * math.sin(ang)) * radii[i])
    for i in range(n - 1):
        for k in range(sides):
            k2 = (k + 1) % sides
            faces.append((i * sides + k, i * sides + k2, (i + 1) * sides + k2, (i + 1) * sides + k))
    if cap:
        tip = len(verts)
        verts.append(points[-1] + t * radii[-1] * 0.8)
        base = (n - 1) * sides
        for k in range(sides):
            faces.append((base + k, base + (k + 1) % sides, tip))
    return verts, faces


def ico(radius, subdiv, scale=(1, 1, 1), jitter=0.0, rng=None):
    """Achtung Blender 5: subdiv 0 und 1 = Ikosaeder (20 Dreiecke), 2 = 80, 3 = 320."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    bm.verts.index_update()
    verts = []
    for v in bm.verts:
        p = v.co.copy()
        if jitter and rng:
            p *= 1 + (rng.random() * 2 - 1) * jitter
        verts.append(Vector((p.x * scale[0], p.y * scale[1], p.z * scale[2])))
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return verts, faces


def T(x, y=0.0, z=0.0):
    return Matrix.Translation(Vector((x, y, z)) if not isinstance(x, Vector) else x)


def Rz(a):
    return Matrix.Rotation(a, 4, 'Z')


def Rx(a):
    return Matrix.Rotation(a, 4, 'X')


def align_z(direction):
    """Rotationsmatrix, die +Z auf direction dreht (für geneigte Blütenköpfe)."""
    return direction.normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()


def stem_points(base, h, lean, segs):
    return [base + lean * (t ** 1.6) + Vector((0, 0, h * t)) for t in [i / segs for i in range(segs + 1)]]


def add_leaf(mb, rng, base, phi, tilt, L, W, cup, curl, col_base, col_tip, nl, nw, prof=None, colfn=None):
    f = blade(L, W, cup=cup, curl=curl, prof=prof)
    cf = colfn or (lambda u, v: mix(col_base, col_tip, v ** 0.7))
    verts, cols, faces = sheet(f, cf, nl, nw)
    mb.add(verts, faces, cols, T(base) @ Rz(phi) @ Rx(-tilt))


def rand_dir(rng):
    a = rng.random() * 2 * math.pi
    return Vector((math.cos(a), math.sin(a), 0))


# ---------------------------------------------------------------- Pflanzen

def build_tulip(rng, color, lod):
    mb = MB()
    sides, nl, nw = (6, 4, 2) if lod == 0 else (4, 2, 1)
    n = 5
    for i in range(n):
        d = rand_dir(rng)
        base = d * (0 if i == 0 else 0.03 + rng.random() * 0.05)
        h = 0.30 + rng.random() * 0.12
        pts = stem_points(base, h, d * (0.015 + rng.random() * 0.035), 3)
        v, f = tube(pts, [0.0065, 0.006, 0.0055, 0.005], sides)
        mb.add(v, f, PAL['stem'])
        head = pts[-1]
        Mh = T(head) @ align_z(pts[-1] - pts[-2])
        petals = [(k, 0.004, 0.10) for k in range(3)] + [(k + 0.5, 0.0015, 0.04) for k in range(3)]
        if lod == 1:
            petals = petals[:3]
        dark = mul(color, 0.8)   # unter ACES (Spiel) wirken dunkle Ansätze sonst schmutzig
        light = mul(color, 1.15)  # aufhellen ohne Weiß: Weiß-Mischung im linearen Raum macht Pastell
        for k, r0, tilt in petals:
            phi = 2 * math.pi * k / 3 + rng.random() * 0.2
            pf = blade(0.07, 0.052, cup=0.42, bulge=0.10, curl=-0.10,
                       prof=lambda v: max(0.0, math.sin(math.pi * (0.22 + 0.78 * v))) ** 0.45)
            verts, cols, faces = sheet(pf, lambda u, v: mix(dark, light, v ** 0.6), nl, nw)
            mb.add(verts, faces, cols, Mh @ T(0, 0, -0.006) @ Rz(phi) @ T(0, r0, 0) @ Rx(-tilt))
        for _ in range(2 if lod == 0 else 1):
            add_leaf(mb, rng, base + Vector((0, 0, 0.005)), rng.random() * 2 * math.pi, 0.25 + rng.random() * 0.25,
                     0.17 + rng.random() * 0.05, 0.045, 0.45, 0.22, PAL['leaf_dark'], PAL['leaf'], nl, nw,
                     prof=lambda v: max(0.0, math.sin(math.pi * (0.06 + 0.94 * v))) ** 0.6)
    return mb


def build_daisy(rng, lod):
    mb = MB()
    sides, nl, nw = (5, 3, 1) if lod == 0 else (4, 2, 1)
    petals_n = 13 if lod == 0 else 8
    for i in range(6):
        d = rand_dir(rng)
        base = d * (0 if i == 0 else 0.02 + rng.random() * 0.05)
        h = 0.27 + rng.random() * 0.12
        pts = stem_points(base, h, d * (0.03 + rng.random() * 0.06), 3)
        v, f = tube(pts, [0.004, 0.0035, 0.003, 0.003], sides)
        mb.add(v, f, PAL['stem'])
        Mh = T(pts[-1]) @ align_z((pts[-1] - pts[-2]).normalized() + Vector((0, 0, 1.5)))
        cv, cf = ico(0.014, 1, scale=(1, 1, 0.5))
        mb.add(cv, cf, [mix(PAL['daisy_center'], mul(PAL['daisy_center'], 0.6), smooth(0.0, 0.006, p.z)) for p in cv],
               Mh @ T(0, 0, 0.002))
        for k in range(petals_n):
            phi = 2 * math.pi * k / petals_n + rng.random() * 0.15
            pf = blade(0.042, 0.011, cup=0.25, curl=0.16,
                       prof=lambda v: max(0.0, math.sin(math.pi * (0.25 + 0.75 * v))) ** 0.35)
            verts, cols, faces = sheet(pf, lambda u, v: mix(mul(PAL['daisy'], 0.82), PAL['daisy'], v), nl, nw)
            mb.add(verts, faces, cols, Mh @ Rz(phi) @ T(0, 0.008, 0) @ Rx(-1.38 - rng.random() * 0.12))
    for _ in range(9 if lod == 0 else 5):
        add_leaf(mb, rng, Vector((0, 0, 0.01)), rng.random() * 2 * math.pi, 0.7 + rng.random() * 0.5,
                 0.10 + rng.random() * 0.04, 0.03, 0.3, 0.3, PAL['leaf_dark'], PAL['leaf'], nl, nw)
    return mb


def build_lavender(rng, lod):
    mb = MB()
    rings, sides = (6, 5) if lod == 0 else (4, 4)
    for _ in range(16 if lod == 0 else 9):
        d = rand_dir(rng)
        add_leaf(mb, rng, d * rng.random() * 0.04, math.atan2(d.y, d.x) - math.pi / 2, 0.3 + rng.random() * 0.7,
                 0.11 + rng.random() * 0.05, 0.010, 0.2, 0.25, mul(PAL['leaf_grey'], 0.7), PAL['leaf_grey'], 2, 1)
    for _ in range(13 if lod == 0 else 8):
        d = rand_dir(rng)
        base = d * rng.random() * 0.045
        h = 0.36 + rng.random() * 0.12
        pts = stem_points(base, h, d * (0.05 + rng.random() * 0.08), 3)
        v, f = tube(pts[:3], [0.0022, 0.002, 0.0018], 4)
        mb.add(v, f, PAL['leaf_grey'])
        # Ähre: von 2/3 der Höhe bis zur Spitze, gewellter Radius
        a, b = pts[2], pts[3]
        sp = [a.lerp(b, i / (rings - 1)) for i in range(rings)]
        rad = [0.0095 * (0.6 + 0.4 * abs(math.sin(i * 2.1 + 0.6))) * (1 - 0.45 * i / (rings - 1)) for i in range(rings)]
        rad[0] = 0.003
        v, f = tube(sp, rad, sides, cap=True)
        dark = mul(PAL['lavender'], 0.75)
        mb.add(v, f, [mix(dark, PAL['lavender'], (p - a).length / max((b - a).length, 1e-6)) for p in v])
    return mb


def add_floret_ball(mb, rng, center, r, lod, color, squash=1.0, core_sub=None):
    """Dolde: dunkler Kern + viele kleine, flache Blütchen (3-seitige Pyramiden), die sich überlappen
    -> weiche, leicht unruhige Silhouette statt kantiger Kugel."""
    dark, light = mul(color, 0.72), mul(color, 1.2)
    sq = Matrix.Diagonal((1, 1, squash, 1))
    sub = core_sub if core_sub is not None else (2 if lod == 0 else 1)
    cv, cf = ico(r * 0.8, sub)
    mb.add(cv, cf, [mix(dark, color, 0.5 + 0.5 * p.z / (r * 0.8)) for p in cv], T(center) @ sq)
    dv, _ = ico(1.0, sub)
    for d in dv:
        d = (d + Vector(((rng.random() - .5) * .25, (rng.random() - .5) * .25, (rng.random() - .5) * .25))).normalized()
        ref = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
        a = d.cross(ref).normalized()
        b = d.cross(a)
        br = r * (0.3 if sub >= 2 else 0.45)
        base = d * r * 0.76
        verts = [base + (a * math.cos(k * 2.094) + b * math.sin(k * 2.094)) * br for k in range(3)]
        verts.append(d * r * (0.97 + rng.random() * 0.07))
        shade_ = 0.85 + 0.3 * rng.random()
        cols = [mul(color, 0.8), mul(color, 0.8), mul(color, 0.8), mul(mix(color, light, 0.5 + 0.5 * d.z), shade_)]
        mb.add(verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], cols, T(center) @ sq)


def build_allium(rng, lod):
    mb = MB()
    sides, nl = (6, 4) if lod == 0 else (4, 2)
    for i in range(3):
        d = rand_dir(rng)
        base = d * (0.01 + rng.random() * 0.04)
        h = 0.48 + rng.random() * 0.12
        pts = stem_points(base, h, d * (0.02 + rng.random() * 0.05), 4)
        v, f = tube(pts, [0.006, 0.0055, 0.005, 0.0045, 0.004], sides)
        mb.add(v, f, PAL['stem'])
        r = 0.040 + rng.random() * 0.008
        add_floret_ball(mb, rng, pts[-1] + Vector((0, 0, r * 0.85)), r, lod, PAL['allium'])
    for _ in range(4):
        add_leaf(mb, rng, Vector((0, 0, 0.004)), rng.random() * 2 * math.pi, 0.45 + rng.random() * 0.3,
                 0.20 + rng.random() * 0.06, 0.028, 0.5, 0.35, PAL['leaf_dark'], PAL['leaf'], nl, 1)
    return mb


def build_marigold(rng, lod):
    mb = MB()
    nl, nw = (3, 2) if lod == 0 else (2, 1)
    for _ in range(16 if lod == 0 else 9):
        d = rand_dir(rng)
        z = rng.random() * 0.06
        add_leaf(mb, rng, d * rng.random() * 0.03 + Vector((0, 0, z)), math.atan2(d.y, d.x) - math.pi / 2,
                 0.6 + rng.random() * 0.6, 0.08 + rng.random() * 0.03, 0.034, 0.25, 0.25,
                 PAL['leaf_dark'], mul(PAL['leaf'], 0.9), nl, nw)
    for i in range(4 if lod == 0 else 3):
        d = rand_dir(rng)
        top = d * (0 if i == 0 else 0.04 + rng.random() * 0.04) + Vector((0, 0, 0.13 + rng.random() * 0.06))
        pts = [Vector((top.x * 0.3, top.y * 0.3, 0.02)), top.lerp(Vector((0, 0, 0.02)), 0.5), top]
        v, f = tube(pts, [0.004, 0.0035, 0.003], 4)
        mb.add(v, f, PAL['stem'])
        s = 0.9 + rng.random() * 0.25
        # gefüllte Blüte: äußerer Ring flach, innere Ringe zunehmend aufrecht -> Pompon mit gerüschtem Rand
        rings = [(9, 0.016, 1.42, 0.025, 0.000), (7, 0.010, 1.0, 0.022, 0.004), (5, 0.004, 0.55, 0.018, 0.008)]
        if lod == 1:
            rings = [(7, 0.014, 1.3, 0.026, 0.0), (5, 0.005, 0.7, 0.02, 0.006)]
        Mh = T(top) @ Matrix.Scale(s, 4)
        for ri, (cnt, r0, tilt, L, dz) in enumerate(rings):
            off = rng.random() * 6
            for k in range(cnt):
                phi = off + 2 * math.pi * k / cnt + (rng.random() - 0.5) * 0.25
                pf = blade(L, 0.019, cup=0.4, curl=0.12,
                           prof=lambda v: max(0.0, math.sin(math.pi * (0.3 + 0.7 * v))) ** 0.3)
                c0 = mul(PAL['marigold_dark'], 0.9 + 0.1 * ri)
                c1 = mix(PAL['marigold'], lin('#FFB000'), 0.3 * ri)
                verts, cols, faces = sheet(pf, lambda u, v, c0=c0, c1=c1: mix(c0, c1, v ** 0.7), 2, 2)
                mb.add(verts, faces, cols, Mh @ T(0, 0, dz) @ Rz(phi) @ T(0, r0, 0) @ Rx(-tilt - (rng.random() - 0.5) * 0.2))
        cv, cf = ico(0.006, 0, scale=(1, 1, 0.6))
        mb.add(cv, cf, PAL['marigold_dark'], Mh @ T(0, 0, 0.014))
    return mb


def build_hosta(rng, lod):
    mb = MB()
    nl, nw = (5, 6) if lod == 0 else (3, 2)
    n = 9 if lod == 0 else 6
    green, edge = PAL['hosta'], PAL['hosta_edge']

    def colfn(u, v):
        c = mix(mul(green, 0.65), green, v ** 0.5)
        c = mix(c, mul(c, 0.8), 1 - smooth(0.0, 0.3, abs(u)))           # dunklere Mittelrippe
        return mix(c, edge, 0.7 * smooth(0.8, 1.0, abs(u)) * smooth(0.1, 0.3, v) * (1 - smooth(0.85, 1.0, v)))

    # herzförmig: breiter Ansatz, breiteste Stelle bei ~35 %, spitz auslaufend
    hprof = lambda v: max(0.0, (1 - v) ** 0.9 * (0.6 + 1.6 * v)) / 0.8
    for i in range(n):
        phi = 2 * math.pi * i / n + rng.random() * 0.45
        inner = i % 3 == 0
        out = Vector((-math.sin(phi), math.cos(phi), 0))
        stalk = 0.06 + rng.random() * 0.04 if not inner else 0.1 + rng.random() * 0.03
        lean = 0.35 if inner else 0.6 + rng.random() * 0.2
        tip = Vector((0, 0, 0.005)) + out * stalk * math.sin(lean) + Vector((0, 0, stalk * math.cos(lean)))
        mid = Vector((0, 0, 0.005)).lerp(tip, 0.5) + Vector((0, 0, 0.008))
        v, f = tube([Vector((0, 0, 0.005)), mid, tip], [0.004, 0.0035, 0.003], 4 if lod == 0 else 3)
        mb.add(v, f, mul(green, 0.75))
        add_leaf(mb, rng, tip, phi, (0.75 if inner else 1.05) + rng.random() * 0.25,
                 0.15 + rng.random() * 0.04, 0.12 + rng.random() * 0.02, 0.18, 0.3, green, green, nl, nw,
                 prof=hprof, colfn=colfn)
    return mb


def build_iberis(rng, lod):
    """Bodendecker (Schleifenblume): flaches Blattpolster mit kleinen weißen Blütendolden. Lückenfüller."""
    mb = MB()
    for i in range(12 if lod == 0 else 7):
        d = rand_dir(rng)
        add_leaf(mb, rng, d * rng.random() * 0.03 + Vector((0, 0, 0.004 + rng.random() * 0.02)),
                 math.atan2(d.y, d.x) - math.pi / 2, 1.05 + rng.random() * 0.35, 0.065 + rng.random() * 0.02, 0.03,
                 0.2, 0.15, PAL['leaf_dark'], PAL['leaf'], 2, 2 if lod == 0 else 1)
    for i in range(4 if lod == 0 else 2):
        d = rand_dir(rng)
        add_floret_ball(mb, rng, d * (0.01 + rng.random() * 0.05) + Vector((0, 0, 0.035 + rng.random() * 0.015)),
                        0.015, lod, PAL['daisy'], squash=0.55, core_sub=1)
    return mb


PLANTS = {
    # name: (Builder, Radius für Abstandsregel, Höhenklasse)
    'allium': (build_allium, 0.13, 'tall'),
    'lavender': (build_lavender, 0.19, 'tall'),
    'tulip_red': (lambda r, l: build_tulip(r, PAL['tulip_red'], l), 0.14, 'mid'),
    'tulip_yellow': (lambda r, l: build_tulip(r, PAL['tulip_yellow'], l), 0.14, 'mid'),
    'daisy': (build_daisy, 0.15, 'mid'),
    'hosta': (build_hosta, 0.19, 'low'),
    'marigold': (build_marigold, 0.13, 'low'),
    'iberis': (build_iberis, 0.09, 'fill'),
}


# ---------------------------------------------------------------- Hardscape

def build_curb(rng, length=CURB_LEN, depth=CURB_T, height=CURB_H + CURB_SINK):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * (length - 0.004), v.co.y * depth, (v.co.z + 0.5) * height - CURB_SINK))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.007, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
    for v in bm.verts:
        if v.co.z > CURB_H - 0.012:
            v.co.z += (rng.random() - 0.5) * 0.003
            v.co.x += (rng.random() - 0.5) * 0.002
    bm.verts.index_update()
    mb = MB()
    verts = [v.co.copy() for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    seed = rng.random() * 100
    cols = []
    for p in verts:
        n = noise.noise(Vector((p.x * 18 + seed, p.y * 18, p.z * 18)))
        c = mul(PAL['curb'], 0.92 + 0.12 * n)
        c = mix(mul(c, 0.55), c, smooth(-0.01, 0.07, p.z))   # Schmutz/AO unten
        cols.append(c)
    bm.free()
    mb.add(verts, faces, cols)
    return mb


def build_soil(w, d, rng):
    mb = MB()
    nx, ny = max(4, round(w / 0.08)), max(4, round(d / 0.08))
    verts, cols, faces = [], [], []
    seed = rng.random() * 100
    for j in range(ny + 1):
        for i in range(nx + 1):
            x = -w / 2 + w * i / nx
            y = -d / 2 + d * j / ny
            ex, ey = 2 * x / w, 2 * y / d
            mound = (1 - ex * ex) * (1 - ey * ey)
            n = noise.noise(Vector((x * 9 + seed, y * 9, 0)))
            edge = i in (0, nx) or j in (0, ny)
            z = SOIL_EDGE + SOIL_MOUND * mound + (0 if edge else 0.006 * n)
            verts.append(Vector((x, y, z)))
            n2 = noise.noise(Vector((x * 25, y * 25 + seed, 1.0)))
            cols.append(mix(PAL['soil'], PAL['soil_light'], 0.35 + 0.5 * n2))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    mb.add(verts, faces, cols)
    # Erdklumpen / Kiesel
    for _ in range(int(w * d * 9)):
        x = (rng.random() - 0.5) * (w - 0.04)
        y = (rng.random() - 0.5) * (d - 0.04)
        ex, ey = 2 * x / w, 2 * y / d
        z = SOIL_EDGE + SOIL_MOUND * (1 - ex * ex) * (1 - ey * ey)
        r = 0.007 + rng.random() * 0.009
        pv, pf = ico(r, 0, scale=(1, 1, 0.6), jitter=0.3, rng=rng)
        c = mix(PAL['pebble'], PAL['soil_light'], rng.random() * 0.7)
        mb.add(pv, pf, c, T(x, y, z) @ Rz(rng.random() * 6))
    return mb


# ---------------------------------------------------------------- Pflanzplan

def make_layout(w, d, rng, density=1.0):
    """Hohe Pflanzen in die Mitte (Beet ist von allen Seiten sichtbar), niedrige an den Rand."""
    placed = []
    names = {'tall': ['lavender', 'allium'],
             'edge': ['tulip_red', 'tulip_yellow', 'daisy', 'marigold', 'hosta'],
             'fill': ['iberis']}

    def ok(x, y, r):
        if abs(x) > w / 2 - r * 0.6 or abs(y) > d / 2 - r * 0.6:
            return False
        return all(math.hypot(x - p['x'], y - p['y']) >= (r + p['r']) * 0.8 / math.sqrt(density) for p in placed)

    bands = [('tall', 0.0, 0.14), ('edge', 0.14, 0.5), ('edge', 0.0, 0.5), ('fill', 0.0, 0.5)]
    for cls, lo, hi in bands:
        for _ in range(int(w * d * 400)):
            # ausgeglichen: die bisher seltenste Art der Zone bevorzugen
            name = min(names[cls], key=lambda n: sum(q['name'] == n for q in placed) + rng.random() * 1.5)
            r = PLANTS[name][1]
            x = (rng.random() - 0.5) * w
            y = (lo + rng.random() * (hi - lo)) * d * (1 if rng.random() < 0.5 else -1)
            if ok(x, y, r):
                placed.append({'name': name, 'x': x, 'y': y, 'r': r, 'yaw': rng.random() * 2 * math.pi,
                               's': 0.88 + rng.random() * 0.24})
    return placed


# ---------------------------------------------------------------- Szene

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, double):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.72 if double else 0.95
    m.use_backface_culling = not double
    return m


def link(obj, coll):
    coll.objects.link(obj)
    return obj


def main():
    args = get_args()
    W, D = args['w'], args['d']
    tag = f"{W:g}x{D:g}".replace('.', '_')
    os.makedirs(OUT_MODELS, exist_ok=True)
    os.makedirs(OUT_PREV, exist_ok=True)
    reset()
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    m_plants = make_material('M_Plants', True)
    m_hard = make_material('M_Hardscape', False)

    parts_coll = bpy.data.collections.new('Parts')
    bed_coll = bpy.data.collections.new('Bed')
    scene.collection.children.link(parts_coll)
    scene.collection.children.link(bed_coll)

    stats = {'parts': {}, 'bed': {}}
    meshes = {}

    # Einzelteile
    for i, key in enumerate(['A', 'B', 'C']):
        mb = build_curb(random.Random(100 + i))
        meshes[f'Curb_{key}'] = mb.to_mesh(f'Curb_{key}', m_hard, sharp=math.radians(35))
        stats['parts'][f'Curb_{key}'] = mb.tris()
    mb = build_curb(random.Random(200), length=CURB_T + 0.02, depth=CURB_T + 0.02, height=CURB_H + CURB_SINK + 0.02)
    meshes['Corner'] = mb.to_mesh('Corner', m_hard, sharp=math.radians(35))
    stats['parts']['Corner'] = mb.tris()
    mb = build_soil(1.0, 1.0, random.Random(300))
    meshes['Soil_1x1'] = mb.to_mesh('Soil_1x1', m_hard)
    stats['parts']['Soil_1x1'] = mb.tris()
    for name, (builder, _r, _cls) in PLANTS.items():
        for lod in (0, 1):
            mb = builder(random.Random(hash(name) % 1000 + 17), lod)
            nm = f"Plant_{name.title().replace('_', '')}" + ('_LOD1' if lod else '')
            meshes[nm] = mb.to_mesh(nm, m_plants)
            stats['parts'][nm] = mb.tris()

    for nm, me in meshes.items():
        link(bpy.data.objects.new(nm, me), parts_coll)

    # Fertiges Beet
    rng = random.Random(args['seed'])
    root = link(bpy.data.objects.new(f'Flowerbed_{tag}', None), bed_coll)
    total = 0
    soil_mb = build_soil(W, D, random.Random(args['seed'] + 1))
    soil = link(bpy.data.objects.new('Soil', soil_mb.to_mesh(f'Soil_{tag}', m_hard)), bed_coll)
    soil.parent = root
    total += soil_mb.tris()
    stats['bed']['soil'] = soil_mb.tris()

    curbs = 0
    off = CURB_T / 2
    for side in (-1, 1):
        n = max(1, round(W / CURB_LEN))
        for i in range(n):
            o = link(bpy.data.objects.new(f'Curb_L{side:+d}_{i}', meshes['Curb_' + 'ABC'[rng.randrange(3)]]), bed_coll)
            o.location = (-W / 2 + W * (i + 0.5) / n, side * (D / 2 + off), rng.uniform(-0.003, 0.003))
            o.rotation_euler = (0, 0, math.radians(rng.uniform(-0.8, 0.8)) + (math.pi if side < 0 else 0))
            o.scale = (W / n / CURB_LEN, 1, 1)
            o.parent = root
            curbs += 1
        n = max(1, round(D / CURB_LEN))
        for i in range(n):
            o = link(bpy.data.objects.new(f'Curb_S{side:+d}_{i}', meshes['Curb_' + 'ABC'[rng.randrange(3)]]), bed_coll)
            o.location = (side * (W / 2 + off), -D / 2 + D * (i + 0.5) / n, rng.uniform(-0.003, 0.003))
            o.rotation_euler = (0, 0, math.pi / 2 + math.radians(rng.uniform(-0.8, 0.8)) + (math.pi if side < 0 else 0))
            o.scale = (D / n / CURB_LEN, 1, 1)
            o.parent = root
            curbs += 1
    for sx in (-1, 1):
        for sy in (-1, 1):
            o = link(bpy.data.objects.new(f'Corner_{sx:+d}{sy:+d}', meshes['Corner']), bed_coll)
            o.location = (sx * (W / 2 + off), sy * (D / 2 + off), 0)
            o.parent = root
    total += curbs * stats['parts']['Curb_A'] + 4 * stats['parts']['Corner']
    stats['bed']['curbs'] = curbs

    layout = make_layout(W, D, rng, args['density'])
    plant_tris = 0
    for i, p in enumerate(layout):
        nm = f"Plant_{p['name'].title().replace('_', '')}"
        o = link(bpy.data.objects.new(f'{nm}_{i:02d}', meshes[nm]), bed_coll)
        ex, ey = 2 * p['x'] / W, 2 * p['y'] / D
        o.location = (p['x'], p['y'], SOIL_EDGE + SOIL_MOUND * (1 - ex * ex) * (1 - ey * ey) - 0.005)
        o.rotation_euler = (0, 0, p['yaw'])
        o.scale = (p['s'],) * 3
        o.parent = root
        plant_tris += stats['parts'][nm]
    total += plant_tris
    stats['bed'].update({'w': W, 'd': D, 'plants': len(layout), 'plant_tris': plant_tris, 'total_tris': total})

    # LOD1-Beet: gleiche Erde und Kante (geteilte Meshes), Pflanzen in LOD1 -> für THREE.LOD / Mobile
    lod1_coll = bpy.data.collections.new('BedLOD1')
    scene.collection.children.link(lod1_coll)
    lod1_coll.hide_render = True
    root1 = link(bpy.data.objects.new(f'Flowerbed_{tag}_LOD1', None), lod1_coll)
    total1 = 0
    for o in list(bed_coll.objects):
        if o is root:
            continue
        me = o.data
        if me.name.startswith('Plant_'):
            me = meshes[me.name + '_LOD1']
        o1 = link(bpy.data.objects.new(o.name + '_LOD1', me), lod1_coll)
        o1.location, o1.rotation_euler, o1.scale = o.location.copy(), o.rotation_euler.copy(), o.scale.copy()
        o1.parent = root1
        total1 += len(me.loop_triangles) if me.loop_triangles else sum(len(pl.vertices) - 2 for pl in me.polygons)
    stats['bed']['total_tris_lod1'] = total1

    # Export
    def export(path, objs):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        kw = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                  export_apply=False, export_materials='EXPORT', export_extras=False)
        for extra in ({'export_vertex_color': 'ACTIVE'}, {'export_colors': True}, {}):
            try:
                bpy.ops.export_scene.gltf(**kw, **extra)
                return
            except TypeError:
                continue

    bpy.context.view_layer.update()
    export(os.path.join(OUT_MODELS, 'flowerbed_parts.glb'), list(parts_coll.objects))
    export(os.path.join(OUT_MODELS, f'flowerbed_{tag}.glb'), list(bed_coll.objects))
    export(os.path.join(OUT_MODELS, f'flowerbed_{tag}_lod1.glb'), list(lod1_coll.objects))
    stats['files'] = {f: os.path.getsize(os.path.join(OUT_MODELS, f))
                      for f in ('flowerbed_parts.glb', f'flowerbed_{tag}.glb', f'flowerbed_{tag}_lod1.glb')}

    with open(os.path.join(OUT_DOCS, f'layout_{tag}.json'), 'w') as fh:
        # Spielkoordinaten: x = x, z = -y (glTF Y-up), Drehung um Y
        json.dump({'w': W, 'd': D, 'seed': args['seed'], 'plants': [
            {'name': p['name'], 'x': round(p['x'], 3), 'z': round(-p['y'], 3), 'rotY': round(p['yaw'], 3),
             'scale': round(p['s'], 3), 'radius': p['r']} for p in layout]}, fh, indent=1)
    with open(os.path.join(OUT_DOCS, f'stats_{tag}.json'), 'w') as fh:
        json.dump(stats, fh, indent=1)
    print('STATS', json.dumps(stats))

    if args['render']:
        render_previews(scene, parts_coll, bed_coll, W, D, tag)


# ---------------------------------------------------------------- Vorschau-Renders

def look_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def render_previews(scene, parts_coll, bed_coll, W, D, tag):
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'CYCLES'):
        try:
            scene.render.engine = eng
            break
        except TypeError:
            continue
    if scene.render.engine == 'CYCLES':
        scene.cycles.samples = 64
    else:
        try:
            scene.eevee.taa_render_samples = 64
        except AttributeError:
            pass
    try:
        scene.view_settings.view_transform = 'Standard'
    except TypeError:
        pass

    world = bpy.data.worlds.new('World')
    scene.world = world
    try:
        world.use_nodes = True
    except Exception:
        pass
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.62, 0.74, 0.9, 1)
    bg.inputs['Strength'].default_value = 0.9

    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.angle = math.radians(3)
    sun.rotation_euler = (math.radians(48), 0, math.radians(35))
    scene.collection.objects.link(sun)

    gm = bpy.data.materials.new('Lawn')
    try:
        gm.use_nodes = True
    except Exception:
        pass
    pb = next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    pb.inputs['Base Color'].default_value = (*lin('#4F8F33'), 1)
    pb.inputs['Roughness'].default_value = 1.0
    bpy.ops.mesh.primitive_plane_add(size=30)
    lawn = bpy.context.active_object
    lawn.data.materials.append(gm)

    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    parts_coll.hide_render = True

    def shot(name, res, transparent=False, show_lawn=True):
        scene.render.resolution_x, scene.render.resolution_y = res
        scene.render.resolution_percentage = 100
        scene.render.film_transparent = transparent
        lawn.hide_render = not show_lawn
        scene.render.filepath = os.path.join(OUT_PREV, name)
        bpy.ops.render.render(write_still=True)

    # 1 Hero
    cam.data.type = 'PERSP'
    cam.data.lens = 40
    cam.location = (W * 0.8, -D * 2.9, 1.55)
    look_at(cam, (0, 0, 0.16))
    shot('hero.png', (1600, 1000))

    # 2 Draufsicht (Schablone), 3 Front
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = W + 0.4
    cam.location = (0, 0, 5)
    cam.rotation_euler = (0, 0, 0)
    shot('top.png', (1600, round(1600 * (D + 0.4) / (W + 0.4))), transparent=True, show_lawn=False)
    cam.location = (0, -5, 0.4)
    cam.rotation_euler = (math.radians(90), 0, 0)
    shot('front.png', (1600, round(1600 * 0.8 / (W + 0.4))), transparent=True, show_lawn=False)

    # 4 Drahtgitter-Nahaufnahme
    wire_mat = bpy.data.materials.new('Wire')
    try:
        wire_mat.use_nodes = True
    except Exception:
        pass
    wb = next(n for n in wire_mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    wb.inputs['Base Color'].default_value = (0.01, 0.01, 0.01, 1)
    wires = []
    for o in list(bed_coll.objects):
        if o.type != 'MESH':
            continue
        wo = bpy.data.objects.new(o.name + '_wire', o.data)
        wo.matrix_world = o.matrix_world.copy()
        mod = wo.modifiers.new('wf', 'WIREFRAME')
        mod.thickness = 0.0009
        mod.use_replace = True
        mod.use_even_offset = True
        mod.material_offset = 0
        wo.data = o.data
        scene.collection.objects.link(wo)
        wo.material_slots and None
        wires.append(wo)
    # Wire-Objekte bekommen das Wire-Material per Objekt-Slot
    for wo in wires:
        for slot in wo.material_slots:
            slot.link = 'OBJECT'
            slot.material = wire_mat
    cam.data.type = 'PERSP'
    cam.data.lens = 50
    cam.location = (W * 0.3, -D * 1.05, 0.62)
    look_at(cam, (W * 0.12, -D * 0.05, 0.2))
    shot('wire.png', (1600, 1000))
    for wo in wires:
        bpy.data.objects.remove(wo)

    # 5 Pflanzen-Reihe
    bed_coll.hide_render = True
    lineup = ['allium', 'lavender', 'tulip_red', 'tulip_yellow', 'daisy', 'hosta', 'marigold', 'iberis']
    step = 0.5
    objs = []
    for i, nm in enumerate(lineup):
        key = f"Plant_{nm.title().replace('_', '')}"
        o = bpy.data.objects.new('L_' + key, bpy.data.meshes[key])
        o.location = ((i - (len(lineup) - 1) / 2) * step, 0, 0)
        scene.collection.objects.link(o)
        objs.append(o)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = len(lineup) * step
    cam.location = (0, -5, 1.8)
    cam.rotation_euler = (math.radians(73), 0, 0)
    shot('plants.png', (2800, 800), transparent=True, show_lawn=False)
    # LOD1-Vergleich
    for o in objs:
        o.data = bpy.data.meshes[o.data.name + '_LOD1']
    shot('plants_lod1.png', (2800, 800), transparent=True, show_lawn=False)


main()
