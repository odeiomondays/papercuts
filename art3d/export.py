# Exports the user's Cutcutcut icons from icons.blend to public/models/<name>.glb, every NLA track
# as a named animation clip (shoebox: open, close, rattle; scissors: snip, close, open).
# Modifiers (the box's solidify + bevel) are applied in the export only. Rest pose = open.
import bpy, os, math

OUT = r'C:\Users\motta\Projects\cutcutcut\public\models'
os.makedirs(OUT, exist_ok=True)

ASSETS = {
    'shoebox': ['shoebox', 'Cube', 'Cube.001'],
    'scissors': ['scissors', 'Cube.001_Cube.015', 'Cube.008_Cube.017', 'Cylinder.022_Cylinder.046',
                 'Plane.001_Plane.006', 'Plane.002_Plane.005'],
}

for o in bpy.data.objects:
    if o.animation_data:
        for t in o.animation_data.nla_tracks:
            t.mute = False
bpy.context.scene.frame_set(1)

for name, objs in ASSETS.items():
    bpy.ops.object.select_all(action='DESELECT')
    for n in objs:
        o = bpy.data.objects[n]
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = bpy.data.objects[objs[0]]
    path = os.path.join(OUT, f'{name}.glb')
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_yup=True,
    )
    print(name, os.path.getsize(path))
