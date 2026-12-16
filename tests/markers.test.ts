import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arrange,labelBox,labelLimit,longestName,mouseStyle,names,nearestCell,overlaps,shortName,survey,touchStyle,type Box} from '../src/learn/markers.ts'
import {library,opening,part} from '../src/learn/library.ts'
import {SceneMap} from '../src/gpu/sceneMap.ts'

const text=(name:string)=>name.length*7+16
/** Paint rectangles of cells over a background, later ones in front. */
function paint(cols:number,rows:number,back:string|undefined,list:[string|undefined,number,number,number,number][]){
  const grid:(string|undefined)[]=Array(cols*rows).fill(back)
  for(const [slug,x,y,w,h] of list)for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)grid[j*cols+i]=slug
  return grid
}
test('each part that can be chosen has a short plain name',()=>{
  for(const id of Object.keys(names))assert(library[id],id+' is not an article')
  for(const id of new Set(part.values()))assert(names[id],'add a short name for '+id+' to src/learn/markers.ts')
  for(const [id,a] of Object.entries(library)){
    const name=shortName(id,a.title)
    assert(name&&name.length<=longestName&&!/[?.]$/.test(names[id]??''),id+' '+name)
  }
  for(const id of Object.values(opening))assert(shortName(id,library[id].title))
})
test('a label sits on a visible point inside its own part',()=>{
  const cols=100,rows=80,grid=paint(cols,rows,'stars',[['lander',30,20,40,40],['ladder',48,30,3,28],[undefined,0,0,20,20]])
  const regions=survey(grid,cols,rows)
  assert.deepEqual(regions.map(r=>r.slug).sort(),['ladder','lander','stars'])
  for(const r of regions){
    assert(r.spots.length)
    for(const p of r.spots)assert.equal(grid[p.y*cols+p.x],r.slug)
  }
  assert.equal(regions.find(r=>r.slug==='ladder')!.spots[0].x,49,'the middle of a narrow ladder')
  assert(regions.find(r=>r.slug==='lander')!.spots[0].depth>=8)
})
test('labels keep clear of each other, the controls and the edge at desktop and phone sizes',()=>{
  const parts=Object.keys(names).slice(0,40)
  for(const [w,h,style] of [[820,800,mouseStyle],[390,388,touchStyle],[494,390,touchStyle],[320,294,touchStyle]] as const){
    const cols=Math.round(w/3),rows=Math.round(h/3)
    const grid=paint(cols,rows,'regolith',parts.map((id,i)=>[id,(i*37)%(cols-12),(i*23)%(rows-12),11,10]))
    const reserved:Box[]=[{x:0,y:0,w:w*.5,h:60},{x:w-200,y:h-62,w:200,h:62}]
    const labels=arrange(survey(grid,cols,rows),cols,rows,w,h,reserved,{...style,text},id=>names[id],'lander')
    assert(labels.length>=Math.min(5,labelLimit(w,h))&&labels.length<=labelLimit(w,h),w+' '+labels.length)
    labels.forEach((a,i)=>{
      assert(a.box.x>=0&&a.box.y>=0&&a.box.x+a.box.w<=w&&a.box.y+a.box.h<=h)
      assert(a.box.h>=style.height)
      assert.equal(grid[a.spot.y*cols+a.spot.x],a.slug)
      assert(!reserved.some(b=>overlaps(a.box,b)))
      assert(!labels.slice(i+1).some(b=>overlaps(a.box,b.box)))
    })
    assert.equal(new Set(labels.map(l=>names[l.slug])).size,labels.length,'two labels with one name')
  }
})
test('hardware comes before its surroundings and the subject of the scene comes first',()=>{
  const cols=130,rows=130
  const grid=paint(cols,rows,'regolith',[['stars',0,0,130,40],...'lander ladder flag mesa suit helmet plss footpad lunar-hatch'.split(' ').map((id,i)=>[id,10+i*12,50,8,30] as [string,number,number,number,number]),['contingency',60,100,3,3]])
  const slugs=arrange(survey(grid,cols,rows),cols,rows,390,390,[],{...mouseStyle,text:()=>20},id=>names[id],'contingency').map(l=>l.slug)
  assert(slugs.includes('contingency'))
  assert(!slugs.includes('regolith')&&!slugs.includes('stars'))
})
test('a phone label can be tapped anywhere in 44 by 44 pixels',()=>{
  for(const side of ['right','left','above','below'] as const){
    const box=labelBox(100,100,side,30,touchStyle)
    assert(box.w>=44||side==='above'||side==='below')
    assert(box.h>=44)
    assert(box.x<=100&&box.x+box.w>=100&&box.y<=100&&box.y+box.h>=100,'the dot is inside')
  }
})
test('wide ground or sky gets a label too, because the player will try it',()=>{
  const cols=130,rows=130
  const grid=paint(cols,rows,'regolith',[...'solar-panel level scoop hammer tongs contingency residue'.split(' ').map((id,i)=>[id,10+i*16,50,5,5] as [string,number,number,number,number])])
  const slugs=arrange(survey(grid,cols,rows),cols,rows,390,390,[],{...mouseStyle,text:()=>20},id=>names[id]??id).map(l=>l.slug)
  assert(slugs.includes('regolith'))
})
test('a label prefers the body of a part to its thin edge',()=>{
  const cols=130,rows=130
  const grid=paint(cols,rows,undefined,[['thermal-blanket',10,60,40,30],['thermal-blanket',50,62,70,2]])
  const [label]=arrange(survey(grid,cols,rows),cols,rows,390,390,[],{...mouseStyle,text:()=>20},id=>names[id])
  assert(label.spot.x<50)
  // With the body under a button, the edge is better than no label.
  const [edge]=arrange(survey(grid,cols,rows),cols,rows,390,390,[{x:0,y:150,w:160,h:140}],{...mouseStyle,text:()=>20},id=>names[id])
  assert(edge.spot.x>=50)
})
test('a miss leads to the nearest part with an article',()=>{
  const grid=paint(50,40,undefined,[['flag',5,5,4,4],['ladder',40,30,3,3]])
  assert.deepEqual(nearestCell(grid,50,12,6),{x:8,y:6,slug:'flag'})
  assert.equal(nearestCell(grid,50,49,39)!.slug,'ladder')
  assert.equal(nearestCell(Array(2000).fill(undefined),50,1,1),undefined)
})
test('one identity picture answers the same questions as a single pick',()=>{
  const cols=9,rows=9,pixels=new Float32Array(cols*rows*4)
  const put=(x:number,y:number,index:number,kind:number,local:number[])=>pixels.set([...local,(index+1)*256+kind],(y*cols+x)*4)
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)put(x,y,0,19,[x,0,y])
  put(6,4,1,25,[1,2,3])
  pixels.set([0,0,-1,-6],0)
  const poses=new Float32Array(48)
  for(const k of [0,24])for(const d of [0,5,10,15])poses[k+d]=1
  poses[24+12]=10;poses[24+17]=7
  const map=new SceneMap(cols,rows,0,0,1/cols,1/rows,pixels,['terrain','hammer'],poses,i=>i===1)
  const rope=map.near(.5,.5,2)
  assert.equal(rope.id,'hammer')
  assert.deepEqual([rope.kind,rope.index,rope.variant,rope.outside],[25,1,7,true])
  assert.deepEqual(rope.position,[11,2,3])
  assert.equal(map.near(.5,.5,1).id,'terrain','out of reach')
  assert.deepEqual([map.hit(0,0).kind,map.hit(0,0).index,map.hit(0,0).id],[-6,-1,''])
  assert(Math.abs(map.hit(4,4).u-.5)<1e-9)
})
