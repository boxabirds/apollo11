import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral,type Line} from '../src/flight/state.ts'

// The count and the liftoff call clear the radio to be heard on time
// (urgent in src/audio.ts). Whatever is still on the air is cut. The
// owner's playtest heard "Apollo--" and then a count cut short.

// Seconds of sound in an MPEG audio layer III file, from its frame headers.
function seconds(path:string){
  const b=readFileSync(path)
  let i=b.toString('latin1',0,3)==='ID3'?10+((b[6]&127)<<21|(b[7]&127)<<14|(b[8]&127)<<7|(b[9]&127)):0
  let samples=0,rate=0
  while(i+4<=b.length){
    const version=b[i+1]>>3&3,layer=b[i+1]>>1&3,bits=b[i+2]>>4,index=b[i+2]>>2&3
    if(b[i]!==0xff||(b[i+1]&0xe0)!==0xe0||layer!==1||version===1||!bits||bits===15||index===3){i++;continue}
    const one=version===3
    const kbps=(one?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[bits]
    rate=[[11025,12000,8000],[],[22050,24000,16000],[44100,48000,32000]][version][index]
    samples+=one?1152:576
    i+=Math.floor((one?144:72)*kbps*1000/rate)+(b[i+2]>>1&1)
  }
  return samples/rate
}
const radio='public/assets/radio/'
// The two kinds of voice a player can choose, by the file each call plays (src/sound/missionVoices.ts).
const voices={tapes:(line:Line)=>radio+(line==='count'||line==='lift'?'archive/':'guidance/')+line+'.mp3',game:(line:Line)=>radio+line+'.mp3'}
const frame=1/60
type Heard={line:Line,wall:number}

// Wall seconds at which each call goes on the air, driving the mission as the browser does.
function fly(m:Mission,until:(m:Mission)=>boolean,each?:(m:Mission)=>void){
  const heard:Heard[]=[]
  let wall=0
  m.onRadio=line=>heard.push({line,wall})
  for(let n=0;n<60*120&&!until(m);n++){
    each?.(m)
    // A call goes out once this frame's time has passed.
    wall+=frame
    m.advance(frame,neutral())
  }
  return heard
}
// One transmission at a time, as the mixer plays them. The count and the
// liftoff call clear the radio (urgent in src/audio.ts): report what they cut.
function cuts(heard:Heard[],file:(line:Line)=>string,first:Heard[]=[]){
  let end=0
  const found:string[]=[]
  for(const h of [...first,...heard]){
    if((h.line==='count'||h.line==='lift')&&end>h.wall+1e-6)found.push(h.line+' at '+h.wall.toFixed(2)+' s cuts a call that ends at '+end.toFixed(2)+' s')
    end=Math.max(h.wall,end)+seconds(file(h.line))
  }
  return found
}

test('the recordings are measured: the radio check lasts over 3 s and the count nearly 10 s',()=>{
  for(const file of Object.values(voices)){
    assert.ok(seconds(file('check'))>3&&seconds(file('check'))<6,file('check'))
    assert.ok(seconds(file('count'))>9.5&&seconds(file('count'))<10.5,file('count'))
  }
})

for(const [voice,file] of Object.entries(voices)){
  test('on Easy the crew lets Launch finish the radio check before the count, with '+voice,()=>{
    // Mission.start says the check before the test listens. It goes on the air at once.
    const m=Mission.start('ready','easy')
    assert.deepEqual(cuts(fly(m,m=>m.s.phase!=='ready'),file,[{line:'check',wall:0}]),[])
  })
  for(const auto of [false,true])test((auto?'on Auto play':'on Easy')+' "crew aboard" and the radio check are heard out before the count, with '+voice,()=>{
    const m=Mission.start('hatch','easy')
    m.setAutoPlay(auto)
    const heard=fly(m,m=>m.s.phase==='count')
    assert.deepEqual(heard.map(h=>h.line),['boarded','check','count'])
    assert.deepEqual(cuts(heard,file),[])
  })
}

// Liftoff clears the radio. The tape of the count must be over by then.
// The game voice's own count ends in 0.6 s of silence (ffmpeg silencedetect), so the tape decides.
for(const how of ['hurries','hurries twice','picks a speed'])test('the count is heard in real time when the player '+how,()=>{
  const m=Mission.start('count','easy')
  const heard=fly(m,m=>m.s.phase!=='count',m=>{
    if(how==='picks a speed')m.rate=10
    else if(!m.fast)m.hasten()
    if(how==='hurries twice'&&!m.rush)m.hasten()
  })
  assert.deepEqual(cuts(heard,voices.tapes,[{line:'count',wall:0}]),[])
})
