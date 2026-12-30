import {swatch,gable} from './finishes.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const clamp = T.MathUtils.clamp
const bounds = points => {
  const [x,z] = [0,1].map(i => points.map(p => p[i]))
  const w = Math.max(...x)-Math.min(...x), d = Math.max(...z)-Math.min(...z)
  return {x:Math.min(...x)+w/2,z:Math.min(...z)+d/2,w,d}
}

// One partition drives both solid geometry and eye-level collision.
export function sections(wall, openings) {
  const [x,z] = wall.a, dx = wall.b[0]-x, dz = wall.b[1]-z
  const length = Math.hypot(dx,dz), angle = -Math.atan2(dz,dx)
  const pieces = []
  function add(start,end,low,high,opening) {
    if(end-start < 1e-6 || high-low < 1e-6) return
    const t = (start+end)/2/length
    pieces.push({x:x+t*dx,z:z+t*dz,angle,w:end-start,d:wall.thickness,low,high,opening})
  }
  let cursor = 0
  for(const o of openings.filter(o=>o.wallId===wall.id).sort((a,b)=>a.offset-b.offset)) {
    const a = o.offset-o.width/2, b = a+o.width, sill = o.sill ?? 0
    add(cursor,a,0,wall.height)
    add(a,b,0,sill)
    add(a,b,sill,sill+o.height,o)
    add(a,b,sill+o.height,wall.height)
    cursor = b
  }
  add(cursor,length,0,wall.height)
  return pieces
}

export function blocked(solids,x,z) {
  return solids.some(s=>{
    const c=Math.cos(s.angle), t=Math.sin(s.angle), a=x-s.x, b=z-s.z
    return Math.abs(a*c-b*t)<s.w/2+.2 && Math.abs(a*t+b*c)<s.d/2+.2
  })
}

// Keep visibility switches (roof, door leaves) as independent batch roots.
// Transparent panes need individual sorting. Painted walls retain their IDs.
export function batchDetails(scene,switches) {
  scene.updateMatrixWorld(true)
  const groups=new Map(), batches=[]
  scene.traverse(mesh=>{
    if(!mesh.isMesh||mesh.isInstancedMesh||mesh.userData.wall||
       Array.isArray(mesh.material)||mesh.material.transparent)return
    let root=mesh.parent
    while(root!==scene&&!switches.has(root))root=root.parent
    const key=[root.id,mesh.geometry.id,mesh.material.id,mesh.castShadow,mesh.receiveShadow].join('/')
    if(!groups.has(key))groups.set(key,{root,items:[]})
    groups.get(key).items.push(mesh)
  })
  for(const {root,items} of groups.values()){
    if(items.length<2)continue
    const first=items[0], inverse=root.matrixWorld.clone().invert()
    const batch=new T.InstancedMesh(first.geometry,first.material,items.length)
    batch.castShadow=first.castShadow
    batch.receiveShadow=first.receiveShadow
    items.forEach((mesh,index)=>{
      batch.setMatrixAt(index,new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld))
      mesh.removeFromParent()
    })
    root.add(batch)
    batches.push(batch)
  }
  return batches
}

export function compactWall(geometry){
  // Five contiguous faces share inside paint. Keep index 5 for outside picks.
  const last=geometry.groups[5]
  geometry.clearGroups()
  geometry.addGroup(0,last.start,0)
  geometry.addGroup(last.start,last.count,5)
}

// The first room follows the clockwise wall direction, the second sees its back.
// Recompute from current geometry so partition edits never reuse old poses.
export function wallPose(floor,id,side,solids,aspect=1){
  const wall=floor.walls.find(w=>w.id===id)
  if(!wall||!['inside','outside'].includes(side))return null
  const back=side==='outside', sign=back?-1:1
  const external=back&&wall.exterior
  const room=floor.rooms.find(r=>r.id===wall.rooms[back?1:0])
  if(!external&&!room)return null
  const [ax,az]=wall.a, dx=wall.b[0]-ax, dz=wall.b[1]-az
  const width=Math.hypot(dx,dz)
  if(!width)return null
  const tx=ax+dx/2,tz=az+dz/2
  const b=external?null:bounds(room.polygon)
  const size=Math.max(wall.height,width/Math.max(.25,aspect))
  const ideal=size*.96+wall.thickness/2
  const limit=b?Math.min(ideal,(dx?b.d:b.w)-.32):ideal
  for(let distance=limit;distance>.32;distance-=.12){
    for(const shift of [0,-.14,.14,-.28,.28,-.42,.42]){
      const x=tx-sign*distance*dz/width+shift*dx
      const z=tz+sign*distance*dx/width+shift*dz
      if(b&&(Math.abs(x-b.x)>b.w/2-.25||Math.abs(z-b.z)>b.d/2-.25))continue
      if(blocked(solids,x,z))continue
      const fov=2*Math.atan(.56*size/(distance-wall.thickness/2))*180/Math.PI
      return {x,z,y:wall.height/2,yaw:Math.atan2(x-tx,z-tz),fov:clamp(fov,48,100)}
    }
  }
  return null
}

// Six independent, absolute transforms. Seeking backward never accumulates
// motion or changes the separate visibility of the roof and entry leaves.
export function positionStages(stages,progress,cx,cz,height){
  const value=Number.isFinite(progress)?clamp(progress,0,6):6
  stages.forEach((group,i)=>{
    const u=T.MathUtils.smoothstep(value,i,i+1)
    group.visible=u>0
    // Keep transforms invertible for raycasting even while hidden.
    const scale=Math.max(.0001,u)
    group.scale.set(1,1,1)
    group.position.set(0,0,0)
    if(i===0){
      // Spread the slab from its centre.
      group.scale.set(scale,1,scale)
      group.position.set(cx*(1-scale),0,cz*(1-scale))
    }else if(i===1||i===4){
      // Walls and planting rise from grade.
      group.scale.y=scale
    }else{
      // Lower fittings, furnishings and roof from above. Reveal their
      // thickness early, then move the rigid pieces into place.
      const thickness=Math.min(1,scale*4)
      const lift=i===5?1.6:i===3?height:.8
      const pivot=i===5?height:i===2?height/2:0
      group.scale.y=thickness
      group.position.y=lift*(1-u)+pivot*(1-thickness)
    }
  })
  return value
}

// Saved dimensions describe the axis-aligned footprint. Undo the swap for
// local modelling, then rotate the complete item around its plan centre.
export function furniturePlacement({x,z,width,depth,turns=0}){
  const group=new T.Group()
  group.position.set(x,0,z)
  group.rotation.y=-turns*Math.PI/2
  return {
    group,
    w:turns%2?depth:width,
    d:turns%2?width:depth,
    solid:{x,z,w:width,d:depth,angle:0}
  }
}

// Room visits frame the furnishing. Free walking starts facing the exit.
export function roomPose(room,floor,solids,visit){
  const b=bounds(room.polygon)
  const target=visit && floor.furniture?.find(item=>
    Math.abs(item.x-b.x)<b.w/2 && Math.abs(item.z-b.z)<b.d/2)
  let best
  for(const u of [0,-.25,.25,-.38,.38]) for(const v of [0,-.25,.25,-.38,.38]){
    const x=b.x+u*b.w,z=b.z+v*b.d
    if(blocked(solids,x,z))continue
    if(!target){
      const exit=floor.walls.filter(w=>w.rooms?.includes(room.id))
        .flatMap(w=>sections(w,floor.openings)).find(s=>s.opening?.type==='door')
      return {x,z,yaw:exit?Math.atan2(x-exit.x,z-exit.z):Math.PI,pitch:-.15}
    }
    const distance=Math.hypot(x-target.x,z-target.z)
    if(!best || distance>best.distance){
      best={x,z,distance,yaw:Math.atan2(x-target.x,z-target.z),
        pitch:-Math.atan2(1.6-(target.height??.6),distance)}
    }
  }
  return best
}

// Fit the near plot corners as well as the roof in a 42-degree perspective.
export function exteriorPose(plot,height,aspect){
  const target=new T.Vector3(plot.width/2,height*.31,plot.depth/2)
  const back=new T.Vector3(-.48,.39,-.91).normalize()
  const right=new T.Vector3(0,1,0).cross(back).normalize()
  const up=back.clone().cross(right)
  const limit=Math.tan(T.MathUtils.degToRad(21))*.91
  let distance=2
  for(const x of [-.45,plot.width+.45])for(const z of [-.45,plot.depth+.45])
    for(const y of [-.1,height]){
      const v=new T.Vector3(x,y,z).sub(target)
      const reach=Math.max(Math.abs(v.dot(right))/aspect,Math.abs(v.dot(up)))
      distance=Math.max(distance,v.dot(back)+reach/limit)
    }
  return {target,position:target.clone().addScaledVector(back,distance)}
}

// Large plots and portrait viewports can place the camera beyond 350 m.
export function orbitLimits(plot,distance){
  const maxDistance=Math.max(120,distance*1.25)
  return {maxDistance,far:Math.max(350,maxDistance+Math.hypot(plot.width,plot.depth)+10)}
}

export function mount(container,project,onSelect=()=>{},{batch=true}={}) {
  const floor = project.floors[0], plot = project.plot
  const {x:cx,z:cz,w,d} = bounds(project.roof.polygon)
  const h = Math.max(...floor.walls.map(s=>s.height))
  const renderer = new T.WebGLRenderer({antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none'
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','Home model. Drag to look, scroll to zoom.')
  container.append(canvas)
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42,1,.045,350)
  scene.background = new T.Color('#e7efef')
  scene.add(new T.HemisphereLight(0xfffaff,0xffebcf,1.85))
  const sun = new T.DirectionalLight(0xfff2de,2.5)
  sun.position.set(cx-7,15,cz-9)
  sun.target.position.set(cx,0,cz)
  sun.castShadow=true
  const radius = Math.hypot(w,d)*.7+2
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius,near:.2,far:50})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.025
  scene.add(sun,sun.target)
  const cushion=new RoundedBoxGeometry(1,1,1,2,.14)
  const cube=new T.BoxGeometry(), foliage=new T.DodecahedronGeometry(.5)
  const palette=new Map(), faces=new Map(), solids=[], roofGroup=new T.Group()
  const stages=Array.from({length:6},()=>new T.Group())
  const [slab,walls,openings,furniture,landscape,roofStage]=stages
  scene.add(...stages)
  roofStage.add(roofGroup)
  let layer=scene
  const textures=new Map(), parts=[], leaves=[], paths=[]
  function surface(name){
    if(!['bands','brick','timber','stone'].includes(name))return null
    if(!textures.has(name))textures.set(name,swatch(name))
    return textures.get(name)
  }
  function material(key,color) {
    if(!palette.has(key)) palette.set(key,new T.MeshStandardMaterial({color,roughness:.84}))
    return palette.get(key)
  }
  function box(x,y,z,width,height,depth,color,parent=layer,geometry=cube) {
    const mesh = new T.Mesh(geometry,typeof color==='string'?material(color,color):color)
    mesh.scale.set(width,height,depth)
    mesh.position.set(x,y,z)
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  const ivory='#fff6e3', oak='#a26439', metal='#33454a', stone='#b6afa1'
  box(plot.width/2,-.22,plot.depth/2,plot.width+180,.24,plot.depth+180,'#d5dfcd').castShadow=false
  box(plot.width/2,-.1,plot.depth/2,plot.width,.08,plot.depth,'#a6b98d')
  layer=slab
  box(cx,-.055,cz,w+.25,.1,d+.25,stone)
  for(const room of floor.rooms){
    const b=bounds(room.polygon)
    box(b.x,-.015,b.z,b.w,.03,b.d,/bath/i.test(room.type)?'#a9c5c0':'#eedcc1')
  }
  // Positive local Z is the interior face for clockwise perimeter segments.
  for(const wall of floor.walls) {
    const [inside,outside] = ['inside','outside'].map(side=>{
      const m=material(wall.id+':'+side,wall[side]||ivory)
      m.map=surface(wall[side+'Finish'])
      faces.set(wall.id+':'+side,m)
      return m
    })
    const mats=[inside,inside,inside,inside,inside,outside]
    for(const s of sections(wall,floor.openings)){
      const {x,z,angle,w,d,low,high,opening:o}=s, mid=(low+high)/2, height=high-low
      const group=new T.Group()
      group.position.set(x,0,z)
      group.rotation.y=angle
      const stage=o?openings:walls
      stage.add(group)
      if(low<1.85 && (!o || o.type!=='door')) solids.push(s)
      if(!o){
        // Map by metres along each wall, including across doors and windows.
        const geom=cube.clone(), uv=geom.attributes.uv
        const offset=Math.hypot(x-wall.a[0],z-wall.a[1])-w/2
        for(let i=0;i<uv.count;i++){
          const u=i>=20?1-uv.getX(i):uv.getX(i)
          uv.setXY(i,offset+u*w,low+uv.getY(i)*height)
        }
        if(batch)compactWall(geom)
        parts.push(geom)
        box(0,mid,0,w,height,d,mats,group,geom).userData.wall=wall
        if(wall.exterior && low===0 && height>.22)
          box(0,.095,-d/2-.018,w,.19,.036,'#817768',group)
        continue
      }
      if(o.open) continue
      const window=o.type==='window', frame=window?metal:oak
      for(const sign of [-1,1]){
        box(sign*(w/2-.03),mid,0,.06,height,d+.04,frame,group)
        if(window) box(0,mid+sign*(height/2-.03),0,w,.06,d+.04,frame,group)
      }
      if(window){
        const glass=material('glass','#87c8da')
        Object.assign(glass,{transparent:true,opacity:.48,depthWrite:false})
        box(0,mid,0,w,height,.012,glass,group).castShadow=false
        box(0,mid,0,.04,height,.05,metal,group)
        box(0,high+.09,-.12,w+.32,.085,.49,ivory,group)
        if(wall.exterior){
          for(const sign of [-1,1])
            box(sign*(w/2+.035),mid,-d/2-.055,.07,height+.1,.11,ivory,group)
          box(0,high+.035,-.33,w+.34,.06,.08,metal,group)
        }
        box(0,low,-.04,w+.17,.07,d+.18,stone,group)
      }else{
        box(0,high-.035,0,w,.07,d+.04,oak,group)
        // Close the entry in elevation views and clear the opening during navigation.
        if(wall.exterior){
          paths.push([x-w/2-.28,x+w/2+.28])
          const leaf=new T.Group()
          group.add(leaf)
          leaves.push(leaf)
          box(0,mid,0,w-.1,high-.09,.055,oak,leaf)
          for(let i=1;i<9;i++)box(0,i*high/9,-.032,w-.11,.014,.012,'#603e27',leaf)
          box(w*.31,1.05,-.07,.038,.49,.055,metal,leaf)
          for(const sign of [-1,1]){
            box(sign*(w/2+.085),high/2,-d/2-.045,.17,high,.085,metal,group)
            box(sign*(w/2+.085),1.62,-d/2-.1,.08,.32,.045,'#ffe2a2',group)
          }
          const reach=Math.min(1.52,z)
          for(let i=-4;i<=4;i++)box(i*.2,high+.14,-reach*.4,.1,.065,reach*.87,oak,group)
          box(0,high+.23,-reach*.4,w+1,.14,reach,metal,group)
          if(Math.abs(angle)<1e-6 && z>.2){
            const count=Math.min(40,Math.ceil(z/.57)), stride=z/count
            for(let i=0;i<count;i++)
              box(0,-.033,-(i+.5)*stride,w+.45,.052,stride-.024,i%2?stone:'#c6bdad',group)
            for(const sign of [-1,1])
              box(sign*(w/2+.245),-.033,-z/2,.04,.05,z,metal,group)
          }else box(0,-.047,-(z+.02)/2,w+.45,.04,z+.02,stone,group)
        }
      }
    }
  }
  if(project.roof.type==='gable'){
    box(cx,h-.025,cz,w,.05,d,ivory,roofGroup)
    parts.push(gable(box,roofGroup,cx,cz,h,w,d,project.roof.rise))
  }else{
    box(cx,h+.09,cz,w+.6,.18,d+.6,metal,roofGroup)
    box(cx,h+.21,cz,w+.5,.08,d+.5,ivory,roofGroup)
    for(const sign of [-1,1]){
      box(cx,h+.46,cz+sign*d/2,w,.42,.15,ivory,roofGroup)
      box(cx+sign*w/2,h+.46,cz,.15,.42,d,ivory,roofGroup)
      box(cx,h+.69,cz+sign*d/2,w+.2,.05,.22,stone,roofGroup)
      box(cx+sign*w/2,h+.69,cz,.22,.05,d+.2,stone,roofGroup)
    }
  }
  layer=landscape
  if(project.requirements.property!=='apartment'){
    for(const edge of [.06,plot.width-.06]){
      box(edge,.31,plot.depth/2,.12,.74,plot.depth,ivory)
      box(edge,.71,plot.depth/2,.16,.06,plot.depth,metal)
    }
    box(plot.width/2,.31,plot.depth-.06,plot.width,.74,.12,ivory)
    // Keep gaps for every entry path and parking bay.
    for(const a of project.assets)if(a.type==='parking')paths.push([a.x-a.width/2-.1,a.x+a.width/2+.1])
    let edge=0
    for(const [left,right] of [...paths.sort((a,b)=>a[0]-b[0]),[plot.width,plot.width]]){
      const span=left-edge, x=(left+edge)/2
      if(span>.42){
        box(x,.14,.1,span,.4,.15,ivory)
        for(let j=0;j<4;j++)box(x,.39+j*.105,.1,span,.067,.07,oak)
        for(const end of [edge+.09,left-.09]){
          box(end,.4,.1,.18,.92,.2,metal)
          box(end,.9,.1,.16,.09,.16,'#ffe2a2')
        }
        solids.push({x,z:.1,w:span,d:.2,angle:0})
      }
      edge=Math.max(edge,right)
    }
  }
  for(const a of project.assets??[]){
    if(a.type==='parking'){
      const rows=Math.min(24,Math.ceil(a.depth/.63)), step=a.depth/rows
      box(a.x,-.065,a.z,a.width,.05,a.depth,'#807e77')
      for(let row=0;row<rows;row++)for(let col=-1;col<=1;col++)
        box(a.x+col*a.width/3,-.033,a.z-a.depth/2+(row+.5)*step,
          Math.max(.001,a.width/3-.015),.014,Math.max(.001,step-.015),(row+col)%2?stone:'#bfb9ae')
      for(let i=-1;i<=1;i+=2) box(a.x+i*a.width*.45,-.019,a.z,.06,.01,a.depth*.9,ivory)
    }else if(a.type==='garden'){
      box(a.x,-.04,a.z,a.width,.08,a.depth,'#77945a')
      const scale=Math.min(a.width,a.depth,2)
      if(scale<.3)continue
      for(let i=-1;i<=1;i++){
        const x=a.x+i*a.width*.32
        solids.push({x,z:a.z,w:.16,d:.16,angle:0})
        box(x,.55,a.z,.13,1.1,.13,oak)
        const crown=Math.min(scale*.68,a.width*.35)
        for(const sign of [-1,1])
          box(x,1.28+i*.17,a.z+sign*scale*.13,crown,scale*.7,scale*.55,
            sign===1?'#477348':'#68914d',landscape,foliage)
        box(x,1.72+i*.17,a.z,crown*.85,scale*.58,scale*.53,'#85a554',landscape,foliage)
      }
      for(const sign of [-1,1]){
        box(a.x,.018,a.z+sign*(a.depth/2-.045),a.width,.095,.09,stone)
        box(a.x+sign*(a.width/2-.045),.018,a.z,.09,.095,a.depth-.18,stone)
        if(a.depth>2)for(let i=-2;i<=2;i++)
          box(a.x+i*a.width*.17,.15,a.z+sign*(a.depth/2-.34),.45,.45,.47,
            i%2?'#578353':'#93a94c',landscape,foliage)
      }
    }
  }
  for(const item of floor.furniture??[]){
    const {group,w,d,solid}=furniturePlacement(item)
    const {height:y,type}=item
    const x=0,z=0
    furniture.add(group)
    layer=group
    solids.push(solid)
    const pad=(...args)=>box(...args,group,cushion)
    const walnut='#73452e', linen='#e8d9bf', teal='#426d69'
    if(type==='bed'||type==='sofa'){
      for(const i of [-1,1])for(const j of [-1,1])
        box(i*w*.41,y*.07,j*d*.44,w*.08,y*.14,d*.045,walnut)
    }
    if(type==='sofa'){
      // The long local axis spans the seats. Turning the parent rotates every detail.
      box(0,y*.24,0,w*.96,y*.2,d*.98,teal)
      for(const sign of [-1,1]){
        pad(0,y*.49,sign*d*.445,w,y*.45,d*.11,teal)
        pad(w*.1,y*.435,sign*d*.195,w*.79,y*.19,d*.382,'#7ba29b')
        pad(-w*.355,y*.65,sign*d*.195,w*.27,y*.69,d*.385,teal)
        pad(-w*.14,y*.7,sign*d*.265,w*.15,y*.37,d*.18,sign===1?'#cb7952':linen)
      }
    }else if(type==='bed'){
      box(0,y*.34,0,w,y*.4,d,walnut)
      box(0,y*.99,-d*.474,w,y*1.65,d*.052,walnut)
      pad(0,y*1.32,-d*.435,w*.94,y*.87,d*.028,linen)
      pad(0,y*.74,d*.025,w*.98,y*.4,d*.94,ivory)
      pad(0,y*1.07,-d*.294,w*.79,y*.28,d*.19,ivory)
      pad(0,y*.99,d*.159,w,y*.16,d*.68,'#698997')
      pad(0,y*1.1,-d*.137,w,y*.08,d*.08,'#b3cacf')
      pad(0,y*1.1,d*.315,w,y*.08,d*.15,'#ce8456')
    }else if(type==='counter'){
      box(0,y*.06,0,w*.82,y*.12,d*.93,walnut)
      box(0,y*.51,0,w*.90,y*.78,d*.97,walnut)
      for(const sign of [-1,1])for(const j of [-1,0,1]){
        box(sign*w*.468,y*.51,j*d*.32,w*.036,y*.764,d*.31,oak)
        box(sign*w*.49,y*.8,j*d*.32,w*.02,y*.025,d*.14,metal)
      }
      box(0,y*.95,0,w,y*.1,d,ivory)
      box(x,y+.01,z-d*.23,w*.66,.025,d*.31,metal)
      box(x,y+.03,z-d*.23,w*.54,.02,d*.23,stone)
      box(x-w*.38,y+.15,z-d*.23,.04,.3,.04,metal)
      box(x-w*.23,y+.3,z-d*.23,w*.35,.04,.04,metal)
      box(x,y+.025,z+d*.24,w*.78,.04,d*.32,metal)
      for(const sign of [-1,1])box(x+w*sign*.19,y+.05,z+d*.24,w*.21,.01,d*.1,stone)
    }else{
      box(x,y*.38,z,w,y*.76,d,oak)
      box(x,y*.88,z,w,y*.24,d,ivory)
    }
  }
  const batches=batch?batchDetails(scene,new Set([...stages,roofGroup,...leaves])):[]
  const controls=new OrbitControls(camera,canvas)
  controls.maxPolarAngle=Math.PI*.49
  controls.minDistance=2
  controls.maxDistance=120
  const draw=()=>renderer.render(scene,camera)
  const keys=new Set(), events=new AbortController(), ray=new T.Raycaster()
  let stick, look, down, roomId, frame, last, walking=false, inspecting=false
  function orbit(elevated=false,framePlot=false){
    keys.clear()
    stick=look=down=null
    controls.enabled=true
    walking=false
    inspecting=false
    leaves.forEach(leaf=>leaf.visible=true)
    renderer.shadowMap.needsUpdate=true
    camera.fov=42
    const span=framePlot?Math.hypot(plot.width,plot.depth):Math.hypot(w,d)
    const distance=span*1.42/Math.min(1,camera.aspect)+1
    const x=framePlot?plot.width/2:cx, z=framePlot?plot.depth/2:cz
    if(elevated){
      camera.position.set(x-distance*.17,1+distance*.97,z-distance*.26)
      controls.target.set(x,1,z)
    }
    else{
      const pose=exteriorPose(plot,h+(project.roof.rise??1.1)+.2,camera.aspect)
      camera.position.copy(pose.position)
      controls.target.copy(pose.target)
    }
    const limits=orbitLimits(plot,camera.position.distanceTo(controls.target))
    controls.maxDistance=limits.maxDistance
    camera.far=limits.far
    camera.updateProjectionMatrix()
    controls.update()
    draw()
  }
  function focusWall(id,side){
    const pose=wallPose(floor,id,side,solids,camera.aspect)
    if(!pose)return false
    keys.clear()
    stick=look=down=null
    inspecting=true
    walking=false
    controls.enabled=false
    leaves.forEach(leaf=>leaf.visible=true)
    renderer.shadowMap.needsUpdate=true
    camera.position.set(pose.x,pose.y,pose.z)
    camera.rotation.set(0,pose.yaw,0,'YXZ')
    camera.fov=pose.fov
    camera.updateProjectionMatrix()
    canvas.focus({preventScroll:true})
    draw()
    return true
  }
  function guide(id){
    const room=floor.rooms.find(r=>r.id===id)??floor.rooms.find(r=>/living/i.test(r.type))??floor.rooms[0]
    const pose=roomPose(room,floor,solids,!!id)
    if(!pose)return false
    const {x,z,yaw,pitch}=pose
    roomId=id
    inspecting=false
    walking=true
    leaves.forEach(leaf=>leaf.visible=false)
    renderer.shadowMap.needsUpdate=true
    controls.enabled=false
    camera.position.set(x,1.6,z)
    camera.rotation.set(pitch,yaw,0,'YXZ')
    camera.fov=73
    camera.updateProjectionMatrix()
    canvas.focus({preventScroll:true})
    draw()
    return true
  }
  function step(now){
    frame=null
    if(!walking||(!keys.size&&!stick?.active)) return
    const f=keys.has('w')-keys.has('s')+(stick?.f||0), r=keys.has('d')-keys.has('a')+(stick?.r||0)
    const length=Math.min(.05,(now-last)/1000)*2/Math.max(1,Math.hypot(f,r))
    const a=camera.rotation.y, p=camera.position
    const x=p.x+length*(r*Math.cos(a)-f*Math.sin(a))
    const z=p.z-length*(r*Math.sin(a)+f*Math.cos(a))
    if(x>.2&&x<plot.width-.2&&!blocked(solids,x,p.z)) p.x=x
    if(z>.2&&z<plot.depth-.2&&!blocked(solids,p.x,z)) p.z=z
    last=now
    draw()
    frame=requestAnimationFrame(step)
  }
  function listen(event,fn){canvas.addEventListener(event,fn,{signal:events.signal})}
  listen('keydown',e=>{
    if(inspecting&&e.key==='Escape')return orbit()
    if(!walking||e.ctrlKey||e.metaKey||e.altKey) return
    const k=e.key.toLowerCase()
    if(k==='escape') orbit()
    if(k==='r') guide(roomId)
    if(['w','a','s','d'].includes(k)){
      e.preventDefault()
      keys.add(k)
      if(!frame){last=performance.now();frame=requestAnimationFrame(step)}
    }
  })
  listen('keyup',e=>keys.delete(e.key.toLowerCase()))
  listen('blur',()=>{keys.clear();stick=look=down=null})
  listen('pointerdown',e=>{
    canvas.focus({preventScroll:true})
    if(walking||inspecting){
      canvas.setPointerCapture(e.pointerId)
      if(walking&&e.pointerType==='touch'&&e.offsetX<canvas.clientWidth/3){
        stick={id:e.pointerId,x:e.clientX,y:e.clientY}
        return
      }
      look={id:e.pointerId,x:e.clientX,y:e.clientY}
    }
    down=[e.clientX,e.clientY]
  })
  listen('pointermove',e=>{
    if(!walking&&!inspecting)return
    if(stick?.id===e.pointerId){
      stick.f=(stick.y-e.clientY)/48
      stick.r=(e.clientX-stick.x)/48
      stick.active=Math.hypot(stick.f,stick.r)>.12
      if(!stick.active)stick.r=stick.f=0
      if(!frame){last=performance.now();frame=requestAnimationFrame(step)}
    }else if(look?.id===e.pointerId){
      camera.rotation.y-=(e.clientX-look.x)*.005
      camera.rotation.x=clamp(camera.rotation.x-(e.clientY-look.y)*.005,-1.45,1.45)
      look.x=e.clientX
      look.y=e.clientY
      draw()
    }
  })
  listen('pointercancel',()=>stick=look=down=null)
  listen('pointerup',e=>{
    if(stick?.id===e.pointerId){stick=null;return}
    look=null
    const start=down
    down=null
    if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>4)return
    const b=canvas.getBoundingClientRect()
    ray.setFromCamera({x:(e.clientX-b.left)*2/b.width-1,y:1-(e.clientY-b.top)*2/b.height},camera)
    const hit=ray.intersectObjects(scene.children).find(({object})=>{
      for(let node=object;node;node=node.parent)if(!node.visible)return false
      return true
    })
    const wall=hit?.object.userData.wall
    if(wall) onSelect(wall.id,hit.face.materialIndex===5?'outside':'inside')
  })
  const resize=()=>{
    const width=Math.max(container.clientWidth,1),height=Math.max(container.clientHeight,1)
    renderer.setSize(width,height,false)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    draw()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(container)
  renderer.shadowMap.needsUpdate=true
  resize()
  orbit()
  controls.addEventListener('change',draw)
  return {
    orbit,guide,focusWall,walk:()=>guide(),
    assemble(progress){
      const value=positionStages(stages,progress,cx,cz,h)
      renderer.shadowMap.needsUpdate=true
      draw()
      return value
    },
    stats(){
      const {calls,triangles}=renderer.info.render
      const {geometries,textures}=renderer.info.memory
      return {calls,triangles,geometries,textures,batches:batches.length,
        instances:batches.reduce((total,m)=>total+m.count,0)}
    },
    roof(visible){
      if(roofGroup.visible===visible)return
      roofGroup.visible=visible
      renderer.shadowMap.needsUpdate=true
      draw()
    },
    paint(id,side,color,finish='plain'){
      const m=faces.get(id+':'+side)
      if(!m) return false
      m.color.set(color)
      m.map=surface(finish)
      m.needsUpdate=true
      draw()
      return true
    },
    dispose(){
      cancelAnimationFrame(frame)
      observer.disconnect()
      events.abort()
      controls.dispose()
      sun.shadow.dispose()
      batches.forEach(m=>m.dispose())
      cushion.dispose()
      cube.dispose()
      foliage.dispose()
      textures.forEach(t=>t.dispose())
      parts.forEach(g=>g.dispose())
      palette.forEach(m=>m.dispose())
      renderer.dispose()
      canvas.remove()
    }
  }
}
