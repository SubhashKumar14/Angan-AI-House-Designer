// Offline study runner. Reviewer packets never include system rankings.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {briefs,evaluate} from './qa/evaluate.js'
import {rank,semantic} from './ai.js'
import {plan,esc,money} from './ui/views.js'

const vectors=readFileSync(new URL('./public/vectors.json',import.meta.url))
const table=JSON.parse(vectors)
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const tokens=text=>new Set(text.toLowerCase().match(/[a-z]+/g))
const key=p=>p.id
function keywords(prompt,p){
  const q=tokens(prompt)
  const description=tokens([p.name,p.features.property,p.features.kitchen,
    ...p.floors[0].rooms.map(r=>r.type),...p.assets.map(a=>a.type)].join(' '))
  return [...description].filter(t=>q.has(t)).length
}

export async function freeze(){
  const cases=briefs.filter(b=>b.expected==='match').map(b=>({...b,...evaluate(b.prompt,true)}))
  const queries=[]
  for(const {id,prompt,requirements,accepted} of cases){
    const pool=accepted.map(a=>a.project)
    if(!pool.length)throw Error('Unexpected empty match '+id)
    // Include one plausible but incompatible plan with a different bedroom count.
    const donor=cases.find(c=>c.requirements.bhk!==requirements.bhk&&c.requirements.property===requirements.property)
    pool.push(donor.accepted[0].project)
    pool.sort((a,b)=>key(a).localeCompare(key(b)))
    const embeddings=await semantic(prompt,pool,async()=>({ok:true,json:async()=>table}))
    if(embeddings.size!==pool.length)throw Error('Missing inference for '+id)
    const valid=rank(requirements,pool,embeddings,{brief:prompt}).accepted.map(a=>key(a.project))
    const order=score=>[...pool].sort((a,b)=>score(b)-score(a)).map(key)
    const methods={
      keyword:order(p=>keywords(prompt,p)),
      constraints:pool.map(key).filter(k=>valid.includes(k)),
      semantic:order(p=>embeddings.get(key(p))),
      hybrid:valid
    }
    queries.push({id,prompt,pool,methods})
  }
  return {version:digest([digest(vectors.toString()),queries]),queries}
}

export function metrics(grades,order){
  const hits=order.slice(0,3).map(k=>grades[k])
  const gain=list=>list.slice(0,3).reduce((sum,g,i)=>sum+(2**g-1)/Math.log2(i+2),0)
  const ideal=gain(Object.values(grades).sort((a,b)=>b-a))
  return {precision:hits.filter(g=>g>=2).length/3,ndcg:ideal?gain(hits)/ideal:null}
}

function rows(study,reviewer){
  return study.queries.flatMap(({id,prompt,pool})=>pool.map(p=>({
    token:digest([study.version,id,key(p)]).slice(0,16),id,prompt,p
  })).sort((a,b)=>digest([reviewer,a.token]).localeCompare(digest([reviewer,b.token]))))
}

export function packet(study,reviewer){
  const cards=rows(study,reviewer).map(({id,prompt,token,p})=>
    `<article data-key="${token}"><small>Brief ${id} · ${token}</small><h2>${esc(prompt)}</h2>
    ${plan(p)}<p>${esc(p.features.property)} · ${p.features.bhk} BHK · ${p.features.baths} baths
    (${p.features.attached} attached) · ${esc(p.features.kitchen)} kitchen · ${esc(p.roof.type)} roof · ${money(p.cost.total)}</p>
    <label>Grade <select required><option value="">Choose</option>${[0,1,2,3].map(g=>'<option>'+g+'</option>').join('')}</select></label>
    <label>Reason <input required maxlength="500" pattern=".*\\S.*"></label></article>`).join('')
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Angan review ${reviewer}</title><style>body{font:16px system-ui;color:#193f37;background:#f3f3ec;margin:0}
  header{position:sticky;top:0;background:#193f37;color:white;padding:14px}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));gap:16px;margin:16px}
  article{background:white;padding:18px}svg{width:100%;height:320px}h2{font-size:17px}input,select,button{font:inherit;padding:6px;max-width:90%}label{display:block;margin:8px 0}</style>
  <header>Reviewer ${reviewer} · 0 incompatible · 1 weak · 2 good · 3 excellent. Judge against the brief. Rates use ₹20,000/m².
  <output></output> <button id="next">Next ungraded</button> <button form="grades">Export grades</button></header><form id="grades">${cards}</form>
  <script>
  const form=document.querySelector('form'), cards=[...document.querySelectorAll('article')]
  const version='${study.version}', reviewer='${reviewer}', prefix=version+reviewer
  const count=()=>document.querySelector('output').value=cards.filter(c=>c.querySelector('select').value&&c.querySelector('input').value.trim()).length+' / '+cards.length
  document.querySelector('#next').onclick=()=>{
    const card=cards.find(c=>!c.querySelector('select').value||!c.querySelector('input').value.trim())
    if(card)card.scrollIntoView({block:'center'})
  }
  function row(c){return {grade:Number(c.querySelector('select').value),reason:c.querySelector('input').value.trim()}}
  for(const c of cards){
    const key=prefix+c.dataset.key
    try{const saved=JSON.parse(localStorage.getItem(key));if(saved){c.querySelector('select').value=saved[0];c.querySelector('input').value=saved[1]}}catch{}
    c.oninput=()=>{count();try{localStorage.setItem(key,JSON.stringify([c.querySelector('select').value,c.querySelector('input').value]))}catch{}}
  }
  count()
  form.onsubmit=e=>{
    e.preventDefault()
    const grades=Object.fromEntries(cards.map(c=>[c.dataset.key,row(c)]))
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify({version,reviewer,grades},null,2)],{type:'application/json'}))
    a.download='grades-'+reviewer+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  </script>`
}

export function compare(study,a,b,resolution){
  const entries=rows(study,'A')
  function grade(g){
    if(!Number.isInteger(g?.grade)||g.grade<0||g.grade>3||!g.reason?.trim())throw Error('Grade and reason required')
    return g.grade
  }
  for(const [packet,who] of [[a,'A'],[b,'B']]){
    if(packet.version!==study.version||packet.reviewer!==who||
        Object.keys(packet.grades).length!==entries.length)throw Error('Wrong study, reviewer or grade count')
  }
  if(resolution&&resolution.version!==study.version)throw Error('Resolution version mismatch')
  const labels={},disputes=[]
  for(const {id,p,token} of entries){
    const left=a.grades[token],right=b.grades[token]
    const value=grade(left)
    labels[id]??={}
    if(value===grade(right))labels[id][key(p)]=value
    else if(resolution?.grades?.[token])labels[id][key(p)]=grade(resolution.grades[token])
    else disputes.push({id,token,left,right})
  }
  if(disputes.length)return {version:study.version,disputes,grades:Object.fromEntries(disputes.map(d=>[d.token,{grade:null,reason:''}]))}
  const results={}
  for(const {id,methods} of study.queries){
    for(const [name,order] of Object.entries(methods)){
      const r=results[name]??={queries:0,precision:0,ndcg:0,returned:0,violations:0}
      const top=order.slice(0,3)
      r.returned+=top.length
      r.violations+=top.filter(k=>!methods.constraints.includes(k)).length
      if(!Object.values(labels[id]).some(g=>g>=2))continue
      const {precision,ndcg}=metrics(labels[id],order)
      r.queries++
      r.precision+=precision
      r.ndcg+=ndcg
    }
  }
  for(const r of Object.values(results)){
    for(const field of ['precision','ndcg'])r[field]=r.queries?r[field]/r.queries:null
    r.violationRate=r.returned?r.violations/r.returned:null
  }
  return {version:study.version,judged:entries.length,results}
}

if(import.meta.main){
  const [command,...args]=process.argv.slice(2)
  if(command==='prepare'&&args.length===1){
    const study=await freeze(),dir=args[0]
    mkdirSync(dir,{recursive:true})
    const save=(name,text)=>writeFileSync(join(dir,name),text,{flag:'wx'})
    save('study.json',JSON.stringify(study))
    for(const id of ['A','B'])save('review-'+id+'.html',packet(study,id))
    console.log(study.version,study.queries.length,'briefs,',rows(study,'A').length,'candidates per reviewer')
  }else if(command==='score'&&[3,4].includes(args.length)){
    const [study,...grades]=args.map(path=>JSON.parse(readFileSync(path,'utf8')))
    if(study.version!==digest([digest(vectors.toString()),study.queries]))throw Error('Study or model changed')
    console.log(JSON.stringify(compare(study,...grades),null,2))
  }else throw Error('Use prepare DIRECTORY or score STUDY A B [RESOLUTION]')
}
