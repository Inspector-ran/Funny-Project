import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { makeCamera } from '../src/camera.js'
import { advanceDistance, screenScore } from '../src/motion.js'

test('a short key hold moves part of an edge, release freezes that point, and reverse retraces it', () => {
  const length = 4.0
  const parked = advanceDistance(0,length,1,0.10)
  assert.ok(parked > 0 && parked < 0.1)
  assert.equal(advanceDistance(parked,length,0,20),parked)
  assert.ok(advanceDistance(parked,length,-1,0.05) < parked)
  assert.equal(advanceDistance(parked,length,-1,0.10),0)
  assert.equal(advanceDistance(parked,length,1,20),1)
})

test('screen directions distinguish reversal and ignore depth-only changes', () => {
  const rig = makeCamera(false)
  rig.setLevel({yaw:0,pitch:0,focus:[0,0,0],span:6})
  rig.resize(800,640)
  const from = new Vector3(0,0,0), east = new Vector3(5,0,0), rear = new Vector3(0,0,-2)
  assert.equal(screenScore(from,east,rig.camera,800,640,[1,0]),1)
  assert.equal(screenScore(from,east,rig.camera,800,640,[-1,0]),-1)
  assert.equal(screenScore(from,rear,rig.camera,800,640,[1,0]),0)
})
