// The viewer owns the geometry. This controller owns time and short-lived controls.
const stages=['Site','Floor slab','Walls','Doors and windows','Furniture','Grounds','Roof']

export function timeline(host,viewer,finish){
  host.innerHTML=`<div class="bar">
    <button data-play>Play</button><button data-prev aria-label="Previous stage">←</button>
    <select aria-label="Assembly stage" data-step>${stages.map((name,i)=>`<option value="${i}">${i} · ${name}</option>`).join('')}</select>
    <button data-next aria-label="Next stage">→</button>
    <select aria-label="Playback speed" data-speed>
      <option value=".5">½× speed</option><option value="1" selected>1× speed</option><option value="2">2× speed</option>
    </select>
    <button data-finish>Finish</button>
    </div><input type="range" min="0" max="6" step=".01" value="0" data-progress aria-label="Construction progress" style="accent-color:#184637;padding:0">`
  const get=name=>host.querySelector('[data-'+name+']')
  const speed=get('speed'), play=get('play'),slider=get('progress'),step=get('step')
  let frame=0, value=0, previous=0
  function pause(){
    cancelAnimationFrame(frame)
    frame=0
    play.textContent=value===6?'Replay':'Play'
  }
  function render(t){
    value=Math.max(0,Math.min(6,t))
    const stage=Math.ceil(value)
    slider.value=value
    slider.setAttribute('aria-valuetext',stages[stage]+' · '+Math.round(value/6*100)+'%')
    step.value=stage
    get('prev').disabled=value===0
    get('next').disabled=value===6
    viewer.assemble(value)
    if(value===6){pause();finish()}
  }
  function advance(now){
    const dt=Math.max(0,Math.min(now-previous,120))
    previous=now
    render(value+dt*Number(speed.value)/1600)
    if(value<6)frame=requestAnimationFrame(advance)
  }
  function toggle(){
    if(frame)return pause()
    if(value>=6)render(0)
    previous=performance.now()
    play.textContent='Pause'
    frame=requestAnimationFrame(advance)
  }
  function seek(t){render(t);pause()}
  play.onclick=toggle
  step.onchange=()=>seek(Number(step.value))
  slider.oninput=()=>seek(slider.valueAsNumber)
  get('prev').onclick=()=>seek(Math.ceil(value)-1)
  get('next').onclick=()=>seek(Math.floor(value)+1)
  get('finish').onclick=()=>seek(6)
  render(0)
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)toggle()
  return ()=>{pause();host.replaceChildren();viewer.assemble(6)}
}
