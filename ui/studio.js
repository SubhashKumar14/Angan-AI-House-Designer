import {request} from './requests.js'
import {bindPlacement} from '../placement.js'
import {resizeRooms} from '../partitions.js'
import {estimate} from '../cost/index.js'
import {timeline} from '../assembly.js'
import {rotateFurniture,edit,addFurniture,removeFurniture} from '../geometry.js'
import {plan,schedule,esc,money,inputs,read} from './views.js'
export function studio({page,$,msg,p,change,capture}){
  let highlight,viewer,stopAssembly,epoch=0,roof=true
  const past=[],future=[]
  const floor=()=>p.floors[0]
  const objects=()=>[...floor().openings,...floor().furniture]
  const options=items=>items.map(o=>`<option value="${esc(o.id)}">${esc(o.name||o.type+' · '+o.id)}</option>`).join('')
  page(`<small>04 / DESIGN STUDIO</small>
    <div class="bar studio-tools"><input id="name" aria-label="Project name" value="${esc(p.name)}"><button id="undo">Undo</button><button id="redo">Redo</button>
    <button id="plan">Floor plan</button><button id="resize">Resize rooms</button><button id="orbit">Exterior</button><button id="assemble">Build in 3D</button><button id="walk">Walk</button><button id="roof">Toggle roof</button>
    <select id="rooms" aria-label="Visit room"><option value="">Visit room…</option>${options(floor().rooms)}</select></div>
    <details id="assistant"><summary>Edit in words</summary>
      <form id="instruction">
        <label>One change at a time<textarea id="request" required maxlength="180" rows="1" placeholder="Paint living room walls sage"></textarea></label>
        <button type="submit">Apply request</button>
        <output id="answer" role="status"></output>
      </form>
      <p>Try “Paint selected wall cream”, “Paint exterior walls terracotta”, “Visit bedroom 1”, “Add a sofa in living”, “Hide roof” or “Undo”.</p>
    </details>
    <div class="work"><article><h2>Layout</h2>
    <details id="furnish"><summary>Add furniture</summary>
      <label>Room<select id="targetRoom">${options(floor().rooms)}</select></label>
      <label>Item<select id="kind"><option value="bed">Bed</option><option value="sofa">Sofa</option><option value="counter">Kitchen counter</option></select></label>
      <button id="addItem">Place in room</button>
      <p>Enable furniture quotes in Costs to price placed items.</p>
    </details><p>Edit an opening or furnishing</p><select id="item" aria-label="Object">${options(objects())}</select>
    <form id="edit"></form><div id="turns" hidden><p id="orientation"></p><button id="left90">↶ 90°</button> <button id="right90">↷ 90°</button></div><button id="removeItem" hidden>Remove furniture</button><p>Metres from the plot origin or along the wall to the opening centre.</p>
    <details><summary>Room schedule</summary><div id="schedule"></div></details></article>
    <div class="drawing-pane"><div class="bar quick"><button id="layoutPanel">Edit layout</button><button id="materialPanel">Edit surfaces</button></div><div id="stage"></div><div id="timeline"></div><p id="hint"></p></div>
    <article><h2>Materials</h2><label>Wall face<select id="wall">${floor().walls.map((w,i)=>['inside','outside'].map(side=>`<option value="${i}:${side}">${esc(w.id)} · ${w.exterior?side:esc(w.rooms[side==='inside'?0:1])}</option>`).join('')).join('')}</select></label>
    <button id="focusWall">Inspect face in 3D</button><label>Wall colour<input id="color" type="color"></label><div class="bar">${['#f5ead6','#cd8766','#70856c','#35494c'].map(c=>`<button aria-label="Colour ${c}" data-color="${c}" style="background:${c}"></button>`).join('')}</div>
    <label>Finish<select id="finish"><option>plain</option><option>bands</option><option>brick</option><option>timber</option><option>stone</option></select></label>
    <div id="swatch" aria-hidden="true"></div><output id="colourCode"></output><p id="impact" role="status"></p><p>Set additional finish rates in Costs. Colour changes alone are free.</p><div class="bar"><button class="primary" id="paint">Apply</button><button id="reset">Default</button></div></article></div>
    <div id="total"></div>`)
  $('layoutPanel').onclick=()=>$('item').focus()
  $('materialPanel').onclick=()=>$('wall').focus()
  function swatch(){
    $('swatch').dataset.finish=$('finish').value
    $('swatch').style.backgroundColor=$('color').value
    $('colourCode').textContent=$('color').value.toUpperCase()+' · '+$('finish').value+' sample'
  }
  $('color').oninput=swatch
  function endAssembly(){
    stopAssembly?.()
    if(stopAssembly){
      $('stage').style.height=''
      $('hint').textContent='Drag to orbit · Select a wall to paint'
    }
    stopAssembly=null
  }
  function clear(){
    highlight=null
    endAssembly()
    epoch++
    viewer?.dispose();viewer=null
    $('stage').replaceChildren()
  }
  function draw(){
    clear()
    $('stage').innerHTML=plan(p)
    highlight=bindPlacement($('stage').querySelector('svg'),()=>p,id=>{
      $('item').value=id
      $('item').onchange()
    },commit,text=>{$('hint').textContent=text||'Drag furniture or select it to rotate.'})
    highlight($('item').value)
    $('hint').textContent='Drag furniture or select it to rotate. Blue windows · White doorways · Dimensions in metres'
  }
  function refresh(){
    $('undo').disabled=!past.length;$('redo').disabled=!future.length
    $('schedule').innerHTML=schedule(p)
    const c=p.cost
    $('total').textContent=c.area.toFixed(2)+' m² · '+money(c.total)+' · '+money(Math.abs(c.remaining))+(c.remaining<0?' over budget':' remaining')+(c.unpriced.length?' · Incomplete estimate':'')
    $('name').value=p.name
    if(p.metadata.pricing?.furnitureRates)$('total').textContent+=' · Furniture '+money(c.furniture)
    const selected=$('item').value
    $('item').innerHTML=options(objects())
    if(objects().some(o=>o.id===selected))$('item').value=selected
    $('item').onchange();$('wall').onchange()
  }
  function commit(next,history=true,redraw=true){
    try{change(next)}catch(e){msg(e.message);return}
    if(history){past.push(p);if(past.length>30)past.shift();future.length=0}
    p=next;msg('');refresh()
    if(redraw)draw()
    return true
  }
  $('undo').onclick=()=>{future.push(p);commit(past.pop(),false)}
  $('redo').onclick=()=>{past.push(p);commit(future.pop(),false)}
  $('name').onchange=e=>commit({...p,name:e.target.value.trim()||p.name},true,false)
  $('item').onchange=()=>{
    const o=objects()[$('item').selectedIndex]
    highlight?.(o.id)
    $('turns').hidden=!!o.wallId
    $('orientation').textContent='Orientation · '+((o.turns||0)*90)+'°'
    $('removeItem').hidden=!!o.wallId
    const keys=o.wallId?['offset','width']:['x','z','width','depth']
    $('edit').innerHTML=inputs(Object.fromEntries(keys.map(k=>[k,Number(o[k].toFixed(6))])))+'<button>Apply dimensions</button>'
  }
  for(const [button,step] of [['left90',-1],['right90',1]]){
    $(button).onclick=()=>{
      const id=$('item').value
      const old=floor().furniture.find(o=>o.id===id)
      const result=rotateFurniture(p,id,step)
      if(result.errors.length)return msg(result.errors.join(' · '))
      if(commit(result.project)){
        const next=floor().furniture.find(o=>o.id===id)
        if(next.x!==old.x||next.z!==old.z)msg('Rotated and moved to a clear spot in the same room.')
      }
    }
  }
  $('addItem').onclick=()=>{
    const result=addFurniture(p,$('targetRoom').value,$('kind').value)
    if(result.errors.length)return msg(result.errors.join(' · '))
    const added=result.project.floors[0].furniture.find(a=>!floor().furniture.some(b=>b.id===a.id))
    if(commit(result.project)){
      $('item').value=added.id
      $('item').onchange()
      msg('Placed '+added.type+'. Adjust its dimensions below.')
    }
  }
  $('removeItem').onclick=()=>{
    const result=removeFurniture(p,$('item').value)
    if(result.errors.length)return msg(result.errors.join(' · '))
    commit(result.project)
  }
  $('edit').onsubmit=e=>{
    e.preventDefault()
    const result=edit(p,{id:$('item').value,...read(e.target)})
    if(result.errors.length)return msg(result.errors.join(' · '))
    commit(result.project)
  }
  const selection=()=> $('wall').value.split(':')
  $('wall').onchange=()=>{
    const [i,s]=selection(),w=floor().walls[i]
    $('color').value=w[s];$('finish').value=w[s+'Finish']||'plain'
    previewFinish()
  }
  $('finish').onchange=previewFinish
  function previewFinish(){
    swatch()
    const [i,side]=selection(), finish=$('finish').value
    const candidate=structuredClone(p)
    candidate.floors[0].walls[i][side+'Finish']=finish
    const options=p.metadata.pricing||{}
    const rate=finish==='plain'?0:finish==='bands'?p.cost.bandRate:options[finish+'Rate']
    const impact=$('impact')
    if(rate==null){
      impact.textContent='Unpriced finish. Enter a quote in Costs after applying.'
      return
    }
    try{
      const next=estimate(candidate,p.cost.rate,options)
      const delta=next.total-p.cost.total
      const change=delta===0?'No change':(delta>0?'+':'−')+money(Math.abs(delta))
      const status=next.unpriced.length?' · Incomplete estimate':next.remaining<0?' · Over budget':''
      impact.textContent=money(rate)+'/m² · '+change+' to priced total · '+money(next.total)+status
    }catch(e){impact.textContent=e.message}
  }
  for(const b of document.querySelectorAll('[data-color]'))b.onclick=()=>{$('color').value=b.dataset.color;swatch()}
  function paint(reset){
    const next=structuredClone(p),[i,s]=selection(),w=next.floors[0].walls[i]
    w.defaults??={inside:w.inside,outside:w.outside}
    w[s]=reset?w.defaults[s]:$('color').value
    w[s+'Finish']=reset?'plain':$('finish').value
    if(!commit(next,true,false))return
    endAssembly()
    if(viewer){viewer.paint(w.id,s,w[s],w[s+'Finish']);snapshot()}
    else msg('Finish saved to this design. Use Exterior to view colours.')
  }
  $('paint').onclick=()=>paint(false)
  $('reset').onclick=()=>paint(true)
  function snapshot(){
    const canvas=$('stage').querySelector('canvas')
    if(!canvas||!canvas.width||!canvas.height)return capture(null)
    try{capture(canvas.toDataURL('image/jpeg',.8))}
    catch{capture(null)}
  }
  async function scene(action){
    endAssembly()
    let token=++epoch
    $('hint').textContent='Loading 3D…'
    try{
      const {mount}=await import('../view.js')
      if(token!==epoch)return
      if(!viewer){
        clear();token=epoch;roof=true
        viewer=mount($('stage'),p,(id,side)=>{
          $('wall').value=floor().walls.findIndex(w=>w.id===id)+':'+side
          $('wall').onchange()
        })
        for(const w of floor().walls)for(const s of ['inside','outside'])
          if(w[s+'Finish'])viewer.paint(w.id,s,w[s],w[s+'Finish'])
      }
      const status=action(viewer)
      if(stopAssembly){
        $('hint').textContent='Use the slider or arrows to inspect each stage. Drag to orbit. This is a visual sequence only.'
        return
      }
      viewer.roof(roof);snapshot()
      if(status===false){
        $('hint').textContent='No clear camera position. Try another room or move furniture.'
        return
      }
      $('hint').textContent=(typeof status==='string'?status+' · ':'')+'Select a wall to paint · Drag to look · Walk with WASD · Shift slows · Arrow keys turn · R resets · Esc exits · Touch: move on left third, look on right'
      return true
    }catch{if(token===epoch && $('stage')){capture(null);$('stage').style.height='';draw();msg('3D unavailable. Check WebGL 2 and local resources.')}}
  }
  $('resize').onclick=()=>resizeRooms(p,commit)
  $('focusWall').onclick=()=>scene(v=>{
    const [i,side]=selection()
    const ok=v.focusWall(floor().walls[i].id,side)
    msg(ok?'Inspecting the selected face. Drag to look around. Escape returns to exterior.':'No clear viewpoint. Choose another wall face.')
  })
  $('assemble').onclick=()=>scene(v=>{
    $('stage').style.height='clamp(260px,50vh,680px)'
    v.orbit(true,true)
    v.roof(roof=true)
    snapshot()
    stopAssembly=timeline($('timeline'),v,snapshot)
  })
  // Capture the current camera before navigation builds the report. WebGL
  // may have discarded its drawing buffer since the last camera movement.
  function captureView(){
    if(!viewer)return
    try{
      if(stopAssembly)endAssembly()
      else viewer.assemble(6)
      snapshot()
    }catch{capture(null)}
  }
  for(const id of ['summary','home','compare','design','cost']){
    $(id)?.addEventListener('click',captureView,true)
  }
  $('plan').onclick=()=>{captureView();draw()}
  $('orbit').onclick=()=>scene(v=>v.orbit())
  $('walk').onclick=()=>scene(v=>v.walk())
  $('roof').onclick=()=>scene(v=>{roof=!roof;v.orbit(!roof);v.roof(roof)})
  $('rooms').onchange=e=>{
    const select=e.currentTarget
    const id=select.value
    if(!id)return
    const label=select.selectedOptions[0].textContent
    select.value=''
    scene(v=>v.guide(id)?'Last visit · '+label:false)
  }
  $('instruction').onsubmit=async event=>{
    event.preventDefault()
    const answer=$('answer')
    try{
      const action=request(p,$('request').value,selection())
      if(action.kind==='undo'){
        if(!past.length)throw Error('Nothing to undo.')
        $('undo').click()
        answer.textContent='Undid the last design change.'
      }else if(action.kind==='visit'||action.kind==='roof'){
        answer.textContent='Opening 3D…'
        const ok=await scene(v=>{
          if(action.kind==='visit')return v.guide(action.room.id)
          roof=action.show
          v.orbit(!roof)
        })
        answer.textContent=ok?(action.room?'Visiting '+action.room.name:roof?'Roof visible.':'Roof hidden.'):
          'Could not open that view. Check the 3D controls and camera clearance.'
      }else{
        if(!commit(action.project,true,action.kind==='add'))throw Error('Change rejected. Review the design constraints.')
        if(action.kind==='paint'){
          endAssembly()
          if(viewer){
            for(const change of action.changes)viewer.paint(...change)
            snapshot()
          }
        }
        answer.textContent=action.message
      }
    }catch(error){answer.textContent=error.message}
  }
  refresh();draw()
  return clear
}
