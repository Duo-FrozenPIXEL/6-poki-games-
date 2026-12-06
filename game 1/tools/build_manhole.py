"""
Gullideckel (rund, Lochkranz) für den Lawnmower Simulator – prozedural in Blender gebaut.

Aufruf (Blender headless, aus dem Projektordner):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/build_manhole.py
  ... -- --ref /pfad/zur/referenz.png     # zusätzlich Vergleichsbild Referenz | Render
  ... -- --no-render                       # nur GLB

Ausgabe:
  public/models/manhole_cover.glb          Deckel, Ursprung = Mitte Unterseite (y = 0), Meter, glTF Y-up
  assets-src/manhole/previews/*.png        Vorschau (Hero im Pflaster, Draufsicht, UV-Layout)
  assets-src/manhole/stats.json

Konventionen:
  UV0  = planare Draufsicht-Projektion: Deckelmitte = (0.5, 0.5), Außenkante = Kreis mit Radius 0.5
         -> passt 1:1 auf eine quadratische, orthografische Draufsicht-Textur (siehe Textur-Prompt).
  COLOR_0 = Graustufen-Ambient-Occlusion (Lochböden schwarz, Ränder hell), mit der Textur multiplizieren.
  Material M_Manhole: baseColorFactor = Rost-Ocker, solange keine Textur zugewiesen ist.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_MODELS = os.path.join(ROOT, 'public', 'models')
OUT_DOCS = os.path.join(ROOT, 'assets-src', 'manhole')
OUT_PREV = os.path.join(OUT_DOCS, 'previews')

# ---------------------------------------------------------------- Maße (in Radien R, aus dem Foto gemessen)
R = 0.32            # Außenradius in Metern (Ø 64 cm)
H = 0.40            # Gesamthöhe (Seitenwand) – im Foto ca. 0.2 x Durchmesser
REC = 0.045         # Lochkranz-Ebene liegt so viel tiefer als Rand und Mittelscheibe
FLOOR = 0.06        # Boden der Löcher (Sacklöcher, schwarz)
BAND_IN = 0.888     # glatter Außenring: BAND_IN .. 1.0 (Kerben sitzen darin)
DISC_R = 0.640      # Mittelscheibe oben (innerhalb des Wulsts)
DISC_FOOT = 0.680   # Mittelscheibe unten (Fase)
BEAD_R = 0.652      # Wulst am Scheibenrand
BEAD_T = 0.017
N_HOLES = 16
HOLE_RC = 0.782     # Radius des Lochkreises
HOLE_R = 0.106      # Lochradius
N_TEETH = 48
TOOTH_RC = 0.902    # gebogene Kerbschlitze im Außenring
TOOTH_R = 0.022
TOOTH_LEN = 1.75     # Schlitzlänge / Breite
TOOTH_TILT = 15.0   # Grad gegen radial
FRET_RC = 0.858     # kleine Durchbrüche zwischen den Löchern (Fachwerk)
FRET_R = 0.016
FRET_DA = 0.045     # Winkelversatz der zwei Durchbrüche je Steg (rad)
POCKET_IN = (0.692, 0.760, 0.042)   # innere Dreiecks-Tasche je Steg: Basis-r, Spitze-r, halbe Basisbreite
POCKET_OUT = (0.882, 0.795, 0.058)  # äußere Dreiecks-Tasche (Spitze nach innen, enthält die zwei kleinen Löcher)
POCKET_D = 0.022                    # Taschentiefe unter Lochkranz-Ebene
SEG = 96
GAME_HEIGHT = 0.05   # Meter, Spielvariante manhole_cover_game.glb
GAME_FLOOR = 0.015   # Radien
ALBEDO_DEFAULT = os.path.join(ROOT, 'public', 'textures', 'manhole_cover_albedo.jpg')


def lin(hexstr):
    h = hexstr.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def args_from_argv():
    a = {'render': True, 'ref': None, 'albedo': ALBEDO_DEFAULT if os.path.exists(ALBEDO_DEFAULT) else None, 'elev': 52.0, 'lens': 52.0, 'dist': 3.75, 'az': 0.0,
         'shift_x': -0.035, 'shift_y': 0.0}
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    i = 0
    while i < len(argv):
        k = argv[i]
        if k == '--no-render':
            a['render'] = False
        elif k.startswith('--'):
            key = k[2:].replace('-', '_')
            v = argv[i + 1]
            a[key] = v if key in ('ref', 'albedo') else float(v)
            i += 1
        i += 1
    return a


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new(name, me))


def cone(name, r0, r1, z0, z1, seg=32, x=0.0, y=0.0, rings=0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg,
                          radius1=r0, radius2=r1, depth=z1 - z0)
    if rings:
        vert = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6]
        bmesh.ops.subdivide_edges(bm, edges=vert, cuts=rings, use_grid_fill=True)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, (z0 + z1) / 2))
    return mesh_obj(name, bm)


def box(name, sx, sy, sz, loc, rot_z):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0),
                     matrix=__import__('mathutils').Matrix.Rotation(rot_z, 3, 'Z'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=loc)
    return mesh_obj(name, bm)


def prism(name, pts, z0, z1):
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in pts]
    hi = [bm.verts.new((x, y, z1)) for x, y in pts]
    n = len(pts)
    bm.faces.new(list(reversed(lo)))
    bm.faces.new(hi)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm)


def polar(a, r, s):
    return (r * math.cos(a) - s * math.sin(a), r * math.sin(a) + s * math.cos(a))


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def boolean(target, cutter, op='DIFFERENCE'):
    m = target.modifiers.new('bool', 'BOOLEAN')
    m.operation = op
    m.object = cutter
    m.solver = 'EXACT'
    try:
        m.use_self = True
        m.use_hole_tolerant = True
    except AttributeError:
        pass
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def build_cover(h=None, floor=None, name='ManholeCover'):
    """h/floor in Radien; ohne Angabe die exakten Foto-Maße. Die Spielvariante ist flacher."""
    global H, FLOOR
    if h is not None:
        H, FLOOR = h, floor
    Hl = H - REC
    SLOT_FLOOR = max(FLOOR, Hl - 0.215)
    # Grundkörper bis Lochkranz-Ebene, unten leicht gefast
    body = cone('ManholeCover', 0.985, 1.0, 0.0, 0.03, SEG)
    upper = cone('upper', 1.0, 1.0, 0.025, Hl, SEG)
    band = cone('band', 1.0, 0.995, Hl - 0.01, H, SEG)
    disc = cone('disc', DISC_FOOT, DISC_R, Hl - 0.01, H - 0.004, SEG)
    body = join([body, upper], name)
    boolean(body, band, 'UNION')
    boolean(body, disc, 'UNION')
    bpy.ops.mesh.primitive_torus_add(major_radius=BEAD_R, minor_radius=BEAD_T, major_segments=SEG,
                                     minor_segments=6, location=(0, 0, H - 0.006))
    bead = bpy.context.active_object
    boolean(body, bead, 'UNION')
    # Innenkante des Außenrings freistellen (Ring nur BAND_IN..1)
    inner = cone('inner', BAND_IN, BAND_IN, Hl + 0.0005, H + 0.1, SEG)
    ring_keep = cone('ring_keep', DISC_FOOT + 0.002, DISC_FOOT + 0.002, Hl - 0.02, H + 0.2, SEG)
    boolean(inner, ring_keep, 'DIFFERENCE')
    boolean(body, inner, 'DIFFERENCE')

    # Große Löcher (Sacklöcher bis FLOOR)
    cut = []
    for i in range(N_HOLES):
        a = 2 * math.pi * (i + 0.5) / N_HOLES
        cut.append(cone(f'h{i}', HOLE_R, HOLE_R * 1.04, FLOOR, H + 0.1, 24,
                        HOLE_RC * math.cos(a), HOLE_RC * math.sin(a), rings=7))
    for i in range(N_TEETH):
        a = 2 * math.pi * i / N_TEETH
        t = cone(f't{i}', TOOTH_R, TOOTH_R * 1.1, SLOT_FLOOR, H + 0.1, 10)
        t.scale = (TOOTH_LEN, 1, 1)
        t.rotation_euler = (0, 0, a + math.radians(TOOTH_TILT))
        t.location = (TOOTH_RC * math.cos(a), TOOTH_RC * math.sin(a), 0)
        bpy.context.view_layer.objects.active = t
        bpy.ops.object.select_all(action='DESELECT')
        t.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        cut.append(t)
    for i in range(N_HOLES):
        for s in (-1, 1):
            a = 2 * math.pi * i / N_HOLES + s * FRET_DA
            cut.append(cone(f'f{i}{s}', FRET_R, FRET_R * 1.1, SLOT_FLOOR, H + 0.1, 8,
                            FRET_RC * math.cos(a), FRET_RC * math.sin(a)))
    for i in range(N_HOLES):
        a = 2 * math.pi * i / N_HOLES
        for k, (rb, ra, hw) in enumerate((POCKET_IN, POCKET_OUT)):
            pts = [polar(a, rb, -hw), polar(a, rb, hw), polar(a, ra, 0.0)]
            cut.append(prism(f'p{i}{k}', pts, Hl - POCKET_D, H + 0.1))
    cutters = join(cut, 'cutters')
    boolean(body, cutters, 'DIFFERENCE')

    # Querstreben unten in den Löchern (im Foto als helle Stege sichtbar)
    bars = []
    for i in range(N_HOLES):
        a = 2 * math.pi * (i + 0.5) / N_HOLES
        c = Vector((HOLE_RC * math.cos(a), HOLE_RC * math.sin(a), FLOOR + (Hl - FLOOR) * 0.25))
        bars.append(box(f'b{i}', HOLE_R * 2.15, 0.024, min(0.03, (Hl - FLOOR) * 0.3), c, a + math.radians(58)))
    bars = join(bars, 'bars')
    boolean(body, bars, 'UNION')

    # Kanten brechen
    bv = body.modifiers.new('bevel', 'BEVEL')
    bv.width = 0.006
    bv.segments = 1
    bv.limit_method = 'ANGLE'
    bv.angle_limit = math.radians(35)
    bv.use_clamp_overlap = True
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier=bv.name)

    me = body.data
    bm = bmesh.new()
    bm.from_mesh(me)
    flat = [e for e in bm.edges if len(e.link_faces) == 2 and all(abs(f.normal.z) > 0.999 for f in e.link_faces)]
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.0), verts=[], edges=flat)  # nur waagerechte Flächen
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    try:
        me.set_sharp_from_angle(angle=math.radians(40))
    except AttributeError:
        pass

    # UV: planare Draufsicht
    while me.uv_layers:   # der Torus (Wulst) bringt eine eigene UV-Ebene mit
        me.uv_layers.remove(me.uv_layers[0])
    uv = me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        # Seitenwand/Unterseite: etwas nach innen, damit sie den dunklen Rand der Textur trifft (nicht das Weiß außen)
        side = poly.normal.z < 0.5 and poly.normal.z > -0.5 and math.hypot(*poly.center.xy) > 0.97
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if side:
                # Wandhöhe -> schmaler, sauberer Ring der Textur (0.952 oben .. 0.938 unten): Rost statt Streifen.
                # Der äußerste Texturrand (0.96–1.0) ist hell abgeplatzt und würde die Wand fleckig machen.
                rr = 0.938 + 0.014 * max(0.0, min(1.0, co.z / H))
                n = math.hypot(co.x, co.y) or 1.0
                uv.data[li].uv = (0.5 + co.x / n * rr * 0.5, 0.5 + co.y / n * rr * 0.5)
            elif poly.normal.z < -0.5:
                uv.data[li].uv = (0.5 + co.x * 0.48, 0.5 + co.y * 0.48)
            else:
                uv.data[li].uv = (0.5 + co.x * 0.5, 0.5 + co.y * 0.5)

    # COLOR_0: Höhen-AO in Vertiefungen
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        r = math.hypot(v.co.x, v.co.y)
        z = v.co.z
        g = 1.0
        ang = math.atan2(v.co.y, v.co.x)
        hi = round(ang / (2 * math.pi / N_HOLES) - 0.5)
        ha = 2 * math.pi * (hi + 0.5) / N_HOLES
        near_hole = math.hypot(v.co.x - HOLE_RC * math.cos(ha), v.co.y - HOLE_RC * math.sin(ha)) < HOLE_R * 1.05 + 0.006
        deep = near_hole or (r > 0.83 and z < Hl - POCKET_D - 0.004)
        if r < 0.965 and r > DISC_FOOT - 0.01 and z < Hl - 0.004 and deep:
            t = max(0.0, min(1.0, (z - (Hl - 0.025)) / 0.025))
            g = 0.015 + 0.985 * t * t
        elif r < 0.965 and r > DISC_FOOT - 0.01 and z < Hl - 0.004:
            t = max(0.0, min(1.0, (z - (Hl - POCKET_D)) / POCKET_D))
            g = 0.55 + 0.45 * t
        elif z < 0.03:
            g = 0.55
        ca.data[v.index].color = (g, g, g, 1.0)
    # 'Tint': nur für die Vorschau – Zonen-Helligkeit (Scheibe hell, Lochkranz dunkler, Seite dunkel)
    tint = me.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        r = math.hypot(v.co.x, v.co.y)
        if r < BEAD_R + BEAD_T + 0.006 and v.co.z > Hl + 0.012:
            g = 1.0
        elif r < BAND_IN - 0.005 and v.co.z < H - 0.012:
            g = 0.30
        elif r > 0.995 and v.co.z < H - 0.02:
            g = 0.38
        else:
            g = 0.52
        tint.data[v.index].color = (g, g, g, 1.0)
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = 0

    # In Meter skalieren und anwenden
    body.scale = (R, R, R)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return body


def material_textured(albedo, with_ao):
    """Albedo-Textur auf UV0. with_ao: Vertex-AO dazumultiplizieren (nur Vorschau –
    im Spiel macht das der GLTFLoader automatisch, weil COLOR_0 mitexportiert wird)."""
    m = bpy.data.materials.new('M_Manhole' if not with_ao else 'M_Manhole_PreviewTex')
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    pb = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    pb.inputs['Roughness'].default_value = 0.9
    pb.inputs['Metallic'].default_value = 0.0
    m.use_backface_culling = True   # geschlossener Körper -> glTF doubleSided = false
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(albedo, check_existing=True)
    tex.interpolation = 'Linear'
    if not with_ao:
        nt.links.new(tex.outputs['Color'], pb.inputs['Base Color'])
        return m
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    nt.links.new(tex.outputs['Color'], mix.inputs[6])
    nt.links.new(vc.outputs['Color'], mix.inputs[7])
    nt.links.new(mix.outputs[2], pb.inputs['Base Color'])
    return m


def material_export():
    m = bpy.data.materials.new('M_Manhole')
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    pb = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    pb.inputs['Base Color'].default_value = (*lin('#A86C36'), 1)
    pb.inputs['Roughness'].default_value = 0.85
    pb.inputs['Metallic'].default_value = 0.0
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    mix.inputs[6].default_value = (*lin('#A86C36'), 1)
    nt.links.new(vc.outputs['Color'], mix.inputs[7])
    nt.links.new(mix.outputs[2], pb.inputs['Base Color'])
    return m


def material_preview():
    """Prozeduraler Rost nur für die Vergleichs-Renders (wird nicht exportiert)."""
    m = bpy.data.materials.new('M_Manhole_Preview')
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    pb = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    pb.inputs['Roughness'].default_value = 0.9
    tc = N.new('ShaderNodeTexCoord')
    n1 = N.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 3.0
    n1.inputs['Detail'].default_value = 8.0
    n1.inputs['Roughness'].default_value = 0.62
    L.new(tc.outputs['Object'], n1.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB')
    cr = ramp.color_ramp
    cr.elements[0].position = 0.3
    cr.elements[0].color = (*lin('#5A3520'), 1)
    cr.elements[1].position = 0.62
    cr.elements[1].color = (*lin('#C68D48'), 1)
    e = cr.elements.new(0.48)
    e.color = (*lin('#9C6530'), 1)
    L.new(n1.outputs['Fac'], ramp.inputs['Fac'])
    # dunkle Schlieren (Ruß/Schmutz)
    n2 = N.new('ShaderNodeTexNoise')
    n2.inputs['Scale'].default_value = 6.0
    n2.inputs['Detail'].default_value = 4.0
    L.new(tc.outputs['Object'], n2.inputs['Vector'])
    r2 = N.new('ShaderNodeValToRGB')
    r2.color_ramp.elements[0].position = 0.58
    r2.color_ramp.elements[0].color = (1, 1, 1, 1)
    r2.color_ramp.elements[1].position = 0.72
    r2.color_ramp.elements[1].color = (*lin('#4A3A30'), 1)
    L.new(n2.outputs['Fac'], r2.inputs['Fac'])
    m1 = N.new('ShaderNodeMix')
    m1.data_type = 'RGBA'
    m1.blend_type = 'MULTIPLY'
    m1.inputs['Factor'].default_value = 1.0
    L.new(ramp.outputs['Color'], m1.inputs[6])
    L.new(r2.outputs['Color'], m1.inputs[7])
    vc = N.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    m2 = N.new('ShaderNodeMix')
    m2.data_type = 'RGBA'
    m2.blend_type = 'MULTIPLY'
    m2.inputs['Factor'].default_value = 1.0
    L.new(m1.outputs[2], m2.inputs[6])
    L.new(vc.outputs['Color'], m2.inputs[7])
    tn = N.new('ShaderNodeVertexColor')
    tn.layer_name = 'Tint'
    m3 = N.new('ShaderNodeMix')
    m3.data_type = 'RGBA'
    m3.blend_type = 'MULTIPLY'
    m3.inputs['Factor'].default_value = 1.0
    L.new(m2.outputs[2], m3.inputs[6])
    L.new(tn.outputs['Color'], m3.inputs[7])
    L.new(m3.outputs[2], pb.inputs['Base Color'])
    bump = N.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.35
    bump.inputs['Distance'].default_value = 0.002
    n3 = N.new('ShaderNodeTexNoise')
    n3.inputs['Scale'].default_value = 60.0
    n3.inputs['Detail'].default_value = 6.0
    L.new(tc.outputs['Object'], n3.inputs['Vector'])
    L.new(n3.outputs['Fac'], bump.inputs['Height'])
    L.new(bump.outputs['Normal'], pb.inputs['Normal'])
    return m


def cobble_material():
    m = bpy.data.materials.new('Cobble')
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    pb = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    pb.inputs['Roughness'].default_value = 0.9
    tc = N.new('ShaderNodeTexCoord')
    br = N.new('ShaderNodeTexBrick')
    br.offset = 0.45
    br.offset_frequency = 2
    br.squash = 1.0
    br.inputs['Color1'].default_value = (*lin('#E2E2E0'), 1)
    br.inputs['Color2'].default_value = (*lin('#B9B9B8'), 1)
    br.inputs['Mortar'].default_value = (*lin('#3C3C3C'), 1)
    br.inputs['Scale'].default_value = 1.0
    br.inputs['Mortar Size'].default_value = 0.0045
    br.inputs['Mortar Smooth'].default_value = 0.15
    br.inputs['Bias'].default_value = 0.0
    br.inputs['Brick Width'].default_value = 0.068
    br.inputs['Row Height'].default_value = 0.052
    L.new(tc.outputs['Object'], br.inputs['Vector'])
    L.new(br.outputs['Color'], pb.inputs['Base Color'])
    bump = N.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.6
    L.new(br.outputs['Fac'], bump.inputs['Height'])
    L.new(bump.outputs['Normal'], pb.inputs['Normal'])
    return m


def export_glb(obj, path):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
              export_apply=False, export_materials='EXPORT', export_extras=False)
    for extra in ({'export_vertex_color': 'ACTIVE', 'export_all_vertex_colors': False},
                  {'export_vertex_color': 'ACTIVE'}, {'export_colors': True}, {}):
        try:
            bpy.ops.export_scene.gltf(**kw, **extra)
            return
        except TypeError:
            continue


def look_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def render_previews(scene, cover, a):
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'CYCLES'):
        try:
            scene.render.engine = eng
            break
        except TypeError:
            continue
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
    bg.inputs['Color'].default_value = (0.8, 0.84, 0.9, 1)
    bg.inputs['Strength'].default_value = 0.75

    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy = 2.6
    sun.data.angle = math.radians(12)
    sun.rotation_euler = (math.radians(38), 0, math.radians(140))
    scene.collection.objects.link(sun)

    bpy.ops.mesh.primitive_plane_add(size=8)
    ground = bpy.context.active_object
    ground.data.materials.append(cobble_material())

    prev_mat = material_textured(a['albedo'], True) if a['albedo'] else material_preview()
    export_mat = cover.data.materials[0]
    cover.data.materials[0] = prev_mat

    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam

    def shot(name, res):
        scene.render.resolution_x, scene.render.resolution_y = res
        scene.render.resolution_percentage = 100
        scene.render.filepath = os.path.join(OUT_PREV, name)
        bpy.ops.render.render(write_still=True)
        return scene.render.filepath

    # 1 Gleiche Perspektive wie das Referenzfoto (398 x 374)
    el, az = math.radians(a['elev']), math.radians(a['az'])
    d = a['dist'] * R
    target = Vector((0, 0, H * R * 0.5))
    cam.location = target + Vector((math.sin(az) * math.cos(el) * d, -math.cos(az) * math.cos(el) * d,
                                    math.sin(el) * d))
    look_at(cam, target)
    cam.data.lens = a['lens']
    cam.data.sensor_fit = 'HORIZONTAL'
    cam.data.shift_x = a['shift_x']
    cam.data.shift_y = a['shift_y']
    hero = shot('match.png', (796, 748))

    # 2 Draufsicht orthografisch (zeigt Muster und UV-Raum)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 2 * R * 1.02
    cam.data.shift_x = cam.data.shift_y = 0
    cam.location = (0, 0, 3)
    cam.rotation_euler = (0, 0, 0)
    ground.hide_render = True
    scene.render.film_transparent = True
    shot('top.png', (1024, 1024))

    # 3 UV-Vorlage: exakt der UV-Raum (Kreis berührt die Bildränder), flache Zonen-Graustufen
    cam.data.ortho_scale = 2 * R
    gm = bpy.data.materials.new('Guide')
    try:
        gm.use_nodes = True
    except Exception:
        pass
    N, L = gm.node_tree.nodes, gm.node_tree.links
    for n in list(N):
        if n.type != 'OUTPUT_MATERIAL':
            N.remove(n)
    out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    em = N.new('ShaderNodeEmission')
    t1, t2 = N.new('ShaderNodeVertexColor'), N.new('ShaderNodeVertexColor')
    t1.layer_name, t2.layer_name = 'Tint', 'Col'
    mx = N.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.blend_type = 'MULTIPLY'
    mx.inputs['Factor'].default_value = 1.0
    L.new(t1.outputs['Color'], mx.inputs[6])
    L.new(t2.outputs['Color'], mx.inputs[7])
    L.new(mx.outputs[2], em.inputs['Color'])
    L.new(em.outputs['Emission'], out.inputs['Surface'])
    cover.data.materials[0] = gm
    scene.render.film_transparent = False
    bgn = scene.world.node_tree.nodes['Background']
    bgc = tuple(bgn.inputs['Color'].default_value)
    bgn.inputs['Color'].default_value = (1, 1, 1, 1)   # außerhalb des Kreises = unbenutzt (weiß)
    bgn.inputs['Strength'].default_value = 1.0
    sun.hide_render = True
    shot('uv_guide.png', (2048, 2048))
    sun.hide_render = False
    bgn.inputs['Color'].default_value = bgc
    bgn.inputs['Strength'].default_value = 0.75
    scene.render.film_transparent = False
    ground.hide_render = False
    cam.data.type = 'PERSP'

    cover.data.materials[0] = export_mat

    if a['ref']:
        compare(a['ref'], hero, os.path.join(OUT_PREV, 'compare.png'))


def compare(ref_path, render_path, out_path):
    ref = bpy.data.images.load(ref_path)
    ren = bpy.data.images.load(render_path)
    rw, rh = ref.size
    W, Hh = ren.size
    rp = np.array(ref.pixels[:], dtype=np.float32).reshape(rh, rw, 4)
    pp = np.array(ren.pixels[:], dtype=np.float32).reshape(Hh, W, 4)
    # Referenz per nächstem Nachbarn auf Render-Größe
    ys = (np.arange(Hh) * rh / Hh).astype(int)
    xs = (np.arange(W) * rw / W).astype(int)
    rp2 = rp[ys][:, xs]
    rp2[..., 3] = 1
    pp[..., 3] = 1
    gap = np.ones((Hh, 12, 4), dtype=np.float32)
    # Überblendung (50/50) als drittes Feld für Formvergleich
    blend = rp2 * 0.5 + pp * 0.5
    out = np.concatenate([rp2, gap, pp, gap, blend], axis=1)
    img = bpy.data.images.new('compare', out.shape[1], out.shape[0], alpha=True)
    img.pixels = out.ravel()
    img.filepath_raw = out_path
    img.file_format = 'PNG'
    img.save()


def main():
    a = args_from_argv()
    os.makedirs(OUT_MODELS, exist_ok=True)
    os.makedirs(OUT_PREV, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'

    def finish(obj, glb):
        obj.data.materials.clear()   # boolean mit dem Torus hinterlässt einen leeren Slot 0
        obj.data.materials.append(material_textured(a['albedo'], False) if a['albedo'] else material_export())
        export_glb(obj, os.path.join(OUT_MODELS, glb))

    # Spielvariante: gleiche Draufsicht, aber nur GAME_HEIGHT hoch -> liegt im Rasen auf y=0,
    # ohne dass die Bodenebene durch die Löcher schneidet (die Lochböden bleiben schwarz).
    h0, f0 = H, FLOOR
    game = build_cover(GAME_HEIGHT / R, GAME_FLOOR, 'ManholeCoverGame')
    finish(game, 'manhole_cover_game.glb')
    game_tris = sum(len(p.vertices) - 2 for p in game.data.polygons)
    bpy.data.objects.remove(game, do_unlink=True)

    cover = build_cover(h0, f0)
    path = os.path.join(OUT_MODELS, 'manhole_cover.glb')
    finish(cover, 'manhole_cover.glb')

    tris = sum(len(p.vertices) - 2 for p in cover.data.polygons)
    stats = {'tris': tris, 'game_tris': game_tris, 'game_height_m': GAME_HEIGHT, 'verts': len(cover.data.vertices), 'diameter_m': 2 * R, 'height_m': round(H * R, 4),
             'file_bytes': os.path.getsize(path)}
    with open(os.path.join(OUT_DOCS, 'stats.json'), 'w') as fh:
        json.dump(stats, fh, indent=1)
    print('STATS', json.dumps(stats))

    if a['render']:
        render_previews(scene, cover, a)


main()
