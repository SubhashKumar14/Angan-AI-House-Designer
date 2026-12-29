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
