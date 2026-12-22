// Finishes 160 to 164: the flotation collar, the swimmers' suits and fins, the
// window glass seen from outside and the paint of the SH-3D. Looks follow S68-49539, S69-21036 and S69-27468.
struct Gear{color:vec3f,n:vec3f,rough:f32,ao:f32,wet:f32}
fn recoveryGear(k:i32,base:vec3f,n:vec3f,p:vec3f,uv:vec2f,px:f32)->Gear{
  var out=Gear(base,n,.57,1.,0.);
  let close=1.-smoothstep(.004,.03,px);
  if(k==160){
    // Rubberised nylon under pressure: faint creases, wear and salt.
    let a=atan2(p.x,p.z);
    let crease=grain(vec2f(a*37.,p.y*21.)).xyz-.5;
    let stain=grain(vec2f(a*9.,p.y*5.+length(p.xz)*4.)).x;
    out.n=normalize(n+.22*crease*close);
    out.color=mix(base,base*vec3f(1.05,1.35,1.5)+.03,.45*smoothstep(.45,.8,stain));
    out.rough=.38;out.wet=1.-smoothstep(-.02,.3,p.y+.12*(stain-.5));
  }else if(k==162){
    // The outer panes of Columbia's windows from outside: a dark cabin behind glass
    // whose coating returns blue sky (S69-21698, lower window).
    out.color=vec3f(.004,.006,.009);
    out.rough=.08;out.wet=3.4;
  }else if(k==161){
    // Neoprene, wet all over, with folds across the limbs.
    let fold=grain(vec2f(p.x*9.,p.z*31.+p.y*13.)).xyz-.5;
    out.n=normalize(n+.18*fold*close);
    out.rough=.3;out.wet=.85;
  }else{
    // Skin panels with lapped edges and rivets, exhaust soot aft of the engines
    // and streaks of oil and salt down the side. Spacings are estimates.
    let sheet=p.xy/vec2f(1.02,.58)+vec2f(0.,.13);
    let lap=abs(fract(sheet)-.5)*vec2f(1.02,.58);
    let edge=min(.51-lap.x,.29-lap.y);
    let seam=1.-smoothstep(.004,.004+max(.004,px),edge);
    let cell=floor(sheet);
    let dent=grain(p.xy*vec2f(1.7,2.9)+p.z).xyz-.5;
    let soot=smoothstep(-.4,-3.4,p.x)*smoothstep(-9.,-3.6,p.x)*smoothstep(1.7,2.7,p.y);
    let run=grain(vec2f(p.x*7.,p.y*.7+p.z)).x;
    let dirt=grain(p.xy*vec2f(.9,1.6)+31.).y;
    out.n=normalize(n+.045*dent);
    out.color=base*(.95+.07*hash12(cell+3.))*(1.-.2*seam*min(1.,.008/max(px,.001)));
    out.color*=1.-.2*smoothstep(.55,.85,run)*(1.-smoothstep(.9,2.4,p.y))-.13*smoothstep(.5,.8,dirt);
    out.color=mix(out.color,vec3f(.09,.085,.08),.55*soot*(.6+.5*dirt));
    out.rough=.36;out.wet=.3;
  }
  return out;
}
// Reflection of the dawn sky and the sea in a film of water or gloss paint.
fn wetSheen(n:vec3f,v:vec3f,wet:f32)->vec3f{
  let r=reflect(-v,n);
  let sky=marineSky(normalize(vec3f(r.x,max(r.y,.02),r.z)));
  let seen=mix(vec3f(.012,.03,.075),sky,smoothstep(-.2,.08,r.y));
  return wet*(.03+.97*pow5(1.-sat(dot(n,v))))*seen;
}
