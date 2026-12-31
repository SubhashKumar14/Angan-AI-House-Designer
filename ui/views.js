import { area } from '../model.js'
export const esc = s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
export const money = n=>'₹'+ Math.round(n).toLocaleString('en-IN')
const size=r=>[0,1].map(i=>{
  const v=r.polygon.map(t=>t[i])
  return (Math.max(...v)-Math.min(...v)).toFixed(2)
}).join(' × ')
export const schedule=p=>p.floors[0].rooms.map(r=>`<div class="pair"><span>${esc(r.name)} · ${size(r)} m</span><b>${area(r.polygon).toFixed(1)} m²</b></div>`).join('')
export function plan(p,compact=false){
  const {width,depth,facing}=p.plot
  const {walls,rooms,furniture,openings}=p.floors[0]
  const line=(a,b,c,w)=>`<line x1="${Number(a[0])}" y1="${Number(a[1])}" x2="${Number(b[0])}" y2="${Number(b[1])}" stroke="${c}" stroke-width="${Number(w)}"/>`
  const rect=(o,c)=>`<rect x="${Number(o.x-o.width/2)}" y="${Number(o.z-o.depth/2)}" width="${Number(o.width)}" height="${Number(o.depth)}" fill="${c}" rx=".07"/>`
  return `<svg role="img" aria-label="${esc(p.name)} floor plan, ${esc(facing)} front at top" viewBox="-1 -1 ${Number(width+2)} ${Number(depth+2)}">
    <rect width="${Number(width)}" height="${Number(depth)}" fill="#e4ebdd" stroke="#708575" stroke-width=".04"/>
    <polygon points="${esc(p.buildable.polygon.join(' '))}" fill="none" stroke="#778f80" stroke-width=".035" stroke-dasharray=".18 .1"/>
    ${p.assets.map(o=>rect(o,o.type==='garden'?'#abc5a6':'#c5ccc5')).join('')}
    ${rooms.map(r=>`<polygon points="${esc(r.polygon.join(' '))}" fill="${({bedroom:'#f5e1c8',bathroom:'#c8dedd',living:'#fffaf0',kitchen:'#ebc6b0',utility:'#d6e3d1',balcony:'#c8ddc0'})[r.type]||'#f1eddc'}"/>`).join('')}
    ${furniture.map((o,i)=>{
      const a=Number(o.turns||0), w=Number(a%2?o.depth:o.width), d=Number(a%2?o.width:o.depth)
      return `<g data-piece="${i}" transform="translate(${Number(o.x)} ${Number(o.z)}) rotate(${a*90})" stroke="#345e54" stroke-width=".025">
        <title>${esc(o.type)}</title>
        <rect x="${-w/2}" y="${-d/2}" width="${w}" height="${d}" rx=".07" fill="#bcd0c5"/>
        <rect x="${-w*.44}" y="${-d*.45}" width="${w*.88}" height="${d*.17}" rx=".03" fill="#668e81"/>
      </g>`
    }).join('')}
    ${walls.map(w=>line(w.a,w.b,'#243f39',w.thickness)).join('')}
    ${openings.map(o=>{
      const {a,b,thickness}=walls.find(w=>w.id===o.wallId)
      const pt=d=>a.map((v,i)=>v+(b[i]-v)*(o.offset+d)/Math.hypot(b[0]-a[0],b[1]-a[1]))
      const start=pt(-o.width/2),end=pt(o.width/2)
      return o.type==='door'?line(start,end,'white',thickness+.03):line(start,end,o.open?'#749566':'#168ba7',thickness+.03)+line(start,end,'#e8fbff',thickness*.38)
    }).join('')}
    <g pointer-events="none" fill="#183832" stroke="#fffdf7" stroke-width=".065" paint-order="stroke" text-anchor="middle" font-size=".34">
    <text x="${width/2}" y="-.3">${width.toFixed(2)} m · ${esc(facing)} front</text>
    <text transform="translate(-.35 ${depth/2}) rotate(-90)">${depth.toFixed(2)} m</text>
    ${[...rooms,...p.assets].map(r=>{
      const pos=j=>r.polygon?r.polygon.reduce((n,t)=>n+t[j],0)/r.polygon.length:j?r.z:r.x
      return `<g transform="translate(${Number(pos(0))} ${Number(pos(1))}) rotate(${r.type==='hall'&&r.polygon[2][1]-r.polygon[0][1]>r.polygon[2][0]-r.polygon[0][0]?-90:0})"><text font-size="${compact?.31:.28}">${esc(r.name||r.type)}</text>
        ${compact||!r.polygon?'':`<text y=".33" font-size=".235">${size(r)} m</text>`}</g>`
    }).join('')}</g></svg>`
}
const titles={utility:"Utility room",width:'Plot width · m',depth:'Plot depth · m',houseWidth:'Home width · m (0 auto)',houseDepth:'Home depth · m (0 auto)',budget:'Budget · ₹',bhk:'Bedrooms',baths:'Bathrooms',attached:'Attached baths',elderly:'Accessible design',pooja:'Pooja room',location:'Location (reference only)',rate:'Demo rate · ₹/m²'}
const opts={property:['house','villa','apartment'],facing:['east','west','north','south'],kitchen:['open','closed']}
export function inputs(values){
  return Object.entries(values).map(([k,v])=>{
    const title=(Object.hasOwn(values,'offset')||Object.hasOwn(values,'x'))?(({x:'Centre X',z:'Centre Z',width:'Width',depth:'Depth',offset:'Wall offset'})[k]||k)+' · m':titles[k]||k[0].toUpperCase()+k.slice(1)
    if(typeof v==='boolean')return `<label class="check"><input type="checkbox" name="${k}" ${v?'checked':''}> ${title}</label>`
    return `<label>${title}${opts[k]?`<select required name="${k}">${opts[k].includes(v)?'':'<option value="" selected disabled>Choose direction</option>'}${opts[k].map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select>`:
      `<input name="${k}" ${k==='style'?'list="styles"':''} value="${esc(v)}" ${typeof v==='number'?'type="number" step="any" min="0" required':''}>`}</label>`
  }).join('')
}
export const read=form=>Object.fromEntries(Array.from(form.elements).filter(e=>e.name).map(e=>[e.name,e.type==='checkbox'?e.checked:e.type==='number'?e.valueAsNumber:e.value.trim()]))
