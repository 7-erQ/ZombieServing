import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { escortCamera } from '../src/camera.js'
import { RADIUS, REACH } from '../src/game.js'

test('both actors stay on their side of the cut and merge continuously in every direction', () => {
  const truck = { x:0, z:-42 }
  for (const aspect of [390/844,1,16/9,844/390]) {
    const view = new PerspectiveCamera(25,aspect,0.5,120)
    const { frame,line,second } = escortCamera(view)
    for (let i=0; i<16; i++) {
      const angle = i*Math.PI/8
      let lastHero, lastTruck
      for (let step=-REACH*4; step<=REACH*4; step++) {
        const r = REACH-Math.abs(step)/4
        const hero = { x:r*Math.cos(angle), z:truck.z+r*Math.sin(angle) }
        frame(hero,truck)
        if (r<=RADIUS) assert.equal(line.w,0)
        if (r===REACH) assert.equal(line.w,1)
        const person = new Vector3(hero.x,0.9,hero.z).project(view)
        const vehicle = new Vector3(truck.x,1.4,truck.z).project(line.w ? second : view)
        const side = p => p.x*line.x+p.y*line.y+2*line.z
        if (line.w) assert.ok(side(person)>0 && side(vehicle)<0)
        for (const p of [person,vehicle]) assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<0.85)
        if (lastHero) {
          assert.ok(lastHero.distanceTo(person)<0.05)
          assert.ok(lastTruck.distanceTo(vehicle)<0.05)
        }
        lastHero = person
        lastTruck = vehicle
      }
    }
  }
})
