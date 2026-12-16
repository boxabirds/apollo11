import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reactants,load,loadPower,tickPower} from '../src/flight/power.ts'
import {GET} from '../src/flight/transfer.ts'

function close(a:number,b:number,tolerance=1e-7){
  assert(Math.abs(a-b)<=tolerance,a+' differs from '+b)
}
test('bus delivers the requested load up to its maximum power point',()=>{
  for(const watts of [0,50,700,2100,2400,2500,2700]){
    const {volts,current}=load(watts,30,.09)
    close(volts,30-.09*current)
    close(volts*current,Math.min(2500,watts))
    assert(volts>=15)
  }
  assert.deepEqual(load(150,0,.03),{volts:0,current:0})
})
test('the first empty tank limits electrical and chemical output inside a coast',()=>{
  for(const cause of ['oxygen','hydrogen'] as const){
    const tiny=reactants(),full=reactants(),initial=reactants()
    tickPower(full,0,5)
    tiny[cause]=initial[cause]-full[cause]
    tickPower(tiny,0,120)
    close(tiny[cause],0)
    close(tiny.water,full.water)
    close(tiny.energy,full.energy)
    close(tiny.waste,full.waste)
    close(tiny.main,0)
    close(tiny.amps,0)
    close(tiny.overload,115)
    const before=structuredClone(tiny)
    tickPower(tiny,120,240)
    close(tiny.energy,before.energy)
    close(tiny.water,before.water)
    close(tiny.waste,before.waste)
  }
  const disconnected=reactants()
  disconnected.stacks.fill(false)
  const oxygen=disconnected.oxygen
  tickPower(disconnected,0,10)
  close(oxygen-disconnected.oxygen,10*.000054)
  close(disconnected.overload,10)
})
test('loads, undervoltage duration and taper discharge converge at mission-time boundaries',()=>{
  const single=reactants(),many=reactants()
  let now=0
  for(const end of [GET.undock,GET.pdi,GET.pdi+26,GET.touchdown,GET.liftoff,GET.discard,GET.sm,GET.splash,GET.splash+2000,GET.splash+3000]){
    tickPower(single,now,end)
    for(let t=now;t<end;t+=17.19)tickPower(many,t,Math.min(end,t+17.19))
    for(const key of ['main','amps','entry','descent','ascent','batteryBus','batteryAmps','overload','hydrogen','oxygen','water','waste','energy'] as const)
      close(many[key],single[key],1e-6)
    now=end
    if(end===GET.pdi)close(single.batteryAmps,81,.02)
    if(end===GET.liftoff)close(1600-single.descent,1055,.1)
    if(end===GET.discard)close(592-single.ascent,336,.1)
    if(end===GET.sm){
      close(single.energy,393,1)
      close(single.main,single.batteryBus)
      close(single.entry,103)
    }
    if(end===GET.splash)assert(single.entry>58&&single.overload===0)
  }
  assert(single.entry===0&&single.main===0&&single.overload>500)
})
test('cabin lights affect both active buses on hold and recovery runs on entry batteries',()=>{
  const w=reactants()
  tickPower(w,0,GET.pdi)
  const before=structuredClone(w)
  w.cabinLight=false
  loadPower(w,GET.pdi)
  close(before.main*before.amps-w.main*w.amps,54)
  close(before.batteryBus*before.batteryAmps-w.batteryBus*w.batteryAmps,54)
  close(before.descent,w.descent)
  close(before.water,w.water)
  tickPower(w,GET.pdi,GET.splash)
  w.afloat=true
  const energy=w.energy
  tickPower(w,GET.splash,GET.splash+16)
  const low=w.amps
  w.pumps=13
  tickPower(w,GET.splash+16,GET.splash+32)
  assert(w.amps>low)
  close(w.energy,energy)
})

