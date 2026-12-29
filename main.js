import './style.css'
import {parse,rank} from './ai.js'
import {generate,validate,edit} from './geometry.js'
import {price,area} from './model.js'

const $=id=>document.getElementById(id)
const money=n=>'₹'+Math.round(n).toLocaleString('en-IN')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
$('app').innerHTML=`
<header><b>⌂ &nbsp; ANGAN</b> <span>Residential design studio</span><button id="restore">Restore saved</button></header>
<div class="layout"><aside><small>01 / FAMILY BRIEF</small><h1>Plan your home</h1>
<textarea id="brief">40x60 ft east-facing plot in Hyderabad. Modern 3BHK house within 40 lakh, two attached bathrooms, open kitchen, pooja room, parking, garden and ventilation for elderly parents.</textarea>
<button class="primary" id="read">Read requirements</button>
<p id="method"></p><form id="review"></form>
<label>Illustrative rate · ₹/m²<input id="rate" type="number" min="1" value="22000"></label>
<button class="primary" id="run">Compare designs →</button>
<p>Concept only. Room area × rate, plus ₹180/m² for striped wall faces. Excludes land, approvals and site works.</p>
</aside><section><small>02 / DESIGN OPTIONS</small><div id="choices"></div><div id="reason"></div>
<div id="studio" hidden><div class="bar"><button id="plan">Floor plan</button><button id="orbit">Exterior</button><button id="walk">Walk</button><button id="roof">Toggle roof</button><select id="rooms" aria-label="Visit room"></select></div>
<div id="stage"></div><p id="hint"></p>
<div class="bar" id="paint" hidden><span id="wall"></span><input aria-label="Wall colour" type="color" id="color" value="#b87350"><select id="finish"><option>plain</option><option>bands</option></select><button id="apply">Paint</button><button id="undo">Default</button></div>
<div class="bar"><strong id="total"></strong><button id="save">Save locally</button><button id="export">Export JSON</button></div>
<details><summary>Edit openings and furniture</summary><div class="bar"><select id="item" aria-label="Object"></select><div id="fields"></div><button id="move">Apply dimensions</button></div></details>
<details><summary>Room areas and dimensions</summary><div id="areas"></div></details></div>
<p id="msg" role="status"></p></section></div>`
let req,p,viewer,selected,visible=true,epoch=0
function review(){
  const result=parse($('brief').value)
  req=result.requirements
  req.houseWidth=0; req.houseDepth=0
  $('method').textContent=[result.method,...result.issues].join(' · ')
  $('review').innerHTML=Object.entries(req).map(([k,v])=>{
    const label=({width:'Frontage (m)',depth:'Depth (m)',budget:'Budget (₹)',bhk:"Bedrooms",houseWidth:"Home width (m, 0 auto)",houseDepth:"Home depth (m, 0 auto)"})[k]||k
    return `<label>${label}<input name="${k}" ${typeof v==='boolean'?'type="checkbox" '+(v?'checked':''):`type="${typeof v==='number'?'number':'text'}" step="any" value="${esc(v??'')}"`}></label>`
  }).join('')
}
function clear(){
  epoch++
  viewer?.dispose()
  viewer=null
  $('stage').replaceChildren()
  $('paint').hidden=true
  $('msg').textContent=''
}
function compare(){
  clear()
  $('studio').hidden=true
  $('choices').replaceChildren()
  $('reason').textContent=''
  for(const e of $('review').elements)req[e.name]=e.type==='checkbox'?e.checked:e.type==='number'?+e.value:e.value.trim()
  const rate=+$('rate').value
  if(![rate,req.width,req.depth,req.budget].every(n=>Number.isFinite(n)&&n>0)||![1,2,3,4].includes(req.bhk)||req.width>200||req.depth>200||![req.baths,req.attached,req.floors].every(n=>Number.isInteger(n)&&n>=0&&n<=10))
    return $('msg').textContent='Review dimensions (up to 200 m), budget, rate and room counts. Use 1–4 bedrooms.'
  if(!['north','south','east','west'].includes(req.facing)||!['open','closed'].includes(req.kitchen))
    return $('msg').textContent='Use a cardinal direction and open or closed kitchen.'
  const dimensions={...req}
  for(const key of ["houseWidth","houseDepth"])if(!dimensions[key])delete dimensions[key]
  const candidates=generate(dimensions).filter(x=>!validate(x).length).map(x=>price(x,rate))
  const {accepted,rejected}=rank(req,candidates)
  if(!accepted.length)return $('msg').textContent='No matching design. '+(rejected[0]?.reasons.join(' · ')||'Review plot size and room needs. Only single-storey templates are supported.')
  show(accepted)
}
function show(items){
  $('choices').innerHTML=items.map(({project:x})=>`<button>${esc(x.name)}<br>${x.cost.sqm.toFixed(1)} m² · ${money(x.cost.total)}</button>`).join('')
  Array.from($('choices').children).forEach((b,i)=>b.onclick=()=>{
    p=items[i].project
    for(const el of $('choices').children)el.classList.toggle('active',el===b)
    $('reason').textContent=items[i].reasons.join(' · ')
    $('studio').hidden=false
    const rooms=p.floors[0].rooms
    $('rooms').innerHTML='<option value="">Visit room…</option>'+rooms.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')
    $('areas').innerHTML=rooms.map(r=>{
      const span=i=>{const a=r.polygon.map(t=>t[i]);return (Math.max(...a)-Math.min(...a)).toFixed(2)}
      return `<p>${esc(r.name)} · ${span(0)} × ${span(1)} m · ${area(r.polygon).toFixed(2)} m²</p>`
    }).join('')
    const objects=()=>[...p.floors[0].openings,...p.floors[0].furniture]
    $('item').innerHTML=objects().map(o=>`<option>${esc(o.type+' · '+o.id)}</option>`).join('')
    $('item').onchange=()=>{
      const o=objects()[$('item').selectedIndex]
      const keys=o.wallId?['offset','width']:['x','z']
      $('fields').innerHTML=keys.map(k=>`<label>${k} (m)<input name="${k}" type="number" step=".01" value="${o[k]}"></label>`).join('')
    }
    $('item').onchange()
    $('move').onclick=()=>{
      const delta={id:objects()[$('item').selectedIndex].id}
      for(const input of $('fields').children)delta[input.lastChild.name]=input.lastChild.valueAsNumber
      const result=edit(p,delta)
      if(result.errors.length)return $('msg').textContent=result.errors.join(' · ')
      items[i].project=p=result.project
      total()
      plan()
    }
    total()
    plan()
  })
  $('choices').firstChild.click()
}
function total(){
  price(p,p.cost.rate)
  $('total').textContent=money(p.cost.total)+' · '+p.cost.sqm.toFixed(1)+' m²'+(p.cost.total>p.requirements.budget?' · Over budget':'')
  $('choices').querySelector('.active').innerText=p.name+'\n'+p.cost.sqm.toFixed(1)+' m² · '+money(p.cost.total)
}
function plan(){
  clear()
  const {width,depth,facing}=p.plot
  const {rooms,walls,openings}=p.floors[0]
  const line=(a,b,c,w)=>`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="${w}"/>`
  $('stage').innerHTML=`<svg viewBox="-0.5 -0.5 ${width+1} ${depth+1}">
  <rect width="${width}" height="${depth}" fill="#e6ecdf" stroke="#889882" stroke-width=".04"/>
  ${rooms.map((r,i)=>{
    const mid=j=>r.polygon.reduce((n,t)=>n+t[j],0)/r.polygon.length
    return `<polygon points="${r.polygon.join(' ')}" fill="${['#fff8e9','#eadccf','#dae7e7'][i%3]}"/><text x="${mid(0)}" y="${mid(1)}" font-size=".25" text-anchor="middle">${esc(r.name)}</text>`
  }).join('')}
  ${p.floors[0].furniture.map(o=>`<rect x="${o.x-o.width/2}" y="${o.z-o.depth/2}" width="${o.width}" height="${o.depth}" fill="#526b6330"/>`).join('')}
  ${walls.map(w=>line(w.a,w.b,'#263f39',w.thickness)).join('')}
  ${openings.map(o=>{
    const {a,b,thickness}=walls.find(w=>w.id===o.wallId)
    const point=d=>a.map((v,i)=>v+(b[i]-v)*(o.offset+d)/Math.hypot(b[0]-a[0],b[1]-a[1]))
    return line(point(-o.width/2),point(o.width/2),o.type==='door'?'#fff':'#48a5be',thickness+.03)
  }).join('')}</svg>`
  $('hint').textContent=width.toFixed(2)+' × '+depth.toFixed(2)+' m · '+facing+' frontage at top · Blue windows, white doorways'
}
async function scene(action){
  const current=epoch
  try{
    const {mount}=await import('./view.js')
    if(current!==epoch)return
    if(!viewer){
      clear()
      visible=true
      viewer=mount($('stage'),p,(id,side)=>{
        selected=p.floors[0].walls.find(w=>w.id===id)
        $('wall').textContent=id+' · '+side
        $('paint').hidden=false
        $('color').value=selected[side]
        $('finish').value=selected[side+'Finish']||'plain'
        function change(reset){
          selected.defaults??={inside:selected.inside,outside:selected.outside}
          const color=reset?selected.defaults[side]:$('color').value
          const finish=reset?'plain':$('finish').value
          selected[side]=color
          selected[side+'Finish']=finish
          viewer.paint(id,side,color,finish)
          total()
        }
        $('apply').onclick=()=>change(false)
        $('undo').onclick=()=>change(true)
      })
      for(const w of p.floors[0].walls)for(const side of ['inside','outside'])
        if(w[side+'Finish'])viewer.paint(w.id,side,w[side],w[side+'Finish'])
    }
    action(viewer)
    $('hint').textContent='Click a wall to paint · Drag to look · Walk with WASD · R resets · Esc exits walk'
  }catch(err){console.error(err);plan();$('msg').textContent='3D unavailable. Check WebGL 2 support.'}
}
$('read').onclick=()=>{clear();$('choices').replaceChildren();$('studio').hidden=true;$('reason').textContent='';review()}
$('brief').oninput=()=>$('run').disabled=true
$('read').addEventListener('click',()=>$('run').disabled=false)
$('run').onclick=compare
$('plan').onclick=plan
$('orbit').onclick=()=>scene(v=>v.orbit())
$('walk').onclick=()=>scene(v=>v.walk())
$('roof').onclick=()=>scene(v=>v.roof(visible=!visible))
$('rooms').onchange=e=>scene(v=>v.guide(e.target.value))
$('save').onclick=()=>{
  try{localStorage.setItem('angan1',JSON.stringify(p));$('msg').textContent='Saved in this browser.'}
  catch{$('msg').textContent='Storage unavailable. Export JSON instead.'}
}
$('restore').onclick=()=>{
  try{
    const saved=JSON.parse(localStorage.getItem('angan1'))
    if(saved?.schemaVersion!==1||validate(saved).length)throw Error()
    for(const e of $('review').elements){
      if(e.type==='checkbox')e.checked=saved.requirements[e.name]
      else e.value=saved.requirements[e.name]??''
    }
    $('rate').value=saved.cost.rate
    show([{project:saved,reasons:['Restored from this browser']}])
  }catch{$('msg').textContent='No valid saved design found.'}
}
$('export').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}))
  a.download='angan.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
review()
compare()
