import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cursor = mathutils.Vector((-332.0, 274.36, 11.3))

# Let's check the Z distribution of Dirt and Grass_Block within 50m of cursor
dirt = bpy.data.objects.get('Dirt')
grass = bpy.data.objects.get('Grass_Block')

dirt_underground = 0
dirt_surface = 0
grass_underground = 0
grass_surface = 0

# If surface is around Z >= 18 or 20, let's see how many faces exist below Z = 15
z_threshold = 15.0

if dirt:
    mw = dirt.matrix_world
    for f in dirt.data.polygons:
        wc = mw @ f.center
        if (wc - cursor).length <= 60:
            if wc.z < z_threshold:
                dirt_underground += 1
            else:
                dirt_surface += 1

if grass:
    mw = grass.matrix_world
    for f in grass.data.polygons:
        wc = mw @ f.center
        if (wc - cursor).length <= 60:
            if wc.z < z_threshold:
                grass_underground += 1
            else:
                grass_surface += 1

__result__ = {
    'cursor_z': 11.3,
    'below_z_15': {
        'dirt_faces': dirt_underground,
        'grass_faces': grass_underground,
    },
    'above_z_15': {
        'dirt_faces': dirt_surface,
        'grass_faces': grass_surface
    }
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
