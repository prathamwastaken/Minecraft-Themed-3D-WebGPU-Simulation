const http = require('http');

const code = `
import bpy
import os

base_path = r'W:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models'
files = ['mountain_landscape_low.glb', 'mountain_landscape.glb', 'mountain_landscape_ultra.glb']

results = []

for f in files:
    # Clear scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    
    # Import
    in_path = os.path.join(base_path, f)
    if not os.path.exists(in_path):
        results.append(f"{f} not found")
        continue
        
    bpy.ops.import_scene.gltf(filepath=in_path)
    
    # Remove
    removed = 0
    for obj in list(bpy.context.scene.objects):
        if 'campfire' in obj.name.lower():
            bpy.data.objects.remove(obj, do_unlink=True)
            removed += 1
            
    out_path = os.path.join(base_path, f)
    
    # Fix active_object context error for GLTF exporter in background timer
    active = bpy.context.scene.objects[0] if len(bpy.context.scene.objects) > 0 else None
    
    try:
        if hasattr(bpy.context, "temp_override"):
            with bpy.context.temp_override(active_object=active, selected_objects=[active] if active else []):
                bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB')
        else:
            # Fallback for older Blender
            override = bpy.context.copy()
            override['active_object'] = active
            override['selected_objects'] = [active] if active else []
            bpy.ops.export_scene.gltf(override, filepath=out_path, export_format='GLB')
        results.append(f"{f}: removed {removed}")
    except Exception as e:
        results.append(f"{f}: export failed - {str(e)}")

__result__ = " | ".join(results)
`;

const data = JSON.stringify({ code });

const options = {
  hostname: '127.0.0.1',
  port: 9876,
  path: '/',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => console.log('Response:', body));
});

req.on('error', error => console.error(error));
req.write(data);
req.end();
