// Audit only. JPL GL0660B, GRAIL-L-LGRS-5-RDR-V1.0.
// Reproduction and data source in docs/audit/lunar-orbits.md.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {cos,sin,sqrt}=Math
const csv=readFileSync(new URL('./data/gl0660b-degree60.csv',import.meta.url),'utf8')
const coeff=csv.trim().split(/\r?\n/).map(l=>l.split(',').map(Number))
assert.equal(coeff.length,1890)
for(const [j,[l,m,c,s]] of coeff.entries()){
  assert(l>=1&&l<=60&&m>=0&&m<=l&&Number.isFinite(c+s))
  assert.equal(l*(l+1)/2+m,j+1)
}

// Use the same GM and spin axis as the historical test to isolate
// the nonspherical terms. All positions in km. The near-equatorial
// trajectories of interest do not cross the coordinate poles.
export function grailField(GM,epoch,spin,N=60){
  const ref=1738,M=N+1
  const C=new Float64Array(M*M),S=C.slice(),B=C.slice(),A=C.slice()
  const sn=new Float64Array(M),cs=sn.slice(),zpow=sn.slice()
  for(const [l,m,c,s] of coeff){
    if(l>N)break
    C[l*M+m]=c
    S[l*M+m]=s
  }
  // Fully normalized associated Legendre recurrence and analytic meridional derivative.
  for(let m=0;m<=N;m++){
    A[m*M+m]=m===0?1:m===1?sqrt(3):sqrt((2*m+1)/(2*m))
    for(let l=m+1;l<=N;l++){
      const denom=(l-m)*(l+m)
      A[l*M+m]=sqrt((4*l*l-1)/denom)
      B[l*M+m]=l===m+1?0:sqrt((2*l+1)*((l-1)**2-m*m)/((2*l-3)*denom))
    }
  }
  const f=[0,0,0,0]
  return function force(t,x,y,z){
    const h=sqrt(x*x+y*y),r=sqrt(h*h+z*z),c=x/h,s=y/h,u=z/r,k=h/r,g=GM/(r*r)
    const b=spin*(t-epoch),e=cos(b),q=sin(b),co=c*e+s*q,si=s*e-c*q
    let radial=1,west=0,north=0,potential=1
    zpow[0]=cs[0]=1
    sn[0]=0
    for(let j=1;j<=N;j++){
      zpow[j]=zpow[j-1]*(ref/r)
      cs[j]=co*cs[j-1]-si*sn[j-1]
      sn[j]=si*cs[j-1]+co*sn[j-1]
    }
    let p=1,d=0
    for(let m=0;m<=N;m++){
      if(m){
        d=A[m*M+m]*(k*d-u*p)
        p*=A[m*M+m]*k
      }
      let aa=0,ad=0,bb=0,bd=0,w=p,tau=d
      for(let l=m;l<=N;l++){
        const j=l*M+m
        if(l>m){
          w=A[j]*u*aa-B[j]*bb
          tau=A[j]*(k*aa+u*ad)-B[j]*bd
        }
        const Y=zpow[l]*(C[j]*cs[m]+S[j]*sn[m])
        potential+=w*Y
        radial+=(l+1)*w*Y
        west+=m*zpow[l]*w*(C[j]*sn[m]-S[j]*cs[m])
        north+=tau*Y
        bb=aa;bd=ad;aa=w;ad=tau
      }
    }
    const planar=-radial*k-north*u
    f[0]=g*(planar*c+s*west/k)
    f[1]=g*(planar*s-c*west/k)
    f[2]=g*(north*k-radial*u)
    f[3]=potential*GM/r
    return f
  }
}
