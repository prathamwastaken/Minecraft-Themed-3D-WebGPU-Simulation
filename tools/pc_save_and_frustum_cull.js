import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import math
import os

print("=== STEP 1: SAVING BACKUP .BLEND FILE ===")
backup_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_landscape_backup.blend"
bpy.ops.wm.save_as_mainfile(filepath=backup_path)
print(f"Backup saved to: {backup_path}")

print("=== STEP 2: CAMERA FRUSTUM CULLING WITH SAFETY PADDING ===")

# Camera position & forward target
cam_pos = mathutils.Vector((-960.5, 74.0, 77.62))

# 1. 35m Foreground Bubble: All geometry within 35m around Steve & Campfire is 100% locked & preserved
FOREGROUND_BUBBLE_DIST = 35.0

# 2. Mid & Far Horizontal Cone Angles (relative to forward +X axis):
# Left limit: -55 degrees (wide left peripheral)
# Right limit: +75 degrees (extra +35 deg padding for snowfall right-pan & campfire zoom)
LEFT_ANGLE_LIMIT_DEG = -55.0
RIGHT_ANGLE_LIMIT_DEG = 75.0

# 3. Vertical Cone Angles:
PITCH_MIN_DEG = -50.0  # Down into the valley
PITCH_MAX_DEG = 50.0   # Up into the sky

purged_faces = 0
empty_objs = []

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = []
    
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        rel = c - cam_pos
        dist_2d = math.sqrt(rel.x * rel.x + rel.y * rel.y)
        dist_3d = rel.length
        
        # Always preserve immediate foreground bubble (Steve's cliff, campfire, close trees)
        if dist_3d <= FOREGROUND_BUBBLE_DIST:
            continue
            
        # Must be in front of Steve
        if rel.x <= 0:
            del_faces.append(f)
            purged_faces += 1
            continue
            
        # Calculate yaw angle (in degrees from forward +X)
        # rel.y > 0 is Right (+Y), rel.y < 0 is Left (-Y)
        yaw_deg = math.degrees(math.atan2(rel.y, rel.x))
        pitch_deg = math.degrees(math.atan2(rel.z, dist_2d))
        
        # Check if outside padded camera cone
        if yaw_deg < LEFT_ANGLE_LIMIT_DEG or yaw_deg > RIGHT_ANGLE_LIMIT_DEG or pitch_deg < PITCH_MIN_DEG or pitch_deg > PITCH_MAX_DEG:
            del_faces.append(f)
            purged_faces += 1
            
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()
    
    if len(obj.data.polygons) == 0:
        empty_objs.append(obj.name)
        bpy.data.objects.remove(obj, do_unlink=True)

remaining_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
remaining_objs = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Padded Camera Frustum Culling Complete!',
    'backup_saved_to': backup_path,
    'purged_unseen_faces': purged_faces,
    'empty_objects_removed': len(empty_objs),
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs,
    'padding_specs': {
        'foreground_bubble_radius_meters': FOREGROUND_BUBBLE_DIST,
        'horizontal_cone': [f"{LEFT_ANGLE_LIMIT_DEG} deg (Left)", f"{RIGHT_ANGLE_LIMIT_DEG} deg (Right)"],
        'vertical_cone': [f"{PITCH_MIN_DEG} deg (Down)", f"{PITCH_MAX_DEG} deg (Up)"]
    }
}
`;

async function main() {
    console.log('Running Backup & Padded Frustum Culling on PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
