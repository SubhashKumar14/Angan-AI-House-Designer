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
  assert.deepEqual(c.savings,[])
  p.upgrades[1].price=0
  assert.equal(estimate(p,1000).savings[0].amount,500)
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

test('Face-specific quotes deduct openings, preserve zero and suppress incomplete savings',()=>{
  const p=home(),wall=p.floors[0].walls[0]
  wall.insideFinish='brick'
  wall.outsideFinish='timber'
  const c=estimate(p,1000,{brickRate:50})
  assert.deepEqual(c.unpriced,['timber finish'])
  assert.deepEqual(c.savings,[])
  assert.equal(c.finish,650)
  const complete=estimate(p,1000,{brickRate:50,timberRate:0})
  assert.equal(complete.finishes[1].amount,0)
  assert.deepEqual(complete.unpriced,[])
  assert.equal(complete.savings[0].amount,650)
  wall.outsideFinish='stone'
  const mixed=estimate(p,1000,{brickRate:50,stoneRate:100,contingencyPct:10})
  assert.equal(mixed.total,13145)
  assert.throws(()=>estimate(p,1000,{stoneRate:-1}))
})

test('Reprice a shifted kitchen partition using saved net quotes on both adjacent rooms',async()=>{
  const {generate,movePartition}=await import('../geometry.js')
  const {price}=await import('../model.js')
  const p=generate({width:12.192,depth:18.288,bhk:3,baths:2,attached:2,pooja:true,
    garden:true,parking:true,elderly:true,kitchen:'open',facing:'east'})[0]
  const walls=p.floors[0].walls
  walls.find(w=>w.id==='wall-kitchen-1').outsideFinish='stone'
  walls.find(w=>w.id==='wall-hall-pooja-1').insideFinish='timber'
  p.metadata.pricing={stoneRate:1200,timberRate:400,contingencyPct:10}
  const before=price(p,22000).cost
  const {project,errors}=movePartition(p,'wall-kitchen-pooja-2',.1)
  assert.deepEqual(errors,[])
  const after=price(JSON.parse(JSON.stringify(project)),before.rate).cost
  // The kitchen gains 0.30 m² and pooja loses 0.30 m². Window and door sizes stay fixed.
  assert.ok(Math.abs(after.quantities.stone-(2.796*3-1.6*1.25))<1e-8)
  assert.ok(Math.abs(after.quantities.timber-(1.596*3-.94*2.2))<1e-8)
  assert.equal(after.base,before.base)
  assert.equal(after.finish-before.finish,240)
  assert.equal(after.total-before.total,264)
  assert.deepEqual(after.unpriced,[])
})

test('Furniture is opt-in, grouped by type and charged once including scenario contingency',()=>{
  const p=home()
  p.floors[0].furniture=['bed','bed','sofa','counter'].map((type,id)=>({type,id}))
  const baseline=estimate(p,1000)
  assert.equal(baseline.furniture,0)
  assert.deepEqual(baseline.furnitureItems,[])
  assert.deepEqual(baseline.unpriced,[])
  const furnitureRates={bed:500,sofa:0}
  const partial=estimate(p,1000,{furnitureRates})
  assert.deepEqual(partial.furnitureItems,[
    {type:'bed',quantity:2,rate:500,amount:1000},
    {type:'sofa',quantity:1,rate:0,amount:0},
    {type:'counter',quantity:1,rate:null,amount:null}
  ])
  assert.deepEqual(partial.unpriced,['counter furniture'])
  furnitureRates.counter=200
  const opts={furnitureRates,lowRate:900,highRate:1100,contingencyPct:10}
  const full=estimate(p,1000,opts)
  assert.equal(full.furniture,1200)
  assert.deepEqual([full.low,full.total,full.high],[11220,12320,13420])
  assert.deepEqual(full.unpriced,[])
  p.floors[0].furniture[0].x=2
  assert.equal(estimate(p,1000,opts).total,full.total)
  p.floors[0].furniture.pop()
  delete furnitureRates.counter
  assert.deepEqual(estimate(p,1000,opts).unpriced,[])
  furnitureRates.bed=-1
  assert.throws(()=>estimate(p,1000,opts),/bed unit price/)
})

test('below-base substitutions are rejected before rupee rounding',()=>{
  const p=home()
  p.upgrades=[{id:'switch',price:10,includedPrice:10.25}]
  assert.throws(()=>estimate(p,1000),/revised base/)
})

test('Gable premium uses sloped faces only, with explicit incomplete and included modes',()=>{
  const p=home()
  p.roof={type:'gable',rise:3,polygon:[[0,0],[8,0],[8,10],[0,10]]}
  p.floors[0].rooms[0].polygon=p.roof.polygon
  const quote=roofRate=>estimate(p,1000,{roofRate,lowRate:900,highRate:1100,contingencyPct:10})
  assert.deepEqual(quote().unpriced,[])
  assert.deepEqual(quote(null).unpriced,['Gable finish'])
  assert.equal(quote(0).roofUpgrade,0)
  assert.throws(()=>quote(-1))
  const c=quote(50)
  assert.equal(c.quantities.roofFootprint,80)
  assert.equal(c.quantities.roofArea,100)
  assert.equal(c.roofUpgrade,5000)
  assert.deepEqual([c.low,c.total,c.high],[84700,93500,102300])
  assert.equal(c.remaining,11000-93500)
  assert.equal(c.savings[0].amount,5500)
  p.roof.type='flat'
  assert.equal(quote(50).total,88000)
  assert.deepEqual(quote(null).unpriced,[])
})

test('recommendations use design counts without inventing device prices',()=>{
  const p=home()
  p.requirements.ventilation=true
  p.floors[0].rooms.push({type:'bathroom'},{type:'kitchen'})
  p.floors[0].openings.push({type:'window'})
  const ideas=advise(p)
  assert.match(ideas.find(i=>i.id==='leak').reason,/2 wet/)
  assert.match(ideas.find(i=>i.id==='shade').reason,/1 window/)
  assert.ok(ideas.every(i=>i.price===null))
})
