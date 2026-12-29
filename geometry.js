// Orthogonal templates. All dimensions refer to centre lines, not finished clearances.
const mm = n => Math.round(n*1000)/1000
const rect = (x,z,w,d) => [[x,z],[x+w,z],[x+w,z+d],[x,z+d]].map(p=>p.map(mm))
const length = w => Math.hypot(w.b[0]-w.a[0], w.b[1]-w.a[1])
const bounds = ({polygon:[a,,c]})=>[...a,...c]
const overlap = ([x,z,X,Z],[a,b,A,B]) => x<A && z<B && X>a && Z>b
const box = ({x,z,width:w,depth:d})=>[x-w/2,z-d/2,x+w/2,z+d/2]

// Node collinear edges at T junctions, then pair opposite half edges.
function segments(rooms){
  const map = new Map()
  const vertices = rooms.flatMap(r=>r.polygon)
  for(const {id,polygon} of rooms) polygon.forEach((a,i)=>{
    const b=polygon[(i+1)%4], axis=+(a[0]===b[0]), k=1-axis
    const points=[...new Set(vertices.filter(p=>p[k]===a[k] &&
      (p[axis]-a[axis])*(p[axis]-b[axis])<=0).map(p=>p[axis]))]
      .sort((x,y)=>(x-y)*(b[axis]-a[axis]))
    const at=n=>axis?[a[0],n]:[n,a[1]]
    for(let j=1;j<points.length;j++){
      const start=at(points[j-1]),end=at(points[j])
      const key=[start.join(),end.join()].sort().join('|')
      if(map.has(key)) map.get(key).rooms.push(id)
      else map.set(key,{a:start,b:end,rooms:[id],side:i})
    }
  })
  return [...map.values()].map(w=>({...w,id:'wall-'+w.rooms.join('-')+'-'+w.side,
    exterior:w.rooms.length===1,height:3,thickness:w.rooms.length===1?.18:.12,
    inside:'#f7efe1',outside:'#e7d8c0'}))
}

function connect(f,front,open){
  const byId = id=>f.rooms.find(r=>r.id===id)
  f.walls=segments(f.rooms)
  f.openings=[]
  for(const w of f.walls){
    const [a,b]=w.rooms.map(byId)
    const hall = [a,b].find(r=>r?.type==='hall')
    const other = hall===a?b:a
    const entry = !b && w.a[1]===front && w.side===0 && ['hall','living'].includes(a.type)
    const door=entry || (b && (a.privateTo===b.id || b.privateTo===a.id || (hall&&!other.privateTo)))
    if(!door && (b || length(w)<1.2 || hall)) continue
    const wide=!!(door && b && hall && (other.type==='living'||(open && other.type==='kitchen')))
    const width=wide?Math.min(2,length(w)-.24):door? .94 : Math.min(1.6,length(w)-.48)
    const bath=a.type==='bathroom'
    f.openings.push({id:'o-'+w.id,wallId:w.id,type:door?'door':'window',open:wide,
      width:mm(width),height:door?2.2:bath?.55:1.25,sill:door?0:bath?1.65:.9,offset:length(w)/2})
  }
  f.relationships=f.openings.filter(o=>o.type==='door').map(o=>f.walls.find(w=>w.id===o.wallId).rooms)
}

function layout(r,variant){
  const {width,depth,bhk,baths,attached,parking,garden,property}=r
  const unit=property==='apartment'
  const front=unit?.1:parking?5.25:garden?2:.9
  const maxW=mm(width-(unit?.2:1.2)),maxD=mm(depth-front-(unit?.1:.7))
  const side=variant===2, living=side?0:3.1
  const blocks = Array.from({length:bhk},(_,i)=>({
    type:'bedroom',id:'bed'+(i+1),name:'Bedroom '+(i+1),min:i<attached?4.55:3,bath:i<attached}))
  blocks.push({type:'kitchen',id:'kitchen',name:'Kitchen',min:2.4})
  for(let i=attached;i<baths;i++) blocks.push({type:'bathroom',id:'bath'+(i+1),name:'Bath '+(i+1),min:1.55})
  if(r.pooja) blocks.push({type:'pooja',id:'pooja',name:'Pooja',min:1.4})
  if(r.office) blocks.push({type:'office',id:'office',name:'Study',min:2.4})
  if(side) blocks.push({type:'living',id:'living',name:'Living',min:3.6})
  // Each suite stays together. Greedy longest-first balances bay depths.
  const bays=[[],[]], sizes=[0,0]
  for(const block of blocks.sort((a,b)=>b.min-a.min)){
    const j=+(sizes[0]>sizes[1])
    bays[j].push(block)
    sizes[j]+=block.min
  }
  if(variant===1) bays.reverse().forEach(b=>b.reverse())
  else if(side) bays.forEach(b=>b.sort((a,b)=>+(b.type==='living')-+(a.type==='living')))
  const minD=mm(Math.max(...sizes)+living)
  const W=r.houseWidth??Math.min(maxW,[8.7,9.2,9.55][variant])
  const D=r.houseDepth??Math.min(maxD,mm(minD+[1,.6,1.4][variant]))
  if(!Number.isFinite(W+D)||W<7.15||W>maxW||D<minD||D>maxD)return
  const x=mm((width-W)/2), w=mm((W-1.35)/2), z=mm(front+(variant===0?living:0))
  const f={elevation:0,rooms:[],furniture:[]}
  const add=(type,id,name,polygon,privateTo)=>f.rooms.push({type,id,name,polygon,privateTo})
  if(!side)add('living','living','Living',rect(x,variant===0?front:front+D-living,W,living))
  add('hall','hall','Passage',rect(x+w,z,1.35,D-living))
  bays.forEach((blocks,j)=>{
    let top=z
    const spare=(D-living-blocks.reduce((sum,b)=>sum+b.min,0))/blocks.length
    for(const b of blocks){
      const h=b.min+spare-(b.bath?1.55:0),left=x+j*(w+1.35)
      add(b.type,b.id,b.name,rect(left,top,w,h))
      const type={bedroom:'bed',kitchen:'counter',living:'sofa'}[b.type]
      if(type) f.furniture.push({id:'item-'+b.id,type,x:mm(left+(j?w-.67:.67)),z:mm(top+h/2),
        width:type==='bed'?1.1:.75,depth:1.85,height:type==='bed'?.5:.85})
      top+=h
      if(b.bath){
        add('bathroom','bath'+b.id.slice(3),'En suite '+b.id.slice(3),rect(left,top,w,1.55),b.id)
        top+=1.55
      }
    }
  })
  if(!side) f.furniture.push({id:'sofa',type:'sofa',x:x+.7,z:f.rooms[0].polygon[0][1]+1.55,width:.85,depth:2,height:.8})
  connect(f,front,r.kitchen==='open')
  const assets=[]
  if(parking) assets.push({id:'car',type:'parking',x:1.65,z:2.55,width:2.8,depth:5})
  if(garden) assets.push({id:'green',type:'garden',x:width-1.6,z:front/2,width:2.6,depth:front-.4})
  return {schemaVersion:1,id:'home-'+bhk+'-'+variant,name:['Front lounge','Rear retreat','Side salon'][variant],
    metadata:{variant},requirements:{...r},plot:{width,depth,facing:r.facing},
    buildable:{polygon:rect((width-maxW)/2,front,maxW,maxD)},
    features:{property,bhk,baths,attached,kitchen:r.kitchen,parking:!!parking,garden:!!garden,
      office:!!r.office,pooja:!!r.pooja,balcony:false,floors:1,ventilation:true,elderly:!!r.elderly},
    floors:[f],roof:{type:'flat',polygon:rect(x,front,W,D)},stairs:[],assets,materials:{},cost:{rate:0,total:0},upgrades:[]}
}

export function generate(input){
  const r={property:'house',kitchen:'closed',floors:1,attached:0,...input}
  r.baths??=Math.max(1,r.attached)
  if(![1,2,3,4].includes(r.bhk)||![1,2,3,4,5].includes(r.baths)||
    !Number.isInteger(r.attached)||r.attached<0||r.attached>Math.min(r.bhk,r.baths)||
    !Number.isFinite(r.width+r.depth)||r.floors!==1||r.balcony||
    !['house','villa','apartment'].includes(r.property)||(r.property==='apartment'&&(r.parking||r.garden)))return []
  return [0,1,2].map(i=>layout(r,i)).filter(p=>p&&!validate(p).length)
}

export function validate(p){
  const errors=[]
  try {
    const f=p.floors[0], r=p.requirements
    const [x,z,X,Z]=bounds(p.buildable), seen=new Set()
    const check=(ok,message)=>{if(!ok)errors.push(message)}
    check(x>=0&&z>=0&&X<=p.plot.width+.001&&Z<=p.plot.depth+.001,'Invalid boundary')
    for(const item of [...f.rooms,...f.walls,...f.openings,...f.furniture]){
      check(item.id&&!seen.has(item.id),'Duplicate or missing ID')
      seen.add(item.id)
    }
    for(const [type,count] of Object.entries({bedroom:r.bhk,bathroom:r.baths,kitchen:1,living:1,hall:1,pooja:+!!r.pooja,office:+!!r.office}))
      check(f.rooms.filter(a=>a.type===type).length===count,'Wrong room count: '+type)
    check(f.rooms.filter(a=>a.privateTo).length===r.attached,'Wrong attached count')
    let area=0
    f.rooms.forEach((room,i)=>{
      const [a,b,c,d]=bounds(room)
      const min={bedroom:2.85,kitchen:2.35,bathroom:1.5,living:2.85,hall:1.3,pooja:1.35,office:2.35}[room.type]
      check(JSON.stringify(rect(a,b,c-a,d-b))===JSON.stringify(room.polygon)&&
        a>=x-.001&&b>=z-.001&&c<=X+.001&&d<=Z+.001&&Math.min(c-a,d-b)>=min,'Invalid room: '+room.id)
      check(!f.rooms.slice(0,i).some(other=>overlap(bounds(other),bounds(room))),'Overlapping rooms')
      area+=(c-a)*(d-b)
    })
    const [A,B,C,D]=bounds(p.roof)
    check(Math.abs(area-(C-A)*(D-B))<.001,'Footprint mismatch')
    const expected=segments(f.rooms)
    check(expected.length===f.walls.length,'Wall count mismatch')
    const reached=new Set(),edges=[]
    for(const w of f.walls){
      const ref=expected.find(v=>v.id===w.id)
      check(ref&&['a','b','rooms','exterior','height','thickness'].every(k=>JSON.stringify(w[k])===JSON.stringify(ref[k])),'Wall mismatch')
    }
    f.openings.forEach((o,i)=>{
      const w=f.walls.find(w=>w.id===o.wallId)
      check(w&&o.width>0&&o.height>0&&o.sill>=0&&o.sill+o.height<=w.height&&
        Math.min(o.offset,length(w)-o.offset)>=o.width/2+.08,'Invalid opening: '+o.id)
      check(!f.openings.slice(0,i).some(a=>a.wallId===o.wallId&&Math.abs(o.offset-a.offset)<(a.width+o.width)/2),'Overlapping openings')
      if(w&&o.type==='door'){
        check(o.sill===0&&o.height>=2&&o.width>=.85,'Door too small')
        if(w.exterior) reached.add(w.rooms[0])
        else edges.push(w.rooms)
      }
    })
    for(let i=0;i<f.rooms.length;i++) for(const edge of edges) if(edge.some(id=>reached.has(id))) edge.forEach(id=>reached.add(id))
    check(f.rooms.every(a=>reached.has(a.id)),'Unreachable room')
    f.furniture.forEach((item,i)=>{
      const [a,b,c,d]=box(item)
      check(item.width>0&&item.depth>0&&item.height>0&&f.rooms.some(room=>{
        const [l,t,h,k]=bounds(room)
        return a>=l+.09&&b>=t+.09&&c<=h-.09&&d<=k-.09
      })&&!f.furniture.slice(0,i).some(v=>overlap(box(v),box(item))),'Invalid furniture: '+item.id)
    })
  } catch {errors.push('Malformed geometry')}
  return [...new Set(errors)]
}

// Transactional edits. An invalid candidate never mutates the original.
export function edit(project,{id,...changes}){
  const next=structuredClone(project),f=next.floors[0]
  const target=[...f.openings,...f.furniture].find(v=>v.id===id)
  if(!target||Object.keys(changes).some(k=>!(target.wallId?['offset','width','height','sill']:['x','z','width','height','depth']).includes(k)||!Number.isFinite(changes[k])))
    return {project,errors:['Unsupported edit']}
  Object.assign(target,changes)
  const errors=validate(next)
  return {project:errors.length?project:next,errors}
}
