import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils

r3d = None
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        for space in area.spaces:
            if space.type == 'VIEW_3D':
                r3d = space.region_3d
                break
        if r3d:
            break

if not r3d:
    for wm in bpy.data.window_managers:
        for win in wm.windows:
            for area in win.screen.areas:
                if area.type == 'VIEW_3D':
                    for space in area.spaces:
                        if space.type == 'VIEW_3D':
                            r3d = space.region_3d
                            break
                    if r3d:
                        break

if not r3d:
    raise Exception("No 3D Viewport found")

pivot = r3d.view_location.copy()
rot = r3d.view_rotation.copy()
dist = r3d.view_distance

eye = pivot + (rot @ mathutils.Vector((0.0, 0.0, dist)))
forward = (rot @ mathutils.Vector((0.0, 0.0, -1.0))).normalized()
right = (rot @ mathutils.Vector((1.0, 0.0, 0.0))).normalized()
up = (rot @ mathutils.Vector((0.0, 1.0, 0.0))).normalized()

__result__ = {
    "viewport_eye": list(eye),
    "viewport_pivot": list(pivot),
    "look_direction": list(forward),
    "right": list(right),
    "up": list(up),
    "distance": dist
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Viewport State:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
