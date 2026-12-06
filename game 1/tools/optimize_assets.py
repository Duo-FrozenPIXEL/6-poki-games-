"""
Bereitet die Roh-Assets aus assets-src/ für das Spiel auf und schreibt sie nach public/models/.

Aufruf (Blender headless):
  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/optimize_assets.py

Was passiert:
  - Texturen auf max. 1024 px verkleinert und als WebP exportiert (behält Alpha)
  - nicht benötigte Varianten entfernt (Zaun-Pack, Mülltonnen)
  - Baum-Pack in drei einzelne Bäume aufgeteilt (Spec/Gloss -> Metal/Rough macht Blender beim Import)
  - Trampolin: Sprungtuch und Netz (über 1 Mio. Dreiecke) durch schlanke Ersatzgeometrie ersetzt
  - Gartenschuppen: im Raum um 50° gedreht modelliert -> so gedreht, dass die Tür nach +Z (Spiel-Vorderseite) zeigt
"""
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets-src')
OUT = os.path.join(ROOT, 'public', 'models')
MAX_TEX = 1024


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(name):
    reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name))


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def delete(objs):
    objs = list(objs)
    if not objs:
        return
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.object.delete()


def shrink_images():
    for img in bpy.data.images:
        if img.size[0] > MAX_TEX or img.size[1] > MAX_TEX:
            f = MAX_TEX / max(img.size[0], img.size[1])
            img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))


def apply_all_transforms():
    """Hierarchie auflösen, Transformationen in die Meshes backen (Weltkoordinaten bleiben erhalten)."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes():
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes()[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    delete([o for o in bpy.context.scene.objects if o.type == 'EMPTY'])
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes():
        if o.data.shape_keys is None:
            o.select_set(True)
    if bpy.context.selected_objects:
        bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
        bpy.ops.object.make_single_user(object=True, obdata=True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def world_bounds(objs):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mn = Vector(map(min, mn, w))
            mx = Vector(map(max, mx, w))
    return mn, mx


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def recenter(objs, center_xy=True):
    """Objekte so verschieben, dass sie auf z=0 stehen und (optional) in XY zentriert sind."""
    mn, mx = world_bounds(objs)
    off = Vector(((mn.x + mx.x) / 2 if center_xy else 0, (mn.y + mx.y) / 2 if center_xy else 0, mn.z))
    for o in objs:
        o.location -= off


def export(name, animations=False, selected=None):
    if selected is not None:
        bpy.ops.object.select_all(action='DESELECT')
        for o in selected:
            o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, name),
        export_format='GLB',
        export_image_format='WEBP',
        export_image_quality=85,
        export_animations=animations,
        export_yup=True,
        export_apply=False,
        use_selection=selected is not None,
    )
    print('EXPORTED', name, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')


# --------------------------------------------------------------------------------------------
def trailer():
    load('31244d0da06243fe82fd4ad1828231c9.glb')
    shrink_images()
    export('trailer.glb')


def fence():
    load('fence_pack_-_low_poly_game_ready.glb')
    # Nur Stil 1 (Lattenzaun) in drei Farben behalten: Holz (Style1), Weiß (Style4), Grau (Style6)
    keep = {
        'Style1': 'wood',
        'Style4': 'white',
        'Style6': 'gray',
    }
    wanted = {}
    for style, color in keep.items():
        grp = bpy.data.objects[style]
        for child in grp.children_recursive:
            if child.type != 'MESH':
                continue
            base = child.parent.name if child.parent else child.name
            if base.startswith('FenceStyle1Long'):
                wanted[child] = f'fence_{color}'
            elif base.startswith('PoleStyle1Low'):
                wanted[child] = f'post_{color}'
    delete([o for o in meshes() if o not in wanted])
    apply_all_transforms()
    for o, name in wanted.items():
        o.name = name
        o.data.name = name
        # Ursprung: Zaunfeld/Pfosten mittig, Unterkante z=0
        recenter([o])
    shrink_images()
    export('fence.glb')


def trash_can():
    load('trash_can.glb')
    delete([o for o in meshes() if 'Green' not in o.name])
    apply_all_transforms()
    o = meshes()[0]
    o.name = 'bin'
    recenter([o])
    shrink_images()
    export('bin.glb')


def tree():
    load('tree_animate.glb')
    apply_all_transforms()
    objs = meshes()
    # Animierte Meshes: Transformationen ohne transform_apply backen (Shape Keys verhindern das)
    for o in objs:
        if o.data.shape_keys is not None:
            mw = o.matrix_world.copy()
            o.parent = None
            o.data.transform(mw, shape_keys=True)
            o.matrix_world.identity()
    delete([o for o in bpy.context.scene.objects if o.type == 'EMPTY'])
    objs = meshes()

    # Stamm-Cluster bestimmen: Rinden-Mesh in lose Teile zerlegen
    bark = next(o for o in objs if o.active_material and o.active_material.name == 'Bark')
    bm = bmesh.new()
    bm.from_mesh(bark.data)
    xs = sorted(v.co.x for v in bm.verts)
    bm.free()
    lo, hi = xs[0], xs[-1]
    # Die drei Bäume liegen nebeneinander auf der X-Achse: in drei gleich breite Streifen teilen
    edges = [lo + (hi - lo) * k / 3 for k in range(4)]
    edges[0] -= 1e3
    edges[3] += 1e3

    # Pro Mesh die losen Teile anhand ihres X-Schwerpunkts einem Baum zuordnen
    parts = {0: [], 1: [], 2: []}
    for o in list(objs):
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.separate(type='LOOSE')
        bpy.ops.object.mode_set(mode='OBJECT')
        for p in bpy.context.selected_objects:
            c = sum((Vector(v.co) for v in p.data.vertices), Vector()) / max(1, len(p.data.vertices))
            idx = 0 if c.x < edges[1] else (1 if c.x < edges[2] else 2)
            parts[idx].append(p)

    result = []
    for idx, ps in parts.items():
        by_mat = {}
        for p in ps:
            by_mat.setdefault(p.active_material.name, []).append(p)
        pieces = [join(v, f'tree{idx}_{m}') for m, v in by_mat.items()]
        mn, mx = world_bounds(pieces)
        off = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
        # Stammfuß als Ursprung: XY-Zentrum des Rindenteils
        barkp = [p for p in pieces if p.name.endswith('Bark')]
        if barkp:
            bmn, bmx = world_bounds(barkp)
            off = Vector(((bmn.x + bmx.x) / 2, (bmn.y + bmx.y) / 2, bmn.z))
        for p in pieces:
            p.data.transform(Matrix.Translation(-off), shape_keys=True)
        root = bpy.data.objects.new(f'tree{idx}', None)
        bpy.context.scene.collection.objects.link(root)
        for p in pieces:
            p.parent = root
        result.append((root, pieces))
        print('TREE', idx, [p.name for p in pieces], 'size', mx - mn)

    # Bäume für den Export nebeneinander lassen (Ursprung je Baum = Wurzel-Empty)
    for i, (root, _) in enumerate(result):
        root.location = Vector((i * 3.0, 0, 0))
    shrink_images()
    export('tree.glb', animations=True)


def trampoline():
    load('trampoline.glb')
    objs = meshes()
    by_mat = lambda name: [o for o in objs if o.active_material and o.active_material.name == name]
    jump_mat = by_mat('material')
    net = by_mat('netaround')
    pad = by_mat('blueplastic')
    mn, mx = world_bounds(jump_mat)
    mat_r = max(mx.x - mn.x, mx.y - mn.y) / 2
    mat_z = mx.z
    nmn, nmx = world_bounds(net)
    delete(jump_mat + net)

    apply_all_transforms()
    # Polster stark reduzieren (flacher Ring, verträgt das gut)
    for o in [o for o in meshes() if o.active_material and o.active_material.name == 'blueplastic']:
        m = o.modifiers.new('dec', 'DECIMATE')
        m.ratio = 0.04
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier='dec')

    # Sprungtuch als Scheibe
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=mat_r, fill_type='TRIFAN', location=(0, 0, mat_z - 0.005))
    disk = bpy.context.active_object
    disk.name = 'jumpmat'
    jm = bpy.data.materials.new('jumpmat')
    jm.use_nodes = True
    bsdf = jm.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1)
    bsdf.inputs['Roughness'].default_value = 0.8
    disk.data.materials.append(jm)

    # Netz als offener Zylinder (Maschen-Textur kommt im Spiel per Alpha-Map dazu)
    net_r = 1.45
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=net_r, depth=nmx.z - mat_z, end_fill_type='NOTHING',
                                        location=(0, 0, (nmx.z + mat_z) / 2))
    cyl = bpy.context.active_object
    cyl.name = 'net'
    nm = bpy.data.materials.new('net')
    nm.use_nodes = True
    nm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.05, 0.05, 1)
    cyl.data.materials.append(nm)

    for o in meshes():
        o.select_set(True)
    recenter(meshes())
    shrink_images()
    export('trampoline.glb')
    tris = sum(len(o.data.polygons) for o in meshes())
    print('TRAMPOLINE polys', tris)


# Das Schuppen-Modell steht um 50° um die Hochachse gedreht im Raum (Tür-Giebel zeigt dort nach 50°).
# Ziel: Tür zeigt nach -Y (= +Z in Three.js, wie beim prozeduralen Schuppen), Länge (5 m) entlang Tiefe.
SHED_YAW_DEG = -90 - 50


def shed():
    load('garden_shed.glb')
    apply_all_transforms()
    rot = Matrix.Rotation(math.radians(SHED_YAW_DEG), 4, 'Z')
    for o in meshes():
        o.data.transform(rot)
    recenter(meshes())
    shrink_images()
    export('shed.glb')
    mn, mx = world_bounds(meshes())
    print('SHED size', mx - mn)


def mower():
    load('push_lawnmower_prop_intact__damaged.glb')
    # Intakte und beschädigte Variante getrennt exportieren
    intact = [o for o in meshes() if o.name.startswith('lm_')]
    broken = [o for o in meshes() if o.name.startswith('brokenlm')]
    apply_all_transforms()
    for group, name in ((intact, 'mower.glb'), (broken, 'mower_broken.glb')):
        recenter(group)
        export(name, selected=group)


GNOME_HEIGHT = 0.55  # Meter; das Original ist nur 21 cm hoch, im Spiel soll er etwa kniehoch wirken


def gnome():
    """Gartenzwerg (schmoldt.art, CC-BY-4.0): steht schon aufrecht und schaut nach -Y (= +Z in Three.js)."""
    load('garden_gnome.glb')
    apply_all_transforms()
    objs = meshes()
    mn, mx = world_bounds(objs)
    s = GNOME_HEIGHT / (mx.z - mn.z)
    for o in objs:
        o.data.transform(Matrix.Scale(s, 4))
    recenter(objs)
    shrink_images()
    export('gnome.glb')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    import sys
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for fn in (trailer, fence, trash_can, tree, trampoline, shed, mower, gnome):
        if not only or fn.__name__ in only:
            print('=== ', fn.__name__)
            fn()
