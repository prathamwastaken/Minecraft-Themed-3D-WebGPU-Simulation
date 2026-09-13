import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

blend_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_landscape_backup.blend"

# Check available objects in backup
with bpy.data.libraries.load(blend_path, link=False) as (data_from, data_to):
    objs = data_from.objects

__result__ = {
    'total_backup_objects': len(objs),
    'backup_objects_sample': objs[:25]
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
