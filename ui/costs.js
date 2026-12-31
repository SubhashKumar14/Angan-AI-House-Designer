import {esc,money,read} from './views.js'
const furnitureTypes={bed:'Bed',sofa:'Sofa',counter:'Kitchen counter'}
export function breakdown(p){
  const c=p.cost,s=c.source
  return `<h2>${money(c.total)} ${c.unpriced.length?'priced subtotal':'preliminary total'}</h2><b>${c.utilization==null?'Budget unavailable':`${money(Math.abs(c.remaining))} ${c.remaining<0?'over budget':'remaining'} · ${c.utilization.toFixed(1)}% used`}</b>
    <p>${c.area.toFixed(2)} m² room footprint × ${money(c.rate)}/m² = ${money(c.base)}<br>Wall upgrades ${money(c.finish)} · Additions ${money(c.upgrades)} · Contingency ${money(c.contingency)}</p>
    <p>Roof footprint ${c.quantities.roofFootprint.toFixed(2)} m² · Covering within wall lines ${c.quantities.roofArea.toFixed(2)} m²</p>
    ${p.roof.type==='gable'?`<p>Gable finish · ${p.metadata.pricing?.roofRate===undefined?'Extra finish excluded':p.metadata.pricing.roofRate===null?'Quote needed':p.metadata.pricing.roofRate===0?'Included':money(c.roofUpgrade)+' at ₹'+esc(p.metadata.pricing.roofRate)+'/m²'}</p>`:''}
    ${p.metadata.pricing?.furnitureRates?`<h3>Furniture · ${money(c.furniture)}</h3>
      ${c.furnitureItems.map(i=>`<p>${furnitureTypes[i.type]} × ${i.quantity} · ${i.rate==null?'Quote needed':i.rate===0?'Included':money(i.rate)+' each · '+money(i.amount)}</p>`).join('')||'<p>No furniture placed.</p>'}`:'<p>Furniture purchases excluded.</p>'}
    ${c.finishes.map(f=>`<p>${esc(f.name)} · ${f.sqm.toFixed(2)} m² · ${f.rate==null?'Quote needed':f.rate===0?'Included':('₹'+f.rate+'/m² = '+money(f.amount))}</p>`).join('')}
    <p>${c.items.map(i=>esc(i.name)+' '+money(i.amount)).join(' · ')}</p>
    ${c.unpriced.length?'<strong>Incomplete estimate. Unpriced '+esc(c.unpriced.join(', '))+'</strong>':''}
    <p>Scenario range ${money(c.low)} – ${money(c.high)} · ${money(c.costPerSqFt)}/ft²</p>
    <p>${esc([s.kind,s.name,s.date,s.region,s.quality,s.inclusions].filter(Boolean).join(' · '))}</p>
    <p>Excluded · ${esc(c.exclusions.join(', '))}</p>
    ${c.savings.length?"<p>Compare each saving separately. Keep required services and accessibility provisions.</p>":""}
    ${c.savings.filter(i=>["roof","plain","automation","energy","irrigation","switch"].includes(i.id)).map(i=>`<p>${esc(i.name)} · Save ${money(i.amount)} · ${esc(i.tradeoff)}</p>`).join('')}`
}
export function costs({page,$,msg,p,services,price,choices=[],openAlternative}){
  const c=p.cost,s=c.source,opts=p.metadata.pricing||{},list=services.advise(p)
  const select=(name,values)=>`<select name="${name}">${values.map(v=>`<option ${s[name]===v?'selected':''}>${v}</option>`).join('')}</select>`
  const num=(k,v)=>`<input name="${k}" type="number" min="0" step="any" value="${esc(v)}">`
  page(`<small>05 / ESTIMATE</small><h1>Budget &amp; additions</h1><div class="hero"><article id="result"></article>
    <form id="rates">
    <details id="references"><summary>Compare with CPWD 2025 building rates</summary>
      <p>Residential quarters, 3 m floor height, up to six storeys. Annexure I building cost only. This uses your design footprint as a proxy. Confirm services, extras, local index and specification separately. These are not Hyderabad contractor quotes.</p>
      <p><a href="https://cpwd.gov.in/Publication/PLINTH_AREA_RATES_2025.pdf#page=13" target="_blank" rel="noopener">CPWD PAR 2025 · items 1.1.2 and 1.2.2</a></p>
      <p>Applying a reference replaces the base rate and source fields. Check any existing scenario bounds.</p>
      <button type="button" data-par="24410">RCC frame · ₹24,410/m²</button>
      <button type="button" data-par="20750">Composite · ₹20,750/m²</button>
    </details><div class="fields"><label>Rate ₹/m²${num('rate',c.rate)}</label>
    <label>Low ₹/m²${num('lowRate',opts.lowRate)}</label><label>High ₹/m²${num('highRate',opts.highRate)}</label>
    <label>Contingency %${num('contingencyPct',opts.contingencyPct||0)}</label>
    <label>Source${select('kind',['illustrative','quote','override','government'])}</label>
    <label>Specification${select('quality',['Economy','Standard','Premium'])}</label>
    ${['name','region','date','inclusions'].map(k=>`<label>${k}<input name="${k}" value="${esc(s[k])}"></label>`).join('')}</div>
    <p>Enter rates for your chosen specification. Labels alone do not change prices. Leave optional bounds blank to use the base rate.</p>
    <h3>Wall upgrades · additional ₹/m²</h3>
    <p>Use installed rates above standard finishes. Enter 0 for included finishes. Leave unknown quotes blank.</p>
    <label>Striped bands · editable allowance ₹/m² ${num('bandRate',c.bandRate)}</label>
    <div class="fields">${['brick','timber','stone'].map(k=>`<label>${k}${num(k+'Rate',opts[k+'Rate'])}</label>`).join('')}</div></form></div>
    <h2>Gable finish quote</h2>
    <p>Base pricing must cover the complete roof. Enter only the extra decorative finish cost per sloped square metre within the wall lines. Excludes overhangs, waste and framing changes. Flat roofs receive no surcharge.</p>
    <label class="check"><input type="checkbox" id="priceRoof" ${opts.roofRate!==undefined?'checked':''}>Include premium on gabled layouts</label>
    <label id="roofQuote" ${opts.roofRate===undefined?'hidden':''}>Extra ₹/m² · blank if unknown, 0 if included ${num('roofRate',opts.roofRate)}</label>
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
      <p>Same base rate, gable quote setting, additions and contingency. Each layout retains its own wall finishes and furniture counts. Savings already include any changes in finishes. Confirm quantities and local quotes before switching.</p>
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
    const {rate,lowRate,highRate,contingencyPct,bandRate,brickRate,timberRate,stoneRate,...source}=read($('rates'))
    if(!Number.isFinite(bandRate))return msg('Enter a band rate or zero if included. Last valid estimate retained.')
    const next=structuredClone(p)
    next.metadata.pricing={source,contingencyPct:contingencyPct||0,lowRate:Number.isNaN(lowRate)?undefined:lowRate,highRate:Number.isNaN(highRate)?undefined:highRate}
    for(const [key,value] of Object.entries({brickRate,timberRate,stoneRate,bandRate})){
      if(Number.isFinite(value)) next.metadata.pricing[key]=value
    }
    $('roofQuote').hidden=!$('priceRoof').checked
    if($('priceRoof').checked){
      const roofRate=$('roofQuote').querySelector('input').valueAsNumber
      next.metadata.pricing.roofRate=Number.isNaN(roofRate)?null:roofRate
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
  const fields=$('rates').elements
  for(const button of $('references').querySelectorAll('[data-par]'))button.onclick=()=>{
    const rate=Number(button.dataset.par)
    const name=rate===24410?'RCC 1.1.2':'Composite 1.2.2'
    const reference={rate,kind:'government',name:'CPWD PAR 2025 '+name,date:'2025',
      region:'India · unadjusted reference',inclusions:'Annexure I quarters, 3 m, up to six storeys. Footprint proxy. Verify services, extras and local index.'}
    for(const [key,value] of Object.entries(reference))fields.namedItem(key).value=value
    update()
  }
  fields.namedItem('rate').addEventListener('input',()=>{
    if(fields.namedItem('kind').value==='government'&&fields.namedItem('name').value.startsWith('CPWD PAR 2025')){
      fields.namedItem('kind').value='override'
      fields.namedItem('name').value='Adjusted from '+fields.namedItem('name').value
    }
  })
  $('rates').onsubmit=e=>e.preventDefault()
  document.querySelectorAll('section input,section select').forEach(e=>e.onchange=update)
}
