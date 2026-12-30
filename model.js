import {validate} from './geometry.js'
import {estimate} from './cost/index.js'
export const metres = feet => feet * 0.3048
export {area} from './area.js'

// Preserve the v1 project-returning API for studio consumers.
export function price(project, rate=project.cost.rate){
  project.cost = estimate(project, rate, project.metadata?.pricing)
  return project
}

// Bound collection sizes before running the more expensive geometry checks.
export function checkSnapshot(p){
  function requireValid(ok){ if(!ok) throw Error('Invalid v1 snapshot') }
  const list=(items,max)=>requireValid(Array.isArray(items)&&items.length<=max)
  const positive=n=>Number.isFinite(n)&&n>0
  requireValid(p.schemaVersion===1 && p.floors?.length===1 && p.metadata && p.features)
  requireValid([p.plot.width,p.plot.depth].every(n=>positive(n)&&n<=200))
  requireValid(positive(p.requirements.budget)&&positive(p.cost.rate))
  const r=p.requirements
  requireValid(['house','villa','apartment'].includes(r.property))
  requireValid(['open','closed'].includes(r.kitchen))
  requireValid(r.property!=='apartment'||(!r.parking&&!r.garden))
  requireValid(['north','south','east','west'].includes(r.facing)&&p.plot.facing===r.facing)
  list(p.stairs,0)
  const f=p.floors[0]
  list(f.rooms,50)
  list(f.walls,400)
  list(f.openings,400)
  list(f.furniture,200)
  list(p.assets,100)
  list(p.upgrades,100)
  for(const item of [...f.rooms,...f.walls,...f.openings,...f.furniture,...p.assets,...p.upgrades])
    requireValid(typeof item.id==='string' && /^[\w.-]{1,100}$/.test(item.id))
  for(const item of [...p.assets,...f.furniture])
    requireValid([item.width,item.depth].every(positive)&&[item.x,item.z].every(Number.isFinite))
  for(const o of f.openings)
    requireValid(['door','window'].includes(o.type)&&[o.offset,o.width,o.height,o.sill].every(Number.isFinite))
  const colour=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)
  for(const wall of f.walls){
    requireValid(colour(wall.inside)&&colour(wall.outside))
    if(wall.defaults!=null)requireValid(colour(wall.defaults.inside)&&colour(wall.defaults.outside))
  }
  for(const room of f.rooms) list(room.polygon,4)
}

// Only attempt a v1 repair for the new doorway constraint. The geometry
// validator remains authoritative for every trial, including custom rooms.
export function recover(source){
  if(source?.schemaVersion!==1)return null
  const issues=validate(source)
  const obstruction=/^([\w.-]+) obstructs doorway [\w.-]+$/
  if(!issues.length || !issues.every(e=>obstruction.test(e)))return null
  const moved=issues.map(e=>e.match(obstruction)[1])
  if(moved.length>20)return null
  const project=structuredClone(source)
  const floor=project.floors[0]
  for(const id of moved){
    const item=floor.furniture.find(o=>o.id===id)
    if(!item)return null
    const {x,z,width,depth}=item
    const room=floor.rooms.find(({polygon:[[l,t],,[r,b]]})=>x>l&&x<r&&z>t&&z<b)
    if(!room)return null
    const [[l,t],,[r,b]]=room.polygon
    const candidates=[]
    for(const a of [x,l+width/2+.1,r-width/2-.1,(l+r)/2])
      for(const btm of [z,t+depth/2+.1,b-depth/2-.1,(t+b)/2])
        candidates.push({x:+a.toFixed(3),z:+btm.toFixed(3),distance:Math.hypot(a-x,btm-z)})
    candidates.sort((a,b)=>a.distance-b.distance)
    const placed=candidates.some(point=>{
      item.x=point.x
      item.z=point.z
      return validate(project).every(e=>obstruction.test(e)&&!e.startsWith(id+' '))
    })
    if(!placed)return null
  }
  return validate(project).length?null:{project,moved}
}
