import '../tests/jointTrace.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {labelOf} from '../tests/jointTrace.ts'
const m=Mission.start('eva','easy');m.setAutoPlay(true)
let last='',wall=0
while(m.s.phase==='eva'&&wall<9000){m.advance(1/60,neutral());wall+=1/60;const k=labelOf(m.s)+' r'+(m.speedFactor>1.01?'fast':'1');if(k!==last){last=k;console.log(wall.toFixed(1),m.s.age.toFixed(1),k)}}
console.log('end',wall.toFixed(0),m.s.age.toFixed(0))
