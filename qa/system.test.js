import test from 'node:test'
import assert from 'node:assert/strict'
import {briefs,evaluate} from './evaluate.js'
import {rank} from '../ai.js'
import {validate,edit} from '../geometry.js'
import {estimate} from '../cost/index.js'

test('60 offline briefs across three outcomes and four bedroom counts',()=>{
  assert.equal(new Set(briefs.map(b=>b.id)).size,60)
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
