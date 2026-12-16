# uv run --with numpy --with scipy --with pillow python scripts/cloud-tiles.py [--fetch]
# Four repeating patches of real cloud, 451.5 km across at 250 m a pixel, for
# the detail that the 5 km global cloud map cannot hold. Source: corrected
# reflectance from VIIRS on Suomi NPP, through NASA's public GIBS map service.
# Each patch keeps only structure finer than the global map and is stored as a
# rank from 0 to 1. A threshold at 1-c then covers exactly the fraction c.
import argparse,math,pathlib,subprocess
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
SIZE=1806          # Matches a layer of the Earth detail texture
LAP=300            # Pixels shared by the two ends of the repeat
KM=.25             # Kilometres per pixel
COARSE=56          # 14 km: the scale above which the global map takes over
SEA=(.10,.24)      # Display brightness from open water to certain cloud
QUALITY=72
# name, latitude, longitude, date. Order is red, green, blue, alpha.
SCENES=[('cumulus',-12,-115,'2021-07-16'),('broken',33,-45,'2022-01-20'),
        ('closed',-21,-82,'2021-07-16'),('fibres',8,140,'2020-02-05')]
root=pathlib.Path(__file__).resolve().parent
src=root/'inputs'/'world'/'clouds'
args=argparse.ArgumentParser()
args.add_argument('--fetch',action='store_true')
args.add_argument('--out',default=str(root.parent/'public/assets/world/cloud-tiles.webp'))
args=args.parse_args()
side=SIZE+LAP
def fetch(name,lat,lon,date):
    dy=side*KM/111.195;dx=dy/math.cos(math.radians(lat))
    box=','.join(f'{v:.5f}' for v in (lat-dy/2,lon-dx/2,lat+dy/2,lon+dx/2))
    url=('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0'
      f'&LAYERS=VIIRS_SNPP_CorrectedReflectance_TrueColor&CRS=EPSG:4326&STYLES=&BBOX={box}&WIDTH={side}&HEIGHT={side}&FORMAT=image/jpeg&TIME={date}')
    src.mkdir(parents=True,exist_ok=True)
    subprocess.run(['curl','-sf','--max-time','120','-o',str(src/(name+'.jpg')),url],check=True)
def repeat(x,axis):
    # Blend with weights of constant energy, so the join is not smoother.
    x=np.moveaxis(x,axis,0)
    w=np.linspace(0,1,LAP)[:,None];w=w*w*(3-2*w)
    n=np.hypot(w,1-w)
    y=x[:SIZE].copy()
    y[:LAP]=(x[:LAP]*w+x[SIZE:SIZE+LAP]*(1-w))/n
    return np.moveaxis(y,0,axis)
def patch(name):
    rgb=np.asarray(Image.open(src/(name+'.jpg')).convert('RGB'),dtype=np.float64)/255
    v=rgb.min(axis=2)              # Haze and sea are blue, cloud is grey
    mean=gaussian_filter(v,COARSE,mode='reflect')
    dev=np.sqrt(gaussian_filter((v-mean)**2,COARSE*1.5,mode='reflect'))
    clear=1-np.clip((v-SEA[0])/(SEA[1]-SEA[0]),0,1)
    v=(v-mean)/(dev+.09)-2.5*clear # Removing the mean must not lift wide gaps
    v=repeat(repeat(v,0),1)
    order=np.empty(SIZE*SIZE)
    order[np.argsort(v,axis=None,kind='stable')]=np.arange(SIZE*SIZE)
    return np.uint8(np.round(order.reshape(SIZE,SIZE)*255/(SIZE*SIZE-1)))
if args.fetch:
    for scene in SCENES:fetch(*scene)
tiles=[patch(s[0]) for s in SCENES]
atlas=np.vstack([np.hstack(tiles[:2]),np.hstack(tiles[2:])])
Image.fromarray(atlas).save(args.out,quality=QUALITY,method=6)
print(args.out,pathlib.Path(args.out).stat().st_size)
