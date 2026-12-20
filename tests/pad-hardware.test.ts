import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SightMesh} from './sight-line.ts'

const foot=.3048
// Apollo 11 press kit, Launch Complex 39, Mobile Launcher and Flame Trench.
test('crane hook centre travels 85 feet from the tower centre',()=>{
  const hook=SightMesh.read('crane').points.filter(p=>p.y< -2.5)
  assert(hook.length>0)
  const x=hook.map(p=>p.x)
  assert(Math.abs((Math.min(...x)+Math.max(...x))/2+85*foot)<.005)
})
test('the deflector rises about 42 feet from the floor of the trench',()=>{
  const wedge=SightMesh.read('pad').points.filter(p=>Math.abs(p.z)<8.8&&Math.abs(p.x)<12.01&&p.y< -8)
  const y=wedge.map(p=>p.y)
  assert(y.length>0)
  assert(Math.abs(Math.max(...y)-Math.min(...y)-42*foot)<.02)
})
