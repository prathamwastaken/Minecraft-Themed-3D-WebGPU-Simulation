import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils
import bmesh
from mathutils.kdtree import KDTree

p1 = (-919.17, 28.34, 35.54)
p2 = (-990.79, -9.13, -10.28)

min_x = min(p1[0], p2[0]) - 5.0
max_x = max(p1[0], p2[0]) + 5.0
min_y = min(p1[1], p2[1]) - 5.0
max_y = max(p1[1], p2[1]) + 5.0
min_z = min(p1[2], p2[2]) - 5.0
max_z = max(p1[2], p2[2]) + 5.0

print(f"Inspecting cave stone in box: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}], Z=[{min_z}, {max_z}]")

# Build KDTree of Dirt and Grass_Block vertices in/near this region
surface_pts = []
for name in ['Grass_Block', 'Dirt']:
    obj = bpy.data.objects.get(name)
    if obj and len(obj.data.polygons) > 0:
        mw = obj.matrix_world
        for v in obj.data.vertices:
            wc = mw @ v.co
            if min_x - 10 <= wc.x <= max_x + 10 and min_y - 10 <= wc.y <= max_y + 10:
                surface_pts.append(wc)

kd = None
if surface_pts:
    kd = KDTree(len(surface_pts))
    for i, pt in enumerate(surface_pts):
        kd.insert(pt, i)
    kd.balance()

stone_obj = bpy.data.objects.get("Stone")
stone_in_box = 0
stone_isolated = 0
stone_connected = 0

if stone_obj:
    mw = stone_obj.matrix_world
    for f in stone_obj.data.polygons:
        wc = mw @ f.center
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y and min_z <= wc.z <= max_z:
            stone_in_box += 1
            if kd:
                # Find nearest dirt/grass vertex
                co, index, dist = kd.find(wc)
                if dist > 2.5: # More than 2.5 blocks away from any dirt/grass
                    stone_isolated += 1
                else:
                    stone_connected += 1
            else:
                stone_isolated += 1

# Check also Andesite/Diorite/Granite in box
other_stone = {}
for name in ['Andesite', 'Diorite', 'Granite']:
    obj = bpy.data.objects.get(name)
    if obj and len(obj.data.polygons) > 0:
        mw = obj.matrix_world
        count = 0
        for f in obj.data.polygons:
            wc = mw @ f.center
            if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y and min_z <= wc.z <= max_z:
                count += 1
        if count > 0:
            other_stone[name] = count

__result__ = {
    'box': { 'min_x': min_x, 'max_x': max_x, 'min_y': min_y, 'max_y': max_y, 'min_z': min_z, 'max_z': max_z },
    'stone_in_box': stone_in_box,
    'stone_isolated_caves': stone_isolated,
    'stone_connected_surface': stone_connected,
    'other_stone_minerals': other_stone
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Cave stone inspection result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
