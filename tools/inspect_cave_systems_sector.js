import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils
from mathutils.kdtree import KDTree

p1 = (-883.74, 262.47)
p2 = (-959.42, 543.70)

min_x = min(p1[0], p2[0]) - 5.0
max_x = max(p1[0], p2[0]) + 5.0
min_y = min(p1[1], p2[1]) - 5.0
max_y = max(p1[1], p2[1]) + 5.0

print(f"Inspecting cave systems in sector: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}]")

# Build KDTree of top surface vertices (Grass_Block, Dirt, Snow, Sand)
surface_pts = []
for name in ['Grass_Block', 'Dirt', 'Snow', 'Snow_Block', 'Sand']:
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

target_names = ["Stone", "Andesite", "Diorite", "Granite", "Sandstone", "Gravel", "Dirt"]
results = {}
total_isolated_cave = 0
total_connected_surface = 0

for name in target_names:
    obj = bpy.data.objects.get(name)
    if not obj or obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
    mesh = obj.data
    mw = obj.matrix_world
    
    in_sector = 0
    isolated = 0
    connected = 0
    
    for f in mesh.polygons:
        wc = mw @ f.center
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
            in_sector += 1
            if kd:
                co, index, dist = kd.find(wc)
                if dist > 2.2: # Underground cave face
                    isolated += 1
                else:
                    connected += 1
            else:
                isolated += 1
                
    if in_sector > 0:
        results[name] = { 'total_in_sector': in_sector, 'cave_isolated': isolated, 'surface_connected': connected }
        total_isolated_cave += isolated
        total_connected_surface += connected

__result__ = {
    'sector': { 'min_x': min_x, 'max_x': max_x, 'min_y': min_y, 'max_y': max_y },
    'total_isolated_cave_faces': total_isolated_cave,
    'total_connected_surface_faces': total_connected_surface,
    'details': results
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Cave inspection in sector:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
