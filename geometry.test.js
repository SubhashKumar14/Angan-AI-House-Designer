import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,validate,edit} from './geometry.js'

const sample={width:12.192,depth:18.288,bhk:3,baths:2,attached:2,pooja:true,
  garden:true,parking:true,elderly:true,kitchen:'open',facing:'east'}
test('40×60 ft: three distinct living locations and independent suite access',()=>{
  const plans=generate(sample)
  assert.equal(plans.length,3)
  assert.equal(new Set(plans.map(p=>JSON.stringify(p.floors[0].rooms.find(r=>r.type==='living').polygon))).size,3)
  for(const p of plans){
    const f=p.floors[0]
    assert.deepEqual(validate(JSON.parse(JSON.stringify(p))),[])
    for(const room of f.rooms.filter(r=>r.privateTo))
      assert.ok(f.relationships.some(edge=>edge.includes(room.id)&&edge.includes(room.privateTo)))
    assert.equal(f.rooms.filter(r=>r.type==='bedroom').length,3)
    assert.equal(f.rooms.filter(r=>r.type==='pooja').length,1)
    assert.equal(p.assets.length,2)
  }
})
test('1–4 BHK single-level variants preserve wall identifiers after resize',()=>{
  for(const bhk of [1,2,3,4])for(const property of ['house','villa','apartment']){
    const r={bhk,property,width:14,depth:24,baths:bhk,attached:bhk}
    const a=generate(r),b=generate({...r,houseWidth:9.8})
    assert.equal(a.length,3)
    const ids=p=>p.floors[0].walls.map(w=>w.id)
    assert.deepEqual(a.map(ids),b.map(ids))
  }
})
test('reject unsupported sites, conflicting suites and impossible edits',()=>{
  for(const change of [{width:5},{depth:6},{attached:3},{floors:2},{balcony:true},{houseWidth:30}])
    assert.deepEqual(generate({...sample,...change}),[])
  const [p]=generate(sample),f=p.floors[0]
  assert.equal(edit(p,{id:f.furniture[0].id,x:-1}).project,p)
  assert.equal(edit(p,{id:f.openings[0].id,offset:0}).project,p)
  assert.notEqual(edit(p,{id:f.openings[0].id,offset:f.openings[0].offset+.01}).project,p)
})
test('detect overlap, wall duplication, invalid references, blocked circulation',()=>{
  for(const mutate of [
    f=>{f.rooms[1].polygon=f.rooms[0].polygon},
    f=>f.walls.push(f.walls[0]),
    f=>f.openings.push({...f.openings[0],id:'extra'}),
    f=>{f.openings[0].wallId='none'},
    f=>{f.openings=f.openings.filter(o=>o.type!=='door')}
  ]){
    const [p]=generate(sample)
    mutate(p.floors[0])
    assert.ok(validate(p).length)
  }
})
