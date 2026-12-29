import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parse,rank} from './ai.js'
import {generate,validate} from './geometry.js'
import {price,area} from './model.js'

test('sample survives serialisation, price changes and rejection',()=>{
  const {requirements:r}=parse('40x60 east facing modern 3BHK house, 40 lakh, two attached bathrooms, open kitchen, garden, parking, pooja room')
  const projects=generate(r).map(p=>price(p,22000))
  assert.equal(rank(r,projects).accepted.length,3)
  for(const p of projects){
    assert.ok(Math.abs(p.cost.sqm-area(p.roof.polygon))<.001)
    const old=p.cost.total
    p.floors[0].walls[0].insideFinish='bands'
    assert.ok(price(p,22000).cost.total>old)
    assert.deepEqual(validate(JSON.parse(JSON.stringify(p))),[])
  }
  assert.equal(rank({...r,budget:10000},projects).accepted.length,0)
})

import {checkSnapshot} from './model.js'
test('restore accepts v1 geometry and rejects malformed imports before display',()=>{
  const p=price(generate(parse('40x60 ft 3BHK house 40 lakh parking garden').requirements)[0],22000)
  checkSnapshot(JSON.parse(JSON.stringify(p)))
  for(const change of [x=>x.schemaVersion=2,x=>x.assets[0].width='3',x=>x.cost.rate=-1,
    x=>x.floors[0].walls[0].inside='red',x=>x.floors[0].openings[0].offset=null]){
    const x=structuredClone(p)
    change(x)
    assert.throws(()=>checkSnapshot(x))
  }
})

test('v1 price adapter reapplies persisted finish quotes after restoration',()=>{
  const p=generate(parse('40x60 ft 3BHK house 40 lakh').requirements)[0]
  p.floors[0].walls[0].insideFinish='brick'
  p.metadata.pricing={brickRate:350,contingencyPct:5}
  const restored=JSON.parse(JSON.stringify(p))
  const c=price(restored,22000).cost
  assert.deepEqual(c.unpriced,[])
  assert.equal(c.finish,Math.round(c.quantities.brick*350))
  assert.equal(c.total,Math.round((c.base+c.finish)*1.05))
})
