import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import katex from 'katex'
import {launch,launchReadings,launchTopic,stagingPlate} from '../src/learn/launch.ts'
import {orbits} from '../src/learn/orbits.ts'
import {surface} from '../src/learn/surface.ts'
import {entry} from '../src/learn/entry.ts'
import {controls} from '../src/learn/controls.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {freshGame,type Phase} from '../src/flight/state.ts'
import {RELEASE,SEP1,SEP2,SECO_COMMAND,TLI,TLI_SHUTDOWN,TLI_END} from '../src/flight/saturn.ts'

test('launch lessons resolve cross-references and strict mathematical expressions',()=>{
  const others={...orbits,...surface,...entry,...controls}
  for(const [id,a] of Object.entries(launch)){
    assert(!(id in others),id)
    assert(a.sources.length&&a.sources.every(ref=>ref.label&&ref.url.startsWith('https://')),id)
    for(const to of a.related??[])assert(to!==id&&(to in others||to in launch),id+' → '+to)
    for(const paragraph of [...a.plain,...a.technical,a.model??'']){
      const rest=paragraph.replace(/\$\$([^$]+)\$\$|\$([^$]+)\$/g,(_,block,inline)=>{
        katex.renderToString(block??inline,{displayMode:Boolean(block),throwOnError:true,strict:'error'})
        return ''
      })
      assert(!rest.includes('$'),id)
    }
  }
})

test('every launch and return lesson has a credited local picture or schematic',()=>{
  const archives=new Set([
    'https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf',
    'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf',
    'https://apollojournals.org/alsj/a11/ap11-KSC-69PC-397HR.jpg',
    'https://apollojournals.org/alsj/a11/ap11-KSC-69PC-413HR.jpg',
    'https://apollojournals.org/afj/ap11fj/photos/ground/ksc-69pc-466.jpg',
    'https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf'
  ])
  for(const [id,a] of Object.entries({...launch,...entry})){
    assert(a.photo,id)
    const files=new Set<string>()
    for(const {file,credit,url,caption} of [a.photo,...a.alternatives??[]]){
      assert(!files.has(file),id+' repeats '+file)
      files.add(file)
      const source=new URL(url)
      assert(credit&&caption&&source.protocol==='https:',id)
      assert(source.hostname.endsWith('.nasa.gov')||archives.has(source.origin+source.pathname),url)
      assert.match(file,/^(?:launch|entry)-[A-Za-z0-9-]+\.(?:png|jpg|svg)$/)
      const b=readFileSync(new URL('../public/assets/learn/'+file,import.meta.url))
      if(file.endsWith('.svg')){
        const image=b.toString()
        assert.match(image,/^<svg [^>]*viewBox="[^"]+"/)
        assert.match(image,/<title>[^<]+<\/title>/)
        assert.match(image,/<desc>[^<]+<\/desc>/)
        assert.match(image,/<\/svg>\s*$/)
      }else if(file.endsWith('.png')){
        assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a',file)
        assert.equal(b.toString('ascii',12,16),'IHDR',file)
        assert(b.readUInt32BE(16)>=600&&b.readUInt32BE(20)>=350,file)
        assert.equal(b.subarray(-12).toString('hex'),'0000000049454e44ae426082',file)
      }else{
        assert.equal(b.readUInt16BE(0),0xffd8,file)
        assert.equal(b.readUInt16BE(b.length-2),0xffd9,file)
      }
    }
  }
})

test('3D picking distinguishes launch hardware on shared meshes and pressure faces from the clock',()=>{
  const f=new Frame(new Map())
  const pick=(id:string,x=0,y=0,z=0,variant=0,kind=1)=>launchTopic(
    {id,index:-1,local:[x,y,z],position:[0,0,0],kind,variant,u:.5,v:.5},f)
  assert.equal(pick('second',0,65.9,5.03),'s-ii')
  assert.equal(pick('second',0,70,4.02),'s-ii-interstage')
  assert.equal(pick('third',0,76,3.3),'s-ivb')
  assert.equal(pick('third',0,85.1,3.3),'instrument-unit')
  assert.equal(pick('third',0,86,3.2),'adapter')
  assert.equal(pick('first',7.5,3,0),'fins')
  assert.equal(pick('first',5,22,0),'s-ic')
  assert.equal(pick('deck',4,2.8,4),'hold-down')
  assert.equal(pick('deck',2.8,3,7.7),'umbilicals')
  assert.equal(pick('deck',18,0,5),'mobile-launcher')
  // The ramp now starts at the 390 ft hardstand edge and the trench runs through the mound.
  assert.equal(pick('pad',-80,-16,15),'crawler')
  assert.equal(pick('pad',-90,-22,0),'flame-trench')
  assert.equal(pick('pad',40,-20,30),'pad-39a')
  assert.equal(pick('pad',10,-8,0),'flame-trench')
  assert.equal(pick('pad',256,0,373),'liquid-hydrogen')
  assert.equal(pick('pad',264,0,-404),'liquid-oxygen')
  assert.equal(pick('dialFace',0,0,0,52),'ground-pressure')
  assert.equal(pick('dialFace',0,0,0,53),'countdown')
  for(const [x,z] of [[-15.577,1.45],[-14.28,-1.47]]){
    for(const side of [-1,1])for(const h of [1.95,1.712,1.583,1.384]){
      assert.equal(pick('whiteRoom',x+side*.195,h,z),'ground-pressure')
    }
  }
  assert.equal(pick('whiteRoom',-16.4,2.166,-1.58),'countdown')
  assert.equal(pick('whiteRoom',-15,2.5,1.48),'white-room')
  assert.equal(pick('placard',0,0,0,48),'intercom')
  assert.equal(pick('boostMasks'),'command-windows')
  for(const i of [-102,-103])assert.equal(pick('',0,0,0,0,i),'plume')
  for(const i of [-104,-105])assert.equal(pick('',0,0,0,0,i),undefined)
  assert.equal(pick('unrelated'),undefined)
})

test('launch readings sample current stage inventory, power and flows at chapter boundaries',()=>{
  const s=freshGame('easy','us')
  const values=(k:string)=>launchReadings(k,s).map(([,v])=>v)
  assert.equal(values('ground-pressure')[0],'14.80 psia')
  assert.deepEqual(values('s-ic'),['1,499,479 kg','646,319 kg','28,356 kg','0'])
  assert.equal(values('s-ii')[3],'0')
  s.phase='sic';s.time=RELEASE
  assert.deepEqual(values('s-ic'),['1,468,594 kg','637,830 kg','28,356 kg','5'])
  s.phase='sii';s.time=SEP1
  assert.deepEqual(values('s-ic'),[])
  assert.deepEqual(values('s-ii'),['370,778 kg','71,615 kg','3,261 kg','0'])
  assert.equal(values('j-2')[3],'No flow')
  s.time=SEP2-.001
  assert.equal(stagingPlate('s-ivb',s),0)
  assert.equal(values('s-ivb').at(-1),'Around J-2')
  s.phase='sivb';s.time=SEP2
  assert.equal(stagingPlate('s-ivb',s),1)
  assert.equal(values('s-ivb').at(-1),'Gone with S-II')
  assert.equal(values('s-ii-interstage').at(-1),'Exposed')
  s.phase='sivb';s.time=689.2
  assert.deepEqual(values('liquid-hydrogen'),['S-IVB','178.2 kg/s','36.1 kg/s','4.932 ∶ 1'])
  s.time=SECO_COMMAND
  assert.deepEqual(values('s-ivb').slice(0,2),['61,300 kg','14,395 kg'])
  s.phase='park';s.time=709.34
  assert.deepEqual(values('launch-power'),['S-IVB forward 1','10.0 A','2.11 Ah','297.89 Ah'])
  assert.deepEqual(values('s-ivb').slice(0,5),['61,232 kg','14,382 kg','3,458 kg','0','0 kg'])
  s.time=9320.4
  assert.deepEqual(launchReadings('s-ivb',s)[4],['Est. boiloff','1,081 kg'])
  s.phase='tli';s.time=TLI
  assert.deepEqual(values('s-ivb').slice(0,3),['61,151 kg','13,301 kg','3,517 kg'])
  s.time=TLI_SHUTDOWN
  assert.deepEqual(values('s-ivb').slice(0,2),['2,488 kg','970 kg'])
  s.time=TLI_END
  assert.deepEqual(values('s-ivb').slice(0,3),['2,427 kg','958 kg','3,385 kg'])
  s.phase='separate';s.time=11824.6
  assert.deepEqual(launchReadings('s-ivb',s)[1],['Hydrogen after burn','958 kg'])
  assert.equal(stagingPlate('s-ivb',s),1)
  assert.equal(stagingPlate('s-ii-interstage',s),1)
  assert.equal(stagingPlate('s-ii',s),0)
  assert.equal(values('s-ivb').at(-1),'Gone with S-II')
  const samples:[Phase,number][]=[['arm',-9300],['ready',-10],['count',-6.1],['sic',0],['sic',83],['sii',SEP1],
    ['sii',548.22],['sivb',SEP2],['park',7800],['tli',TLI+50],['separate',10210]]
  for(const [phase,time] of samples){
    s.phase=phase;s.time=time
    const before=structuredClone(s)
    for(const id of Object.keys(launch))for(const [label,value] of launchReadings(id,s)){
      assert(label&&value&&!/NaN|Infinity|undefined/.test(value),id+' at '+time)
    }
    assert.deepEqual(s,before)
  }
  s.phase='transpose'
  for(const id of Object.keys(launch))assert.deepEqual(values(id),[])
})

