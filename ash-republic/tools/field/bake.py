"""Blender 4.3. Build in millimetres, Y up, facing +Z. Run from ash-republic/."""
import bpy, struct, gzip, base64, json
from math import sin, cos, pi
from pathlib import Path
from mathutils import Vector

# sRGB, roughness, metalness, surface
brass = ('e8b866', 85, 190, 4)
steel = ('515867', 116, 170, 4)
hide = ('743c21', 145, 0, 1)
strap = ('402317', 128, 0, 1)
linen = ('c4b292', 225, 0, 0)
blue = ('465d75', 222, 0, 0)
red = ('972b1c', 211, 0, 0)
parts = {}
def add(mat, pos, size, bevel=0, axis=None, sides=10, tip=1):
    if axis:
        bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=size[0], radius2=size[0]*tip, depth=size[1])
    else:
        bpy.ops.mesh.primitive_cube_add(size=1)
    ob = bpy.context.object
    ob.name = name
    ob.location = pos
    if axis:
        ob.rotation_euler = Vector(axis).to_track_quat('Z','Y').to_euler()
    else:
        for v in ob.data.vertices:
            for i in range(3):
                v.co[i] *= size[i]
    if bevel:
        mod = ob.modifiers.new('Worn edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
    parts.setdefault(name, []).append((ob, mat, joint))

X,Y,Z = (1,0,0),(0,1,0),(0,0,1)
name, joint = 'hero', 2
# Scout's knapsack, rolled blanket, twin harness and a brass diamond.
add(hide,(0,1255,-188),(303,276,112),20)
add(strap,(0,1314,-242),(312,109,21),9)
add(blue,(0,1430,-211),(71,403),6,X,14)
for s in [-1,1]:
    add(linen,(s*202,1430,-211),(54,4),0,X)
    add(blue,(s*205,1430,-211),(39,4),0,X)
    add(linen,(s*208,1430,-211),(20,3),0,X)
    x = s*99
    add(strap,(x,1430,-211),(74,35),0,X,14)
    add(hide,(x,1280,-254),(34,234,13),4)
    add(brass,(x,1260,-264),(42,41,7),3)
    add(strap,(x,1260,-269),(29,27,5))
    add(brass,(x,1260,-273),(6,24,4))
    add(brass,(x,1197,-262),(6,5),0,Z,6)
add(brass,(0,1308,-255),(35,7),0,Z,4)
add(strap,(0,1308,-260),(23,5),0,Z,4)
name = 'vale'
for s in [-1,1]:
    joint = 5 if s==1 else 9
    x = s*199
    add(red,(x,1494,-26),(134,29,142),12)
    add(brass,(x,1509,-26),(126,13,138),6)
    for i in range(9):
        a = (i-4)*.37
        add(brass,(x+s*60*cos(a),1451,-26+67*sin(a)),(9,94),0,(s*.19,-1,0),5,.72)
name, joint = 'warden', 2
# Furnace pressure reservoirs, with luminous inspection slots.
add(steel,(0,1400,-188),(300,213,88),16)
for s in [-1,1]:
    x = s*144
    add(steel,(x,1490,-228),(62,455),6,Y)
    for y in [1320,1555,1700]:
        add(brass,(x,y,-228),(67,21),0,Y)
    add(('64ed38',95,0,6),(x,1630,-228),(63,65),0,Y)
    add(steel,(x,1719,-228),(48,6),0,Y)
name, joint = 'oracle', 4
for i in range(-5,6):
    a = i*pi/11
    u = sin(a),cos(a),0
    for radius,length,r,mat in [(206,70,12,brass),(250,30,9,('59eeff',80,0,6))]:
        add(mat,(radius*u[0],1735+radius*u[1],-125),(r,length),0,u,6,.55)
name, joint = 'titan', 2
for s in [-1,1]:
    for i in range(3):
        add(steel,(s*(147-i*7),1840-i*70,-233+i*7),(61,32),0,(s*.1,1,-.1))
        add(('ff5623',80,0,6),(s*(145-i*7),1818-i*70,-231+i*7),(52,11),0,(s*.1,1,-.1))
name, joint = 'register', 0
for y in [4,55]:
    add(('67241a',147,0,1),(0,y,0),(372,9,255),4)
add(linen,(0,30,0),(354,44,237),3)
add(hide,(-179,30,0),(22,60,256),8)
for s in [-1,1]:
    for t in [-1,1]:
        add(brass,(s*162,60,t*107),(45,5,38),2)
add(strap,(75,61,0),(33,6,260))
add(brass,(75,66,15),(40,6,42),2)
add(red,(-63,30,139),(24,3,57))
add(brass,(-44,60,0),(102,5,65),2)
name = 'relay'
add(('71341d',131,0,5),(0,28,0),(627,56,415),12)
add(steel,(-138,64,-26),(289,18,232),6)
for x in [-201,-68]:
    add(('c06738',100,140,4),(x,156,-26),(56,150),0,Y,14)
    for y in [86,224]:
        add(steel,(x,y,-26),(63,20),2,Y,14)
    for y in range(106,224,23):
        add(brass,(x,y,-26),(57,5),0,Y,14)
add(steel,(-137,249,-26),(231,18,40),6)
for x in [76,182,259]:
    add(brass,(x,89,67),(19,69),0,Y)
for z in [31,103]:
    add(brass,(77,123,z),(29,77,17),5)
for x in [-253,250]:
    add(brass,(x,83,-163),(22,50),0,Y)
name = 'lever'
add(brass,(56,0,0),(281,18,32),5)
add(steel,(171,25,0),(39,36),5,Y,14)

# Match the game's 28-byte skinned vertex format. Pack each attachment
# as a separate chunk so the loader can share the original skeleton.
deps = bpy.context.evaluated_depsgraph_get()
data, offsets = bytearray(), {}
for label, objects in parts.items():
    ids, idx = {}, []
    for ob,(color,rough,metal,kind),bone in objects:
        mesh = ob.evaluated_get(deps).data
        m = ob.matrix_world
        for face in mesh.polygons:
            n = m.to_3x3() @ face.normal
            ring = []
            for i in face.vertices:
                p = m @ mesh.vertices[i].co
                uv = (p.x if abs(n.x)<.7 else p.z, p.z if abs(n.y)>.7 else p.y)
                raw = struct.pack('<3h3bB3B3B2h8B',*[round(c*32767/2200) for c in p],
                    *[round(c*127) for c in n],240,*bytes.fromhex(color),rough,metal,kind,
                    *[round(c*32767/4000) for c in uv],bone,0,0,0,255,0,0,0)
                ring.append(ids.setdefault(raw,len(ids)))
            for i in range(2,len(ring)):
                idx.extend((ring[0],ring[i-1],ring[i]))
    offsets[label] = len(data)
    data.extend(struct.pack('<HHI',len(ids),0,len(idx)))
    data.extend(b''.join(ids))
    data.extend(struct.pack('<%dH'%len(idx),*idx))
    print(label, len(idx)//3)
payload = base64.b64encode(gzip.compress(data,mtime=0)).decode()
Path('dist/field.js').write_text('// Generated by tools/field/bake.py\nexport const offsets = '+json.dumps(offsets)+';\nexport const field = "'+payload+'";\n')
