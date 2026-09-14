import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

# Find all clusters of high ground across the map
clusters = []

for o in bpy.context.scene.objects:
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o.name in ['Stone', 'Dirt', 'Grass_Block']:
        mw = o.matrix_world
        for f in o.data.polygons:
            wc = mw @ f.center
            if wc.z > 50 and not (-975 <= wc.x <= -945 and 60 <= wc.y <= 90): # Exclude player ledge
                clusters.append((round(wc.x / 50) * 50, round(wc.y / 50) * 50, round(wc.z / 10) * 10))

from collections import Counter
counts = Counter(clusters)
top_clusters = counts.most_common(20)

__result__ = {
    'top_clusters': [{'x': c[0][0], 'y': c[0][1], 'z_approx': c[0][2], 'face_count': c[1]} for c in top_clusters]
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("High ground clusters:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
