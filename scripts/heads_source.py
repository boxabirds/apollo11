# uv run --with numpy --with pillow python -I scripts/heads_source.py <makehuman checkout> <system asset pack>
# Cuts the head out of the MakeHuman base mesh, its shape targets and its skin
# photographs, and keeps only that in scripts/inputs/heads. Sources, all CC0:
#   github.com/makehumancommunity/makehuman, commit a8bc2d54ff0ac92e78ff71431b1023eda42bf482,
#   makehuman/data/3dobjs and targets. Each file states "explicitly released as CC0 in
#   september 2020"; the terms are in LICENSE.ASSETS.md there.
#   files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip,
#   SHA-256 b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107, folder skins.
# Runs once. scripts/heads.py builds the game's heads from the result.
import pathlib,sys
import numpy as np
from PIL import Image
LOWEST=5.0          # decimetres above the mesh origin: just under the collarbones
WIDEST=2.0          # decimetres either side of the neck
SMALLEST=2e-4       # decimetres: a target moves nothing it moves less than this
SKIN=(1300,360,2048,1760) # the head's island in the 2,048 pixel skins
QUALITY=93
GROUPS='cheek chin ears eyes forehead head mouth neck nose eyebrows asym expression/units/caucasian'.split()
MACROS=['caucasian-male-young','caucasian-male-old']+['universal-male-%s-%smuscle-%sweight'%(a,m,w)
  for a in ('young','old') for m in ('average','max') for w in ('min','average','max')]
SKINS={'young':'young_caucasian_male/young_lightskinned_male_diffuse','second':'young_caucasian_male2/young_lightskinned_male_diffuse2',
  'middle':'middleage_caucasian_male/middleage_lightskinned_male_diffuse','old':'old_caucasian_male/old_lightskinned_male_diffuse'}
data=pathlib.Path(sys.argv[1])/'makehuman/data'
pack=pathlib.Path(sys.argv[2])
out=pathlib.Path(__file__).resolve().parent/'inputs/heads'
out.mkdir(parents=True,exist_ok=True)
points=[];coords=[];faces=[];corners=[];groups=[];group=''
for line in open(data/'3dobjs/base.obj'):
    part=line.split()
    if not part:continue
    if part[0]=='v':points.append([float(x) for x in part[1:4]])
    elif part[0]=='vt':coords.append([float(x) for x in part[1:3]])
    elif part[0]=='g':group=part[1]
    elif part[0]=='f':
        pair=[p.split('/') for p in part[1:]]
        faces.append([int(p[0])-1 for p in pair]);corners.append([int(p[1])-1 for p in pair]);groups.append(group)
points=np.array(points);coords=np.array(coords);faces=np.array(faces);corners=np.array(corners);groups=np.array(groups)
middle=points[faces].mean(1)
kept=(groups=='body')&(middle[:,1]>LOWEST)&(abs(middle[:,0])<WIDEST)
eyes=(groups=='helper-l-eye')|(groups=='helper-r-eye')
used=np.unique(np.concatenate([faces[kept].ravel(),faces[eyes].ravel()]))
index=np.full(len(points),-1);index[used]=np.arange(len(used))
uvs=np.unique(corners[kept]);place=np.full(len(coords),-1);place[uvs]=np.arange(len(uvs))
pieces=dict(points=points[used].astype('f4'),faces=index[faces[kept]].astype('u2'),corners=place[corners[kept]].astype('u2'),
  coords=coords[uvs].astype('f4'),left=np.unique(index[faces[groups=='helper-l-eye']]).astype('u2'),right=np.unique(index[faces[groups=='helper-r-eye']]).astype('u2'))
def target(path,name):
    ids=[];moves=[]
    for line in open(path):
        if line.startswith('#') or not line.strip():continue
        part=line.split();i=index[int(part[0])]
        if i<0:continue
        move=[float(x) for x in part[1:4]]
        if max(map(abs,move))>SMALLEST:ids.append(i);moves.append(move)
    if ids:
        pieces['t:'+name+':i']=np.array(ids,'u2');pieces['t:'+name+':d']=np.round(np.array(moves)*8192).astype('i2')
for folder in GROUPS:
    for path in sorted((data/'targets'/folder).glob('*.target')):target(path,path.stem)
for name in MACROS:target(data/'targets/macrodetails'/(name+'.target'),name)
np.savez_compressed(out/'makehuman-head.npz',**pieces)
for name,path in SKINS.items():Image.open(pack/'skins'/(path+'.png')).convert('RGB').crop(SKIN).save(out/('skin-'+name+'.webp'),quality=QUALITY,method=6)
print(len(used),'points',kept.sum(),'faces',sum(k.endswith(':i') for k in pieces),'targets',{p.name:p.stat().st_size for p in out.iterdir()})
