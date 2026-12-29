import {readFileSync} from 'node:fs'
import {parse,rank} from '../ai.js'
import {generate,validate} from '../geometry.js'
import {estimate} from '../cost/index.js'

export const briefs = readFileSync(new URL('./briefs.tsv',import.meta.url),'utf8')
  .trim().split(/\r?\n/).slice(1).map(line=>{
    const [id,expected,prompt]=line.split('\t')
    return {id,expected,prompt}
  })

export function evaluate(prompt) {
  const {requirements,issues}=parse(prompt)
  const plans=issues.length?[]:generate(requirements)
  const valid=plans.filter(p=>!validate(p).length)
  for(const project of valid) project.cost=estimate(project,20000)
  const {accepted}=rank(requirements,valid)
  const outcome=issues.length?'clarify':accepted.length?'match':'none'
  return {outcome,requirements,accepted,invalid:plans.length-valid.length}
}

if(import.meta.main){
  briefs.forEach(b=>evaluate(b.prompt))
  const times=[], errors=[]
  let invalid=0, matches=0
  for(let round=0;round<10;round++) for(const b of briefs){
    const start=performance.now()
    const result=evaluate(b.prompt)
    times.push(performance.now()-start)
    if(round===0){
      if(result.outcome!==b.expected) errors.push(b.id)
      invalid+=result.invalid
      matches+=result.accepted.length
    }
  }
  times.sort((a,b)=>a-b)
  const quantile=q=>+times[Math.ceil(q*times.length)-1].toFixed(3)
  console.log({node:process.version,platform:process.platform,cases:briefs.length,
    acceptedPlans:matches,invalidReturned:invalid,mismatches:errors,
    runs:times.length,medianMs:quantile(.5),p95Ms:quantile(.95)})
  if(errors.length||invalid) process.exitCode=1
}
