import {test} from 'node:test'
import assert from 'node:assert/strict'
import panel from '../models/lm-layout.json'
import {Mission} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {lmReadings} from '../src/world/lmCabin.ts'
import type {Phase} from '../src/flight/state.ts'

// Mission Report table 5-I, seconds after descent engine ignition at 102:33:05.
const alarms:[number,number][]=[[317,1202],[357,1202],[553,1201],[578,1202],[593,1202]]
const lowLevel=683 // 102:44:28, "red-line low-level sensor light"
function at(seconds:number,phase:Phase){
  const s=Mission.start('approach','easy').s
  s.time=GET.pdi+seconds;s.phase=phase
  return lmReadings(s)
}
test('Each program alarm shows its own code on the DSKY while PROG is lit',()=>{
  for(const [t,code] of alarms){
    const phase=t<507?'brake':'approach'
    const r=at(t+1,phase)
    assert(r.warning.has('PROG'),'PROG at '+t)
    // Aldrin keyed Verb 05 Noun 09 to read the code (Eyles, "Tales from the LM guidance computer").
    assert.deepEqual([r.verb,r.noun,r.alarmCode],[5,9,code],'display at '+t)
    const after=at(t+6,phase)
    assert.equal(after.alarmCode,0)
    assert.notEqual(after.verb,5)
  }
})
test('The DES QTY lamp lights at 102:44:28 and stays lit to touchdown',()=>{
  assert(!at(lowLevel-1,'final').warning.has('DES QTY'))
  for(const t of [lowLevel,lowLevel+30,750])assert(at(t,'final').warning.has('DES QTY'),'at '+t)
  assert(panel.alerts.some(([,,row])=>String(row).split('|').includes('DES QTY')),'lamp on the panel')
})
