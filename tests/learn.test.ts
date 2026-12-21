import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import katex from 'katex'
import {Frame,M} from '../src/gpu/geometry.ts'
import type {Hit} from '../src/gpu/picker.ts'
import {launch} from '../src/learn/launch.ts'
import {entry} from '../src/learn/entry.ts'
import {surface} from '../src/learn/surface.ts'
import {controls} from '../src/learn/controls.ts'
import {orbits} from '../src/learn/orbits.ts'
import {spacecraft} from '../src/learn/spacecraft.ts'
import {making} from '../src/learn/making.ts'
import {library,opening,part,pickedPlace,search,topic} from '../src/learn/library.ts'
import {cmJets} from '../src/data/cmJets.ts'
import {switches} from '../models/console.mjs'

const point=(id:string,local:Hit['local']=[0,0,0],kind=0,variant=0,index=0):Hit=>
  ({id,kind,index,local,position:local,variant,u:.5,v:.5})

test('each subject has two readings, a primary reference, valid maths and complete local links',()=>{
  const articles=Object.values(library)
  assert.equal(articles.length,[launch,entry,controls,surface,orbits,spacecraft,making].reduce((n,c)=>n+Object.keys(c).length,0))
  assert(articles.length>=211)
  let equations=0,pictures=0
  for(const [id,a] of Object.entries(library)){
    assert.match(id,/^[a-z0-9-]+$/)
    assert(a.title&&a.category&&a.plain.length&&a.technical.length&&a.sources.length,id)
    assert.notDeepEqual(a.technical,a.plain)
    for(const related of a.related??[])assert(library[related]&&related!==id,id+' → '+related)
    for(const r of a.sources)assert(r.label&&['https:','http:'].includes(new URL(r.url).protocol),id)
    if(a.alternatives)assert(a.photo?.label&&a.alternatives.every(p=>p.label))
    if(a.photo)pictures++
    for(const p of [...(a.photo?[a.photo]:[]),...a.alternatives??[]]){
      assert(p.caption&&p.credit&&new URL(p.url).host,id)
      assert(existsSync('public/assets/learn/'+p.file),p.file)
    }
    for(const p of [...a.plain,...a.technical,a.model??'']){
      const rest=p.replace(/(\$\$?)(.+?)\1/g,(_,sep,tex)=>{
        assert.match(katex.renderToString(tex,{displayMode:sep==='$$',strict:'error',trust:false}),/katex-mathml/)
        equations++
        return ''
      })
      assert(!rest.includes('$'),id+' unmatched maths delimiter')
    }
  }
  assert(equations>=1100)
  assert.equal(pictures,articles.length,'each article needs a local illustration')
  for(const id of [...part.values(),...Object.values(opening)])assert(library[id],id)
})
test('a topic for every procedural mesh, garment type, effect and layer',()=>{
  const f=new Frame(new Map())
  const all=JSON.parse(readFileSync('public/assets/models/manifest.json','utf8'))
  for(const id of Object.keys(all))assert(library[topic(point(id),f)??''],id)
  for(const kind of [10,11,17,18,19,43,51,54,61,63,64,65,66,67,68,69,70,-1,-2,-3,-4,-5,-6,-7,-8,-9,-10,-11,-12,-102,-103,-104,-105,-201,-205,-206,-207,-208,-209]){
    assert(library[topic(point('',[0,0,0],kind),f)??''],String(kind))
  }
  assert.equal(topic(point('',[0,0,0],18,1),f),'pilot-chute')
  assert.equal(topic(point('drogue'),f),'probe')
  for(const id of ['closeupCamera','goldCover','goldKnife','goldCatch','goldCassette'])
    assert.equal(topic(point(id),f),'stereo-camera')
  for(const id of ['utilityPocket','utilityFlap','utilityTab'])
    assert.equal(topic(point(id),f),'utility-pocket')
  assert.equal(topic(point('pocket'),f),'thigh-pocket')
})
test('local hits distinguish couplers, nozzles, windows and rotating cabin controls',()=>{
  const f=new Frame(new Map())
  for(const {exit} of cmJets)assert.equal(topic(point('command',exit),f),'cm-jets')
  for(const [id,p,key] of [
    ['command',[0,-.31,0],'heat-shield'],['command',[0,.9,1.55],'command-module'],
    ['service',[0,-5,0],'sps'],['service',[2.16,-1.16,0],'rcs'],['descent',[0,1,0],'descent-engine'],
    ['upper',[0,3,0],'ascent-engine'],['upper',[-1.64,4.60,1.41],'rcs'],['upper',[.8,5.4,1.94],'lpd'],
    ['upper',[0,6.24,0],'docking-ring'],['upper',[0,4.65,2.03],'lunar-hatch'],
    ['instrumentPanel',[-.333,-.057,0],'dsky'],['instrumentPanel',[-.657,-.055,0],'fdai'],['consoleLM',[.36,-.58,0],'lunar-contact'],
    ['first',[6,5,2],'fins'],['third',[1,84.72,0],'instrument-unit']
  ] as const)assert.equal(topic(point(id,[...p]),f),key)
  const {x,y,topic:key}=switches.find(v=>v.above==='INCR'&&v.below==='DECR'&&v.panel===3)!
  const pose=M(-9,41,2).multiply(M().makeRotationX(-1.77))
  f.count=2;f.names=['instrumentPanel','cmToggle']
  f.instances.set(pose.elements,0)
  f.instances.set(pose.multiply(M(x*.001,y*.001,.02)).elements,24)
  assert.equal(topic(point('cmToggle',[0,0,0],0,0,1),f),key)
  assert.equal(key,'sps-controls')
})
test('a geographical or soil selection is local to the rendered location',()=>{
  const f=new Frame(new Map())
  f.air=0;f.mode=1
  assert.equal(pickedPlace(point('',[0,-1,0],-2),f),'0.0°N 90.0°W')
  f.mode=3
  f.tracks={x:11,z:-3,marks:[{x:4,z:5,yaw:Math.PI/2,foot:1,time:0,impact:.96,crew:0}],cuts:[{x:16,z:5,yaw:0,progress:1}]}
  assert.equal(topic(point('terrain',[15.14,0,2],19),f),'footprint')
  assert.equal(topic(point('terrain',[15.14,0,2.21],19),f),'regolith')
  assert.equal(topic(point('terrain',[16,0,5],19),f),'drive-core')
  assert.equal(search('10072')[0],'sample-10072')
  assert(search('s ivb').includes('s-ivb'))
  assert(search('Avcoat').includes('heat-shield'))
  assert.deepEqual(search('xyxyxyxy'),[])
})
