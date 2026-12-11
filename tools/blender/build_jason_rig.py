import sys; sys.path.insert(0,'/tmp/bl')
from mh_lib import *
bpy.ops.wm.read_factory_settings(use_empty=True)
TG=[('macrodetails/caucasian-male-young.target',0.55),('macrodetails/caucasian-male-old.target',0.45),('macrodetails/universal-male-young-maxmuscle-maxweight.target',0.42),('macrodetails/universal-male-old-maxmuscle-maxweight.target',0.34),('macrodetails/universal-male-young-maxmuscle-averageweight.target',0.12)]
SC=0.1
o,used,remap,V=build('Body',TG,SC)
# height normalise to 1.75 m, feet on z=0
zs=[v.co.z for v in o.data.vertices]; H=max(zs)-min(zs); k=1.86/H; zmin=min(zs)
for v in o.data.vertices: v.co=Vector((v.co.x*k,v.co.y*k,(v.co.z-zmin)*k))
SCALE=SC*k; OFF=-zmin*k/ SCALE*SCALE  # joint z offset in metres
def J(name): 
    p=joint(V,name,SC,0); return Vector((p.x*k,p.y*k,(p.z-zmin)*k))
def bp(bone,end): return J(SK['bones'][bone][end])
LM={}
for sd in 'LR':
    LM['sh'+sd]=bp('upperarm01.'+sd,'head'); LM['el'+sd]=bp('lowerarm01.'+sd,'head'); LM['wr'+sd]=bp('wrist.'+sd,'head'); LM['hd'+sd]=bp('metacarpal3.'+sd,'tail')
    LM['hip'+sd]=bp('upperleg01.'+sd,'head'); LM['kn'+sd]=bp('lowerleg01.'+sd,'head'); LM['an'+sd]=bp('foot.'+sd,'head'); LM['to'+sd]=bp('foot.'+sd,'tail')
    LM['cl'+sd]=bp('clavicle.'+sd,'head')
for n in ('root','spine01','spine02','spine03','spine04','spine05','neck01','neck02','neck03','head'):
    LM[n+'h']=bp(n,'head'); LM[n+'t']=bp(n,'tail')
for n,v in LM.items(): print(n,[round(c,3) for c in v])
for bn in SK['bones']:
    for e in ('head','tail'): LM['sk:'+bn+':'+e]=bp(bn,e)
import pickle; pickle.dump({k:tuple(v) for k,v in LM.items()},open('/tmp/bl/lm_j.pkl','wb'))
# static muscle relief on the skin (before clothes are built from it)
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import muscles
me=o.data; me.calc_normals() if hasattr(me,'calc_normals') else None
for v in me.vertices:
    d=sum(muscles.disp(v.co,v.normal,nm,sd,False) for nm in muscles.DEFS[1] for sd in ((1,) if v.co.x>=0 else (-1,)))
    v.co=v.co+v.normal*d
me.update()
# armature
GB=[('Hips',None,LM['rooth'],LM['spine01h']),('Spine','Hips',LM['spine01h'],LM['spine03h']),('Chest','Spine',LM['spine03h'],LM['neck01h']),('Neck','Chest',LM['neck01h'],LM['headh']),('Head','Neck',LM['headh'],LM['headt'])]
for sd in 'LR':
    GB+=[('Arm'+sd,'Chest',LM['sh'+sd],LM['el'+sd]),('Fore'+sd,'Arm'+sd,LM['el'+sd],LM['wr'+sd]),('Hand'+sd,'Fore'+sd,LM['wr'+sd],LM['hd'+sd]),
         ('Thigh'+sd,'Hips',LM['hip'+sd],LM['kn'+sd]),('Shin'+sd,'Thigh'+sd,LM['kn'+sd],LM['an'+sd]),('Foot'+sd,'Shin'+sd,LM['an'+sd],LM['to'+sd])]
ad=bpy.data.armatures.new('Rig'); arm=bpy.data.objects.new('Armature',ad); bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm; bpy.ops.object.mode_set(mode='EDIT')
for nm,par,h,t in GB:
    b=ad.edit_bones.new(nm); b.head=h; b.tail=t
    if par: b.parent=ad.edit_bones[par]
bpy.ops.object.mode_set(mode='OBJECT')
# weights
W={}
for mb,lst in WT.items():
    gb=gamebone(mb)
    for vi,w in lst:
        if vi in remap: W.setdefault(remap[vi],{}); W[remap[vi]][gb]=W[remap[vi]].get(gb,0)+w
for nm,_,_,_ in GB: o.vertex_groups.new(name=nm)
for vi,d in W.items():
    top=sorted(d.items(),key=lambda x:-x[1])[:4]; tot=sum(w for _,w in top) or 1
    for g,w in top: o.vertex_groups[g].add([vi],w/tot,'REPLACE')
o.parent=arm; md=o.modifiers.new('Arm','ARMATURE'); md.object=arm
bpy.ops.wm.save_as_mainfile(filepath='/tmp/bl/jason_rig.blend')
print('weighted verts',len(W),'of',len(o.data.vertices))
