import { sendToBlender } from './blender_client.js';

const pyCode = `
import bpy

# Clear existing objects named Book* and default Cube
bpy.ops.object.select_all(action='DESELECT')
for obj in bpy.data.objects:
    if obj.name.startswith("Book") or obj.name == "Cube":
        obj.select_set(True)
bpy.ops.object.delete()

# Create Materials
mat_cover = bpy.data.materials.new(name="BookCover")
mat_cover.diffuse_color = (0.3, 0.15, 0.05, 1.0) # Dark brown

mat_pages = bpy.data.materials.new(name="BookPages")
mat_pages.diffuse_color = (0.9, 0.8, 0.6, 1.0) # Parchment

mat_metal = bpy.data.materials.new(name="BookMetal")
mat_metal.diffuse_color = (0.7, 0.7, 0.75, 1.0) # Iron/Silver

def create_box(name, size, pos, material):
    cursor_loc = bpy.context.scene.cursor.location
    world_pos = (pos[0] + cursor_loc.x, pos[1] + cursor_loc.y, pos[2] + cursor_loc.z)
    
    bpy.ops.mesh.primitive_cube_add(size=1, enter_editmode=False, align='WORLD', location=world_pos)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    return obj

def set_parent(child, parent):
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()

# --- Dimensions ---
spine_w, spine_l, spine_h = 0.04, 0.48, 0.02
cover_w, cover_l, cover_h = 0.34, 0.48, 0.01

# --- Base Structure ---
spine = create_box("BookSpine", (spine_w, spine_l, spine_h), (0, 0, 0), mat_cover)
left_cover = create_box("BookCoverLeft", (cover_w, cover_l, cover_h), (-cover_w/2 - spine_w/2, 0, 0), mat_cover)
right_cover = create_box("BookCoverRight", (cover_w, cover_l, cover_h), (cover_w/2 + spine_w/2, 0, 0), mat_cover)

set_parent(left_cover, spine)
set_parent(right_cover, spine)

# --- 3D Stacked Pages ---
# Instead of one flat box, we use 3 layers, each slightly smaller, to simulate a stack of pages.
page_h = 0.02
layer_h = page_h / 3
base_page_w, base_page_l = 0.345, 0.46

page_layers = []

for i in range(3):
    w = base_page_w - (i * 0.005)
    l = base_page_l - (i * 0.005)
    z = (cover_h/2) + (layer_h/2) + (i * layer_h)
    
    # Left page layers
    lp = create_box(f"BookPagesLeft_L{i}", (w, l, layer_h), (-0.1775 + (i * 0.0025), 0, z), mat_pages)
    set_parent(lp, spine)
    page_layers.append(lp)
    
    # Right page layers
    rp = create_box(f"BookPagesRight_L{i}", (w, l, layer_h), (0.1775 - (i * 0.0025), 0, z), mat_pages)
    set_parent(rp, spine)
    page_layers.append(rp)

# Inner Page Spine (Flush with the TOP layer of pages)
top_z = (cover_h/2) + (layer_h/2) + (2 * layer_h)
inner_spine = create_box("BookInnerPageSpine", (0.01, base_page_l - 0.01, layer_h), (0, 0, top_z), mat_pages)
set_parent(inner_spine, spine)

# --- Metal Clips on Corners ---
clip_s = 0.04
clip_h = 0.014 # Thicker than cover (0.01) to stick out 0.002 on top and bottom
clip_offset_x = cover_w/2 + spine_w/2 - clip_s/2
clip_offset_y = cover_l/2 - clip_s/2

c1 = create_box("BookClip_TL", (clip_s, clip_s, clip_h), (-clip_offset_x, clip_offset_y, 0), mat_metal)
c2 = create_box("BookClip_BL", (clip_s, clip_s, clip_h), (-clip_offset_x, -clip_offset_y, 0), mat_metal)
c3 = create_box("BookClip_TR", (clip_s, clip_s, clip_h), (clip_offset_x, clip_offset_y, 0), mat_metal)
c4 = create_box("BookClip_BR", (clip_s, clip_s, clip_h), (clip_offset_x, -clip_offset_y, 0), mat_metal)

for c in [c1, c2, c3, c4]:
    set_parent(c, spine)

# --- Apply Pixelated Chamfer to Outer Corners ---
# We use Boolean Difference to cut steps out of the 4 outer corners
def cut_corner(target_obj, cx, cy):
    # We create a cross shape of cutters at the corner (cx, cy)
    cut1 = create_box(f"Cutter1_{target_obj.name}", (0.04, 0.02, 0.2), (cx, cy, 0), mat_cover)
    cut2 = create_box(f"Cutter2_{target_obj.name}", (0.02, 0.04, 0.2), (cx, cy, 0), mat_cover)
    
    for cutter in [cut1, cut2]:
        mod = target_obj.modifiers.new(name="CornerCut", type='BOOLEAN')
        mod.object = cutter
        mod.operation = 'DIFFERENCE'
        bpy.context.view_layer.objects.active = target_obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        
        # Delete cutter after applying
        bpy.data.objects.remove(cutter)

# Define the 4 absolute corners of the book
corners = [
    (-0.36, 0.24), # TL
    (-0.36, -0.24), # BL
    (0.36, 0.24), # TR
    (0.36, -0.24) # BR
]

# Apply cuts to covers, pages, and clips
objects_to_cut = [left_cover, right_cover, c1, c2, c3, c4] + page_layers
for obj in objects_to_cut:
    for cx, cy in corners:
        # Only cut if the object is near this corner
        if (cx < 0 and obj.location.x > 0) or (cx > 0 and obj.location.x < 0):
            continue
        cut_corner(obj, cx, cy)

# --- UI Tabs (Reverted to simple long boxes) ---
tab_w, tab_l, tab_h = 0.06, 0.15, 0.01
tab_y = 0.205
tab_z = cover_h/2 + page_h - 0.005 # Near the top of the page stack
tab1 = create_box("BookTab1", (tab_w, tab_l, tab_h), (-0.31, tab_y, tab_z), mat_pages)
tab2 = create_box("BookTab2", (tab_w, tab_l, tab_h), (-0.24, tab_y, tab_z), mat_pages)
tab3 = create_box("BookTab3", (tab_w, tab_l, tab_h), (-0.17, tab_y, tab_z), mat_pages)

tab4 = create_box("BookTab4", (tab_w, tab_l, tab_h), (0.17, tab_y, tab_z), mat_pages)
tab5 = create_box("BookTab5", (tab_w, tab_l, tab_h), (0.24, tab_y, tab_z), mat_pages)
tab6 = create_box("BookTab6", (tab_w, tab_l, tab_h), (0.31, tab_y, tab_z), mat_pages)

set_parent(tab1, spine)
set_parent(tab2, spine)
set_parent(tab3, spine)
set_parent(tab4, spine)
set_parent(tab5, spine)
set_parent(tab6, spine)

# Deselect all
bpy.ops.object.select_all(action='DESELECT')
spine.select_set(True)
bpy.context.view_layer.objects.active = spine
`;

sendToBlender(pyCode)
  .then(res => console.log("Blender Result:", res))
  .catch(err => console.error(err));
