import assert from 'node:assert/strict'
import test from 'node:test'
import { generateEndless } from '../src/endless.js'
import { inspectEndless, solveEndless } from '../src/endless-layout.js'
import { findRoute } from '../src/level.js'

test('endless rooms are reproducible when replayed and vary across both layers and seeds', () => {
  const room = generateEndless(0x217ac3, 1)
  assert.deepEqual(generateEndless(0x217ac3, 1), room)
  assert.notDeepEqual(generateEndless(0x217ac3, 2).nodes, room.nodes)
  assert.notDeepEqual(generateEndless(0x574bdf, 1).nodes, room.nodes)
})

test('generated rooms stay solvable, geometrically clear, and require each join or gravity change', () => {
  for (const seed of [0, 12345, 0xfedafdb0]) {
    for (const stage of [1,2,3,4,9,13,24,50,10_001]) {
      const room = generateEndless(seed, stage)
      const label = `seed ${seed} floor ${stage}`
      assert.equal(inspectEndless(room),null,label)
      assert.equal(solveEndless(room),room.seams.length+(room.hinges?.length??0),label)
      assert.equal(findRoute(room,'start','exit'),null,label)
      assert.ok(room.seams.length >= 2,label)
      if ([3,9,24].includes(stage)) assert.equal(room.hinges.length,2,label)
    }
  }
})

test('distant layers generate their own layouts and late layouts introduce more crossings', () => {
  const early = generateEndless(12345, 1)
  const late = generateEndless(12345, 100)
  const distant = generateEndless(12345, 0x100000064)
  assert.ok(late.seams.length > early.seams.length)
  assert.notDeepEqual(distant.nodes,late.nodes)
})
