import { runBlenderPy } from './run_blender_helper.js';

const script = `
import os
import glob

paths_to_check = [
    '/data/data/com.termux/files/home',
    '/data/data/com.termux/files/home/storage/downloads',
    '/data/data/com.termux/files/home/storage/shared',
    '/sdcard/Download',
    '/sdcard',
    os.getcwd()
]

found = []
for p in paths_to_check:
    if os.path.exists(p):
        for root, dirs, files in os.walk(p):
            for f in files:
                if f.endswith('.obj') or f.endswith('.blend'):
                    found.append(os.path.join(root, f))
            # limit depth
            if len(root.replace(p, '').split(os.sep)) > 3:
                del dirs[:]

__result__ = {
    'cwd': os.getcwd(),
    'found_files': found[:20]
}
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Search result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
