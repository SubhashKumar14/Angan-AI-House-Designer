import {recipe,arrange,topology,splitHall,describe} from './catalogue.js'
// Orthogonal templates. All dimensions refer to centre lines, not finished clearances.
const mm = n => Math.round(n*1000)/1000
const rect = (x,z,w,d) => [[x,z],[x+w,z],[x+w,z+d],[x,z+d]].map(p=>p.map(mm))
const length = w => Math.hypot(w.b[0]-w.a[0], w.b[1]-w.a[1])
const bounds = ({polygon:[a,,c]})=>[...a,...c]
const overlap = ([x,z,X,Z],[a,b,A,B]) => x<A && z<B && X>a && Z>b
const box = ({x,z,width:w,depth:d})=>[x-w/2,z-d/2,x+w/2,z+d/2]

// Reserve the full opening plus a 65 cm approach from each wall face.
// This is a furniture placement heuristic, not a door swing or accessibility test.
function approaches(f){
  const zones=[]
  for(const door of f.openings){
    if(door.type!=='door')continue
    const wall=f.walls.find(w=>w.id===door.wallId)
    if(!wall)continue // wall references are checked separately in validate()
    const [dx,dz]=wall.b.map((n,i)=>Math.sign(n-wall.a[i]))
    const span=wall.thickness+1.3
    zones.push({id:door.id,area:box({x:wall.a[0]+dx*door.offset,z:wall.a[1]+dz*door.offset,
      width:dx?door.width:span,depth:dz?door.width:span})})
  }
  return zones
}

// Generated templates start with one optional furnishing per furnished room.
// Try the original position and wall-side alternatives before omitting it.
function furnish(f){
  const zones=approaches(f)
  f.furniture=f.furniture.filter(item=>{
    const room=f.rooms.find(r=>overlap(bounds(r),box(item)))
    if(!room)return false
    const [l,t,r,b]=bounds(room), w=item.width/2+.1, d=item.depth/2+.1
    for(const x of [item.x,l+w,r-w])for(const z of [item.z,t+d,b-d]){
      const candidate={...item,x:mm(x),z:mm(z)}
      if(x<l+w||x>r-w||z<t+d||z>b-d)continue
      if(zones.some(zone=>overlap(zone.area,box(candidate))))continue
      Object.assign(item,candidate)
      return true
    }
    return false
  })
}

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

const balconyDepth=1.45
function rearOpening(w){
  return {id:'o-'+w.id,wallId:w.id,type:'window',open:true,width:mm(length(w)-.4),
    height:1.9,sill:1.1,offset:length(w)/2}
}
const parkingBay={id:'car',type:'parking',x:1.65,z:2.55,width:2.8,depth:5}
const pathMargin=.28
const parkingEdge=parkingBay.x+parkingBay.width/2
function connect(f,front,open,parking,mode){
  // A front-facing hall or foyer is the sole entrance. A second entrance to
  // a side lounge can open directly into a planting bed or a parked car.
  const entryRoom=['foyer','hall','living'].find(type=>
    f.rooms.some(r=>r.type===type&&r.polygon[0][1]===front))
  const byId = id=>f.rooms.find(r=>r.id===id)
  f.walls=segments(f.rooms)
  const access=new Map()
  for(const wall of f.walls){
    const [a,b]=wall.rooms.map(byId)
    if(!b||a.type==='hall'&&b.type==='hall')continue
    const room=a.type==='hall'?b:b.type==='hall'?a:null
    if(room&&!room.privateTo&&(!access.has(room.id)||length(wall)>length(access.get(room.id))))
      access.set(room.id,wall)
  }
  const linked=f.walls.find(w=>w.rooms.includes('utility')&&w.rooms.includes('kitchen')&&length(w)>=1.2)
  if(linked)access.set('utility',linked)
  const through=mode!==undefined&&f.walls.find(w=>w.rooms.includes('living')&&w.rooms.includes('kitchen')&&length(w)>=1.5)
  // Alternate between a second route and a kitchen entered from the lounge.
  if(through&&mode%2===0)access.set('kitchen',through)
  f.openings=[]
  for(const w of f.walls){
    const [a,b]=w.rooms.map(byId)
    if(a.type==='balcony'&&!b){
      if(w.side===2)f.openings.push(rearOpening(w))
      continue
    }
    const hall = [a,b].find(r=>r?.type==='hall')
    const other = hall===a?b:a
    const entry = !b && w.a[1]===front && w.side===0 && a.type===entryRoom
    const door=entry || (b && (b.type==='balcony' || a.privateTo===b.id || b.privateTo===a.id ||
      (hall&&other.type==='hall') || access.get(a.id)===w || access.get(b.id)===w || through===w))
    if(!door && (b || length(w)<1.2 || hall)) continue
    const wide=!!(through===w&&open || door && b && hall && (other.type==='living'||(open && other.type==='kitchen')))
    const width=wide?Math.min(2,length(w)-.24):door? .94 : Math.min(1.6,length(w)-.48)
    const bath=a.type==='bathroom'
    // Keep the front path beyond the right edge of the 2.8 m parking bay.
    const offset=entry&&parking?Math.min(length(w)-width/2-.1,
      Math.max(length(w)/2,parkingEdge+width/2+pathMargin-w.a[0])):length(w)/2
    f.openings.push({id:'o-'+w.id,wallId:w.id,type:door?'door':'window',open:wide,
      width:mm(width),height:door?2.2:bath?.55:1.25,sill:door?0:bath?1.65:.9,offset})
  }
  f.relationships=f.openings.filter(o=>o.type==='door').map(o=>f.walls.find(w=>w.id===o.wallId).rooms)
}

// Transverse circulation: two bands of suites flank a full-width gallery.
// A front vestibule keeps visitors away from the private rooms in variant 5.
function gallery(r,v,blocks,front,maxW,maxD,mode){
  const rows=[[],[]]
  const lounge={type:'living',name:'Living',id:'living',span:3.2,min:3.2}
  if(v===5) rows[0].push({type:'foyer',name:'Entry',id:'entry',span:1.5,min:1.5})
  rows[+(v===5)].push(lounge)
  const span=i=>rows[i].reduce((n,b)=>n+b.span,0)
  const kitchen=blocks.find(b=>b.type==='kitchen')
  rows[+(v===4)].push({...kitchen,span:2.5})
  for(const b of blocks){
    if(b===kitchen)continue
    const i=+(span(0)>span(1))
    const size={bedroom:2.95,bathroom:1.65,pooja:1.45,office:2.4,utility:1.65}[b.type]
    rows[i].push({...b,span:size})
  }
  arrange(rows,mode)
  if(v===5)rows[0].splice(1,0,rows[0].shift())
  if(!rows[1].length)return
  const heights=rows.map(row=>Math.max(...row.map(b=>b.min)))
  const minD=mm(heights[0]+heights[1]+1.35)
  const minW=Math.max(span(0),span(1))
  const W=r.houseWidth??Math.min(maxW,mm(Math.max(8.4,minW+.75)))
  const D=r.houseDepth??Math.min(maxD,mm(minD+1.3))
  if(!Number.isFinite(W+D)||W<mm(minW)||D<minD||W>maxW||D>maxD)return
  const x=mm((r.width-W)/2), h=mm(heights[0]+(D-minD)/2)
  // When a leftmost lounge cannot clear parking, put another bay first.
  if(r.parking && rows[0][0]===lounge && rows[0].length>1 &&
     x+lounge.span+(W-span(0))/rows[0].length < parkingEdge+.94+pathMargin+.1)
    rows[0].splice(1,0,rows[0].shift())
  const f={elevation:0,rooms:[],furniture:[]}
  f.rooms.push({id:'hall',type:'hall',name:'Gallery',polygon:rect(x,front+h,W,1.35)})
  rows.forEach((row,i)=>{
    let left=x
    row.forEach((b,j)=>{
      const w=mm(b.span+(W-span(i))/row.length)
      const right=j===row.length-1?mm(x+W):mm(left+w)
      const top=i?mm(front+h+1.35):front
      const bottom=i?mm(front+D):mm(front+h)
      const a=b.bath&&!i?mm(top+1.55):top
      const z=b.bath&&i?mm(bottom-1.55):bottom
      const {type,id,name}=b
      f.rooms.push({type,id,name,polygon:rect(left,a,right-left,z-a)})
      if(b.bath)f.rooms.push({type:'bathroom',name:'En suite '+id.slice(3),id:'bath'+id.slice(3),
        privateTo:id,polygon:rect(left,i?z:top,right-left,1.55)})
      const item={bedroom:'bed',living:'sofa',kitchen:'counter'}[type]
      if(item)f.furniture.push({id:'item-'+id,type:item,x:mm(left+.56),z:mm((a+z)/2),
        width:.89,depth:1.85,height:item==='bed'?.5:.85})
      left=right
    })
  })
  return {f,x,W,D}
}

function layout(r,variant,catalogue=false){
  const {width,depth,bhk,baths,attached,parking,garden,property}=r
  const unit=property==='apartment'
  const front=unit?.1:parking?5.25:garden?2:.9
  const maxW=mm(width-(unit?.2:1.2)),maxD=mm(depth-front-(unit?.1:.7))
  const side=variant%6===2, living=side?0:3.1
  const blocks = Array.from({length:bhk},(_,i)=>({
    type:'bedroom',id:'bed'+(i+1),name:'Bedroom '+(i+1),min:i<attached?4.55:3,bath:i<attached}))
  blocks.push({type:'kitchen',id:'kitchen',name:'Kitchen',min:2.4})
  for(let i=attached;i<baths;i++) blocks.push({type:'bathroom',id:'bath'+(i+1),name:'Bath '+(i+1),min:1.55})
  if(r.pooja) blocks.push({type:'pooja',id:'pooja',name:'Pooja',min:1.4})
  if(r.office) blocks.push({type:'office',id:'office',name:'Study',min:2.4})
  if(r.utility) blocks.push({type:'utility',id:'utility',name:'Utility',min:1.65})
  if(side) blocks.push({type:'living',id:'living',name:'Living',min:3.6})
  const {family,mode}=recipe(variant,blocks)
  if(family>=3){
    const result=gallery(r,family,blocks,front,maxW,maxD,mode)
    if(!result)return
    return finish(result)
  }
  // Each suite stays together. Greedy longest-first balances bay depths.
  const bays=[[],[]], sizes=[0,0]
  if(mode===undefined)blocks.sort((a,b)=>b.min-a.min)
  for(const block of blocks){
    const j=+(sizes[0]>sizes[1])
    bays[j].push(block)
    sizes[j]+=block.min
  }
  if(mode!==undefined)arrange(bays,mode)
  else if(family===1) bays.reverse().forEach(b=>b.reverse())
  else if(side) bays.forEach(b=>b.sort((a,b)=>+(b.type==='living')-+(a.type==='living')))
  const minD=mm(Math.max(...sizes)+living)
  const target=r.houseWidth??Math.min(maxW,[8.7,9.2,9.55][family])
  const W=Math.floor(target*500+1e-8)/500
  const extra=r.balcony?balconyDepth:0
  const available=mm(maxD-extra)
  const D=r.houseDepth==null?Math.min(available,mm(minD+[1,.6,1.4][family])):mm(r.houseDepth-extra)
  if(!Number.isFinite(W+D)||W<7.15||W>maxW||D<minD||D>available)return
  const x=mm((width-W)/2), w=mm((W-1.35)/2), z=mm(front+(family===0?living:0))
  const f={elevation:0,rooms:[],furniture:[]}
  const add=(type,id,name,polygon,privateTo)=>f.rooms.push({type,id,name,polygon,privateTo})
  if(!side)add('living','living','Living',rect(x,family===0?front:front+D-living,W,living))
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
  if(extra)add('balcony','balcony','Covered balcony',rect(x,front+D,W,extra))
  return finish({f,x,W,D:mm(D+extra)})
  function finish({f,x,W,D}){
    splitHall(f,mode)
    connect(f,front,r.kitchen==='open',parking,mode)
    // Insert actual windows in long, otherwise blank entrance walls. Keep
    // the canopy, door and corners clear in both the SVG and 3D shell.
    if(catalogue)for(const w of f.walls.filter(w=>w.exterior && w.side===0)){
      const door=f.openings.find(o=>o.wallId===w.id&&o.type==='door')
      if(!door)continue
      const gap=door.width/2+.82
      for(const [start,end,side] of [[.45,door.offset-gap,'left'],[door.offset+gap,length(w)-.45,'right']]){
        if(end-start<1.05)continue
        f.openings.push({id:'light-'+w.id+'-'+side,wallId:w.id,type:'window',open:false,
          width:mm(Math.min(1.65,end-start)),height:1.25,sill:.9,offset:mm((start+end)/2)})
      }
    }
    furnish(f)
    const assets=[]
    if(parking) assets.push({...parkingBay})
    if(garden) assets.push({id:'green',type:'garden',x:width-1.6,z:front/2,width:2.6,depth:front-.4})
    // Omit candidates without a clear approach. Existing v1 saves remain loadable.
    for(const door of f.openings.filter(o=>o.type==='door')){
      const wall=f.walls.find(w=>w.id===door.wallId)
      if(wall.exterior && assets.some(a=>
        Math.abs(wall.a[0]+door.offset-a.x)+1e-7<(door.width+a.width)/2+pathMargin))return
    }
    return {schemaVersion:1,id:'home-'+bhk+'-'+variant,name:mode!==undefined?describe(f,variant):['Front lounge','Rear retreat','Side salon','Kitchen court','Garden gallery','Private foyer'][variant],
      metadata:{variant,entry:f.relationships.find(edge=>edge.length===1)?.[0]},requirements:{...r},plot:{width,depth,facing:r.facing},
      buildable:{polygon:rect((width-maxW)/2,front,maxW,maxD)},
      features:{property,bhk,baths,attached,kitchen:r.kitchen,parking:!!parking,garden:!!garden,
        utility:!!r.utility,office:!!r.office,pooja:!!r.pooja,balcony:!!r.balcony,floors:1},
      floors:[f],roof:{...(family>=3&&!unit?{type:'gable',rise:1.1}:{type:'flat'}),polygon:rect(x,front,W,D)},stairs:[],assets,materials:{},cost:{rate:0,total:0},upgrades:[]}
  }
}

export function generate(input,{expanded=input?.expanded,catalogue=input?.catalogue}={}){
  const r={property:'house',kitchen:'closed',floors:1,attached:0,...input}
  r.baths??=Math.max(1,r.attached)
  if(![1,2,3,4].includes(r.bhk)||![1,2,3,4,5].includes(r.baths)||
    !Number.isInteger(r.attached)||r.attached<0||r.attached>Math.min(r.bhk,r.baths)||
    !Number.isFinite(r.width+r.depth)||r.floors!==1||(r.balcony&&(!catalogue||r.property!=='apartment'))||
    !['house','villa','apartment'].includes(r.property)||(r.property==='apartment'&&(r.parking||r.garden)))return []
  const plans=[], seen=new Set()
  const count=catalogue?42:expanded?6:3
  for(let i=0;i<count&&plans.length<30;i++){
    if(r.balcony&&i%6!==1)continue
    const p=layout(r,i,catalogue)
    if(!p||validate(p).length)continue
    if(catalogue){
      const key=topology(p)
      if(seen.has(key))continue
      seen.add(key)
    }
    plans.push(p)
  }
  return plans
}

export function validate(p){
  const errors=[]
  try {
    const f=p.floors[0], r=p.requirements
    const [x,z,X,Z]=bounds(p.buildable), seen=new Set()
    const check=(ok,message)=>{if(!ok)errors.push(message)}
    if(p.schemaVersion!==1||p.floors.length!==1||f.elevation!==0||
      ![f.rooms,f.walls,f.openings,f.furniture,f.relationships,p.assets].every(a=>Array.isArray(a)&&a.length<=256)||
      f.rooms.length>40||f.rooms.some(room=>room.polygon.length!==4))return ['Invalid floor structure']
    const rectangle=shape=>{
      const [a,b,c,d]=bounds(shape)
      return [a,b,c,d].every(Number.isFinite)&&a<c&&b<d&&
        JSON.stringify(shape.polygon)===JSON.stringify(rect(a,b,c-a,d-b))
    }
    check([r.width,r.depth].every(n=>Number.isFinite(n)&&n>0&&n<=200)&&r.width===p.plot.width&&
      r.depth===p.plot.depth&&r.floors===1&&(!r.balcony||r.property==='apartment')&&[1,2,3,4].includes(r.bhk)&&
      [1,2,3,4,5].includes(r.baths)&&Number.isInteger(r.attached)&&r.attached>=0&&
      r.attached<=Math.min(r.baths,r.bhk),'Invalid requirements')
    check(['open','closed'].includes(r.kitchen)&&['house','apartment','villa'].includes(r.property)&&
      !(r.property==='apartment'&&(r.parking||r.garden)),'Unsupported kitchen or property configuration')
    check(rectangle(p.buildable)&&rectangle(p.roof)&&(p.roof.type==='flat'||
      (p.roof.type==='gable'&&p.roof.rise===1.1)),'Invalid footprint or roof')
    for(const key of ['property','bhk','baths','attached','kitchen','floors'])
      check(p.features[key]===r[key],'Inconsistent '+key)
    for(const key of ['pooja','office','balcony','parking','garden'])
      check(p.features[key]===!!r[key],'Inconsistent '+key)
    check((p.features.utility??false)===!!r.utility,'Inconsistent utility')
    for(const key of ['parking','garden'])
      check(p.assets.filter(a=>a.type===key).length===+!!r[key],'Missing or duplicate '+key)
    p.assets.forEach((asset,i)=>{
      const [a,b,c,d]=box(asset)
      check(['parking','garden'].includes(asset.type)&&[asset.x,asset.z,asset.depth,asset.width].every(Number.isFinite)&&
        asset.width>0&&asset.depth>0&&a>=0&&b>=0&&c<=r.width&&d<=r.depth&&
        !overlap(box(asset),bounds(p.roof))&&!p.assets.slice(0,i).some(v=>overlap(box(asset),box(v))),'Invalid exterior asset')
    })
    check(x>=0&&z>=0&&X<=p.plot.width+.001&&Z<=p.plot.depth+.001,'Invalid boundary')
    for(const item of [...f.rooms,...f.walls,...f.openings,...f.furniture]){
      check(typeof item.id==="string"&&/^[\w.-]{1,100}$/.test(item.id)&&!seen.has(item.id),'Duplicate or missing ID')
      seen.add(item.id)
    }
    for(const [type,count] of Object.entries({bedroom:r.bhk,bathroom:r.baths,kitchen:1,living:1,hall:1+Number(f.rooms.some(room=>room.id==='hall2'&&room.type==='hall')),pooja:+!!r.pooja,office:+!!r.office,utility:+!!r.utility,balcony:+!!r.balcony}))
      check(f.rooms.filter(a=>a.type===type).length===count,'Wrong room count: '+type)
    check(f.rooms.filter(a=>a.privateTo).length===r.attached,'Wrong attached count')
    let area=0
    f.rooms.forEach((room,i)=>{
      const [a,b,c,d]=bounds(room)
      const min={bedroom:2.85,kitchen:2.35,bathroom:1.5,living:2.85,foyer:1.4,hall:1.3,pooja:1.35,office:2.35,utility:1.6,balcony:1.4}[room.type]
      check(JSON.stringify(rect(a,b,c-a,d-b))===JSON.stringify(room.polygon)&&
        a>=x-.001&&b>=z-.001&&c<=X+.001&&d<=Z+.001&&Math.min(c-a,d-b)>=min,'Invalid room: '+room.id)
      check(!f.rooms.slice(0,i).some(other=>overlap(bounds(other),bounds(room))),'Overlapping rooms')
      area+=(c-a)*(d-b)
    })
    const [A,B,C,D]=bounds(p.roof)
    if(r.balcony){
      const balcony=f.rooms.find(room=>room.type==='balcony')
      const [left,top,right,bottom]=bounds(balcony)
      const walls=f.walls.filter(w=>w.rooms.includes(balcony.id))
      const outside=walls.filter(w=>w.exterior)
      const rear=outside.find(w=>w.a[1]===D&&w.b[1]===D)
      const apertures=f.openings.filter(o=>outside.some(w=>w.id===o.wallId))
      const links=f.openings.filter(o=>walls.some(w=>!w.exterior&&w.id===o.wallId&&w.rooms.includes('living')))
      check(p.roof.type==='flat'&&left===A&&right===C&&bottom===D&&mm(bottom-top)===balconyDepth&&
        outside.length===3&&walls.length===4&&links.length===1&&links[0].type==='door'&&
        f.rooms.some(room=>room.id==='living'&&room.type==='living'),'Invalid balcony enclosure or access')
      check(rear&&apertures.length===1&&Object.entries(rearOpening(rear)).every(([key,value])=>
        apertures[0][key]===value),'Invalid balcony guard')
    }
    check(f.rooms.every(room=>{
      const [a,b,c,d]=bounds(room)
      return rectangle(room)&&a>=A&&b>=B&&c<=C&&d<=D
    }),'Rooms outside roof')
    check(Math.abs(area-(C-A)*(D-B))<.001,'Footprint mismatch')
    const expected=segments(f.rooms)
    check(expected.length===f.walls.length,'Wall count mismatch')
    const reached=new Set(),edges=[],links=[]
    for(const w of f.walls){
      check(['inside','outside'].every(k=>/^#[a-f0-9]{6}$/i.test(w[k])&&
        [undefined,'plain','bands','stone','brick','timber'].includes(w[k+'Finish'])),'Invalid surface')
      const ref=expected.find(v=>v.id===w.id)
      check(ref&&['a','b','rooms','exterior','height','thickness'].every(k=>JSON.stringify(w[k])===JSON.stringify(ref[k])),'Wall mismatch')
    }
    f.openings.forEach((o,i)=>{
      const w=f.walls.find(w=>w.id===o.wallId)
      check(w&&[o.offset,o.width,o.height,o.sill].every(Number.isFinite)&&['door','window'].includes(o.type)&&o.width>0&&o.height>0&&o.sill>=0&&o.sill+o.height<=w.height&&
        Math.min(o.offset,length(w)-o.offset)>=o.width/2+.08,'Invalid opening: '+o.id)
      check(!f.openings.slice(0,i).some(a=>a.wallId===o.wallId&&Math.abs(o.offset-a.offset)<(a.width+o.width)/2),'Overlapping openings')
      if(w&&o.type==='door'){
        check(o.sill===0&&o.height>=2&&o.width>=.85,'Door too small')
        links.push(w.rooms)
        if(w.exterior) reached.add(w.rooms[0])
        else edges.push(w.rooms)
      }
    })
    check(reached.size>=1&&JSON.stringify(links)===JSON.stringify(f.relationships),'Invalid door graph')
    if(f.rooms.some(room=>room.id==='hall2'))
      check(edges.some(edge=>edge.includes('hall')&&edge.includes('hall2')),'Disconnected passages')
    const suites=f.rooms.filter(room=>room.privateTo)
    check(new Set(suites.map(s=>s.privateTo)).size===r.attached&&suites.every(s=>
      s.type==='bathroom'&&f.rooms.some(b=>b.id===s.privateTo&&b.type==='bedroom')&&
      links.filter(pair=>pair.includes(s.id)).length===1&&
      edges.some(pair=>pair.includes(s.id)&&pair.includes(s.privateTo))),'Invalid private suite')
    for(let i=0;i<f.rooms.length;i++) for(const edge of edges) if(edge.some(id=>reached.has(id))) edge.forEach(id=>reached.add(id))
    check(f.rooms.every(a=>reached.has(a.id)),'Unreachable room')
    const zones=approaches(f)
    f.furniture.forEach((item,i)=>{
      check(!Object.hasOwn(item,'turns')||[0,1,2,3].includes(item.turns),'Invalid furniture rotation: '+item.id)
      const obstruction=zones.find(zone=>overlap(zone.area,box(item)))
      if(obstruction)errors.push(item.id+' obstructs doorway '+obstruction.id)
      const [a,b,c,d]=box(item)
      check([item.width,item.depth,item.x,item.z,item.height].every(Number.isFinite)&&item.height<=3&&item.width>0&&item.depth>0&&item.height>0&&f.rooms.some(room=>{
        const [l,t,h,k]=bounds(room)
        return room.type!=='balcony'&&a>=l+.09&&b>=t+.09&&c<=h-.09&&d<=k-.09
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

// Slide a rectangular room boundary and all its connected collinear pieces.
// Furniture is fixed in world coordinates. The caller reprices accepted edits.
export function movePartition(project,wallId,delta){
  const reject=message=>({project,errors:[message]})
  if(!Number.isFinite(delta)||!mm(delta))return reject('Enter a shift of at least 1 mm')
  const initial=validate(project)
  if(initial.length)return {project,errors:initial}
  const next=structuredClone(project), f=next.floors[0]
  const target=f.walls.find(w=>w.id===wallId)
  if(!target||target.exterior)return reject('Select an interior partition')
  const axis=target.a[0]===target.b[0]?0:1
  const line=target.a[axis], destination=mm(line+delta)
  const pieces=f.walls.filter(w=>w.a[axis]===line&&w.b[axis]===line)
  const rooms=new Set(target.rooms)
  // At a T junction, a single room side can meet several neighbouring rooms.
  // Opposite sides of an uninterrupted perpendicular wall are independent.
  let previous
  do{
    previous=rooms.size
    for(const w of pieces)if(w.rooms.some(id=>rooms.has(id))){
      if(w.exterior)return reject('The partition meets a fixed exterior edge')
      for(const id of w.rooms)rooms.add(id)
    }
  }while(rooms.size!==previous)
  for(const room of f.rooms){
    if(!rooms.has(room.id))continue
    for(const point of room.polygon)if(point[axis]===line)point[axis]=destination
    if(room.polygon[0][axis]>=room.polygon[2][axis])return reject('Shift crosses another wall')
    // Do not allow a large shift to jump over an item and change its room.
    const old=project.floors[0].rooms.find(r=>r.id===room.id)
    if(f.furniture.some(item=>overlap(box(item),bounds(old))&&!overlap(box(item),bounds(room))))
      return reject('Move furniture away from the partition first')
  }
  const rebuilt=new Map(segments(f.rooms).map(w=>[w.id,w]))
  if(rebuilt.size!==f.walls.length)return reject('Shift changes room adjacency')
  for(const wall of f.walls){
    const updated=rebuilt.get(wall.id)
    if(!updated)return reject('Shift changes room adjacency')
    const ratio=length(updated)/length(wall)
    for(const o of f.openings)if(o.wallId===wall.id)o.offset*=ratio
    wall.a=updated.a
    wall.b=updated.b
  }
  const errors=validate(next)
  return {project:errors.length?project:next,errors}
}

const sizes={
  bed:{width:1.1,depth:1.85,height:.5},
  sofa:{width:.85,depth:2,height:.8},
  counter:{width:.75,depth:1.85,height:.85}
}

// Try corners first, then positions along obstacle edges. This bounds the
// search by the number of objects instead of sampling a grid across the plot.
function freeSpot(room,size,floor,origin){
  const limits=bounds(room)
  const blockers=[...floor.furniture.filter(item=>item!==origin).map(box),...approaches(floor).map(z=>z.area)]
    .filter(area=>overlap(limits,area))
  function positions(axis,half){
    const margin=origin ? .090000001 : .1
    const min=limits[axis]+half+margin, max=limits[axis+2]-half-margin
    const gap=origin?1e-9:.02
    const values=new Set([min,max])
    if(origin)values.add(axis?origin.z:origin.x)
    for(const area of blockers){
      values.add(area[axis]-half-gap)
      values.add(area[axis+2]+half+gap)
    }
    return [...values].filter(n=>n>=min&&n<=max)
  }
  const xs=positions(0,size.width/2), zs=positions(1,size.depth/2)
  let nearest, best=Infinity
  for(const x of xs)for(const z of zs){
    const candidate=box({x,z,...size})
    if(blockers.some(area=>overlap(area,candidate)))continue
    if(!origin)return {x:mm(x),z:mm(z)}
    const distance=(x-origin.x)**2+(z-origin.z)**2
    if(distance<best){
      nearest={x,z}
      best=distance
    }
  }
  return nearest
}

export function addFurniture(project,roomId,type){
  const errors=validate(project)
  if(errors.length)return {project,errors}
  const floor=project.floors[0], room=floor.rooms.find(r=>r.id===roomId)
  if(!room)return {project,errors:['Select a room']}
  if(room.type==='balcony')return {project,errors:['Keep the balcony clear']}
  if(typeof type!=='string'||!Object.hasOwn(sizes,type))return {project,errors:['Unsupported furniture type']}
  if(floor.furniture.length>=200)return {project,errors:['Furniture limit reached']}
  const position=freeSpot(room,sizes[type],floor)
  if(!position)return {project,errors:['No clear spot found in this room']}
  const used=new Set([...floor.rooms,...floor.walls,...floor.openings,...floor.furniture].map(o=>o.id))
  let n=1
  while(used.has(type+'-'+n))n++
  const next=structuredClone(project)
  next.floors[0].furniture.push({id:type+'-'+n,type,...sizes[type],...position})
  const issues=validate(next)
  return {project:issues.length?project:next,errors:issues}
}

export function removeFurniture(project,id){
  const errors=validate(project)
  if(errors.length)return {project,errors}
  const index=project.floors[0].furniture.findIndex(item=>item.id===id)
  if(index<0)return {project,errors:['Select an existing furniture item']}
  const next=structuredClone(project)
  next.floors[0].furniture.splice(index,1)
  return {project:next,errors:[]}
}

// Positive turns run clockwise in the x-right, z-down plan. Width and depth
// remain world extents for 2D drawing, collision tests and snapshot restore.
export function rotateFurniture(project,id,step=1){
  if(step!==1&&step!==-1)return {project,errors:['Use a single quarter turn']}
  const errors=validate(project)
  if(errors.length)return {project,errors}
  const next=structuredClone(project), floor=next.floors[0]
  const item=floor.furniture.find(o=>o.id===id)
  if(!item)return {project,errors:['Select an existing furniture item']}
  const room=floor.rooms.find(r=>overlap(bounds(r),box(item)))
  const size={width:item.depth,depth:item.width}
  Object.assign(item,size,{turns:((item.turns??0)+step+4)%4})
  if(!validate(next).length)return {project:next,errors:[]}
  // Closest feasible point lies on a wall or obstacle boundary, projected
  // along one axis or at the intersection of two such boundaries.
  const position=freeSpot(room,size,floor,item)
  if(!position)return {project,errors:['No room to rotate this item']}
  Object.assign(item,position)
  const issues=validate(next)
  return {project:issues.length?project:next,errors:issues}
}
