import {area,checkSnapshot} from '../model.js'
import './studio.css'
import { parse,rank,semantic } from '../ai.js'
import { generate,validate } from '../geometry.js'
import { plan,esc,money,inputs,read,schedule } from './views.js'
import { studio } from './studio.js'
import { costs, breakdown } from './costs.js'

const examples=['40x60 ft east-facing plot in Hyderabad. Modern 3BHK house within 40 lakh, two attached bathrooms, open kitchen, pooja room, parking, garden and ventilation for elderly parents.','30x45 ft 2BHK apartment under 30 lakh, closed kitchen','50x60 ft north-facing villa, 4BHK, two bathrooms and garden under 65 lakh']
const key='angan.library.v1'
export function mountUI(root,services){
  let brief=examples[0],draft,choices=[],p,dispose,preview,library=[],storageError=false
  try{
    const data=JSON.parse(localStorage.getItem(key))
    if(Array.isArray(data))library=data
    else if(localStorage.getItem('angan1'))library=[JSON.parse(localStorage.getItem('angan1'))]
  }catch{storageError=true}
  const $=id=>root.querySelector('#'+id)
  const msg=t=>$('msg').textContent=t
  function price(x,rate=x.cost.rate){
    x.cost=services.estimate(x,rate,x.metadata.pricing||{})
    if(!Number.isFinite(x.cost.total))throw Error('Invalid estimate')
    return x
  }
  const originals=new Map()
  function dirty(x){
    return originals.has(x)&&originals.get(x)!==JSON.stringify(x)
  }
  function replaceOptions(){
    if([...originals.keys()].some(dirty)&&!confirm('Discard unsaved changes to these layouts? Cancel to return and save each edited home.'))return false
    originals.clear()
    return true
  }
  function save(){
    try{
      const next=[p,...library.filter(x=>x?.metadata?.localId!==p.metadata.localId)]
      localStorage.setItem(key,JSON.stringify(next))
      library=structuredClone(next)
      originals.set(p,JSON.stringify(p))
      msg('Saved in this browser.')
    }catch{msg('Storage unavailable. Export JSON from Summary.')}
  }
  function open(x, imported=false){
    try{
      x=structuredClone(x)
      checkSnapshot(x)
      if(x?.schemaVersion!==1||validate(x).length||!Array.isArray(x.assets)||!Array.isArray(x.upgrades)||
        ![x.plot.width,x.plot.depth,x.requirements.budget,x.cost.rate].every(v=>Number.isFinite(v)&&v>0)||
        x.floors.length!==1||x.floors[0].rooms.length>50)throw Error()
      if(imported || !x.metadata.localId) x.metadata.localId=crypto.randomUUID()
      price(x)
      plan(x)
      if(!replaceOptions())return
      originals.set(x,JSON.stringify(x))
      p=x; preview=null;choices=[];draft=null
      design()
    }catch{msg('Invalid project. Choose a version 1 Angan JSON with valid dimensions and rates.')}
  }
  function page(content){
    dispose?.();dispose=null
    root.innerHTML=`<header><button id="home">⌂ &nbsp; A N G A N</button><span>Residential design studio</span><nav>
      ${choices.length?'<button id="compare">Compare</button>':''}
      ${p?'<button id="design">Studio</button><button id="cost">Costs</button><button id="summary">Summary</button><button id="save" class="primary">Save locally</button>':''}
      </nav></header><div id="msg" role="status"></div><section>${content}</section><footer>Concept only · Seek licensed architectural and structural review before building. Estimates are preliminary.</footer>`
    for(const [id,fn] of Object.entries({home,compare,design,cost,summary,save}))if($(id))$(id).onclick=fn
    if(!navigator.onLine)msg('Offline · Local tools available. Uncached 3D resources may be unavailable.')
    window.scrollTo(0,0)
  }
  function home(){
    const sample=generate(parse(examples[0]).requirements)[0]
    page(`<div class="hero"><article><small>01 / FAMILY BRIEF</small><h1>Plan your home</h1>
      <label>Describe your plot, rooms and budget<textarea id="brief" rows="5">${esc(brief)}</textarea></label>
      <div class="bar"><button id="read" class="primary">Review requirements →</button><button id="new">Start blank</button></div>
      <p>Try a brief</p><div class="bar">${['3BHK house','2BHK apartment','4BHK villa'].map((s,i)=>`<button data-example="${i}">${s}</button>`).join('')}</div></article>
      <figure>${sample?plan(sample):''}<figcaption>Sample · 40 × 60 ft · 3BHK house</figcaption></figure></div>
      <div class="bar"><h2>Project library</h2><button id="import">Import JSON</button><input id="file" type="file" accept=".json" hidden></div>
      <div class="bar">${library.map((x,i)=>`<button data-saved="${i}">${esc(x?.name)} · ${money(x?.cost?.total)}</button>`).join('')||'No homes saved here yet.'}</div>`)
    if(storageError)msg('Cannot read local storage. Use JSON export.')
    $('import').onclick=()=>$('file').click()
    $('file').onchange=async e=>{
      try{const file=e.target.files[0];if(file.size>2000000)throw Error();open(JSON.parse(await file.text()),true)}
      catch{msg('Choose a valid project JSON below 2 MB.')}
    }
    root.querySelectorAll('[data-saved]').forEach(b=>b.onclick=()=>open(library[b.dataset.saved]))
    function fill(v){$('brief').value=brief=v;$('brief').focus()}
    $('new').onclick=()=>fill('')
    $('brief').oninput=e=>brief=e.target.value
    root.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>fill(examples[b.dataset.example]))
    $('read').onclick=()=>{
      const result=parse(brief)
      draft={...result.requirements,location:'',houseWidth:0,houseDepth:0,rate:22000}
      review([result.method,...result.issues].join(' · '))
    }
  }
  function review(note=''){
    page(`<small>02 / REQUIREMENTS</small><h1>Check the brief</h1><p>${esc(brief)}</p><p>${esc(note)} · Verify all values, including defaults. Accessibility and ventilation require separate review.</p>
      <form id="req"><div class="fields">${inputs(draft)}</div><button class="primary" id="run">Compare designs →</button></form>`)
    $('req').onsubmit=async e=>{
      e.preventDefault()
      draft=read(e.target)
      const {rate,...r}=draft
      if(!r.houseWidth)delete r.houseWidth
      if(!r.houseDepth)delete r.houseDepth
      if(![rate,r.width,r.depth,r.budget].every(n=>n>0)||Math.max(r.width,r.depth)>200)return msg('Enter positive dimensions up to 200 m, a budget and a rate.')
      if(r.floors!==1||r.balcony||r.property==='apartment'&&(r.parking||r.garden))return msg('Only single-storey plans without balconies are supported. Apartment units exclude private gardens and parking.')
      try{
        const list=generate(r,{expanded:true}).filter(x=>!validate(x).length).map(x=>price(x,rate))
        const eligible=rank(r,list)
        const form=e.target
        $('run').disabled=true
        const scores=await semantic(brief,eligible.accepted.map(x=>x.project))
        if(!form.isConnected)return
        $('run').disabled=false
        const {accepted,rejected}=scores.size?rank(r,list,scores):eligible
        if(!accepted.length)return msg(rejected.length?'No compatible home. '+rejected[0].reasons.join(' · ')+'. Lowest estimate '+money(Math.min(...list.map(x=>x.cost.total)))+'. Review optional rooms or budget.':'No valid plan. Check 1–4 bedrooms, 1–5 baths and attached count. Try automatic home dimensions or a larger plot.')
        if(!replaceOptions())return
        choices=accepted;p=null;preview=null;compare()
      }catch(err){msg(err.message)}
    }
  }
  function compare(){
    const budget=choices[0].project.requirements.budget
    const lowest=Math.min(...choices.map(c=>c.project.cost.total))
    const cards=choices.map(({project:x,reasons},i)=>{
      const c=x.cost,delta=c.total-lowest
      const rooms=x.floors[0].rooms
      const living=area(rooms.find(r=>r.type==='living').polygon)
      const smallest=Math.min(...rooms.filter(r=>r.type==='bedroom').map(r=>area(r.polygon)))
      const missing=reasons.filter(v=>v.startsWith('Unconfirmed'))
      const explanation=reasons.filter(v=>!v.startsWith('Unconfirmed')&&!v.includes('remaining'))
      return `<article>${plan(x,true)}<h2>${esc(x.name)}</h2>
        <b>${money(c.total)} · ${c.area.toFixed(1)} m²</b>
        <p class="balance ${c.remaining<0?'over':''}">${c.remaining===0?'At budget':money(Math.abs(c.remaining))+(c.remaining<0?' over budget':' under budget')}${c.unpriced.length?' · Incomplete quote':''}</p>
        <div class="pair">Estimate <b>${choices.length===1?'Only match':delta?money(delta)+' above lowest':'Lowest total'}</b></div>
        <div class="pair">Base rate <b>${money(c.rate)}/m²</b></div>
        <div class="pair">Living room <b>${living.toFixed(1)} m²</b></div>
        <div class="pair">Smallest bedroom <b>${smallest.toFixed(1)} m²</b></div>
        <p>${x.features.bhk} BHK · ${x.features.baths} baths · ${esc(x.features.kitchen)} kitchen · ${x.roof.type==='gable'?'Gabled roof':'Flat roof'}</p>
        <p>${esc(explanation.join(' · '))}</p>
        <p>${missing.length?esc(missing.join(' · ').replace('Unconfirmed elderly','Accessibility unconfirmed')):'No unmatched preferences flagged'}</p>
        <button class="primary" data-choice="${i}">Open studio →</button> ${dirty(x)?'Unsaved edits':p===x?'Current layout':''}</article>`
    })
    page(`<small>03 / COMPARE</small><h1>Choose a layout</h1>
      <p>${choices[0].reasons.includes('Semantic similarity')?'Pretrained GloVe · local semantic ranking':'Offline preference rules'} · Preliminary area rates exclude roof and texture premiums.</p>
      <p>Budget ${money(budget)} · Original recommendation order. Estimates include your edits. Save each home locally to keep changes after leaving.</p>
      <div class="bar"><button id="back">Edit requirements</button><label>Maximum estimate · ₹<input id="max" type="number" min="0" placeholder="Any amount"></label></div>
      <div class="cards comparisons">${cards.join('')}</div>`)
    $('back').onclick=()=>{
      draft={...choices[0].project.requirements,rate:choices[0].project.cost.rate}
      draft.houseWidth??=0;draft.houseDepth??=0
      review()
    }
    $('max').oninput=e=>{
      const cards=[...root.querySelectorAll('article')]
      cards.forEach((a,i)=>a.hidden=choices[i].project.cost.total>e.target.valueAsNumber)
      msg(cards.every(a=>a.hidden)?'No estimates below this limit.':'')
    }
    root.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{
      p=choices[b.dataset.choice].project
      p.metadata.localId??=crypto.randomUUID()
      if(!originals.has(p))originals.set(p,JSON.stringify(p))
      preview=null;design()
    })
  }
  function design(){
    dispose=studio({page,$,msg,p,change:x=>{
      price(x)
      const entry=choices.find(c=>c.project===p)
      if(entry)entry.project=x
      const original=originals.get(p)
      originals.delete(p)
      originals.set(x,original)
      p=x;preview=null
    },capture:url=>preview=url})
  }
  function cost(){
    const layouts=choices.filter((c,i)=>choices.findIndex(x=>x.project.id===c.project.id)===i)
    costs({page,$,msg,p,services,price,choices:layouts,openAlternative:x=>{
      x.metadata.localId=crypto.randomUUID()
      x.name+=' · revised'
      choices.push({...layouts.find(c=>c.project.id===x.id),project:x})
      originals.set(x,'')
      p=x;preview=null;design()
    }})
  }
  function summary(){
    page(`<small>06 / PROJECT SUMMARY</small><h1>${esc(p.name)}</h1><div class="bar"><button id="export">Export JSON</button><button id="print">Print / PDF</button></div>
      <div class="hero"><figure>${plan(p)}</figure><article>${preview?`<img alt="3D view" src="${preview}">`:'Open a 3D view in Studio to include it here.'}
      <h2>Room schedule</h2>${schedule(p)}</article></div>
      <h2>Requirements</h2><p>${Object.entries(p.requirements).filter(([,v])=>v!==false&&v!=='').map(([k,v])=>esc(k+' '+v)).join(' · ')}</p>
      <h2>Wall finishes</h2><p>${p.floors[0].walls.map(w=>esc([w.id,w.inside,w.insideFinish||'plain',w.outside+' '+(w.outsideFinish||'plain')].join(' '))).join(' · ')}</p>
      ${breakdown(p)}`)
    $('print').onclick=()=>window.print()
    $('export').onclick=()=>{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}))
      a.download='angan.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
  }
  home()
  return ()=>dispose?.()
}
