import {test} from 'node:test'
import assert from 'node:assert/strict'
import {wantsOffline} from '../src/offline.ts'

test('the game is saved for offline play only when the player asks for it, or already has a saved copy',()=>{
  assert.equal(wantsOffline(null,false),false)
  assert.equal(wantsOffline(null,true),true)
  assert.equal(wantsOffline('true',false),true)
  assert.equal(wantsOffline('false',true),false)
})
