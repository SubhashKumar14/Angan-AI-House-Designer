import test from 'node:test'
import assert from 'node:assert/strict'
import {sections,blocked,roomPose,exteriorPose} from './view.js'

const wall={a:[0,0],b:[5,0],height:3,thickness:.2,id:'a'}
const door={type:'door',height:2.1,width:1,offset:2,wallId:'a'}
const win={type:'window',height:1,width:1,sill:1,offset:4,wallId:'a'}
test('walls retain lintels, sill and proper framing area',()=>{
  const parts=sections(wall,[win,door])
  const area=parts.filter(p=>!p.opening).reduce((n,p)=>n+p.w*(p.high-p.low),0)
  assert.ok(Math.abs(area-11.9)<1e-8)
})
test('passage clears a 40 cm body but windows and jambs block',()=>{
  for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const parts=sections({...wall,b:[5*a,5*b]},[door,win]).filter(p=>p.low<1.85 && p.opening?.type!=='door')
    assert.equal(blocked(parts,2*a,2*b),false)
    assert.equal(blocked(parts,4*a,4*b),true)
    assert.equal(blocked(parts,1.6*a,1.6*b),true)
  }
})

import {swatch,gable} from './finishes.js'
test('four repeatable procedural finishes differ',()=>{
  const patterns=['brick','timber','stone','bands'].map(kind=>{
    const pixels=swatch(kind).image.data
    assert.deepEqual(pixels,swatch(kind).image.data)
    return pixels
  })
  for(const [i,p] of patterns.entries()) for(const q of patterns.slice(i+1))assert.notDeepEqual(p,q)
})
test('gable spans footprint with specified rise and mirrored slopes',()=>{
  const slopes=[]
  const panel=gable((...args)=>{
    const mesh={rotation:{}}
    if(args[6]==='#954c37') slopes.push(mesh)
    return mesh
  },{},6,5,3,8,9,1.1)
  panel.computeBoundingBox()
  assert.equal(panel.boundingBox.min.x,-4)
  assert.equal(panel.boundingBox.max.x,4)
  assert.ok(Math.abs(panel.boundingBox.max.y-1.1)<1e-6)
  assert.equal(slopes.length,2)
  assert.equal(slopes[0].rotation.z,-slopes[1].rotation.z)
})

import * as T from 'three'
import {batchDetails,compactWall} from './view.js'

test('instancing preserves transformed picks, shadows and independently hidden groups',()=>{
  const scene=new T.Scene(), roof=new T.Group(), frame=new T.Group()
  scene.add(roof,frame)
  frame.rotation.y=Math.PI/2
  roof.position.y=4
  const box=new T.BoxGeometry(), material=new T.MeshBasicMaterial()
  const pane=new T.MeshBasicMaterial({transparent:true})
  for(const root of [frame,roof])for(const x of [1,3]){
    const item=new T.Mesh(box,material)
    item.castShadow=true
    item.position.x=x
    root.add(item)
  }
  const window=new T.Mesh(box,pane)
  const wall=new T.Mesh(box,material)
  wall.userData.wall={id:'independent'}
  scene.add(window,wall)
  const batches=batchDetails(scene,new Set([roof]))
  scene.updateMatrixWorld(true)
  assert.equal(batches.length,2)
  assert.equal(window.parent,scene)
  assert.equal(wall.parent,scene)
  assert.equal(roof.children[0].count,2)
  assert.ok(batches.every(b=>b.castShadow))
  const ray=new T.Raycaster(new T.Vector3(0,2,-3),new T.Vector3(0,-1,0))
  assert.equal(ray.intersectObjects(batches)[0].instanceId,1)
  const overhead=new T.Raycaster(new T.Vector3(3,8,0),new T.Vector3(0,-1,0))
  assert.equal(overhead.intersectObjects(batches)[0].distance,3.5)
})

test('two wall draws retain original inside and outside picks',()=>{
  const box=new T.BoxGeometry()
  compactWall(box)
  assert.equal(box.groups.length,2)
  const mesh=new T.Mesh(box,Array(6).fill(new T.MeshBasicMaterial()))
  for(const z of [-2,2]){
    const ray=new T.Raycaster(new T.Vector3(0,0,z),new T.Vector3(0,0,-Math.sign(z)))
    assert.equal(ray.intersectObject(mesh)[0].face.materialIndex,z<0?5:0)
  }
})

import {wallPose} from './view.js'
function divider(z){
  return {
    walls:[{...wall,a:[0,z],b:[5,z],rooms:['a','b']}],
    rooms:[{id:'a',polygon:[[0,z],[5,z],[5,8],[0,8]]},
      {id:'b',polygon:[[0,0],[5,0],[5,z],[0,z]]}]
  }
}
test('inspection uses correct room after partition movement and avoids furniture',()=>{
  for(const z of [2,5]){
    const floor=divider(z)
    const inside=wallPose(floor,'a','inside',[])
    const outside=wallPose(floor,'a','outside',[])
    assert.ok(inside.z>z&&inside.z<8&&outside.z<z&&outside.z>0)
    assert.equal(inside.yaw,0)
    assert.equal(Math.abs(outside.yaw),Math.PI)
    const furniture=[{x:inside.x,z:inside.z,w:1,d:1,angle:0}]
    const shifted=wallPose(floor,'a','inside',furniture)
    assert.equal(blocked(furniture,shifted.x,shifted.z),false)
    assert.ok(shifted.z>z)
  }
})
test('exterior and unavailable wall inspection',()=>{
  const floor={walls:[{...wall,exterior:true,rooms:['a']}],rooms:[]}
  assert.ok(wallPose(floor,'a','outside',[]).z<0)
  assert.equal(wallPose(floor,'removed','outside',[]),null)
  const solid={x:2.5,z:4,w:10,d:10,angle:0}
  assert.equal(wallPose(divider(3),'a','inside',[solid]),null)
})

import {positionStages} from './view.js'

test('assembly seeks continuously, clamps endpoints and preserves independent visibility',()=>{
  const stages=Array.from({length:6},()=>new T.Group())
  const roof=new T.Group()
  stages[5].add(roof)
  roof.visible=false
  const seek=t=>positionStages(stages,t,5,9,3)
  assert.equal(seek(-2),0)
  assert.ok(stages.every(stage=>!stage.visible))
  for(let i=0;i<6;i++){
    seek(i+.5)
    assert.deepEqual(stages.map(g=>g.visible),stages.map((_,j)=>j<=i))
    stages[i].updateMatrix()
    assert.ok(!stages[i].matrix.equals(new T.Matrix4()))
  }
  seek(.5)
  assert.equal(stages[0].scale.x,.5)
  assert.equal(stages[0].position.z,4.5)
  seek(1.5)
  assert.equal(stages[1].scale.y,.5)
  assert.equal(seek(9),6)
  assert.ok(!roof.visible)
  for(const g of stages){
    g.updateMatrix()
    assert.ok(g.visible&&g.matrix.equals(new T.Matrix4()))
  }
})

test('instancing follows assembly layer motion without crossing stages',()=>{
  const scene=new T.Scene(), stages=Array.from({length:6},()=>new T.Group())
  scene.add(...stages)
  const cube=new T.BoxGeometry(), paint=new T.MeshBasicMaterial()
  for(const layer of stages)layer.add(new T.Mesh(cube,paint),new T.Mesh(cube,paint))
  const batches=batchDetails(scene,new Set(stages))
  assert.equal(batches.length,6)
  positionStages(stages,2.5,5,9,3)
  scene.updateMatrixWorld(true)
  assert.equal(batches[2].matrixWorld.elements[13],.4)
  assert.equal(batches[1].matrixWorld.elements[13],0)
})

import {furniturePlacement} from './view.js'

test('quarter turns preserve local proportions and rotate asymmetric details clockwise',()=>{
  const item={x:3,z:5,width:1,depth:2}
  const heads=[[3,4],[4,5],[3,6],[2,5]]
  for(const turns of [0,1,2,3]){
    const dimensions=turns%2?{width:2,depth:1}:{}
    const {group,w,d,solid}=furniturePlacement({...item,...dimensions,turns})
    assert.deepEqual([w,d],[1,2])
    const head=group.localToWorld(new T.Vector3(0,0,-d/2))
    assert.deepEqual([head.x,head.z],heads[turns])
    assert.equal(blocked([solid],3.9,5),Boolean(turns%2))
    assert.equal(blocked([solid],3,5.9),!Boolean(turns%2))
  }
  const legacy=furniturePlacement(item)
  assert.ok(legacy.group.rotation.y===0)
  assert.deepEqual([legacy.w,legacy.d],[1,2])
})

test('batched furniture retains quarter turn as its assembly layer rises',()=>{
  const scene=new T.Scene(), stages=Array.from({length:6},()=>new T.Group())
  scene.add(...stages)
  const cube=new T.BoxGeometry(), paint=new T.MeshBasicMaterial()
  for(const turns of [1,3]){
    const {group}=furniturePlacement({x:3,z:5,width:2,depth:1,turns})
    const detail=new T.Mesh(cube,paint)
    detail.position.z=-.8
    group.add(detail)
    stages[3].add(group)
  }
  const [batch]=batchDetails(scene,new Set(stages))
  for(const t of [3.5,4]){
    positionStages(stages,t,5,9,3)
    scene.updateMatrixWorld(true)
    for(const i of [0,1]){
      const matrix=new T.Matrix4()
      batch.getMatrixAt(i,matrix)
      const point=new T.Vector3().applyMatrix4(matrix).applyMatrix4(batch.matrixWorld)
      assert.ok(Math.abs(point.x-(i?2.2:3.8))<1e-5)
      assert.equal(point.y,t===4?0:1.5)
      assert.equal(point.z,5)
    }
  }
})

test('guided visits frame furniture from a clear position and preserve free walk',()=>{
  const room={id:'bed1',polygon:[[0,0],[4,0],[4,4],[0,4]]}
  const target={x:1,z:1,height:.5}
  const floor={walls:[],furniture:[{x:6,z:1},target]}
  const solids=[{x:3.52,z:3.52,w:.5,d:.5,angle:0}]
  const pose=roomPose(room,floor,solids,true)
  assert.ok(!blocked(solids,pose.x,pose.z))
  assert.ok(pose.distance>3)
  assert.equal(pose.yaw,Math.atan2(pose.x-1,pose.z-1))
  assert.ok(Math.abs(1.6+pose.distance*Math.tan(pose.pitch)-target.height)<1e-6)
  const walk=roomPose(room,floor,solids,false)
  assert.equal(walk.x,2)
  assert.deepEqual(roomPose(room,{walls:[]},solids,true),walk)
  assert.equal(roomPose(room,floor,[{x:2,z:2,w:4,d:4,angle:0}],true),undefined)
})

test('initial exterior keeps the complete plot and roof inside the viewport',()=>{
  for(const [width,depth] of [[12.192,18.288],[8,24],[24,10]])
    for(const aspect of [.65,1,1.4,2]){
      const camera=new T.PerspectiveCamera(42,aspect,.045,350)
      const {position,target}=exteriorPose({width,depth},5,aspect)
      camera.position.copy(position)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      for(const x of [-.45,width+.45])for(const z of [-.45,depth+.45])
        for(const y of [-.1,5]){
          const point=new T.Vector3(x,y,z).project(camera)
          assert.ok(Math.abs(point.x)<.92 && Math.abs(point.y)<.92 && Math.abs(point.z)<1)
        }
    }
})

import {orbitLimits} from './view.js'
test('large plots remain in front of the far plane in portrait orbit',()=>{
  const plot={width:200,depth:200}
  const {target,position}=exteriorPose(plot,5,.65)
  const distance=position.distanceTo(target)
  assert.ok(distance>350)
  const {far,maxDistance}=orbitLimits(plot,distance)
  assert.ok(maxDistance>=distance)
  const camera=new T.PerspectiveCamera(42,.65,.045,far)
  camera.position.copy(position).sub(target).setLength(maxDistance).add(target)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  for(const x of [0,200])for(const z of [0,200]){
    assert.ok(new T.Vector3(x,0,z).project(camera).z<1)
  }
})

import {keralaStyle,shadeWindow,floorMap} from './finishes.js'
import {walkStep} from './view.js'

test('traditional sash and modern screen use different geometry for the same opening',()=>{
  assert.ok(keralaStyle('Kerala')&&keralaStyle('traditional'))
  assert.ok(!keralaStyle('modern')&&!keralaStyle())
  function windows(style){
    const shapes=[]
    shadeWindow((...args)=>{
      shapes.push(args)
      return {rotation:{}}
    },{},1.5,.18,.9,2.2,style)
    return shapes
  }
  assert.ok(windows(true).length>windows(false).length)
  const floor=floorMap(4,4,false)
  const value=(i,j)=>floor.image.data[4*(256*j+i)]
  assert.ok(value(0,100)<value(100,100))
  floor.dispose()
})

test('walk arrows turn and move, Shift slows, resume steps cannot cross partitions',()=>{
  const plot={width:8,depth:8}
  const p={x:3,z:3}
  const step=(keys,solids=[])=>walkStep(p,0,new Set(keys),null,1,plot,solids)
  assert.ok(step(['arrowleft'])>0&&step(['arrowright'])<0)
  step(['arrowup','w'])
  assert.equal(p.z,2.9)
  step(['shift','arrowdown'])
  assert.ok(p.z>2.9&&p.z<2.95)
  const previous=p.z
  step(['w'],[{x:3,z:2.6,angle:0,w:1,d:.14}])
  assert.equal(previous,p.z)
})

test('balcony guide looks along the guard and switches ends around obstacles',()=>{
  const room={type:'balcony',polygon:[[0,0],[8,0],[8,1.45],[0,1.45]]}
  const pose=roomPose(room,{},[],true)
  assert.ok(pose.x<1 && Math.sin(pose.yaw)<-.9)
  const opposite=roomPose(room,{},[{x:pose.x,z:pose.z,w:1,d:1,angle:0}],true)
  assert.ok(opposite.x>7 && Math.sin(opposite.yaw)>.9)
})
