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
