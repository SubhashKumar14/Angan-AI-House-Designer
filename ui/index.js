import {diversify} from '../catalogue.js'
import {area,checkSnapshot,price} from '../model.js'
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
  let acceptedBrief='', batch=0, ceiling='', order='rank'
  const versions=new Map()
  function readLibrary(){
    const raw=localStorage.getItem(key)
    if(raw===null){
      const legacy=localStorage.getItem('angan1')
      return legacy?[JSON.parse(legacy)]:[]
    }
    const data=JSON.parse(raw)
    if(!Array.isArray(data))throw Error('Invalid library')
    return data
  }
  const $=id=>root.querySelector('#'+id)
  const msg=t=>$('msg').textContent=t
  const originals=new Map()
  function dirty(x){
    return originals.has(x)&&originals.get(x)!==JSON.stringify(x)
  }
  function replaceOptions(){
    if([...originals.keys()].some(dirty)&&!confirm('Discard unsaved changes to these layouts? Cancel to return and save each edited home.'))return false
    originals.clear()
    return true
  }
  async function save(){
    const target=p, snapshot=structuredClone(target)
    const id=snapshot.metadata.localId
    function persist(){
      const latest=readLibrary()
      const same=x=>x?.metadata?.localId===id
      const matches=latest.filter(same)
      const conflict=matches.length>1 || JSON.stringify(matches[0])!==versions.get(id)
      if(conflict){
        snapshot.metadata.localId=crypto.randomUUID()
        snapshot.name+=' · copy'
      }
      const next=[snapshot,...(conflict?latest:latest.filter(x=>!same(x)))]
      localStorage.setItem(key,JSON.stringify(next))
      library=next
      versions.set(snapshot.metadata.localId,JSON.stringify(snapshot))
      if(originals.has(target)){
        if(conflict){
          target.metadata.localId=snapshot.metadata.localId
          target.name=snapshot.name
          if(p===target && $('name'))$('name').value=target.name
        }
        originals.set(target,JSON.stringify(snapshot))
      }
      msg(conflict?'This project changed elsewhere. Saved a separate copy.':'Saved in this browser.')
    }
    try{
      if(navigator.locks)await navigator.locks.request(key,persist)
      else persist()
    }catch{msg('Library unchanged. Export JSON from Summary.')}
  }
  function open(x, imported=false){
    try{
      const stored=JSON.stringify(x), savedId=x?.metadata?.localId
      x=structuredClone(x)
      checkSnapshot(x)
      const recovery=services.recover(x)
      if(recovery){
        if(!confirm(`Open a new copy and reposition the following furniture within the same rooms? The original will remain untouched.\n\n${recovery.moved.join(', ')}`))return
        x=recovery.project
        imported=true
        x.name+=' · recovered'
      }
      if(x?.schemaVersion!==1||validate(x).length||!Array.isArray(x.assets)||!Array.isArray(x.upgrades)||
        ![x.plot.width,x.plot.depth,x.requirements.budget,x.cost.rate].every(v=>Number.isFinite(v)&&v>0)||
        x.floors.length!==1||x.floors[0].rooms.length>50)throw Error()
      if(imported || !x.metadata.localId) x.metadata.localId=crypto.randomUUID()
      price(x)
      plan(x)
      if(!replaceOptions())return
      if(!imported && savedId)versions.set(savedId,stored)
      originals.set(x,recovery?'':JSON.stringify(x))
      p=x; preview=null;choices=[];draft=null
      design()
      if(recovery)msg('Unsaved recovered copy. Review the furniture positions before saving.')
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
    try{library=readLibrary();storageError=false}catch{storageError=true}
    const sample=i=>{
      const x=generate(parse(examples[i]).requirements)[0]
      return x?plan(x)+'<figcaption>Sample · '+x.features.bhk+' BHK '+esc(x.features.property)+' · '+esc(x.plot.facing)+' frontage</figcaption>':''
    }
    page(`<div class="hero welcome"><article><small>01 / FAMILY BRIEF</small><h1>Plan your home</h1><p>Describe your site, compare layouts and walk through your favourite in 3D. Your projects stay in this browser.</p>
      <label>Describe your plot, rooms and budget<textarea id="brief" rows="5" placeholder="Include plot dimensions in ft or m, bedrooms and your budget in ₹.">${esc(brief)}</textarea></label>
      <div class="bar"><button id="read" class="primary">Review requirements →</button><button id="new">Start blank</button></div>
      <small>Explore a sample</small><div class="bar">${['3BHK house','2BHK apartment','4BHK villa'].map((s,i)=>`<button data-example="${i}">${s}</button>`).join('')}</div></article>
      <figure id="sample">${sample(Math.max(0,examples.indexOf(brief)))}</figure></div>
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
    root.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>{
      fill(examples[b.dataset.example])
      $('sample').innerHTML=sample(b.dataset.example)
    })
    $('read').onclick=()=>{
      const result=parse(brief)
      // Only prefill an explicit plot location ending at a sentence or field boundary.
      const location=brief.match(/\bplot\s+in\s+([\p{L}\p{M}-]+(?: +[\p{L}\p{M}-]+){0,2})(?=\s*(?:[.,;]|$))/iu)?.[1]||''
      draft={...result.requirements,utility:!!result.requirements.utility,location,houseWidth:0,houseDepth:0,rate:22000}
      review([result.method,...result.issues].join(' · '),result.issues.some(issue=>issue.startsWith('Resolve conflicting')))
    }
  }
  function review(note='',conflict=false){
    const groups=[
      ['Site & budget',['location','property','width','depth','facing','budget','rate']],
      ['Rooms & layout',['bhk','baths','attached','floors','kitchen','houseWidth','houseDepth']]
    ]
    const used=groups.flatMap(([,keys])=>keys)
    groups.push(['Preferences & amenities',Object.keys(draft).filter(k=>!used.includes(k))])
    page(`<small>02 / REQUIREMENTS</small><h1>Check the brief</h1><p>${esc(brief)}</p><p>${esc(note)} · Verify all values, including defaults. Covered apartment balconies use the full area rate. Accessibility and ventilation require separate review.</p>
      <form id="req"><datalist id="styles"><option value="modern"><option value="traditional"><option value="kerala"></datalist>${conflict?'<label class="check"><input type="checkbox" id="confirmBrief" required> I reviewed the conflicting choices and confirm the values below.</label>':''}${groups.map(([title,keys])=>`<fieldset><legend>${title}</legend><div class="fields">${inputs(Object.fromEntries(keys.filter(k=>Object.hasOwn(draft,k)).map(k=>[k,draft[k]])))}</div></fieldset>`).join('')}<button class="primary" id="run">Compare designs →</button></form>`)
    $('req').onsubmit=async e=>{
      e.preventDefault()
      draft=read(e.target)
      const {rate,...r}=draft
      if(!r.houseWidth)delete r.houseWidth
      if(!r.houseDepth)delete r.houseDepth
      if(![rate,r.width,r.depth,r.budget].every(n=>n>0)||Math.max(r.width,r.depth)>200)return msg('Enter positive dimensions up to 200 m, a budget and a rate.')
      if(r.floors!==1)return msg('Only single-storey plans are supported.')
      if(r.balcony&&r.property!=='apartment')return msg('Covered balconies are available for apartment units only.')
      if(r.property==='apartment'&&(r.parking||r.garden))return msg('Apartment units exclude private gardens and parking.')
      try{
        const list=generate(r,{catalogue:true}).map(x=>{
          if(['modern','traditional','kerala'].includes(r.style))x.features.style=r.style
          return price(x,rate)
        })
        const eligible=rank(r,list)
        const form=e.target
        for(const field of form.elements)field.disabled=true
        msg('Comparing eligible layouts…')
        const scores=await semantic(brief,eligible.accepted.map(x=>x.project))
        if(!form.isConnected)return
        msg('')

        const {accepted,rejected}=rank(r,list,scores,{brief})
        if(!accepted.length)return msg(rejected.length?'No compatible home. '+rejected[0].reasons.join(' · ')+'. Lowest estimate '+money(Math.min(...list.map(x=>x.cost.total)))+'. Review optional rooms or budget.':'No valid plan. Check 1–4 bedrooms, 1–5 baths and attached count. Try automatic home dimensions or a larger plot.')
        if(!replaceOptions())return
        acceptedBrief=brief;choices=diversify(accepted);batch=0;ceiling='';order='rank';p=null;preview=null;compare()
      }catch(err){if(e.target.isConnected)msg(err.message)}
      finally{for(const field of e.target.elements)field.disabled=false}
    }
  }
  function compare(){
    const budget=choices[0].project.requirements.budget
    const lowest=Math.min(...choices.filter(c=>!c.project.cost.unpriced.length).map(c=>c.project.cost.total))
    const shown=choices.map((c,i)=>({...c,i})).filter(c=>!ceiling||(!c.project.cost.unpriced.length&&c.project.cost.total<=Number(ceiling)))
    const priceKey=x=>x.project.cost.unpriced.length?Infinity:x.project.cost.total
    if(order==='price')shown.sort((a,b)=>priceKey(a)-priceKey(b))
    if(order==='area')shown.sort((a,b)=>b.project.cost.area-a.project.cost.area)
    const pages=Math.ceil(shown.length/6)
    batch=Math.max(0,Math.min(batch,pages-1))
    const cards=shown.slice(batch*6,batch*6+6).map(({project:x,reasons,i})=>{
      const c=x.cost,delta=c.total-lowest
      const rooms=x.floors[0].rooms
      const living=area(rooms.find(r=>r.type==='living').polygon)
      const smallest=Math.min(...rooms.filter(r=>r.type==='bedroom').map(r=>area(r.polygon)))
      const missing=reasons.filter(v=>v.startsWith('Unconfirmed')||v.includes('(requested '))
      const explanation=reasons.filter(v=>!missing.includes(v)&&!v.includes('remaining'))
      return `<article data-index="${i}"><div class="pair"><small>Option ${String(i+1).padStart(2,'0')}</small><button data-expand="${i}">View plan</button></div><h2>${esc(x.name)}</h2>${plan(x,true)}
        <b>${money(c.total)} · ${c.area.toFixed(1)} m²</b>
        <p class="balance ${c.remaining<0?'over':''}">${c.remaining===0?'At budget':money(Math.abs(c.remaining))+(c.remaining<0?' over budget':' under budget')}${c.unpriced.length?' · Incomplete quote':''}</p>
        <div class="pair">Estimate <b>${c.unpriced.length?'Quote needed':choices.length===1?'Only match':delta?money(delta)+' above lowest':'Lowest total'}</b></div>
        <div class="pair">Base rate <b>${money(c.rate)}/m²</b></div>
        <div class="pair">Living room <b>${living.toFixed(1)} m²</b></div>
        <div class="pair">Smallest bedroom <b>${smallest.toFixed(1)} m²</b></div>
        <p>${x.features.bhk} BHK · ${x.features.baths} baths · ${esc(x.features.kitchen)} kitchen · ${x.roof.type==='gable'?'Gabled roof':'Flat roof'}</p>
        <p>${esc(explanation.join(' · '))}</p>
        <p>${missing.length?esc(missing.join(' · ').replace('Unconfirmed elderly','Accessibility unconfirmed')):'No unmatched preferences flagged'}</p>
        <button class="primary" data-choice="${i}">Open studio →</button> ${dirty(x)?'Unsaved edits':p===x?'Current layout':''}</article>`
    })
    page(`<small>03 / COMPARE</small><h1>Choose a layout</h1>
      <p>${choices[0].reasons.includes('Semantic similarity')?'Pretrained GloVe · local semantic ranking':'Offline preference rules'} · ${choices[0].project.requirements.balcony?'Covered balcony priced at full base rate.':'Gable premiums require an explicit quote in Costs.'} Totals use each layout’s own rates. Compare on equal terms in Costs.</p>
      <p>Budget ${money(budget)} · Best match per layout family first. Estimates include your edits. Save each home locally to keep changes after leaving.</p>
      <div class="bar catalogue filters"><button id="back">Edit requirements</button>
        <label>Open a layout<select id="browse"><option value="">${shown.length} compatible options</option>${shown.map(({project:x,i})=>`<option value="${i}">${esc(x.name)}</option>`).join('')}</select></label>
        <label>Sort by<select id="sort"><option value="rank">Recommendation</option><option value="price">Lowest priced total</option><option value="area">Largest footprint</option></select></label><form id="filterPrice" class="bar"><label>Maximum estimate · ₹<input id="max" type="number" min="0" value="${esc(ceiling)}" placeholder="Any amount"></label><button>Apply limit</button></form>
        <button id="prevSet" ${batch===0?'disabled':''}>← Previous</button>
        <b>${pages?`${batch*6+1}–${Math.min(shown.length,batch*6+6)} of ${shown.length}`:'No matches'}</b>
        <button id="nextSet" ${batch+1>=pages?'disabled':''}>Next →</button>
      </div>
      <div class="cards comparisons">${cards.join('')}</div>
      <dialog id="enlarged" aria-label="Floor plan"><form method="dialog"><button>Close</button></form><div></div></dialog>`)
    $('sort').value=order
    $('sort').onchange=e=>{order=e.target.value;batch=0;compare()}
    root.querySelectorAll('[data-expand]').forEach(button=>button.onclick=()=>{
      const x=choices[button.dataset.expand].project
      $('enlarged').querySelector('div').innerHTML='<h2>'+esc(x.name)+'</h2>'+plan(x)+schedule(x)
      $('enlarged').showModal()
    })
    $('back').onclick=()=>{
      brief=acceptedBrief
      const selected=p||choices[0].project
      draft={...selected.requirements,rate:selected.cost.rate}
      draft.utility??=false;draft.houseWidth??=0;draft.houseDepth??=0
      review()
    }
    $('prevSet').onclick=()=>{batch--;compare()}
    $('nextSet').onclick=()=>{batch++;compare()}
    $('filterPrice').onsubmit=e=>{
      e.preventDefault()
      ceiling=$('max').value;batch=0;compare()
      if(!root.querySelector('[data-choice]'))msg('No complete estimates within this limit.')
    }
    $('browse').onchange=e=>{if(e.target.value!=='')openChoice(Number(e.target.value))}
    root.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>openChoice(+b.dataset.choice))
    function openChoice(i){
      p=choices[i].project
      p.metadata.localId??=crypto.randomUUID()
      if(!originals.has(p))originals.set(p,JSON.stringify(p))
      preview=null;design()
    }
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
    const r=p.requirements,f=p.floors[0]
    const flagNames={utility:'Utility room',parking:'Parking',garden:'Garden',pooja:'Pooja room',office:'Study',balcony:'Balcony',elderly:'Accessibility',ventilation:'Natural ventilation'}
    const requested=Object.entries(flagNames).filter(([k])=>r[k]).map(([,label])=>label)
    const rows=[
      ['Location',r.location||'Unspecified','Property',r.property+' · '+r.floors+' floor'],
      ['Plot',p.plot.width.toFixed(3)+' × '+p.plot.depth.toFixed(3)+' m','Frontage',p.plot.facing],
      ['Home width',r.houseWidth?r.houseWidth+' m':'Automatic','Home depth',r.houseDepth?r.houseDepth+' m':'Automatic'],
      ['Bedrooms',r.bhk,'Bathrooms',r.baths+' · '+r.attached+' attached'],
      ['Kitchen',r.kitchen,'Style',r.style||'Unspecified'],
      ['Budget',money(r.budget),'Footprint',p.cost.area.toFixed(2)+' m²']
    ]
    const material=(w,side)=>{
      const color=w[side]
      const swatch=/^#[0-9a-f]{6}$/i.test(color)?`<i style="background:${color}"></i>`:''
      return swatch+esc(color)+' · '+esc(w[side+'Finish']||'plain')
    }
    const label=text=>`<div class="folio"><small>ANGAN / ${text}</small><span>${esc(p.name)}</span></div>`
    page(`<div class="report"><small>06 / PROJECT SUMMARY</small><h1>${esc(p.name)}</h1>
      <div class="bar"><button id="export">Export JSON</button><button id="print">Print / PDF</button></div>
      <div class="drawings ${preview?'with-model':''}">
        <figure>${plan(p)}<figcaption>Plan · Blue windows, white doorways</figcaption></figure>
        ${preview?`<figure><img alt="3D view" src="${preview}"><figcaption>Studio view</figcaption></figure>`:'<p class="screen-only">Open a 3D view in Studio to include it here.</p>'}
      </div>
      <h2>Requirements</h2>
      <table aria-label="Project requirements"><tbody>${rows.map(([k,v,k2,v2])=>`<tr><th>${k}</th><td>${esc(v)}</td><th>${k2}</th><td>${esc(v2)}</td></tr>`).join('')}</tbody></table>
      ${r.balcony?'<p>Covered balcony is included at the full base rate.</p>':''}<p><b>Requested features</b> · ${requested.join(', ')||'None selected'}<br><b>Preferred materials</b> · ${esc(r.materials||'Unspecified')}</p>
      <p>Concept only. Confirm site conditions, accessibility, ventilation and all construction details with licensed professionals.</p>
      ${label('ROOMS &amp; COSTS')}
      <h2>Room schedule</h2>
      <table><thead><tr><th>Room</th><th>Width × depth</th><th>Area</th></tr></thead>
      <tbody>${f.rooms.map(room=>{
        const dims=[0,1].map(axis=>{
          const coords=room.polygon.map(point=>point[axis])
          return (Math.max(...coords)-Math.min(...coords)).toFixed(2)
        })
        return `<tr><td>${esc(room.name)}</td><td>${dims.join(' × ')} m</td><td>${area(room.polygon).toFixed(2)} m²</td></tr>`
      }).join('')}</tbody></table>
      <div class="estimate">${breakdown(p)}</div>
      ${label('MATERIALS')}
      <h2>Wall finishes</h2>
      <p>For partitions, A and B identify the two faces in Studio. Colour codes remain visible in monochrome prints.</p>
      <table class="finishes"><thead><tr><th>Wall ID</th><th>Type</th><th>Inside / A</th><th>Outside / B</th></tr></thead>
      <tbody>${f.walls.map(w=>`<tr><td>${esc(w.id)}</td><td>${w.exterior?'Exterior':'Partition'}</td><td>${material(w,'inside')}</td><td>${material(w,'outside')}</td></tr>`).join('')}</tbody></table>
      </div>`)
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
