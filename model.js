import {estimate} from './cost/index.js'
export const metres = feet => feet * 0.3048
export {area} from './area.js'

// Preserve the v1 project-returning API for studio consumers.
export function price(project, rate){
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
  for(const wall of f.walls)
    requireValid([wall.inside,wall.outside].every(c=>/^#[0-9a-f]{6}$/i.test(c)))
  for(const room of f.rooms) list(room.polygon,4)
}
