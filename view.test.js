import test from 'node:test'
import assert from 'node:assert/strict'
import {sections,blocked} from './view.js'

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
