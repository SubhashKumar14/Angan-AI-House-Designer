// Alternate zoning strategies reuse the two orthogonal subdivision engines.
// Roles, rather than bedroom numbers, determine layout diversity.
const families=['Front lounge','Rear lounge','Side lounge','Front kitchen','Rear kitchen','Entry lobby']

export function recipe(variant,blocks){
  const family=variant%6, mode=Math.floor(variant/6)-1
  if(mode<0)return {family}
  const rank=block=>({
    kitchen:[0,5,2,1,0,4],bedroom:block.bath?[4,0,5,5,3,1]:[3,1,4,4,5,2],
    bathroom:[2,3,0,3,4,0],office:[5,4,3,2,2,3],pooja:[1,2,1,0,1,5],
    utility:[0,5,2,1,0,4],living:[5,3,1,0,0,3]
  })[block.type][mode]
  blocks.sort((a,b)=>rank(a)-rank(b))
  return {family,mode}
}

export function arrange(groups,mode){
  if(mode===undefined)return
  const [left,right]=groups
  if(mode===0||mode===2)right.reverse()
  if(mode===1||mode===3)left.reverse()
  if(mode===2||mode===5)for(const row of groups)if(row.length>1)row.splice(1,0,row.pop())
  if(mode===4)for(const row of groups)row.sort((a,b)=>
    +['kitchen','living'].includes(b.type)- +['kitchen','living'].includes(a.type))
}

// Split at an existing room boundary close to the desired cross-door.
// The longest shared edge determines which passage serves each room.
export function splitHall(f,mode){
  if(![1,3,5].includes(mode))return
  const hall=f.rooms.find(r=>r.type==='hall')
  const [a,,b]=hall.polygon, axis=+(b[1]-a[1]>b[0]-a[0])
  const target=a[axis]+(b[axis]-a[axis])*({1:.5,3:.35,5:.65}[mode])
  const cuts=f.rooms.flatMap(r=>r.polygon.map(p=>p[axis]))
    .filter(n=>n-a[axis]>=1.5&&b[axis]-n>=1.5)
  if(!cuts.length)return
  const cut=cuts.sort((x,y)=>Math.abs(x-target)-Math.abs(y-target))[0]
  const second={...hall,id:'hall2',name:'Inner passage',polygon:hall.polygon.map(p=>[...p])}
  for(const p of hall.polygon)p[axis]=Math.min(cut,p[axis])
  for(const p of second.polygon)p[axis]=Math.max(cut,p[axis])
  f.rooms.push(second)
}

export function describe(f,variant){
  const linked=(a,b)=>f.relationships.some(edge=>edge.includes(a)&&edge.includes(b))
  const features=[]
  if(linked('hall','hall2'))features.push('split passage')
  if(linked('kitchen','utility'))features.push('utility access')
  if(linked('living','kitchen'))features.push('linked kitchen')
  if(!features.length)features.push('single passage')
  return families[variant%6]+' · '+features.join(', ')+' ('+(Math.floor(variant/6))+')'
}

// Compare adjacency by function and street frontage, ignoring room numbers,
// dimensions and mirror reflections. An en suite is distinct from a shared bath.
export function topology(project){
  const f=project.floors[0],front=project.roof.polygon[0][1]
  const labels=new Map(f.rooms.map(r=>[r.id,r.privateTo?'ensuite':r.type]))
  const pair=ids=>ids.map(id=>labels.get(id)).sort().join('/')
  const contacts=f.walls.filter(w=>!w.exterior).map(w=>pair(w.rooms)).sort()
  const street=f.rooms.filter(r=>r.polygon[0][1]===front).map(r=>labels.get(r.id)).sort()
  const links=f.relationships.map(pair).sort()
  return JSON.stringify([contacts,street,links])
}

// Preserve rank within each spatial family. The first page shows the best
// eligible representative of each family before a second from any of them.
export function diversify(ranked){
  const rounds=[], counts=new Map()
  for(const item of ranked){
    const family=item.project.metadata.variant%6
    const index=counts.get(family)??0
    counts.set(family,index+1)
    ;(rounds[index]??=[]).push(item)
  }
  return rounds.flat()
}
