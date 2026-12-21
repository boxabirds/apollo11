// Build the Earth-fixed material used from Columbia's side window
// to lunar orbit. Run node --import tsx scripts/coast-earth.mjs
// with ImageMagick and cwebp. No downloads. See docs/audit/blue-marble.md.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {earthPhotos} from '../src/data/earthPhotos.ts'
import {departurePhoto,departureGeometry} from '../src/data/departurePhoto.ts'
import {subsolar} from '../src/flight/geography.ts'
import {earthPhotoAt} from '../src/flight/journey.ts'

const W=4096,H=W/2,N=W*H
const {sin,cos,PI,round,sqrt,max,min}=Math
const deg=PI/180,A=6378137,e2=1-(1-1/298.257223563)**2
const clamp=x=>max(0,min(1,x))
const smooth=(a,b,v)=>{const x=clamp((v-a)/(b-a));return x*x*(3-2*x)}
const mapDir='public/assets/world/'
function raster(path,digest,crop=''){
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),digest,path)
  return execFileSync('magick',[path,...(crop?['-crop',crop,'+repage']:[]),'-depth','8','rgb:-'],{maxBuffer:64*1024*1024})
}
const base=raster(mapDir+'earth.webp','2df3f0521299fcaa37bf8b384446647dd1348a28420f8cb59ebc54de2b7e4c4b')
const water=raster(mapDir+'clouds.webp','d6b81e60ec935ab0886f81ea1fa2d5f7fbc3eb6dab1bb073eb10fbacd8b8c25b')
assert.equal(base.length,3*N)
assert.equal(water.length,3*N)

// Surface illumination only. The scattered light at the edge of the globe
// and the terminator belong to the observer, not to the map. The smaller
// frames supply the Atlantic, the Americas and the western Pacific.
function plate(p,time,digest,gain,priority=1){
  const [left,top,width]=p.crop
  const pixels=raster(p.file??'public/assets/'+p.src,digest,width+'x'+width+'+'+left+'+'+top)
  assert.equal(pixels.length,3*width*width)
  const sun=subsolar(time),k=A/p.distance
  return {p,width,pixels,gain,priority,k,scale:p.r*sqrt(1-k*k),c:cos(p.lat*deg),s:sin(p.lat*deg),
    cr:cos(p.roll*deg),sr:sin(p.roll*deg),hc:cos(sun.lat),hs:sin(sun.lat),
    column:Array.from({length:W},(_,i)=>{
      const l=((i+.5)/W-.5)*2*PI,d=l-p.lon*deg
      return {c:cos(d),s:sin(d),sun:cos(l-sun.lon)}
    }),area:0}
}
const scans=[
  plate(departurePhoto,departureGeometry.get,'59601ddf27a32962d7d67f3c8086059149426e28508d50c182422a5e6e5d8502',[1,1,1],3),
  plate(earthPhotos[11],earthPhotoAt,'21becca0e317316160bcbe5623fedfa41295e02c0b9d56859285ca1ec55f4037',[.98,.965,.995],3),
  plate({id:'AS11-36-5361',file:'scripts/inputs/world/as11-36-5361.jpg',crop:[1090,822,680],
    lat:5.45,lon:-31.23,roll:-36.83,x:341.67,y:340.24,r:315.45,distance:216310000},
    28*3600+6*60+35,'eae80d3bb652f6aff18b722d032ae944a88a7bacf778b574f87b88ebf5281dc3',[.92,.965,1.01]),
  plate({id:'AS11-36-5362',file:'scripts/inputs/world/as11-36-5362.jpg',crop:[900,1085,650],
    lat:5.39,lon:-52.44,roll:68.48,x:323.79,y:324.38,r:305.16,distance:223680000},
    29*3600+32*60+42,'a886760b0a3dfee5555b65e3b638bf0de0ece8c0c680798ce9b3b49ba5b482bd',[.984,.929,.992]),
  // Earthrise. This copy contains the original JPEG coefficients
  // beginning at (3040,4880), leaving out the surrounding lunar terrain.
  plate({id:'AS11-44-6552',file:'scripts/inputs/world/as11-44-6552-disc.jpg',crop:[30,25,1730],
    lat:-.54,lon:179.617,roll:-33.5,x:863.04,y:863.08,r:817.26,distance:392595000},
    86*3600+28*60+15,'15cc60a176cf0eb7e7a19a295efa17f769007d6c5a82013fbf34f3fe5f38e1c1',[1.21,.801,.731],1.7),
  plate({id:'AS11-36-5375',file:'scripts/inputs/world/as11-36-5375.jpg',crop:[556,1115,590],
    lat:4.58,lon:-160.26,roll:68.11,x:295.63,y:295.25,r:264.8,distance:258240000},
    36*3600+49*60+14,'ec1d7721bb26a391fa44e69d513c6e37d68001d71830bd65bf899230f3230184',[1.245,.93,.923])
]

// Coordinates are geodetic. Project each point on the ellipsoid back
// through each real lens. Weight only by geographical coverage and film
// quality. The spacecraft's current position never enters this calculation.
const result=Buffer.alloc(3*N),weights=new Float32Array(scans.length),sum=new Float64Array(3)
const coverage=new Uint8Array(N)
const rayleigh=[.083,.17,.295],tau=[.12,.177,.313]
const ocean=[.067,.093,.156],rock=[.043,.066,.098]
const film=Array.from({length:1024},(_,i)=>{
  const y=min(i/1023,.977)**2.2,a=2.51-2.43*y,b=.03-.59*y
  return (sqrt(b*b+.56*a*y)-b)/(2*a)
})
function encode(x){
  x=max(.0001,x)
  return round(255*clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14))**(1/2.2))
}
function bilinear(src,t,row,x,y){
  return (1-y)*((1-x)*src[t]+x*src[t+3])+y*((1-x)*src[t+row]+x*src[t+row+3])
}
for(let j=0;j<H;j++){
  const phi=(.5-(j+.5)/H)*PI,h=sin(phi),w=cos(phi),n=1/sqrt(1-e2*h*h)
  const rho=w*n,z=h*n*(1-e2)
  for(let i=0;i<W;i++){
    const index=j*W+i,o=3*index
    let none=1,total=0
    sum.fill(0)
    for(let k=0;k<scans.length;k++){
      const a=scans[k],p=a.p,d=a.column[i]
      const mu=h*a.hs+w*a.hc*d.sun
      const axis=rho*d.c*a.c+z*a.s
      const view=(w*d.c*a.c+h*a.s-a.k*(rho*w+z*h))/sqrt(1-2*a.k*axis+a.k*a.k)
      const trust=smooth(.13,.465,view)*smooth(.066,.32,mu)
      weights[k]=0
      if(trust<=0)continue
      const scale=a.scale/(1-a.k*axis),east=rho*d.s,north=z*a.c-rho*d.c*a.s
      const x=p.x+scale*(east*a.cr+north*a.sr),y=p.y+scale*(east*a.sr-north*a.cr)
      const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y
      const pixel=(Y*a.width+X)*3,row=a.width*3,src=a.pixels
      const weight=trust*trust*a.priority
      none*=1-trust
      weights[k]=weight
      total+=weight
      const path=1/view-1
      // The scans differ in white balance. Use neutral cloud tops
      // before inverting the steep highlight end of the film curve.
      const green=bilinear(src,pixel+1,row,fx,fy)
      const white=green*a.gain[1]
      const neutral=smooth(135,228,white)
      // Frame 6552 has a deep blue cast through the window. Cloud
      // highlights are less affected than shadows in the same exposure.
      const cast=a.p.id==='AS11-44-6552'?smooth(86,215,green):0
      for(let c=0;c<3;c++){
        const raw=c===1?green:bilinear(src,pixel+c,row,fx,fy)
        const sample=raw*(a.gain[c]+cast*(c===0?-.36:c===2?.078:0))
        const balanced=sample+neutral*(white-sample)*.72
        const value=film[min(1023,round(balanced*1023/255))]
        const haze=rayleigh[c],amount=min(.82,tau[c]*path*(.79-.56*smooth(83,190,raw)))
        sum[c]+=weight*max(.006,haze+(value-haze)*Math.exp(amount))/(.14+mu)
      }
    }
    const observed=1-none
    coverage[index]=round(255*observed)
    const factor=total?observed/total:0
    for(let k=0;k<scans.length;k++)scans[k].area+=weights[k]*factor*w
    // There is no Apollo 11 photograph covering every sunlit longitude.
    // Fill unobserved texels once, using the simulator's existing land and
    // weather data. These texels have the same exposure and fixed UVs.
    const cloud=water[o]/255
    const sky=smooth(.012,.985,cloud)
    const sea=smooth(2,14,base[o+2]-base[o])
    for(let c=0;c<3;c++){
      const land=rock[c]+(base[o+c]/255)**1.82*.84
      const ground=sea*ocean[c]+(1-sea)*land
      const fill=ground+(.88-ground)*sky
      const value=sum[c]*factor+fill*none
      if(!Number.isFinite(value))throw Error('Invalid albedo at '+i+','+j)
      result[o+c]=encode(value)
    }
  }
}
const pct=x=>(x*100).toFixed(1)+'%'
for(const a of scans)console.log(a.p.id,pct(a.area*PI/(2*N)),'of the surface')
// Check the daylit face, weighted by projected area rather than latitude.
for(const [time,lat,lon] of [[5.1,19.49,-71.08],[10,11.83,-129.44],[13,9.95,-171.14],[15,9.05,160.36],[17,8.31,131.55],[19,7.7,102.51],[21,7.18,73.33],[23.047,6.71,43.33]]){
  const light=subsolar(time*3600)
  let visible=0,photographed=0
  for(let j=0;j<H;j+=8){
    const phi=(.5-(j+.5)/H)*PI,h=sin(phi),w=cos(phi)
    for(let i=0;i<W;i+=8){
      const l=((i+.5)/W-.5)*2*PI
      const day=h*sin(light.lat)+w*cos(light.lat)*cos(l-light.lon)
      const view=h*sin(lat*deg)+w*cos(lat*deg)*cos(l-lon*deg)
      if(day<0||view<0)continue
      visible+=view*w;photographed+=view*w*coverage[j*W+i]/255
    }
  }
  console.log('GET',time,pct(photographed/visible),'of the illuminated disc')
}
const ppm=Buffer.concat([Buffer.from('P6\n'+W+' '+H+'\n255\n'),result])
mkdirSync('.local',{recursive:true})
const tmp=mkdtempSync('.local/globe-'),input=tmp+'/albedo.ppm'
writeFileSync(input,ppm)
try{
  execFileSync('cwebp',['-quiet','-q','94','-m','5','-sharp_yuv',input,'-o',mapDir+'apollo11-earth.webp'])
}finally{unlinkSync(input);rmdirSync(tmp)}
