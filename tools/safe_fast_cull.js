import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

# 1. Restore Camera if needed
cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new(name='Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

cam.location = (-963.60, 76.71, 77.71)
cam.rotation_euler = (mathutils.Euler((1.570796, 0.0, -1.448623), 'XYZ')) # [90 deg, 0 deg, -83 deg]
cam.data.lens_unit = 'FOV'
import math
cam.data.angle = math.radians(95.0)
bpy.context.scene.camera = cam

cam_loc = cam.location.copy()

# Double-sided or billboard plants/foliage/water/campfire to protect
protected_names = {
    'cherry_leaves', 'oak_leaves', 'birch_leaves', 'dark_oak_leaves', 'acacia_leaves',
    'bush', 'short_grass', 'tall_grass', 'tall_seagrass', 'seagrass', 'pink_petals',
    'campfire', 'stationary_water', 'stationary_lava', 'lily_pad', 'water',
    'brown_mushroom', 'red_mushroom', 'lilac', 'peony', 'lily_of_the_valley',
    'sugar_cane', 'vines', 'firefly_bush', 'wildflowers', 'dandelion', 'poppy',
    'azure_bluet', 'cornflower', 'tulip', 'sunflower', 'rose_bush', 'sweet_berry_bush',
    'torch', 'bell', 'cauldron', 'brewing_stand', 'chest', 'bed'
}

solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(pn in o.name.lower() for pn in protected_names)
]

cull_stats = {}
total_faces_before = 0
total_removed = 0

# FAST OBJECT-MODE BMESH PROCESSING (Never calls mode_set)
for obj in solid_mesh_objs:
    mesh = obj.data
    faces_before = len(mesh.polygons)
    total_faces_before += faces_before
    if faces_before == 0:
        continue
        
    mw = obj.matrix_world
    rot_mat = mw.to_3x3()
    
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        wn = (rot_mat @ f.normal).normalized()
        
        # 1. Purge bottom faces (pointing straight down into void/bedrock)
        if wn.z < -0.7:
            faces_to_delete.append(f)
            continue
            
        # 2. Away-facing faces (backfaces relative to camera vantage point)
        # Protect player ledge within 4.0 blocks
        vec_to_face = wc - cam_loc
        dist = vec_to_face.length
        if dist > 4.0:
            dir_to_face = vec_to_face / dist
            if dir_to_face.dot(wn) > 0.15:
                faces_to_delete.append(f)
                
    count = len(faces_to_delete)
    if count > 0:
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
        # Delete orphaned verts
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        
        bm.to_mesh(mesh)
        mesh.update()
        
    bm.free()
    
    total_removed += count
    cull_stats[obj.name] = {
        'before': faces_before,
        'removed': count,
        'remaining': len(mesh.polygons)
    }

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'camera_restored_to': [round(cam_loc.x, 2), round(cam_loc.y, 2), round(cam_loc.z, 2)],
    'total_solid_faces_before': total_faces_before,
    'total_faces_removed': total_removed,
    'total_scene_faces_remaining': total_scene_faces,
    'percent_culled': round((total_removed / total_faces_before) * 100, 1) if total_faces_before else 0,
    'top_cleaned': dict(sorted(cull_stats.items(), key=lambda item: item[1]['removed'], reverse=True)[:10])
}
`;

async function main() {
    console.log('Running crash-proof object-mode visibility cull in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
