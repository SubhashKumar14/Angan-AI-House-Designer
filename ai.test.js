import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,rank} from './ai.js'

const sample=parse('40x60 east-facing plot in Hyderabad, modern 3BHK independent house within 40 lakh, two attached bathrooms, open kitchen, pooja room, parking, natural ventilation, small garden and elderly parents')
const r=sample.requirements
test('family brief',()=>{
  assert.deepEqual(sample.issues,[])
  assert.deepEqual([r.width,r.depth,r.budget,r.bhk,r.baths,r.attached,r.kitchen],[12.192,18.288,4000000,3,2,2,'open'])
  assert.ok(r.parking && r.pooja && r.garden && r.elderly && r.ventilation)
})
test('money and metric conversion',()=>{
  for (const amount of ['₹40,00,000','budget 40 lakhs','0.4 crore','Rs.40L','4000000 rupees','INR 4000000']) {
    const {requirements:v,issues}=parse('12m × 18m 2-bedroom flat, no parking, work-from-home, '+amount)
    assert.deepEqual(issues,[])
    assert.deepEqual([v.budget,v.width,v.depth,v.property,v.office,v.parking],[4000000,12,18,'apartment',true,false])
  }
})
test('ambiguity requires review',()=>{
  assert.ok(parse('').issues.length)
  for (const text of ['2bhk 3bhk','5bhk','1bhk two attached bathrooms','2bhk duplex','2bhk east west','2bhk 50 lakh'])
    assert.ok(parse('40x60 40 lakh '+text).issues.length,text)
})
const p={id:'a',features:r,plot:r,cost:{total:3500000},floors:[{rooms:[{polygon:[[0,0],[4,0],[4,3],[0,3]]}]}]}
test('hard filters precede preference scoring',()=>{
  const invalid=[{cost:{total:4000001}},{cost:{}},{features:{...r,parking:false}},{plot:{...r,width:20}},{features:{...r,attached:1}}]
  const {accepted,rejected}=rank(r,[p,...invalid.map(patch=>({...p,...patch}))],new Map([['a',1]]))
  assert.equal(accepted.length,1)
  assert.equal(rejected.length,5)
  assert.ok(rejected.every(x=>x.reasons.length))
})
test('offline fallback ranks cheaper equivalent first',()=>{
  const cheaper={...p,id:'b',cost:{total:3000000}}
  assert.equal(rank(r,[p,cheaper],null).accepted[0].project.id,'b')
})
