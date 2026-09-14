import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils

eye = mathutils.Vector((-963.04, 77.90, 78.49))
forward = mathutils.Vector((0.6803, -0.7235, -0.1170)).normalized()

# Search in a cone centered around 'forward' vector at distances between 200 and 800 blocks
# Let's find peaks (Z > 50) in that direction
peaks = []

for o in bpy.context.scene.objects:
    if o.type == 'MESH' and len(o.data.polygons) > 0:
        if any(k in o.name.lower() for k in ['grass', 'stone', 'dirt', 'leaves', 'log']):
            mw = o.matrix_world
            for f in o.data.polygons:
                wc = mw @ f.center
                # Vector from eye
                to_p = wc - eye
                dist = to_p.length
                if 150 < dist < 900:
                    dir_p = to_p.normalized()
                    # Check angle with forward look vector
                    dot = dir_p.dot(forward)
                    if dot > 0.85 and wc.z > 60: # High elevation along look direction
                        peaks.append((wc.x, wc.y, wc.z, dist, o.name))

# Find coordinate clusters of these peaks
peaks_x = [p[0] for p in peaks]
peaks_y = [p[1] for p in peaks]
peaks_z = [p[2] for p in peaks]

__result__ = {
    'peaks_found': len(peaks),
    'min_x': min(peaks_x) if peaks_x else None,
    'max_x': max(peaks_x) if peaks_x else None,
    'min_y': min(peaks_y) if peaks_y else None,
    'max_y': max(peaks_y) if peaks_y else None,
    'max_z': max(peaks_z) if peaks_z else None,
    'sample_peaks': peaks[::max(1, len(peaks)//15)] if peaks else []
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Distant hills search result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
