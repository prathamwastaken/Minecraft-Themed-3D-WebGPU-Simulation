import { sendToBlender } from './blender_client.js';
import fs from 'fs';
import path from 'path';

const code = `
import bpy, mathutils, base64, os, tempfile

# 1. Steve standing coordinate in current mesh data
steve_standing = mathutils.Vector((-3.5, 72.0, -0.5))

bpy.ops.object.select_all(action='DESELECT')
mesh_objs = [o for o in bpy.data.objects if o.type == 'MESH']

for o in mesh_objs:
    o.location = (0, 0, 0)
    # Shift vertex coordinates directly
    for v in o.data.vertices:
        v.co -= steve_standing
    o.data.update()
    o.select_set(True)

if mesh_objs:
    bpy.context.view_layer.objects.active = mesh_objs[0]

# 2. Ensure all foliage materials have Alpha linked to Principled BSDF Alpha
for mat in bpy.data.materials:
    if not mat.node_tree:
        continue
    nodes = mat.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    tex_nodes = [n for n in nodes if n.type == 'TEX_IMAGE' and n.image]
    if bsdf and tex_nodes:
        main_tex = tex_nodes[0]
        mat.node_tree.links.new(main_tex.outputs['Color'], bsdf.inputs['Base Color'])
        mat.node_tree.links.new(main_tex.outputs['Alpha'], bsdf.inputs['Alpha'])
        mat.blend_method = 'CLIP'
        mat.shadow_method = 'CLIP'

# 3. Export clean GLB
tmp_dir = tempfile.gettempdir()
out_path = os.path.join(tmp_dir, 'mountain_landscape.glb')

bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_materials='EXPORT'
)

with open(out_path, 'rb') as f:
    glb_b64 = base64.b64encode(f.read()).decode('utf-8')

__result__ = {
    'size_kb': round(os.path.getsize(out_path) / 1024, 1),
    'glb_b64': glb_b64
}
`;

console.log('Exporting clean centered GLB from phone (192.168.0.67)...');
sendToBlender(code, '192.168.0.67')
  .then(res => {
    if (res.success && res.output && res.output.glb_b64) {
      const buffer = Buffer.from(res.output.glb_b64, 'base64');
      const targetFile = path.resolve('public/3D models/mountain_landscape.glb');
      fs.writeFileSync(targetFile, buffer);
      console.log('SUCCESS! Transferred clean GLB to:', targetFile, 'Size:', res.output.size_kb, 'KB');
    } else {
      console.error('Export failed:', res);
    }
  })
  .catch(err => console.error('Error:', err.message));
