import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

# 1. Remove temporary Sun and Sky objects
for name in ['Dynamic_Sun', 'Minecraft_Sun_Disc', 'Sun_Orbit_Pivot']:
    obj = bpy.data.objects.get(name)
    if obj:
        bpy.data.objects.remove(obj, do_unlink=True)

# Reset world nodes
world = bpy.context.scene.world
if world and world.use_nodes:
    world.node_tree.nodes.clear()
    bg = world.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs['Color'].default_value = (0.05, 0.05, 0.05, 1.0)
    out = world.node_tree.nodes.new('ShaderNodeOutputWorld')
    world.node_tree.links.new(bg.outputs['Background'], out.inputs['Surface'])

# 2. Gather scene mesh stats
stats = []
total_faces = 0
total_verts = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        f = len(obj.data.polygons)
        v = len(obj.data.vertices)
        total_faces += f
        total_verts += v
        stats.append({'name': obj.name, 'faces': f, 'verts': v})

__result__ = {
    'removed_temp_sun': True,
    'total_mesh_objects': len(stats),
    'total_faces': total_faces,
    'total_verts': total_verts,
    'top_objects': sorted(stats, key=lambda x: x['faces'], reverse=True)[:15]
}
`;

async function main() {
    console.log('Sending script to Blender...');
    const result = await runBlenderPy(script);
    console.log('Blender Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
