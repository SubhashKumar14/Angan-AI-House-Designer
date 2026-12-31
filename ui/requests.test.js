import test from 'node:test'
import assert from 'node:assert/strict'
import {request} from './requests.js'
import {generate,validate} from '../geometry.js'

const [p]=generate({width:14,depth:22,bhk:3,baths:2,facing:'east'})
const floor=p.floors[0]
test('paint targets only room-facing sides and exterior shells',()=>{
  const painted=request(p,'Paint living room walls sage')
  const exterior=request(p,'Paint exterior walls terracotta')
  for(const [i,w] of floor.walls.entries()){
    for(const [j,side] of ['inside','outside'].entries()){
      assert.equal(painted.project.floors[0].walls[i][side],w.rooms[j]==='living'?'#70856c':w[side])
      assert.equal(exterior.project.floors[0].walls[i][side],w.exterior && j===1?'#cd8766':w[side])
    }
  }
  assert.deepEqual(validate(painted.project),[])
})
test('selected face retains finishes, defaults and original state',()=>{
  const q=structuredClone(p)
  q.floors[0].walls[1].outsideFinish='brick'
  const result=request(q,'Paint selected wall #ABCCDD',['1','outside'])
  const wall=result.project.floors[0].walls[1]
  assert.equal(result.changes.length,1)
  assert.equal(wall.outsideFinish,'brick')
  assert.equal(wall.defaults.outside,q.floors[0].walls[1].outside)
  assert.equal(wall.outside,'#abccdd')
})
test('commands resolve rooms, furniture, undo and visibility',()=>{
  assert.equal(request(p,'Visit bedroom 1').room.id,'bed1')
  assert.equal(request(p,'Undo').kind,'undo')
  assert.equal(request(p,'Hide roof').show,false)
  assert.equal(request(p,'Show the roof').show,true)
  const q=request(p,'Add a sofa in living').project
  assert.equal(q.floors[0].furniture.length,floor.furniture.length+1)
  assert.deepEqual(validate(q),[])
})
test('reject ambiguity, unknown targets and invalid colours',()=>{
  assert.throws(()=>request(p,'Visit bedroom'),/Choose one/)
  assert.throws(()=>request(p,'Paint kitchen walls ultraviolet'),/colour/)
  assert.throws(()=>request(p,'Paint basement walls sage'),/not found/)
  assert.throws(()=>request(p,'Undo and show roof'),/Try/)
})
