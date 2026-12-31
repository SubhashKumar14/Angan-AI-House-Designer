import {checkSnapshot,price} from '../model.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {briefs,evaluate} from './evaluate.js'
import {rank} from '../ai.js'
import {validate,edit} from '../geometry.js'
import {estimate} from '../cost/index.js'

test('90 offline briefs across three outcomes and four bedroom counts',()=>{
  assert.equal(new Set(briefs.map(b=>b.id)).size,briefs.length)
  assert.equal(new Set(briefs.map(b=>b.prompt)).size,briefs.length)
  assert.equal(briefs.filter(b=>b.expected==='match').length,60)
  assert.equal(briefs.filter(b=>b.expected==='none').length,15)
  assert.equal(briefs.filter(b=>b.expected==='clarify').length,15)
  for(const {id,expected,prompt} of briefs){
    const {outcome,invalid,accepted,requirements:r}=evaluate(prompt)
    assert.equal(outcome,expected,id)
    assert.equal(invalid,0,id)
    for(const {project:p} of accepted){
      assert.ok(p.cost.total>0 && p.cost.total<=r.budget,id)
      assert.equal(p.floors[0].rooms.filter(a=>a.type==='bedroom').length,r.bhk,id)
      assert.equal(p.plot.facing,r.facing,id)
      assert.ok(p.plot.width<=r.width+.001 && p.plot.depth<=r.depth+.001,id)
    }
  }
})

test('paired briefs agree on dimensions, budget, property and bedroom count',()=>{
  for(let i=0;i<10;i+=2){
    const [a,b]=briefs.slice(i,i+2).map(x=>evaluate(x.prompt).requirements)
    for(const key of ['width','depth','budget','property','bhk']) assert.equal(a[key],b[key],key)
  }
  const r=evaluate(briefs[8].prompt).requirements
  assert.ok(Math.abs(r.width-12.192)<1e-9 && Math.abs(r.depth-18.288)<1e-9)
  assert.equal(r.budget,4000000)
})

test('estimate agrees with roof rectangle, budget equality and one rupee boundary',()=>{
  const {requirements:r,accepted}=evaluate(briefs[8].prompt)
  for(const {project:p} of accepted){
    const [[x,z],,[u,v]]=p.roof.polygon
    const total=Math.round((u-x)*(v-z)*20000)
    assert.equal(p.cost.total,total)
    assert.equal(rank({...r,budget:total},[p]).accepted.length,1)
    assert.equal(rank({...r,budget:total-1},[p],new Map([[p.id,1]])).accepted.length,0)
    const wall=p.floors[0].walls.find(w=>w.exterior)
    wall.outside='#aabbcc'
    const restored=JSON.parse(JSON.stringify(p))
    assert.deepEqual(validate(restored),[])
    assert.equal(estimate(restored,20000).total,total)
    assert.equal(restored.floors[0].walls.find(w=>w.id===wall.id).outside,'#aabbcc')
  }
})

test('corrupt geometry and rejected resize leave source intact',()=>{
  const p=evaluate(briefs[0].prompt).accepted[0].project
  const before=structuredClone(p)
  for(const mutate of [
    f=>f.rooms.splice(f.rooms.findIndex(r=>r.type==='bedroom'),1),
    f=>f.rooms[0].polygon.forEach(a=>a[0]-=100),
    f=>f.walls[0].thickness=-1,
    f=>f.openings[0].offset=200,
    f=>f.openings=f.openings.filter(o=>o.type!=='door')
  ]){
    const copy=structuredClone(p)
    mutate(copy.floors[0])
    assert.ok(validate(copy).length)
  }
  const result=edit(p,{id:p.floors[0].openings[0].id,width:100})
  assert.ok(result.errors.length)
  assert.deepEqual(result.project,before)
  assert.deepEqual(p,before)
})

test('v1 snapshot guard rejects unsupported versions, malformed fields and oversized collections',()=>{
  const original=evaluate(briefs[8].prompt).accepted[0].project
  checkSnapshot(original)
  for(const corrupt of [
    p=>p.schemaVersion=2,
    p=>p.cost.rate='20000',
    p=>p.plot.depth=0,
    p=>p.floors=[],
    p=>p.floors[0].rooms[0].polygon.push([0,0]),
    p=>p.floors[0].walls[0].outside='url(fake)',
    p=>p.floors[0].openings[0].offset=null,
    p=>p.floors[0].openings[0].type='unknown',
    p=>p.floors[0].furniture[0].width=-1,
    p=>p.floors[0].rooms[0].id='<invalid>',
    p=>p.upgrades=Array(101).fill({id:'sensor'})
  ]){
    const copy=structuredClone(original)
    corrupt(copy)
    assert.throws(()=>checkSnapshot(copy),/Invalid v1 snapshot/,String(corrupt))
  }
})

test('geometry rejects broken links and malformed coordinates after JSON transport',()=>{
  const original=evaluate(briefs[8].prompt).accepted[0].project
  for(const corrupt of [
    f=>f.rooms[0].polygon[1]=null,
    f=>f.rooms[0].polygon=[],
    f=>f.walls[0].b=f.walls[0].a,
    f=>f.walls[0].id=f.walls[1].id,
    f=>f.openings[0].wallId='missing',
    f=>f.openings[0].sill=100,
    f=>f.openings.push({...f.openings[0],id:'overlap'}),
    f=>f.furniture[0].x=-100
  ]){
    const p=structuredClone(original)
    corrupt(p.floors[0])
    assert.ok(validate(JSON.parse(JSON.stringify(p))).length,String(corrupt))
  }
})

test('reprice restored wall sides and upgrade deltas without trusting cached totals',()=>{
  const p=evaluate(briefs[8].prompt).accepted[0].project
  const floor=p.floors[0]
  const w=floor.walls.find(w=>w.exterior && floor.openings.some(o=>o.wallId===w.id))
  const gross=Math.hypot(w.a[0]-w.b[0],w.a[1]-w.b[1])*w.height
  const voids=floor.openings.filter(o=>o.wallId===w.id).reduce((s,o)=>s+o.width*o.height,0)
  Object.assign(w,{inside:'#ffeedd',outside:'#113355',outsideFinish:'bands'})
  p.upgrades=[{id:'switch',quantity:2,price:1500,includedPrice:500}]
  const rate=21345
  const expected=Math.round(p.cost.sqm*rate)+Math.round((gross-voids)*180)+2000
  price(p,rate)
  assert.equal(p.cost.total,expected)
  const restored=JSON.parse(JSON.stringify(p))
  restored.cost.total=1
  checkSnapshot(restored)
  assert.deepEqual(validate(restored),[])
  assert.deepEqual(restored.floors[0].walls.find(a=>a.id===w.id),w)
  assert.equal(price(restored,restored.cost.rate).cost.total,expected)
  assert.deepEqual(restored.cost,p.cost)
})
