import {edit} from './geometry.js'

// Convert client pixels with the SVG viewBox transform, including letterboxing.
export function bindPlacement(svg,current,select,commit,msg){
  const nodes=[...svg.querySelectorAll('[data-piece]')]
  const items=()=>current().floors[0].furniture
  const point=(e,inverse)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse)
  let drag
  function show(id){
    for(const node of nodes){
      const active=items()[+node.dataset.piece]?.id===id
      node.setAttribute('stroke',active?'#ad4c22':'#345e54')
      node.setAttribute('stroke-width',active?'.08':'.025')
    }
  }
  function reset(){
    if(!drag)return
    const {node,original,id}=drag
    drag=null
    node.setAttribute('transform',original)
    show(id)
  }
  for(const node of nodes){
    const item=()=>items()[+node.dataset.piece]
    node.style.cssText='touch-action:none;cursor:grab'
    node.onpointerdown=e=>{
      if(e.button!==0||drag)return
      e.preventDefault()
      const {id,x,z}=item()
      const inverse=svg.getScreenCTM().inverse()
      select(id)
      node.setPointerCapture(e.pointerId)
      drag={node,id,x,z,inverse,start:point(e,inverse),pointer:e.pointerId,original:node.getAttribute('transform')}
    }
    node.onpointermove=e=>{
      if(drag?.pointer!==e.pointerId)return
      const pt=point(e,drag.inverse),{x,z,id,start,original}=drag
      const dx=Math.round((pt.x-start.x)*100)/100,dz=Math.round((pt.y-start.y)*100)/100
      if(dx===drag.dx&&dz===drag.dz)return
      Object.assign(drag,{dx,dz})
      node.setAttribute('transform','translate('+dx+' '+dz+') '+original)
      drag.result=edit(current(),{id,x:+(x+dx).toFixed(3),z:+(z+dz).toFixed(3)})
      const invalid=drag.result.errors.length>0
      node.setAttribute('stroke',invalid?'#c62028':'#008057')
      msg(invalid?'Blocked. '+drag.result.errors[0]:'Release to place · '+(x+dx).toFixed(2)+' × '+(z+dz).toFixed(2)+' m')
    }
    node.onpointerup=e=>{
      if(drag?.pointer!==e.pointerId)return
      const {dx,dz,result}=drag
      reset()
      if((dx||dz)&&!result.errors.length)commit(result.project)
      else msg(result?.errors[0]||'')
    }
    node.onpointercancel=node.onlostpointercapture=e=>{
      if(drag?.pointer===e.pointerId){reset();msg('')}
    }
  }
  return show
}
