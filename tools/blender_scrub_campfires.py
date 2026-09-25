import bpy
import os
import traceback

base_path = r'W:\javascript practice projects\Minecraft Themed weather app\public\3D models'
files = ['mountain_landscape_low.glb', 'mountain_landscape.glb', 'mountain_landscape_ultra.glb']

print("\n--- STARTING CAMPFIRE SCRUB ---")

for f in files:
    try:
        # Clear scene completely
        bpy.ops.wm.read_factory_settings(use_empty=True)
        
        in_path = os.path.join(base_path, f)
        if not os.path.exists(in_path):
            print(f"Skipping {f}, not found.")
            continue
            
        print(f"Importing {f}...")
        bpy.ops.import_scene.gltf(filepath=in_path)
        
        # Delete campfires
        removed = 0
        for obj in list(bpy.context.scene.objects):
            if 'campfire' in obj.name.lower():
                bpy.data.objects.remove(obj, do_unlink=True)
                removed += 1
                
        print(f"Removed {removed} campfires from {f}")
        
        # Set active object for export safety
        if len(bpy.context.scene.objects) > 0:
            bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
            
        # Export
        print(f"Exporting {f}...")
        bpy.ops.export_scene.gltf(filepath=in_path, export_format='GLB', check_existing=False)
        print(f"Successfully scrubbed and saved {f}")
        
    except Exception as e:
        print(f"ERROR processing {f}: {e}")
        traceback.print_exc()

print("--- FINISHED CAMPFIRE SCRUB ---\n")
