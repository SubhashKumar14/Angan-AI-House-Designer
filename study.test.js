import test from 'node:test'
import assert from 'node:assert/strict'
import {freeze,compare,metrics,packet} from './study.js'

test('P@3 counts missing results and gain discounts late hits',()=>{
  assert.deepEqual(metrics({a:3},['a']),{precision:1/3,ndcg:1})
  const g=metrics({a:0,b:3},['a','b'])
  assert.equal(g.precision,1/3)
  assert.ok(Math.abs(g.ndcg-1/Math.log2(3))<1e-9)
  assert.equal(metrics({a:0},['a']).ndcg,null)
})

test('blinded review uses a shared pool, one distractor and two independently ordered packets',async()=>{
  const study=await freeze()
  const review=reviewer=>{
    const html=packet(study,reviewer)
    assert.doesNotMatch(html,/hybrid|semantic similarity|offline preference rules/i)
    const keys=[...html.matchAll(/data-key="([a-f0-9]+)"/g)].map(m=>m[1])
    return {version:study.version,reviewer,grades:Object.fromEntries(keys.map(k=>[k,{grade:2,reason:'fixture'}]))}
  }
  for(const {methods,pool} of study.queries){
    assert.equal(methods.hybrid.length,pool.length-1)
    assert.deepEqual(new Set(methods.hybrid),new Set(methods.constraints))
    assert.deepEqual(new Set(methods.semantic),new Set(pool.map(p=>p.id)))
  }
  const a=review('A'),b=review('B')
  assert.notDeepEqual(Object.keys(a.grades),Object.keys(b.grades))
  assert.throws(()=>compare(study,a,a))
  assert.throws(()=>compare(study,a,{...b,version:'other'}))
  const token=Object.keys(a.grades)[0]
  b.grades[token].grade=0
  const conflict=compare(study,a,b)
  assert.equal(conflict.disputes.length,1)
  assert.equal(conflict.results,undefined)
  assert.throws(()=>compare(study,a,b,conflict))
  conflict.grades[token]={grade:2,reason:'fixture resolution'}
  const resolved=compare(study,a,b,conflict)
  assert.equal(resolved.results.hybrid.violationRate,0)
  assert.equal(resolved.results.constraints.queries,study.queries.length)
  delete b.grades[token]
  assert.throws(()=>compare(study,a,b))
})
