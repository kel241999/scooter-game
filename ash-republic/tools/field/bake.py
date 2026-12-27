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

def shell(mat, rows):
    """Join closed cross sections without importing runtime modifiers."""
    count = len(rows[0])
    faces = [tuple(reversed(range(count)))]
    for k in range(1, len(rows)):
        start = (k-1)*count
        for i in range(count):
            a, b = start+i, start+(i+1)%count
            faces.append((a,b,b+count,a+count))
    faces.append(tuple(range(start+count, start+2*count)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([pt for row in rows for pt in row], [], faces)
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    parts.setdefault(name, []).append((ob,mat,joint))

def webbing(mat, path, width):
    """A leather strap following the contour of the coat or pack."""
    rows = []
    for i,(x,y,z) in enumerate(path):
        d = Vector(path[min(i+1,len(path)-1)]) - Vector(path[max(0,i-1)])
        n = Vector((0,-d.z,d.y)).normalized()*4
        rows.append([(x+u*width/2,y+n.y*v,z+n.z*v)
                     for u,v in ((-1,1),(1,1),(1,-1),(-1,-1))])
    shell(mat, rows)

def blanket(mat, y, z, length, radius, fastener):
    # Narrow at the straps, sag at the ends and pick up the nap of the cloth.
    rows = []
    for x in (-length,-fastener-24,-fastener,0,fastener,fastener+24,length):
        r = radius + (-6 if abs(x)==fastener else 0)
        row = []
        for i in range(12):
            a = i*pi/6
            w = r + 2*sin(3*a+x*.03) + 1.5*cos(5*a)
            row.append((x, y+w*cos(a)-6*(x/length)**2, z+w*sin(a)))
        rows.append(row)
    shell(mat, rows)

X,Y,Z = (1,0,0),(0,1,0),(0,0,1)
name, joint = 'hero', 2
# Scout's knapsack, rolled blanket, twin harness and a brass diamond.
add(hide,(0,1255,-188),(303,276,112),20)
add(strap,(0,1314,-242),(312,109,21),9)
blanket(blue,1430,-211,201,71,99)
for s in [-1,1]:
    add(linen,(s*202,1424,-211),(54,4),0,X)
    add(blue,(s*205,1424,-211),(39,4),0,X)
    add(linen,(s*208,1424,-211),(20,3),0,X)
    x = s*99
    add(strap,(x,1429,-211),(73,35),0,X,12)
    webbing(hide,[(x,1390,-263),(x,1353,-260),(x,1270,-258),
                  (x,1230,-250),(x,1180,-251),(x,1164,-256)],34)
    webbing(hide,[(x,1390,-177),(s*130,1460,-141),(s*138,1498,-94),
                  (s*138,1512,-32),(s*127,1496,42),(s*118,1445,101),
                  (s*115,1380,119),(s*115,1305,115),(s*120,1200,90)],40)
    # A burnished edge, keeper loop, and punched holes on the hanging tab.
    add(brass,(s*115,1350,120),(44,14,8))
    add(strap,(x,1222,-256),(39,13,9))
    for dy in (1205,1189,1173):
        add(strap,(x,dy,-258 if dy==1173 else -256),(5,5,3))
    add(('ab7345',151,0,1),(s*42,1265,-253),(74,4,3))
    add(brass,(x,1260,-264),(42,41,11),3)
    add(strap,(x,1260,-270),(29,27,5))
    add(brass,(x,1260,-274),(6,24,4))

add(brass,(0,1308,-255),(35,7),0,Z,4)
add(strap,(0,1308,-260),(23,5),0,Z,4)
# A guard carries a faded campaign roll secured to his cross belt.
name, joint = 'guard', 2
blanket(('928875',218,0,0),1322,-179,175,55,91)
for s in (-1,1):
    add(strap,(91*s,1320,-179),(58,29),0,X,10)
    add(brass,(91*s,1316,-238),(32,18,6))
    webbing(strap,[(91*s,1320,-181),(92*s,1379,-138),(98*s,1449,-112),
                   (103*s,1485,-86),(104*s,1490,-40),(104*s,1460,-33)],28)
name, joint = 'vale', 4
# Braided officer's cord, its knot and two tassels pinned on the hat band.
for s in (-1,1):
    add(brass,(s*13,1763,97),(7,32),0,(s,.25,0),6)
    add(('c89a4b',132,75,4),(s*25,1750,103),(9,24),0,(-s*.12,1,-.25),7,.58)
add(brass,(0,1766,99),(10,15),0,Z,8)
joint = 2
for x,y in [(111,1375),(87,1375)]:
    z = 123 if x==111 else 133
    add(red,(x,y,z),(21,36,16))
    add(brass,(x,y+17,z+9),(22,5,5))
    add(brass,(x,y-22,z+8),(12,6),0,Z,8)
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
                rgb = bytes.fromhex(color)
                # Darken grime in lower seams and polish worn bevels. Keep
                # emissive parts and the story props independent of this bake.
                if label in ('hero','vale','guard') and kind in (1,4):
                    edge = max(abs(axis) for axis in n) < .95
                    shade = .96 + .07*sin(p.x*.039+p.z*.025)*cos(p.y*.062)
                    if edge:
                        shade += .16
                    if p.y < 1220:
                        shade *= .81
                    rgb = bytes(min(255,round(channel*shade)) for channel in rgb)
                raw = struct.pack('<3h3bB3B3B2h8B',*[round(c*32767/2200) for c in p],
                    *[round(c*127) for c in n],240,*rgb,rough,metal,kind,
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
