import {readFileSync} from 'node:fs'
import {parse,rank,semantic} from '../ai.js'
import {generate,validate} from '../geometry.js'
import {diversify} from '../catalogue.js'
import {estimate} from '../cost/index.js'

export const briefs = readFileSync(new URL('./briefs.tsv',import.meta.url),'utf8')
  .trim().split(/\r?\n/).slice(1).map(line=>{
    const [id,expected,prompt]=line.split('\t')
    return {id,expected,prompt}
  })

export function evaluate(prompt,expanded=false,catalogue=false) {
  const {requirements,issues}=parse(prompt)
  const plans=issues.length?[]:generate(requirements,{expanded,catalogue})
  const valid=plans.filter(p=>!validate(p).length)
  for(const project of valid) project.cost=estimate(project,20000)
  const {accepted}=rank(requirements,valid)
  const outcome=issues.length?'clarify':accepted.length?'match':'none'
  return {outcome,requirements,accepted,invalid:plans.length-valid.length}
}

if(import.meta.main){
  const catalogue=process.argv.includes('--catalogue')
  const expanded=catalogue||process.argv.includes('--expanded')
  const table=expanded?JSON.parse(readFileSync(new URL('../public/vectors.json',import.meta.url),'utf8')):null
  async function run(prompt){
    const r=evaluate(prompt,expanded,catalogue)
    if(expanded && r.accepted.length){
      const plans=r.accepted.map(a=>a.project)
      const scores=await semantic(prompt,plans,async()=>({ok:true,json:async()=>table}))
      if(scores.size){
        r.accepted=rank(r.requirements,plans,scores,{brief:prompt}).accepted
        if(catalogue)r.accepted=diversify(r.accepted)
        if(r.accepted.length!==plans.length) throw Error('Ranking changed eligibility')
        r.semantic=true
      }
    }
    return r
  }
  for(const b of briefs) await run(b.prompt)
  const times=[], errors=[]
  let semanticBriefs=0,invalid=0, matches=0
  for(let round=0;round<10;round++) for(const b of briefs){
    const start=performance.now()
    const result=await run(b.prompt)
    times.push(performance.now()-start)
    if(round===0){
      if(result.outcome!==b.expected) errors.push(b.id)
      if(result.semantic) semanticBriefs++
      invalid+=result.invalid
      matches+=result.accepted.length
    }
  }
  times.sort((a,b)=>a-b)
  const quantile=q=>+times[Math.ceil(q*times.length)-1].toFixed(3)
  console.log({node:process.version,platform:process.platform,cases:briefs.length,
    expanded,catalogue,semanticBriefs,acceptedPlans:matches,invalidReturned:invalid,mismatches:errors,
    runs:times.length,medianMs:quantile(.5),p95Ms:quantile(.95)})
  if(errors.length||invalid) process.exitCode=1
}
