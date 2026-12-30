import {esc,money,read} from './views.js'
const furnitureTypes={bed:'Bed',sofa:'Sofa',counter:'Kitchen counter'}
export function breakdown(p){
  const c=p.cost,s=c.source
  return `<h2>${money(c.total)} ${c.unpriced.length?'priced subtotal':'preliminary total'}</h2><b>${money(Math.abs(c.remaining))} ${c.remaining<0?'over budget':'remaining'} · ${c.utilization.toFixed(1)}% used</b>
    <p>${c.area.toFixed(2)} m² room footprint × ${money(c.rate)}/m² = ${money(c.base)}<br>Wall upgrades ${money(c.finish)} · Additions ${money(c.upgrades)} · Contingency ${money(c.contingency)}</p>
    ${p.metadata.pricing?.furnitureRates?`<h3>Furniture · ${money(c.furniture)}</h3>
      ${c.furnitureItems.map(i=>`<p>${furnitureTypes[i.type]} × ${i.quantity} · ${i.rate==null?'Quote needed':i.rate===0?'Included':money(i.rate)+' each · '+money(i.amount)}</p>`).join('')||'<p>No furniture placed.</p>'}`:'<p>Furniture purchases excluded.</p>'}
    ${c.finishes.map(f=>`<p>${esc(f.name)} · ${f.sqm.toFixed(2)} m² · ${f.rate==null?'Quote needed':f.rate===0?'Included':('₹'+f.rate+'/m² = '+money(f.amount))}</p>`).join('')}
    <p>${c.items.map(i=>esc(i.name)+' '+money(i.amount)).join(' · ')}</p>
    ${c.unpriced.length?'<strong>Incomplete estimate. Unpriced '+esc(c.unpriced.join(', '))+'</strong>':''}
    <p>Scenario range ${money(c.low)} – ${money(c.high)} · ${money(c.costPerSqFt)}/ft²</p>
    <p>${esc([s.kind,s.name,s.date,s.region,s.quality,s.inclusions].filter(Boolean).join(' · '))}</p>
    <p>Excluded · ${esc(c.exclusions.join(', '))}</p>
    ${c.savings.length?"<p>Compare each saving separately. Keep required services and accessibility provisions.</p>":""}
    ${c.savings.filter(i=>["plain","automation","energy","irrigation","switch"].includes(i.id)).map(i=>`<p>${esc(i.name)} · Save ${money(i.amount)} · ${esc(i.tradeoff)}</p>`).join('')}`
}
export function costs({page,$,msg,p,services,price,choices=[],openAlternative}){
  const c=p.cost,s=c.source,opts=p.metadata.pricing||{},list=services.advise(p)
  const select=(name,values)=>`<select name="${name}">${values.map(v=>`<option ${s[name]===v?'selected':''}>${v}</option>`).join('')}</select>`
  const num=(k,v)=>`<input name="${k}" type="number" min="0" step="any" value="${esc(v)}">`
  page(`<small>05 / ESTIMATE</small><h1>Budget &amp; additions</h1><div class="hero"><article id="result"></article>
    <form id="rates"><div class="fields"><label>Rate ₹/m²${num('rate',c.rate)}</label>
    <label>Low ₹/m²${num('lowRate',opts.lowRate)}</label><label>High ₹/m²${num('highRate',opts.highRate)}</label>
    <label>Contingency %${num('contingencyPct',opts.contingencyPct||0)}</label>
    <label>Source${select('kind',['illustrative','quote','override','government'])}</label>
    <label>Specification${select('quality',['Economy','Standard','Premium'])}</label>
    ${['name','region','date','inclusions'].map(k=>`<label>${k}<input name="${k}" value="${esc(s[k])}"></label>`).join('')}</div>
    <p>Enter rates for your chosen specification. Labels alone do not change prices. Leave optional bounds blank to use the base rate.</p>
    <h3>Wall upgrades · additional ₹/m²</h3>
    <p>Use installed rates above standard finishes. Enter 0 for included finishes. Leave unknown quotes blank.</p>
    <div class="fields">${['brick','timber','stone'].map(k=>`<label>${k}${num(k+'Rate',opts[k+'Rate'])}</label>`).join('')}</div></form></div>
    <h2>Furniture quotes</h2>
    <label class="check"><input type="checkbox" id="priceFurniture" ${opts.furnitureRates?'checked':''}>Include placed furniture in this estimate</label>
    <fieldset id="pieceRates" ${opts.furnitureRates?'':'disabled hidden'}><legend>Additional ₹ per piece</legend>
    <p>Enter the installed cost above your base quote. Use zero for included items. Blank prices flag placed items as unpriced.</p>
    <div class="fields">${Object.entries(furnitureTypes).map(([type,label])=>`<label>${label} × ${c.quantities.furniture.filter(x=>x.type===type).length}${num('piece-'+type,opts.furnitureRates?.[type])}</label>`).join('')}</div></fieldset>
    <h2>Smart home &amp; sustainability</h2><p>Enter additional costs above the base specification. Blank quotes are excluded from totals.</p>
    <div class="cards">${list.map((item,i)=>{
      const old=p.upgrades.find(o=>o.id===item.id)
      return `<article><label class="check"><input id="add${i}" type="checkbox" ${old?'checked':''}>${esc(item.name)}</label><p>${esc(item.reason)} · ${esc(item.prerequisites)}</p><label>Additional ₹${num('unit'+i,old?.price)}</label></article>`
    }).join('')}</div>`)
  function render(){
    const current=p.cost
    const options=p.metadata.pricing||{}
    const alternatives=[]
    for(const {project} of choices){
      if(project.id===p.id) continue
      const candidate=structuredClone(project)
      candidate.upgrades=structuredClone(p.upgrades)
      candidate.metadata.pricing=structuredClone(options)
      price(candidate,current.rate)
      if(!candidate.cost.unpriced.length && candidate.cost.total<current.total) alternatives.push(candidate)
    }
    alternatives.sort((a,b)=>a.cost.total-b.cost.total)
    const result=$('result')
    result.innerHTML=breakdown(p)+`
      <p>Confirm that your base rate includes standard finishes. Bands add ${money(current.bandRate)}/m² of net selected surface. Add only differences above the included quote.</p>
      ${choices.length>1 && !current.unpriced.length?`<h3>Other compatible layouts</h3>
      <p>Same rate, additions and contingency. Each layout retains its own wall finishes and furniture counts. Savings already include any changes in finishes. Confirm quantities and local quotes before switching.</p>
      ${alternatives.map((x,i)=>`<p><b>${esc(x.name)}</b> · ${x.cost.area.toFixed(2)} m² · ${money(x.cost.total)} · Save ${money(current.total-x.cost.total)} · ${x.cost.remaining<0?money(-x.cost.remaining)+' over budget':'within budget for priced items'}</p>
        ${openAlternative?`<button data-switch="${i}">Open ${esc(x.name)} as new project</button>`:''}`).join('')||'No cheaper fully priced compatible layout at these rates.'}`:''}`
    result.querySelectorAll('[data-switch]').forEach(button=>button.onclick=()=>{
      if(confirm('Open this layout with the same rates and additions? Save your current design first to keep unsaved edits.'))
        openAlternative(alternatives[button.dataset.switch])
    })
    for(const [i,item] of list.entries()){
      if(!['automation','energy','irrigation','switch'].includes(item.id)) continue
      const saving=current.savings.find(x=>x.id===item.id)
      if(!saving) continue
      const button=document.createElement('button')
      button.textContent='Defer '+item.name+' · Save '+money(saving.amount)
      button.onclick=()=>{$('add'+i).checked=false;update()}
      result.append(button)
    }
  }
  function update(){
    const {rate,lowRate,highRate,contingencyPct,brickRate,timberRate,stoneRate,...source}=read($('rates'))
    const next=structuredClone(p)
    next.metadata.pricing={source,contingencyPct:contingencyPct||0,lowRate:Number.isNaN(lowRate)?undefined:lowRate,highRate:Number.isNaN(highRate)?undefined:highRate}
    for(const [key,value] of Object.entries({brickRate,timberRate,stoneRate,bandRate:opts.bandRate})){
      if(Number.isFinite(value)) next.metadata.pricing[key]=value
    }
    const include=$('priceFurniture').checked
    $('pieceRates').hidden=$('pieceRates').disabled=!include
    if(include){
      const rates={}
      for(const type of Object.keys(furnitureTypes)){
        const value=$('pieceRates').elements.namedItem('piece-'+type).valueAsNumber
        if(Number.isFinite(value))rates[type]=value
      }
      next.metadata.pricing.furnitureRates=rates
    }
    next.upgrades=next.upgrades.filter(o=>!list.some(i=>i.id===o.id))
    for(const [i,item] of list.entries())if($('add'+i).checked){
      const v=document.querySelector('[name="unit'+i+'"]').valueAsNumber
      next.upgrades.push({...item,price:Number.isNaN(v)?null:v})
    }
    try{price(next,rate);Object.assign(p,next);msg('');render()}
    catch(e){msg(e.message+' · Last valid estimate retained.')}
  }
  render()
  $('rates').onsubmit=e=>e.preventDefault()
  document.querySelectorAll('section input,section select').forEach(e=>e.onchange=update)
}
