import {movePartition} from './geometry.js'
import {estimate} from './cost/index.js'
import {area} from './area.js'
import {plan,esc,money} from './ui/views.js'

// A preview never mutates the saved model or contributes an undo step.
export function resizeRooms(project,commit){
  const {rooms,walls}=project.floors[0]
  const partitions=walls.filter(w=>!w.exterior)
  const roomName=id=>rooms.find(r=>r.id===id).name
  const dialog=document.createElement('dialog')
  dialog.setAttribute('aria-labelledby','resizeHeading')
  dialog.style.cssText='width:min(950px,96vw);border:1px solid #bacbc4;border-radius:14px;color:#193e34;background:#fffdf7'
  dialog.innerHTML=`<div class="bar"><h2 id="resizeHeading">Resize rooms</h2>
    <button id="cancelShift" style="margin-left:auto">Cancel</button></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:20px">
    <div id="drawing" style="background:#f1f4ed"></div>
    <div><label>Interior partition<select id="partition">${partitions.map((w,i)=>
      `<option value="${i}">${i+1} · ${esc(w.rooms.map(roomName).join(' / '))}</option>`).join('')}</select></label>
    <p>Choose a partition on the plan or in the list. Connected sections may move together. Furniture stays in place.</p>
    <label>Shift in centimetres<input id="shift" type="number" step="1" value="0"></label>
    <div class="bar"><button id="minus"></button><button id="plus"></button></div>
    <div id="resultShift" role="status"></div>
    <button class="primary" id="applyShift" disabled>Apply changes</button></div></div>`
  document.body.append(dialog)
  const el=id=>dialog.querySelector('#'+id)
  const select=el('partition'), input=el('shift'), status=el('resultShift')
  let candidate
  function preview(){
    const wall=partitions[select.selectedIndex]
    const vertical=wall.a[0]===wall.b[0]
    el('minus').textContent=(vertical?'Left':'Up')+' 5 cm'
    el('plus').textContent=(vertical?'Right':'Down')+' 5 cm'
    const delta=input.valueAsNumber
    const result=movePartition(project,wall.id,delta/100)
    candidate=null
    el('applyShift').disabled=true
    const next=result.project
    const drawing=el('drawing')
    drawing.innerHTML=plan(next)
    const svg=drawing.querySelector('svg')
    svg.style.cssText='display:block;width:100%;height:clamp(290px,58vh,620px)'
    const newWalls=next.floors[0].walls.filter(w=>!w.exterior)
    newWalls.forEach((w,i)=>{
      const line=document.createElementNS(svg.namespaceURI,'line')
      const selected=w.id===wall.id
      for(const [k,v] of Object.entries({x1:w.a[0],y1:w.a[1],x2:w.b[0],y2:w.b[1],
        stroke:selected?'#b84818':'#007361','stroke-width':selected?.21:.32,opacity:selected?.9:.24})){
        line.setAttribute(k,v)
      }
      line.style.cursor='pointer'
      line.onclick=()=>{select.selectedIndex=i;select.onchange()}
      svg.append(line)
    })
    if(!Number.isInteger(delta)){status.textContent='Enter a whole number of centimetres.';return}
    if(delta===0){status.textContent='The selected section is orange. Negative values move left or up.';return}
    if(result.errors.length){status.textContent=result.errors.slice(0,2).join(' · ');return}
    try{
      const cost=estimate(next,project.cost.rate,project.metadata.pricing||{})
      const changes=next.floors[0].rooms.map(r=>{
        const before=area(rooms.find(o=>o.id===r.id).polygon),after=area(r.polygon)
        return Math.abs(before-after)<.0001?'':`<div class="pair">${esc(r.name)} <b>${before.toFixed(2)} → ${after.toFixed(2)} m²</b></div>`
      })
      status.innerHTML=changes.join('')+`<p>Priced total · ${money(cost.total)}${cost.unpriced.length?' · Incomplete quote':''}${cost.remaining<0?' · Over budget':''}</p>`
      candidate=next
      el('applyShift').disabled=false
    }catch(error){status.textContent=error.message}
  }
  select.onchange=()=>{input.value=0;preview()}
  input.oninput=preview
  for(const [id,step] of [['minus',-5],['plus',5]])el(id).onclick=()=>{
    input.value=(Number(input.value)||0)+step
    preview()
  }
  el('cancelShift').onclick=()=>dialog.close()
  el('applyShift').onclick=()=>{if(candidate&&commit(candidate))dialog.close()}
  dialog.onclose=()=>dialog.remove()
  preview()
  dialog.showModal()
}
