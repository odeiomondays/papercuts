# Animations for the user's Cutcutcut 3D icons in icons.blend (their own models; this script only
# adds parent empties and keyframes, it never edits a mesh). Each clip is an NLA track named after
# the clip on every object it moves, so the glTF exporter (NLA_TRACKS) gives one named animation.
# Frames at 24 fps. Run inside Blender: exec(open(path).read()).
#
# Shoebox: body 'Cube', lid 'Cube.001' (origin on the hinge, rotates about local X).
#   lid X: 0 closed; OPEN = the open pose the user set in the file (lid fallen forward, ~148).
#   The lid is a flap hinged on top of the box's back wall (Blender -Y), with side flaps outside
#   the side walls; its origin is the hinge. Never key it below CLOSED (that pushes it into the box).
# Scissors (collection 'tesoura'): every piece has its origin on the screw.
#   half A = handle 'Cube.001_Cube.015' + blade 'Plane.001_Plane.006' (open at 30 deg about Z)
#   half B = handle 'Cube.008_Cube.017' + blade 'Plane.002_Plane.005' (open at 3.2 deg)
#   the file's pose is the closed one; opening turns the halves apart (see OPEN_D).
import bpy, math
from mathutils import Vector

R = math.radians
FPS = 24


def clear(ob):
    if ob.animation_data:
        for t in list(ob.animation_data.nla_tracks):
            ob.animation_data.nla_tracks.remove(t)
        ob.animation_data.action = None


def clip(ob, name, chans, interp='BEZIER'):
    """chans: [(path, index or None, [(frame, value)])] keyed into one action on an NLA track.
    interp: 'LINEAR' for a fall that keeps speeding up into the last key (no ease-out)."""
    prefs = bpy.context.preferences.edit
    old_interp = prefs.keyframe_new_interpolation_type
    prefs.keyframe_new_interpolation_type = interp
    ob.animation_data_create()
    act = bpy.data.actions.get(f'{ob.name}__{name}')
    if act:
        bpy.data.actions.remove(act)
    act = bpy.data.actions.new(f'{ob.name}__{name}')
    ob.animation_data.action = act
    first = min(k[0][0] for _, _, k in chans)
    for path, index, keys in chans:
        for f, v in keys:
            if index is None:
                setattr(ob, path, v)
                ob.keyframe_insert(path, frame=f)
            else:
                getattr(ob, path)[index] = v
                ob.keyframe_insert(path, index=index, frame=f)
    ob.animation_data.use_nla = True
    track = ob.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, int(first), act)
    ob.animation_data.action = None
    prefs.keyframe_new_interpolation_type = old_interp


def root_for(name, children, at):
    """An empty at `at` that parents `children` without moving them."""
    root = bpy.data.objects.get(name)
    if root:                       # already set up on an earlier run: move it to `at`, children stay put
        clear(root)
        root.rotation_euler = (0, 0, 0)
        root.scale = (1, 1, 1)
        bpy.context.view_layer.update()
        old = root.matrix_world.copy()
        root.location = at
        bpy.context.view_layer.update()
        for c in children:   # fold the move into the parent inverse; the children's own transforms stay
            c.matrix_parent_inverse = root.matrix_world.inverted() @ old @ c.matrix_parent_inverse
        return root
    root = bpy.data.objects.new(name, None)
    children[0].users_collection[0].objects.link(root)
    root.location = at
    root.rotation_euler = (0, 0, 0)
    root.scale = (1, 1, 1)
    root.empty_display_size = 1.0
    bpy.context.view_layer.update()
    for c in children:
        mw = c.matrix_world.copy()
        c.parent = root
        c.matrix_parent_inverse = root.matrix_world.inverted()
        c.matrix_world = mw
    return root


def world_bounds(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


# ---------------- shoebox ----------------
body = bpy.data.objects['Cube']
lid = bpy.data.objects['Cube.001']
CLOSED, OPEN = 0.0, 148.0
for o in (body, lid):
    clear(o)
lid.rotation_euler.x = R(CLOSED)
mn, mx = world_bounds([body])
box = root_for('shoebox', [body, lid], ((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
clear(box)

# open: the box crouches, the lid pops past open, swings back and settles
clip(lid, 'open', [('rotation_euler', 0, [(1, R(CLOSED)), (4, R(CLOSED + 3)), (11, R(OPEN + 12)), (15, R(OPEN - 7)), (19, R(OPEN + 3)), (23, R(OPEN))])])
clip(box, 'open', [('scale', None, [(1, (1, 1, 1)), (4, (1.07, 1.07, 0.88)), (10, (0.95, 0.95, 1.09)), (15, (1.02, 1.02, 0.97)), (20, (1, 1, 1))])])
# close: the lid falls at once, speeding up, and lands flat (no bounce: a lifted lid shows the
# rim as a stray line); the box squashes on impact
clip(lid, 'close', [('rotation_euler', 0, [(1, R(OPEN)), (5, R(OPEN * 0.6)), (8, R(CLOSED))])], 'LINEAR')
clip(box, 'close', [('scale', None, [(1, (1, 1, 1)), (8, (1, 1, 1)), (10, (1.09, 1.09, 0.85)), (14, (0.97, 0.97, 1.05)), (18, (1, 1, 1))])])
# a short wobble for idle / hover
clip(lid, 'rattle', [('rotation_euler', 0, [(1, R(CLOSED)), (4, R(CLOSED + 9)), (7, R(CLOSED)), (10, R(CLOSED + 5)), (13, R(CLOSED))])])
clip(box, 'rattle', [('rotation_euler', 1, [(1, 0), (4, R(-3)), (7, R(2.5)), (10, R(-1.5)), (13, 0)])])
lid.rotation_euler.x = R(OPEN)
box.scale = (1, 1, 1)
box.rotation_euler = (0, 0, 0)

# ---------------- scissors ----------------
A = [bpy.data.objects['Cube.001_Cube.015'], bpy.data.objects['Plane.001_Plane.006']]
B = [bpy.data.objects['Cube.008_Cube.017'], bpy.data.objects['Plane.002_Plane.005']]
screw = bpy.data.objects['Cylinder.022_Cylinder.046']
# The file's pose is CLOSED: both blades point the same way and the bent handles sit apart.
# Opening turns half A by -OPEN_D and half B by +OPEN_D (blades spread, handles part further);
# 22 each gives the drawing's ~45 degree opening.
A_SHUT, B_SHUT = 30.0, 3.2
OPEN_D = 22.0
for o in A + B + [screw]:
    clear(o)
pivot = screw.matrix_world.translation.copy()
scis = root_for('scissors', A + B + [screw], pivot)
clear(scis)


def half_keys(shut_deg, sign, keys):
    """keys in 'closing amount': 0 open, 1 shut, >1 a hair past shut, <0 wider than open."""
    return [(f, R(shut_deg + sign * OPEN_D * (1 - k))) for f, k in keys]


SNIP = [(1, 0), (4, -0.25), (7, 1.03), (9, 0.97), (13, -0.1), (16, 0)]
CLOSE = [(1, 0), (3, -0.2), (7, 1.03), (9, 0.99), (11, 1)]
OPEN_K = [(1, 1), (6, -0.18), (9, 0.06), (12, 0)]
for parts, shut, sign in ((A, A_SHUT, -1), (B, B_SHUT, 1)):
    for o in parts:
        clip(o, 'snip', [('rotation_euler', 2, half_keys(shut, sign, SNIP))])
        clip(o, 'close', [('rotation_euler', 2, half_keys(shut, sign, CLOSE))])
        clip(o, 'open', [('rotation_euler', 2, half_keys(shut, sign, OPEN_K))])
        o.rotation_euler.z = R(shut + sign * OPEN_D)   # rest pose: open, like the drawing
# the whole tool jolts on the cut
clip(scis, 'snip', [('scale', None, [(1, (1, 1, 1)), (6, (1, 1, 1)), (7, (1.12, 1.12, 0.9)), (10, (0.97, 0.97, 1.04)), (14, (1, 1, 1))]),
                    ('rotation_euler', 2, [(1, 0), (4, R(-4)), (7, R(5)), (11, R(-1)), (15, 0)])])
clip(scis, 'close', [('scale', None, [(1, (1, 1, 1)), (7, (1.1, 1.1, 0.9)), (10, (0.98, 0.98, 1.03)), (13, (1, 1, 1))])])
scis.scale = (1, 1, 1)
scis.rotation_euler = (0, 0, 0)

sc = bpy.context.scene
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, 24
print('animated', box.location, scis.location)
