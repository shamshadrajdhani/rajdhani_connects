import bpy, math, os
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name,rgb,rough=.8,metal=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*rgb,1);m.roughness=rough;m.metallic=metal;return m
linen=mat('Oat linen',(.54,.43,.29))
cream=mat('Ivory boucle',(.76,.69,.56))
moss=mat('Olive velvet',(.15,.22,.10))
dark=mat('Espresso oak',(.075,.043,.024),.45)
brass=mat('Bronze trim',(.56,.31,.11),.35,.75)
def cube(name,w,d,h,x,y,z,rad,m,tilt=0):
    bpy.ops.mesh.primitive_cube_add(location=(x,y,z));o=bpy.context.object;o.name=name;o.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=o.modifiers.new('Rounded upholstery','BEVEL');mod.width=rad;mod.segments=5
    o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');o.data.materials.append(m);o.rotation_euler.x=tilt
    return o
cube('Floating plinth',2.58,.86,.18,0,0,.25,.065,dark)
for x in (-1.04,1.04):
    for y in (-.30,.30):cube('Bronze foot',.08,.08,.18,x,y,.105,.018,brass)
cube('Upholstered deck',2.65,.91,.24,0,0,.43,.105,linen)
for x in (-1.19,1.19):cube('Arm',.27,.91,.38,x,0,.58,.125,linen)
for x in (-.72,0,.72):
    cube('Seat pad',.73,.64,.17,x,-.09,.59,.075,cream)
    cube('Back pad',.73,.23,.50,x,.29,.81,.1,linen,-.14)
for x,ang,m in [(-.86,-.12,moss),(.82,.15,moss),(.33,.08,cream)]:
    o=cube('Throw pillow',.40,.15,.39,x,.10,.78,.070,m,-.18);o.rotation_euler.y=ang
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]
bpy.ops.object.convert(target='MESH');bpy.ops.object.join()
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bpy.ops.export_scene.gltf(filepath=os.path.abspath('sofa.glb'),export_format='GLB',export_yup=True,export_cameras=False)
