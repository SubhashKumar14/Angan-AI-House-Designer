import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,rank,semantic} from './ai.js'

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

// Synthetic orthogonal vectors test the math independently of model quality.
const mockVectors=data=>async path=>{
  assert.equal(path,'/vectors.json')
  return {ok:true,json:async()=>data}
}
const plans=[{...p,id:'1',name:'Front lounge'},{...p,id:'2',name:'Rear retreat'}]
test('semantic ordering, cosine normalization and hard rejection',async()=>{
  const load=mockVectors({front:[4,0],rear:[0,2],quiet:[0,3]})
  const scores=await semantic('Quiet!',plans,load)
  assert.deepEqual([...scores],[['1',.5],['2',1]])
  assert.equal(rank(r,plans,scores).accepted[0].project.id,'2')
  assert.equal(rank({...r,budget:100},plans,scores).accepted.length,0)
})
test('unavailable, unknown or incompatible vectors fall back to rules',async()=>{
  for (const load of [async()=>{throw Error('offline')},async()=>({ok:false}),
    mockVectors({}),mockVectors({quiet:[1,2],front:[1,2]}),
    mockVectors({quiet:[1,2],front:[1,2],rear:[1]})]) {
    const scores=await semantic('quiet',plans,load)
    assert.equal(scores.size,0)
    assert.deepEqual(rank(r,plans,scores),rank(r,plans))
  }
})

test('bundled GloVe subset differentiates front and rear descriptions',async()=>{
  const {readFile}=await import('node:fs/promises')
  const table=JSON.parse(await readFile(new URL('./public/vectors.json',import.meta.url)))
  assert.equal(Object.keys(table).length,126)
  assert.ok(Object.values(table).every(v=>v.length===50&&v.every(Number.isFinite)))
  for(const [text,id] of [['front lounge','1'],['rear retreat','2']]){
    const scores=await semantic(text,plans,mockVectors(table))
    assert.equal([...scores].sort((a,b)=>b[1]-a[1])[0][0],id)
  }
})

test('PIN codes do not supply or conflict with an INR budget',()=>{
  const address='3BHK 40x60 Hyderabad 500001'
  assert.equal(parse(address).requirements.budget,0)
  assert.deepEqual(parse(address+' 45 lakh').issues,[])
  assert.equal(parse(address+' ₹900000').requirements.budget,900000)
})
test('G+N includes ground floor',()=>{
  for(const [brief,n] of [['G+1 floors',2],['ground plus two',3],['G + 0',1]]) {
    const {requirements,issues}=parse('40x60 3bhk 50 lakh '+brief)
    assert.equal(requirements.floors,n)
    assert.equal(issues.length,n>1?1:0)
  }
})
test('negation flows through a conjunction and stops before new requests',()=>{
  const v=parse('without a garden or car parking but with pooja and office').requirements
  assert.deepEqual([v.garden,v.parking,v.pooja,v.office],[false,false,true,true])
  assert.equal(parse('no balcony and no garden or office').requirements.office,false)
})
test('common and attached counts sum unless a total is given',()=>{
  for(const text of ['two attached and one common toilet','3 bathrooms including 2 attached','two ensuite bathrooms plus a shared washroom']){
    const {requirements:v,issues}=parse('3bhk 40x60 60L '+text)
    assert.deepEqual(issues,[])
    assert.deepEqual([v.attached,v.baths],[2,3])
  }
  assert.ok(parse('3bhk 40x60 60L 2 baths, 2 attached plus 1 common bath').issues.length)
})

test('explicit design cues use room edges and roof type, never project titles',()=>{
  const room=(type,z)=>({type,polygon:[[0,z],[4,z],[4,z+3],[0,z+3]]})
  const front={...p,id:'a',name:'Rear',roof:{type:'flat'},
    floors:[{rooms:[room('living',0),room('bedroom',3)]}]}
  const rear={...p,id:'b',name:'Front',roof:{type:'gable',rise:1},
    floors:[{rooms:[room('living',3),room('bedroom',0)]}]}
  const list=[front,rear]
  const pick=brief=>rank(r,list,null,{brief}).accepted[0]
  assert.equal(pick('living room at the back and gabled roof').project.id,'b')
  assert.ok(pick('rear lounge').reasons.includes('Living room: rear (matches)'))
  assert.ok(pick('front living and flat roof').reasons.includes('Roof: flat (matches)'))
  assert.deepEqual(pick('front garden; avoid a gable roof'),rank(r,list).accepted[0])
  assert.deepEqual(pick('rear lounge or front living'),rank(r,list).accepted[0])
  const limited=rank(r,[front,{...rear,cost:{total:r.budget+1}}],null,{brief:'rear living'})
  assert.equal(limited.rejected.length,1)
  assert.ok(limited.accepted[0].reasons.includes('Living room: front (requested rear)'))
})
test('flat roof does not switch property type to apartment',()=>{
  assert.equal(parse('3bhk flat-roof house').requirements.property,'house')
  assert.equal(parse('3bhk flat with flat roof').requirements.property,'apartment')
})

test('adjacency cues use shared segments and doors, with no inferred distances',()=>{
  function layout(id,links){
    const rooms=['kitchen','living','office','bedroom','bathroom'].map((type,i)=>({
      id:'r'+i,type,polygon:[[i,0],[i+1,0],[i+1,1],[i,1]]
    }))
    const walls=links.map((pair,i)=>({id:'w'+i,rooms:pair.map(j=>rooms[j].id)}))
    return {...p,id,floors:[{rooms,walls,openings:[{wallId:'w0',type:'door'}]}]}
  }
  const list=[layout('first',[[1,2]]),layout('second',[[3,4],[0,1]])]
  const choose=brief=>rank(r,list,null,{brief}).accepted[0]
  for(const cue of ['kitchen next to the living room','office away from living','bedroom near bath','living not adjacent to office'])
    assert.equal(choose(cue).project.id,'second',cue)
  assert.ok(choose('bedroom near bath').reasons.includes('bathroom/bedroom: shared wall with doorway (matches)'))
  assert.ok(choose('office away from living').reasons.includes('living/office: no shared wall (matches)'))
  assert.deepEqual(choose('office near lounge, living away from office'),rank(r,list).accepted[0])
  assert.ok(rank(r,[p],null,{brief:'office away from living'}).accepted[0].reasons.some(x=>x.includes('unknown')))
})

test('compound feet and inches are converted before extracting dimensions',()=>{
  for (const plot of [`30'6" x 45'`, '30′ 6″ × 45′', '30 ft 6 inches by 45 ft']) {
    const {requirements:v,issues}=parse(plot+' 2BHK 45 lakh')
    assert.deepEqual(issues,[])
    assert.deepEqual([v.width,v.depth],[30.5*.3048,45*.3048])
  }
  assert.equal(parse(`30' x 45'3"`).requirements.depth,45.25*.3048)
  for(const bad of [`30'12" x 45'`,`30'6 x 45'`,`30' x 45'6`])
    assert.ok(parse(bad+' 2bhk 45 lakh').issues.length,bad)
})
test('unsupported diagonal facing needs explicit review',()=>{
  for(const direction of ['north-east','south west','NE','southwest','N-W']){
    const result=parse('2BHK 45 lakh 30x45 '+direction+' facing')
    assert.equal(result.requirements.facing,'')
    assert.ok(result.issues.some(x=>x.includes('Diagonal')))
  }
  assert.equal(parse('north-facing').requirements.facing,'north')
})

test('adjacent crore and lakh amounts are one budget but alternatives conflict',()=>{
  for (const amount of ['1 crore 25 lakh','₹1 cr 25L','one crore 25 lakhs']){
    const result=parse('40x60 2bhk '+amount)
    assert.deepEqual(result.issues,[])
    assert.equal(result.requirements.budget,12500000)
  }
  assert.ok(parse('40x60 2bhk 1 crore or 25 lakh').issues.some(x=>x.includes('budgets')))
})

test('optional utility rooms are hard requirements only when requested',()=>{
  for(const q of ['laundry room','utility area','utility next to kitchen']){
    const v=parse(q).requirements
    assert.equal(v.utility,true)
    assert.ok(rank({...r,utility:true},[p]).rejected[0].reasons.includes('Missing utility'))
  }
  for(const q of ['house','no utility room','skip garden and laundry','utility bills','utility not needed'])
    assert.equal(Object.hasOwn(parse(q).requirements,'utility'),false,q)
})
test('style and location differ, explicit exclusions override feature defaults',()=>{
  assert.equal(parse('villa in Kerala').requirements.style,'')
  assert.equal(parse('Kerala-style villa').requirements.style,'kerala')
  const v=parse('no open kitchen, exclude parking, garden not required').requirements
  assert.deepEqual([v.kitchen,v.parking,v.garden],['closed',false,false])
  assert.deepEqual(parse('3BHK villa').missing,['plot','budget'])
  const result=rank({...r,style:'kerala'},[{...p,features:{...r,style:'kerala'}}])
  assert.ok(result.accepted[0].reasons.includes('Exterior: kerala'))
  assert.ok(!result.accepted[0].reasons.includes('Unconfirmed style'))
})
