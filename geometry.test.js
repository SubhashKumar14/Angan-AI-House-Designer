import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,validate,edit,movePartition,addFurniture,removeFurniture,rotateFurniture} from './geometry.js'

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

test('partition moves preserve topology, materials, wall selection and the fixed footprint',()=>{
  for(const p of generate(sample,{expanded:true})){
    const f=p.floors[0]
    for(const w of f.walls)w.insideFinish='timber'
    const original=structuredClone(p)
    const moved=f.walls.filter(w=>!w.exterior).map(w=>movePartition(p,w.id,.05)).filter(r=>!r.errors.length)
    assert.ok(moved.length>0,p.name)
    for(const {project:q} of moved){
      const next=q.floors[0]
      assert.deepEqual(validate(JSON.parse(JSON.stringify(q))),[])
      assert.deepEqual(next.relationships,f.relationships)
      assert.deepEqual(next.walls.map(w=>w.id),f.walls.map(w=>w.id))
      assert.ok(next.walls.every(w=>w.insideFinish==='timber'))
      assert.deepEqual(next.furniture,f.furniture)
      assert.deepEqual(q.roof,p.roof)
      assert.notDeepEqual(next.rooms,f.rooms)
      assert.deepEqual(next.openings.map(o=>o.wallId),f.openings.map(o=>o.wallId))
    }
    assert.deepEqual(p,original)
  }
})
test('unsuitable shifts leave the input unchanged',()=>{
  const p=generate(sample)[0], original=structuredClone(p)
  const walls=p.floors[0].walls
  const id=walls.find(w=>!w.exterior).id
  for(const [key,dx] of [[id,0],[id,NaN],[id,100],[id,-100],['missing',.1],[walls.find(w=>w.exterior).id,.1]]){
    const result=movePartition(p,key,dx)
    assert.ok(result.errors.length)
    assert.equal(result.project,p)
  }
  assert.deepEqual(p,original)
})

test('fixed area, resized quoted face and price survive partition movement',async()=>{
  const {estimate}=await import('./cost/index.js')
  const p=generate(sample)[0]
  p.floors[0].walls.find(w=>w.id==='wall-living-1').insideFinish='brick'
  const result=movePartition(p,'wall-living-bed2-2',.05)
  assert.deepEqual(result.errors,[])
  const quote=x=>estimate(x,22000,{brickRate:1000})
  const old=quote(p), revised=quote(result.project)
  assert.equal(old.base,revised.base)
  assert.equal(revised.total-old.total,150)
})

test('add and remove each primitive without moving existing furniture',()=>{
  const [p]=generate(sample), original=structuredClone(p)
  for(const type of ['bed','sofa','counter']){
    const {project,errors}=addFurniture(p,'living',type)
    assert.deepEqual(errors,[])
    const items=project.floors[0].furniture, added=items.at(-1)
    assert.equal(added.type,type)
    assert.deepEqual(items.slice(0,-1),original.floors[0].furniture)
    assert.deepEqual(validate(JSON.parse(JSON.stringify(project))),[])
    assert.deepEqual(removeFurniture(project,added.id),{project:p,errors:[]})
    assert.deepEqual(p,original)
  }
})

test('repeat placements avoid openings and furniture, then fail atomically',()=>{
  let [p]=generate(sample)
  for(let i=0;i<20;i++){
    const result=addFurniture(p,'living','sofa')
    if(result.errors.length){
      assert.ok(i>0)
      assert.equal(result.project,p)
      assert.match(result.errors[0],/clear spot/)
      return
    }
    p=result.project
    assert.deepEqual(validate(p),[])
  }
  assert.fail('Expected to run out of clear floor space')
})

test('unknown items, rooms and invalid types are rejected without changing the project',()=>{
  const [p]=generate(sample)
  for(const result of [removeFurniture(p,'missing'),addFurniture(p,'none','bed'),
    addFurniture(p,'living','constructor'),addFurniture(p,'living','lamp')]){
    assert.equal(result.project,p)
    assert.ok(result.errors.length)
  }
})

test('rotation relocates a wall-side sofa only as far as needed and reverses in place',()=>{
  const [p]=generate(sample), before=structuredClone(p)
  const sofa=q=>q.floors[0].furniture.find(i=>i.id==='sofa')
  const result=rotateFurniture(p,'sofa')
  assert.deepEqual(result.errors,[])
  const item=sofa(result.project)
  assert.equal(item.turns,1)
  assert.equal(item.width,sofa(p).depth)
  assert.equal(item.depth,sofa(p).width)
  assert.equal(item.z,sofa(p).z)
  assert.ok(Math.abs(item.x-sofa(p).x-.39)<1e-6)
  const back=rotateFurniture(result.project,'sofa',-1)
  assert.deepEqual(back.errors,[])
  assert.deepEqual(sofa(back.project),{...sofa(p),x:item.x,turns:0})
  assert.equal(sofa(rotateFurniture(p,'sofa',-1).project).turns,3)
  assert.deepEqual(p,before)
})

test('reject invalid turns, unknown furniture and rotations without space',()=>{
  const [p]=generate(sample)
  for(const turns of [-1,4,1.5,null,'1']){
    const bad=structuredClone(p)
    bad.floors[0].furniture[0].turns=turns
    assert.ok(validate(bad).length)
  }
  for(const result of [rotateFurniture(p,'unknown'),rotateFurniture(p,'sofa',2)]){
    assert.equal(result.project,p)
    assert.ok(result.errors.length)
  }
  const floor=p.floors[0]
  const [[left,top],,[right,bottom]]=floor.rooms.find(r=>r.id==='living').polygon
  floor.furniture=floor.furniture.filter(i=>i.id!=='sofa')
  floor.furniture.push({type:'sofa',id:'long',x:(left+right)/2,z:(top+bottom)/2,width:4,depth:.6,height:.8})
  assert.deepEqual(validate(p),[])
  assert.equal(rotateFurniture(p,'long').project,p)
})

test('single entrance keeps the sample pedestrian path off parking and garden',()=>{
  const plans=generate(sample,{expanded:true})
  assert.equal(plans.length,6)
  for(const p of plans){
    const f=p.floors[0]
    const entries=f.openings.filter(o=>o.type==='door'&&f.walls.some(w=>w.id===o.wallId&&w.exterior))
    assert.equal(entries.length,1)
    const [entry]=entries, wall=f.walls.find(w=>w.id===entry.wallId)
    const centre=wall.a[0]+entry.offset
    for(const a of p.assets)
      assert.ok(Math.abs(centre-a.x)+1e-8>=(entry.width+a.width)/2+.28,p.name)
  }
})
test('unknown kitchen and unsupported apartment features fail validation',()=>{
  assert.deepEqual(generate({...sample,kitchen:'unknown'}),[])
  const [p]=generate(sample)
  p.requirements.property=p.features.property='apartment'
  assert.ok(validate(p).length)
})
test('narrow gallery approaches avoid both parking and garden edges',()=>{
  for(const [width,depth] of [[9.144,13.716],[12.192,18.288]])
    for(const bhk of [1,2,3,4]){
      const plans=generate({...sample,width,depth,bhk,pooja:false,attached:1},{expanded:true})
      for(const p of plans){
        const f=p.floors[0]
        for(const o of f.openings.filter(o=>o.type==='door')){
          const w=f.walls.find(w=>w.id===o.wallId)
          if(w.exterior)for(const a of p.assets)
            assert.ok(Math.abs(w.a[0]+o.offset-a.x)+1e-7>=(o.width+a.width)/2+.28)
        }
      }
    }
})

test('catalogue retains 20+ distinct functional patterns for each 1–4 BHK on a 40 × 60 ft plot',()=>{
  for(const bhk of [1,2,3,4]){
    const r={bhk,width:12.192,depth:18.288}
    const pool=generate(r,{catalogue:true})
    assert.ok(pool.length>=20&&pool.length<=30)
    assert.equal(new Set(pool.map(p=>p.id)).size,pool.length)
    const patterns=pool.map(p=>{
      assert.deepEqual(validate(p),[])
      const f=p.floors[0]
      const role=id=>f.rooms.find(room=>room.id===id).type
      const edges=f.walls.filter(w=>!w.exterior).map(w=>w.rooms.map(role).sort().join('-')).sort()
      const frontage=f.rooms.filter(r=>r.polygon[0][1]===p.roof.polygon[0][1]).map(r=>r.type).sort()
      const doors=f.relationships.map(pair=>pair.map(role).sort().join('-')).sort()
      return JSON.stringify([edges,frontage,p.metadata.entry,doors])
    })
    assert.equal(new Set(patterns).size,pool.length)
  }
})

test('utility room is opt-in, mandatory when requested and compatible with v1 saves',()=>{
  const plans=generate({...sample,utility:true},{catalogue:true})
  assert.ok(plans.length>0)
  for(const p of plans){
    const f=p.floors[0]
    assert.equal(f.rooms.filter(r=>r.type==='utility').length,1)
    assert.ok(f.relationships.some(pair=>pair.includes('utility')))
    assert.equal(p.features.utility,true)
    assert.deepEqual(validate(p),[])
  }
  const [legacy]=generate(sample)
  delete legacy.features.utility
  assert.deepEqual(validate(legacy),[])
  legacy.requirements.utility=true
  assert.ok(validate(legacy).length)
  for(const change of [{balcony:true},{floors:2},{width:4},{depth:3}])
    assert.deepEqual(generate({...sample,...change},{catalogue:true}),[])
})

test('sample catalogue admits a 40 cm walkthrough body from the front door to all rooms',async()=>{
  const {sections,blocked}=await import('./view.js')
  const pool=generate(sample,{catalogue:true})
  assert.ok(pool.length>=20)
  for(const p of pool){
    const f=p.floors[0]
    const pieces=f.walls.flatMap(w=>sections(w,f.openings))
    const entry=pieces.find(s=>s.opening?.type==='door'&&s.z===p.roof.polygon[0][1])
    const solids=pieces.filter(s=>s.low<1.85&&s.opening?.type!=='door')
    for(const item of f.furniture)solids.push({x:item.x,z:item.z,w:item.width,d:item.depth,angle:0})
    const [[l,t],,[r,b]]=p.roof.polygon
    const reached=new Set(), seen=new Set(), queue=[[0,0]]
    for(let i=0;i<queue.length;i++){
      const [dx,dz]=queue[i], key=dx+','+dz
      if(seen.has(key))continue
      seen.add(key)
      const x=entry.x+dx*.2,z=entry.z+dz*.2
      if(x<l||x>r||z<t||z>b||blocked(solids,x,z))continue
      for(const room of f.rooms){
        const [[a,c],,[d,e]]=room.polygon
        if(x>a+.3&&x<d-.3&&z>c+.3&&z<e-.3)reached.add(room.id)
      }
      if(reached.size===f.rooms.length)break
      queue.push([dx-1,dz],[dx+1,dz],[dx,dz-1],[dx,dz+1])
    }
    assert.deepEqual(reached,new Set(f.rooms.map(r=>r.id)),p.name)
  }
})

test('split passage and kitchen service routes alter actual door connectivity',()=>{
  const plans=generate({...sample,utility:true},{catalogue:true})
  const linked=(p,a,b)=>p.floors[0].relationships.some(ids=>ids.includes(a)&&ids.includes(b))
  assert.ok(plans.some(p=>linked(p,'hall','hall2')))
  assert.ok(plans.some(p=>!linked(p,'hall','hall2')))
  assert.ok(plans.some(p=>linked(p,'utility','kitchen')))
  assert.ok(plans.some(p=>linked(p,'living','kitchen')))
})

const unit={property:'apartment',width:12.192,depth:18.288,bhk:2,balcony:true}
test('covered apartment balconies extend the flat roof and are priced at the full room rate',async()=>{
  const {estimate}=await import('./cost/index.js')
  assert.deepEqual(generate(unit,{expanded:true}),[])
  for(const bhk of [1,2,3,4]){
    const options=generate({...unit,bhk},{catalogue:true})
    assert.ok(options.length>0)
    for(const p of options){
      const f=p.floors[0]
      const [[l,t],,[r,b]]=p.roof.polygon
      const [[x,z],,[u,v]]=f.rooms.find(room=>room.type==='balcony').polygon
      assert.deepEqual([x,u,v],[l,r,b])
      assert.ok(Math.abs(v-z-1.45)<1e-8)
      assert.equal(p.roof.type,'flat')
      assert.equal(p.metadata.variant%6,1)
      assert.ok(f.relationships.some(pair=>pair.includes('living')&&pair.includes('balcony')))
      assert.equal(estimate(p,20000).total,Math.round((r-l)*(b-t)*20000))
      assert.deepEqual(validate(JSON.parse(JSON.stringify(p))),[])
    }
  }
})
test('balcony guard, access and clear floor survive edits and import validation',()=>{
  const [p]=generate(unit,{catalogue:true}), f=p.floors[0]
  const guard=f.openings.find(o=>o.open&&o.type==='window')
  assert.equal(guard.sill,1.1)
  assert.equal(guard.height,1.9)
  assert.equal(edit(p,{id:guard.id,sill:.2}).project,p)
  assert.equal(addFurniture(p,'balcony','bed').project,p)
  const [[x,z]]=f.rooms.find(r=>r.type==='balcony').polygon
  assert.equal(edit(p,{id:'sofa',x:x+.8,z:z+.7,width:.5,depth:.5}).project,p)
  for(const mutate of [
    q=>q.floors[0].openings.find(o=>o.id===guard.id).open=false,
    q=>q.floors[0].openings=q.floors[0].openings.filter(o=>o.id!==guard.id),
    q=>q.floors[0].openings.find(o=>o.type==='door'&&o.wallId.includes('balcony')).type='window',
    q=>q.roof={...q.roof,type:'gable',rise:1.1},
    q=>q.features.property=q.requirements.property='house'
  ]){
    const copy=structuredClone(p)
    mutate(copy)
    assert.ok(validate(copy).length)
  }
})

test('diverse shortlists retain every ranked plan and keep the highest match first',async()=>{
  const {diversify}=await import('./catalogue.js')
  const ranked=generate(sample,{catalogue:true}).reverse().map(project=>({project}))
  const result=diversify(ranked)
  assert.equal(result[0],ranked[0])
  assert.equal(new Set(result.slice(0,6).map(c=>c.project.metadata.variant%6)).size,6)
  assert.equal(result.length,ranked.length)
  assert.deepEqual(new Set(result),new Set(ranked))
})
