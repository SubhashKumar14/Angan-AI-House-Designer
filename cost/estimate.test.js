import test from 'node:test'
import assert from 'node:assert/strict'
import {estimate,advise} from './index.js'

function home(){
  return {requirements:{property:'house',budget:11000,parking:true},floors:[{
    rooms:[{id:'r',type:'hall',polygon:[[0,0],[5,0],[5,2],[0,2]]}],
    walls:[{id:'a',a:[0,0],b:[5,0],height:3,exterior:true}],
    openings:[{type:'door',wallId:'a',width:1,height:2}]}]}
}

test('Net face pricing and contingency-adjusted removal',()=>{
  const p=home()
  const a=estimate(p,1000,{contingencyPct:10})
  assert.equal(a.remaining,0)
  assert.equal(a.quantities.paintableArea,26)
  p.floors[0].walls[0].insideFinish='bands'
  const b=estimate(p,1000,{contingencyPct:10})
  assert.equal(b.finish,13*180)
  assert.equal(b.savings[0].amount,b.total-a.total)
})

test('Optional incremental upgrade, missing quotes and rejected duplicate',()=>{
  const p=home()
  assert.ok(advise(p).some(a=>a.id==='ev'))
  p.upgrades=[{id:'tiles',price:350,includedPrice:300,quantity:10,optional:true},{id:'ev'}]
  const c=estimate(p,1000,{lowRate:900,highRate:1200})
  assert.deepEqual([c.low,c.total,c.high],[9500,10500,12500])
  assert.deepEqual(c.unpriced,['ev'])
  assert.equal(c.savings[0].amount,500)
  p.upgrades.push({id:'ev',price:1})
  assert.throws(()=>estimate(p,1000),/duplicate/)
})

test('Reject invalid prices, ranges and detached openings',()=>{
  const p=home()
  for(const rate of [0,-1,NaN,Infinity,'1000']) assert.throws(()=>estimate(p,rate))
  assert.throws(()=>estimate(p,1,{lowRate:2}))
  p.floors[0].openings[0].wallId='missing'
  assert.throws(()=>estimate(p,1),/matching wall/)
})
