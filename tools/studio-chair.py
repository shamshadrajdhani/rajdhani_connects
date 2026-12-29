"""Run with Blender --background --factory-startup --python tools/studio-chair.py"""
import bpy, math, os
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name,rgb,metal=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.metallic=metal
    m.roughness=.38 if metal else .78
    return m
fabric=mat('Spiced velvet',(.42,.135,.056))
trim=mat('Champagne brass',(.66,.39,.14),.83)
oak=mat('Espresso',(.085,.042,.025))
def cushion(w,d,h,x,y,z,rad,material):
    bpy.ops.mesh.primitive_cube_add(location=(x,y,z))
    ob=bpy.context.object
    ob.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=ob.modifiers.new('Upholstery','BEVEL')
    b.width=rad
    b.segments=4
    ob.data.materials.append(material)
    ob.modifiers.new('Soft edges','WEIGHTED_NORMAL')
    return ob
for side in (-1,1):
    for end in (-1,1):
        x,y=.29*side,.26*end
        leg=cushion(.044,.052,.33,x,y,.175,.009,oak)
        leg.rotation_euler=(.1*end,-.1*side,0)
        cushion(.05,.059,.044,x+.014*side,y+.014*end,.03,.008,trim)
    cushion(.117,.71,.35,.35*side,.015,.51,.052,fabric)
cushion(.78,.7,.09,0,0,.315,.037,oak)
cushion(.62,.6,.16,0,-.046,.423,.073,fabric)
cushion(.77,.155,.6,0,.285,.63,.074,fabric).rotation_euler.x=-.15
cushion(.55,.105,.23,0,.145,.61,.052,fabric).rotation_euler.x=-.18
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bpy.ops.export_scene.gltf(filepath=os.path.abspath('chair.glb'),export_format='GLB',export_yup=True,export_cameras=False)
