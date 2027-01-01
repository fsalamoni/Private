# Reduz um .glb gerado para a mesa: solda, corta para N triângulos, abre um UV novo e copia a pintura do original.
# Uso: blender -b --factory-startup -P reduzir.py -- entrada.glb saida.glb triangulos lado_da_textura
import bpy, sys
from mathutils import Vector
ent, sai, tris, lado = sys.argv[sys.argv.index('--') + 1:][:4]
lado = int(lado)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ent)
ms = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.context.view_layer.objects.active = ms[0]
for o in ms: o.select_set(True)
if len(ms) > 1: bpy.ops.object.join()
alta = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
zs = [v.co.z for v in alta.data.vertices]; k = 1 / (max(zs) - min(zs))
xs = [v.co.x for v in alta.data.vertices]; ys = [v.co.y for v in alta.data.vertices]
c = Vector(((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, min(zs)))
for v in alta.data.vertices: v.co = (v.co - c) * k  # altura 1, pés na origem

bpy.ops.object.duplicate()
o = bpy.context.view_layer.objects.active
o.name = 'personagem'
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005)
bpy.ops.object.mode_set(mode='OBJECT')
import bmesh
bm = bmesh.new(); bm.from_mesh(o.data)  # tira pedaços soltos pequenos, que o gerador às vezes deixa no ar
visto, ilhas = set(), []
for v in bm.verts:
    if v in visto: continue
    ilha, pilha = [], [v]; visto.add(v)
    while pilha:
        x = pilha.pop(); ilha.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in visto: visto.add(y); pilha.append(y)
    ilhas.append(ilha)
lixo = [v for i in ilhas if len(i) < 0.04 * len(bm.verts) for v in i]
print('ILHA', sorted(len(i) for i in ilhas)[-6:]); print('SOLTOS', len(ilhas), 'ilhas,', len(lixo), 'vértices fora')
bmesh.ops.delete(bm, geom=lixo, context='VERTS'); bm.to_mesh(o.data); bm.free()
n = sum(len(p.vertices) - 2 for p in o.data.polygons)
m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, int(tris) / n)
bpy.ops.object.modifier_apply(modifier='d')
while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')
for p in o.data.polygons: p.use_smooth = True

img = bpy.data.images.new('pintura', lado, lado)
mat = bpy.data.materials.new('personagem'); mat.use_nodes = True
nt = mat.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img
o.data.materials.clear(); o.data.materials.append(mat)
nt.nodes.active = tex
cena = bpy.context.scene
cena.render.engine = 'CYCLES'; cena.cycles.samples = 4
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    cena.cycles.device = 'GPU'
except Exception as e: print('sem GPU', e)
bpy.ops.object.select_all(action='DESELECT')
alta.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
cena.render.bake.use_selected_to_active = True
cena.render.bake.cage_extrusion = 0.02; cena.render.bake.max_ray_distance = 0.04
cena.render.bake.margin = 6
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
bsdf = nt.nodes['Principled BSDF']
nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.85; bsdf.inputs['Metallic'].default_value = 0
img.pack()
bpy.data.objects.remove(alta)
print('TRIS', sum(len(p.vertices) - 2 for p in o.data.polygons), 'VERTS', len(o.data.vertices))
bpy.ops.wm.save_as_mainfile(filepath=sai.replace('.glb', '.blend'))
bpy.ops.export_scene.gltf(filepath=sai, export_format='GLB', export_image_format='WEBP', export_image_quality=75, export_apply=True, export_yup=True, export_tangents=False)
