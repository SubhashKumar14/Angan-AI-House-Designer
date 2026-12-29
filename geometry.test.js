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

test('expanded catalogue has 24 distinct zoning patterns across four bedroom counts',()=>{
  const patterns=new Set()
  for(const bhk of [1,2,3,4]){
    const plans=generate({width:14,depth:24,bhk,baths:bhk,attached:bhk},{expanded:true})
    assert.equal(plans.length,6)
    for(const p of plans){
      const f=p.floors[0]
      assert.deepEqual(validate(structuredClone(p)),[])
      // Ignore dimensions: compare which rooms share walls and which have entries.
      patterns.add(JSON.stringify([f.relationships.filter(edge=>edge.length===1),
        f.walls.filter(w=>!w.exterior).map(w=>[...w.rooms].sort().join('/')).sort()]))
    }
  }
  assert.equal(patterns.size,24)
})
test('snapshot validation checks envelope, topology, openings, finishes and site features',()=>{
  const p=generate(sample,{expanded:true}).at(-1)
  assert.equal(p.roof.type,'gable')
  for(const mutate of [
    a=>a.roof.polygon.forEach(pt=>pt[0]+=1),
    a=>a.floors[0].relationships.pop(),
    a=>a.floors[0].openings[0].type='unknown',
    a=>a.floors[0].walls[0].insideFinish='unknown',
    a=>a.assets[0].x=-1,
    a=>a.features.bhk=99,
    a=>a.floors.push({}),
    a=>a.floors[0].rooms.find(b=>b.privateTo).privateTo='hall'
  ]){
    const copy=structuredClone(p)
    mutate(copy)
    assert.ok(validate(copy).length)
  }
})

test('door and furniture edits preserve both sides of a doorway and leave the source intact',()=>{
  const [p]=generate(sample)
  const before=structuredClone(p)
  const f=p.floors[0], door=f.openings.find(o=>o.wallId==='wall-living-0')
  const [x]=f.rooms.find(r=>r.id==='living').polygon[0]
  for(const change of [{id:door.id,offset:.7},{id:'sofa',x:x+door.offset}]){
    const result=edit(p,change)
    assert.equal(result.project,p)
    assert.deepEqual(result.errors,['sofa obstructs doorway '+door.id])
  }
  assert.deepEqual(p,before)
  const imported=structuredClone(p)
  imported.floors[0].furniture.find(v=>v.id==='sofa').x=x+door.offset
  assert.ok(validate(imported).some(e=>e.includes('obstructs doorway')))
  assert.deepEqual(edit(p,{id:door.id,offset:2.5}).errors,[])
})
test('open kitchens and narrow suites retain clear approaches across all gallery and longitudinal designs',()=>{
  for(const bhk of [1,2,3,4]){
    const plans=generate({...sample,width:14,depth:24,bhk,attached:bhk,baths:bhk},{expanded:true})
    assert.equal(plans.length,6)
    for(const p of plans){
      assert.ok(p.floors[0].furniture.length>0)
      assert.deepEqual(validate(p),[])
    }
  }
})
