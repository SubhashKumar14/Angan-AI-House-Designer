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

export function mount(container,project,onSelect=()=>{}) {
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
  const cube=new T.BoxGeometry(), foliage=new T.DodecahedronGeometry(.5)
  const palette=new Map(), faces=new Map(), solids=[], roofGroup=new T.Group()
  scene.add(roofGroup)
  const stripe = new T.DataTexture(new Uint8Array([190,190,190,255,...Array(7).fill([255,255,255,255]).flat()]),1,8)
  stripe.wrapT=T.RepeatWrapping
  stripe.repeat.y=12
  stripe.needsUpdate=true
  function material(key,color) {
    if(!palette.has(key)) palette.set(key,new T.MeshStandardMaterial({color,roughness:.84}))
    return palette.get(key)
  }
  function box(x,y,z,width,height,depth,color,parent=scene,geometry=cube) {
    const mesh = new T.Mesh(geometry,typeof color==='string'?material(color,color):color)
    mesh.scale.set(width,height,depth)
    mesh.position.set(x,y,z)
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  const ivory='#fff6e3', oak='#a26439', metal='#33454a', stone='#b6afa1'
  box(cx,-.22,cz,180,.24,180,'#d5dfcd').castShadow=false
  box(plot.width/2,-.1,plot.depth/2,plot.width,.08,plot.depth,'#a6b98d')
  box(cx,-.055,cz,w+.25,.1,d+.25,stone)
  for(const room of floor.rooms){
    const b=bounds(room.polygon)
    box(b.x,-.015,b.z,b.w,.03,b.d,/bath/i.test(room.type)?'#a9c5c0':'#eedcc1')
  }
  // Positive local Z is the interior face for clockwise perimeter segments.
  for(const wall of floor.walls) {
    const [inside,outside] = ['inside','outside'].map(side=>{
      const m=material(wall.id+':'+side,wall[side]||ivory)
      faces.set(wall.id+':'+side,m)
      return m
    })
    const mats=[inside,inside,inside,inside,inside,wall.exterior?outside:inside]
    for(const s of sections(wall,floor.openings)){
      const {x,z,angle,w,d,low,high,opening:o}=s, mid=(low+high)/2, height=high-low
      const group=new T.Group()
      group.position.set(x,0,z)
      group.rotation.y=angle
      scene.add(group)
      if(low<1.85 && (!o || o.type!=='door')) solids.push(s)
      if(!o){
        box(0,mid,0,w,height,d,mats,group).userData.wall=wall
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
        box(0,low,-.04,w+.17,.07,d+.18,stone,group)
      }else{
        box(0,high-.035,0,w,.07,d+.04,oak,group)
        if(wall.exterior){
          box(0,high+.23,-.59,w+1,.14,1.52,metal,group)
          box(0,-.047,-(z+.02)/2,w+.45,.04,z+.02,stone,group)
        }
      }
    }
  }
  box(cx,h+.09,cz,w+.6,.18,d+.6,metal,roofGroup)
  box(cx,h+.21,cz,w+.5,.08,d+.5,ivory,roofGroup)
  for(const sign of [-1,1]){
    box(cx,h+.46,cz+sign*d/2,w,.42,.15,ivory,roofGroup)
    box(cx+sign*w/2,h+.46,cz,.15,.42,d,ivory,roofGroup)
  }
  for(const a of project.assets??[]){
    if(a.type==='parking'){
      box(a.x,-.065,a.z,a.width,.05,a.depth,stone)
      for(let i=-1;i<=1;i+=2) box(a.x+i*a.width*.45,-.035,a.z,.06,.01,a.depth*.9,ivory)
    }else if(a.type==='garden'){
      box(a.x,-.04,a.z,a.width,.08,a.depth,'#77945a')
      const scale=Math.min(a.width,a.depth,2)
      for(let i=-1;i<=1;i++){
        const x=a.x+i*a.width*.32
        box(x,.55,a.z,.13,1.1,.13,oak)
        box(x,1.45+i*.2,a.z,scale*.76,scale,scale*.76,i?'#50754d':'#759955',scene,foliage)
      }
    }
  }
  for(const {x,z,width:w,height:y,depth:d,type} of floor.furniture??[]){
    solids.push({x,z,w,d,angle:0})
    const bed=type==='bed', sofa=type==='sofa'
    box(x,y*.38,z,w,y*.76,d,sofa?'#517b74':oak)
    box(x,y*.88,z,w,y*.24,d,sofa?'#79a59b':ivory)
    if(bed||sofa){
      box(x,y,z-d*.44,w,.57,d*.12,sofa?'#517b74':oak)
      for(const sign of [-1,1]) box(x+w*sign*.24,y+.09,z-d*.27,w*.4,.18,d*.23,ivory)
      if(bed) box(x,y+.02,z+d*.21,w+.015,.045,d*.58,'#73969e')
    }
  }
  const controls=new OrbitControls(camera,canvas)
  controls.maxPolarAngle=Math.PI*.49
  controls.minDistance=2
  controls.maxDistance=120
  const draw=()=>renderer.render(scene,camera)
  const keys=new Set(), events=new AbortController(), ray=new T.Raycaster()
  let down, roomId, frame, last, walking=false
  function orbit(){
    keys.clear()
    controls.enabled=true
    walking=false
    camera.fov=42
    const distance=Math.hypot(w,d)*1.23/Math.min(1,camera.aspect)+1
    camera.position.set(cx-distance*.48,1+distance*.32,cz-distance*.91)
    controls.target.set(cx,1,cz)
    camera.updateProjectionMatrix()
    controls.update()
    draw()
  }
  function guide(id){
    const room=floor.rooms.find(r=>r.id===id)??floor.rooms.find(r=>/living/i.test(r.type))??floor.rooms[0]
    const b=bounds(room.polygon)
    for(const u of [0,-.25,.25,-.38,.38]) for(const v of [0,-.25,.25,-.38,.38]){
      const x=b.x+u*b.w,z=b.z+v*b.d
      if(blocked(solids,x,z)) continue
      roomId=room.id
      walking=true
      controls.enabled=false
      camera.position.set(x,1.6,z)
      camera.rotation.set(-.15,Math.PI,0,'YXZ')
      camera.fov=73
      camera.updateProjectionMatrix()
      canvas.focus({preventScroll:true})
      draw()
      return true
    }
    return false
  }
  function step(now){
    frame=null
    if(!walking||!keys.size) return
    const f=keys.has('w')-keys.has('s'), r=keys.has('d')-keys.has('a')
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
  listen('blur',()=>keys.clear())
  listen('pointerdown',e=>{
    canvas.focus({preventScroll:true})
    if(walking) canvas.setPointerCapture(e.pointerId)
    down=[e.clientX,e.clientY]
  })
  listen('pointermove',e=>{
    if(!walking||!down||!e.buttons)return
    camera.rotation.y-=e.movementX*.005
    camera.rotation.x=clamp(camera.rotation.x-e.movementY*.005,-1.45,1.45)
    draw()
  })
  listen('pointercancel',()=>down=null)
  listen('pointerup',e=>{
    const start=down
    down=null
    if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>4)return
    const b=canvas.getBoundingClientRect()
    ray.setFromCamera({x:(e.clientX-b.left)*2/b.width-1,y:1-(e.clientY-b.top)*2/b.height},camera)
    const hit=ray.intersectObjects(scene.children).find(i=>roofGroup.visible||i.object.parent!==roofGroup)
    const wall=hit?.object.userData.wall
    if(wall) onSelect(wall.id,wall.exterior&&hit.face.materialIndex===5?'outside':'inside')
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
    orbit,guide,walk:()=>guide(),
    roof(visible){roofGroup.visible=visible;renderer.shadowMap.needsUpdate=true;draw()},
    paint(id,side,color,finish='plain'){
      const m=faces.get(id+':'+side)
      if(!m) return false
      m.color.set(color)
      m.map=finish==='bands'?stripe:null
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
      cube.dispose()
      foliage.dispose()
      stripe.dispose()
      palette.forEach(m=>m.dispose())
      renderer.dispose()
      canvas.remove()
    }
  }
}
