import bpy, bmesh, math, os
from mathutils import Vector
D='/tmp/mh/makehuman/makehuman/data/'
def load_body(groups=('body',)):
    vs=[];vt=[];faces=[];g=None
    for l in open(D+'3dobjs/base.obj'):
        if l.startswith('v '): vs.append(tuple(map(float,l.split()[1:4])))
        elif l.startswith('vt '): vt.append(tuple(map(float,l.split()[1:3])))
        elif l.startswith('g '): g=l.split()[1]
        elif l.startswith('f ') and g in groups:
            faces.append([tuple(int(x) if x else 0 for x in p.split('/')) for p in l.split()[1:]])
    used=sorted({p[0]-1 for f in faces for p in f}); remap={o:i for i,o in enumerate(used)}
    return vs,vt,faces,used,remap
def target(path):
    d={}
    for l in open(D+'targets/'+path):
        if l.startswith('#') or not l.strip(): continue
        p=l.split()
        if len(p)>=4: d[int(p[0])]=(float(p[1]),float(p[2]),float(p[3]))
    return d
def build(name='Body',tg=(),scale=0.1):
    vs,vt,faces,used,remap=load_body()
    V=[list(v) for v in vs]
    for path,w in tg:
        for i,(dx,dy,dz) in target(path).items(): V[i][0]+=dx*w; V[i][1]+=dy*w; V[i][2]+=dz*w
    me=bpy.data.meshes.new(name)
    # MH: x right, y up, z forward (+z toward front). Blender: x right, z up, -y front
    co=[(V[o][0]*scale, -V[o][2]*scale, V[o][1]*scale) for o in used]
    me.from_pydata(co,[],[[remap[p[0]-1] for p in f] for f in faces])
    uv=me.uv_layers.new(name='UV')
    li=0
    for f in faces:
        for p in f:
            uv.data[li].uv=vt[p[1]-1] if p[1] else (0,0); li+=1
    me.update()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth=True
    o.data['V']=0
    return o,used,remap,V

import json
SK=json.load(open(D+'rigs/default.mhskel')); WT=json.load(open(D+'rigs/default_weights.mhw'))['weights']
def joint(V,name,scale,off):
    idx=SK['joints'][name]; n=len(idx)
    x=sum(V[i][0] for i in idx)/n; y=sum(V[i][1] for i in idx)/n; z=sum(V[i][2] for i in idx)/n
    return Vector((x*scale, -z*scale, y*scale+off))   # blender coords before global scale handled by caller
def bonepos(V,bone,end,scale,off):
    return joint(V,SK['bones'][bone][end],scale,off)
# merge map: mhbone prefix -> game bone
def gamebone(b):
    side='L' if b.endswith('.L') else 'R' if b.endswith('.R') else ''
    base=b[:-2] if side else b
    if base in ('root','pelvis'): return 'Hips'
    if base in ('spine01','spine02'): return 'Spine'
    if base in ('spine03','spine04','spine05','breast','clavicle','shoulder01'): return 'Chest'
    if base in ('neck01','neck02','neck03'): return 'Neck'
    if base.startswith('upperarm'): return 'Arm'+side
    if base.startswith('lowerarm'): return 'Fore'+side
    if base.startswith('wrist') or base.startswith('metacarpal') or base.startswith('finger'): return 'Hand'+side
    if base.startswith('upperleg'): return 'Thigh'+side
    if base.startswith('lowerleg'): return 'Shin'+side
    if base.startswith('foot') or base.startswith('toe'): return 'Foot'+side
    return 'Head'   # head, jaw, eyes, face muscles, tongue, special
