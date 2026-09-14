import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import mathutils
import math

cam = bpy.data.objects.get("Camera")
cam_eye = cam.location.copy()

# Marker 3 is on the occluding ridge
m3 = mathutils.Vector((-914.90, -136.24, 67.00))

# Vector from camera eye to ridge crest
v_eye_m3 = m3 - cam_eye
dist_m3 = math.sqrt(v_eye_m3.x**2 + v_eye_m3.y**2)
# Sight slope: (Z_ridge - Z_eye) / horizontal_dist
slope_m3 = (m3.z - cam_eye.z) / dist_m3

print(f"Camera Eye: {cam_eye}")
print(f"Ridge Crest (Marker 3): {m3}, dist={dist_m3:.2f}, slope={slope_m3:.4f}")

# Target region: behind the ridge (Y < -140, X in [-970, -780])
# We want to check all faces of terrain and trees in this sector
sector_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o.name not in ['Camera', 'Light', 'Campfire__4', 'Campfire__4.001', 'CAMERA_VIEW_GUIDE', 'VIEWPORT_LOOK_GUIDE']
]

# Specifically protect the campsite
min_safe_x, max_safe_x = -975.0, -945.0
min_safe_y, max_safe_y = 60.0, 90.0

occluded_faces_count = 0
visible_faces_count = 0
per_object_stats = {}

# Also let's find the maximum ridge elevation profile along X/Y around the ridge Y in [-160, -120]
# Sample ridge terrain points to create a continuous ridge height profile
ridge_samples = []
for o in sector_objs:
    if 'grass' in o.name.lower() or 'stone' in o.name.lower() or 'dirt' in o.name.lower():
        mw = o.matrix_world
        for f in o.data.polygons:
            wc = mw @ f.center
            if -160 <= wc.y <= -120 and -960 <= wc.x <= -850:
                h_dist = math.sqrt((wc.x - cam_eye.x)**2 + (wc.y - cam_eye.y)**2)
                if h_dist > 0:
                    slope = (wc.z - cam_eye.z) / h_dist
                    ridge_samples.append((wc.x, wc.y, wc.z, slope))

max_ridge_slope = max(s[3] for s in ridge_samples) if ridge_samples else slope_m3
print(f"Found {len(ridge_samples)} ridge samples. Max ridge slope to camera = {max_ridge_slope:.4f}")

# For testing: check how many faces behind Y < -140 fall below the sight slope (occluded) vs above (peaks)
for o in sector_objs:
    mw = o.matrix_world
    occ = 0
    vis = 0
    for f in o.data.polygons:
        wc = mw @ f.center
        # Check if behind ridge
        if wc.y < -140 and -970 <= wc.x <= -780:
            h_dist = math.sqrt((wc.x - cam_eye.x)**2 + (wc.y - cam_eye.y)**2)
            # Sight line height at this horizontal distance
            # Add a small tolerance (e.g. 1.0 block) so we don't graze the crest
            sight_z = cam_eye.z + (slope_m3 * h_dist) - 0.5
            
            if wc.z < sight_z:
                occ += 1
            else:
                vis += 1
                
    if occ > 0 or vis > 0:
        per_object_stats[o.name] = {'occluded_below_sight': occ, 'visible_peak_above_sight': vis}
        occluded_faces_count += occ
        visible_faces_count += vis

__result__ = {
    'camera_eye': list(cam_eye),
    'ridge_crest': list(m3),
    'slope': slope_m3,
    'total_occluded_valley_faces': occluded_faces_count,
    'total_preserved_peak_faces': visible_faces_count,
    'per_object_stats': per_object_stats
}
`;

async function main() {
    console.log("Simulating precise line-of-sight culling behind ridge...");
    const res = await runBlenderPy(pyScript);
    console.log("Simulation Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
