import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

blend_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_landscape_backup.blend"
bpy.ops.wm.open_mainfile(filepath=blend_path)

__result__ = {
    'status': 'file_opened',
    'opened_file': bpy.data.filepath,
    'total_objects': len(bpy.context.scene.objects)
}
`;

async function main() {
    console.log('Opening clean_landscape_backup.blend in Blender...');
    try {
        const result = await runBlenderPy(script, '127.0.0.1', 9876, 30000);
        console.log('Open Result:', JSON.stringify(result, null, 2));
    } catch (err) {
        console.log('File open initiated (connection reset expected on reload):', err.message);
    }
}

main();
