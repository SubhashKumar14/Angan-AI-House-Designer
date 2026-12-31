import {area} from '../area.js'
export {advise} from './advisor.js'

const money = n => {
  const rounded=Math.round(n)
  if(!Number.isSafeInteger(rounded)) throw new RangeError('Cost exceeds supported range')
  return rounded
}
function check(value,label,min=0){
  if(!Number.isFinite(value)||value<min) throw new RangeError('Invalid '+label)
  return value
}

// Validated A3 rooms tile the footprint at wall centre lines. This is a
// conceptual proxy, not a surveyed CPWD plinth area or clear carpet area.
export function measure(project){
  const q={floors:[],rooms:[],flooring:0,exteriorLength:0,partitionLength:0,
    wallArea:0,paintableArea:0,claddingArea:0,bands:0,brick:0,timber:0,stone:0,doors:[],windows:[],furniture:[]}
  for(const [floor,f] of project.floors.entries()){
    let sqm=0
    for(const r of f.rooms){
      const size=check(area(r.polygon),'room area',Number.EPSILON)
      q.rooms.push({floor,id:r.id,area:size})
      sqm+=size
    }
    q.floors.push(sqm)
    q.flooring+=sqm
    for(const item of f.furniture??[]) q.furniture.push({floor,id:item.id,type:item.type})
    const deductions=new Map()
    for(const {id,wallId,width,height,type,open} of f.openings??[]){
      const size=check(width,'opening width')*check(height,'opening height')
      deductions.set(wallId,(deductions.get(wallId)??0)+size)
      if(!open) q[type==='door'?'doors':'windows'].push({floor,id,wallId,width,height})
    }
    for(const w of f.walls??[]){
      const length=Math.hypot(w.a[0]-w.b[0],w.a[1]-w.b[1])
      const gross=length*check(w.height,'wall height')
      const net=check(gross-(deductions.get(w.id)??0),'net wall surface')
      deductions.delete(w.id)
      q[w.exterior?'exteriorLength':'partitionLength']+=length
      q.wallArea+=gross*2
      q.paintableArea+=net*2
      if(w.exterior) q.claddingArea+=net
      for(const side of ['insideFinish','outsideFinish']) if(['bands','brick','timber','stone'].includes(w[side])) q[w[side]]+=net
    }
    if(deductions.size) throw new Error('Opening has no matching wall')
  }
  check(q.flooring,'floor area',Number.EPSILON)
  const roof=project.roof
  q.roofFootprint=roof?.polygon ? check(area(roof.polygon),'roof footprint',Number.EPSILON) : 0
  q.roofArea=q.roofFootprint
  if(roof?.type==='gable'){
    // Ridge runs along z. Price the two sloping faces within the wall lines.
    const xs=roof.polygon.map(point=>point[0])
    const halfSpan=check((Math.max(...xs)-Math.min(...xs))/2,'roof span',Number.EPSILON)
    q.roofArea*=Math.hypot(halfSpan,check(roof.rise,'roof rise',Number.EPSILON))/halfSpan
  }
  return q
}

export function estimate(project,rate,options={}){
  const {lowRate=rate,highRate=rate,contingencyPct=0,budget=project.requirements?.budget,
    bandRate=180,source={},alternatives=[]}=options
  check(rate,'rate',Number.EPSILON)
  check(lowRate,'low rate',Number.EPSILON)
  check(highRate,'high rate',rate)
  if(lowRate>rate) throw new RangeError('Low rate exceeds selected rate')
  if(budget!=null) check(budget,'budget')
  const factor=1+check(contingencyPct,'contingency percentage')/100
  const quantities=measure(project)
  const sqm=quantities.flooring
  const base=money(sqm*rate)
  const items=[],unpriced=[],seen=new Set()
  const finishes=[]
  let finish=0
  for(const name of ['bands','brick','timber','stone']){
    const unit=name==='bands'?bandRate:options[name+'Rate']
    if(unit!=null) check(unit,name+' rate')
    const sqm=quantities[name]
    if(!sqm) continue
    const amount=unit==null?null:money(sqm*unit)
    if(amount==null) unpriced.push(name+' finish')
    else finish+=amount
    finishes.push({name,sqm,rate:unit??null,amount})
  }
  let upgrades=0
  for(const item of project.upgrades??[]){
    const {id,name=id,price,quantity=1,includedPrice=0}=item
    if(typeof id!=='string'||!id.trim()||seen.has(id)) throw new Error('Missing or duplicate upgrade ID')
    seen.add(id)
    if(price==null){unpriced.push(name);continue}
    const difference=check(price,'unit price')-check(includedPrice,'included price')
    if(difference<0) throw new Error('Quote a revised base for below-baseline substitutions')
    const amount=money(difference*check(quantity,'quantity'))
    items.push({id,name,amount,optional:item.optional===true})
    upgrades+=amount
  }
  const furnitureItems=[]
  let furniture=0
  const rates=options.furnitureRates
  if(rates!=null){
    if(typeof rates!=='object'||Array.isArray(rates)) throw new TypeError('Invalid furniture quotes')
    for(const type of ['bed','sofa','counter']){
      const rate=rates[type]??null
      if(rate!==null) check(rate,type+' unit price')
      const quantity=quantities.furniture.filter(item=>item.type===type).length
      if(!quantity) continue
      const amount=rate===null?null:money(rate*quantity)
      if(amount===null) unpriced.push(type+' furniture')
      else furniture+=amount
      furnitureItems.push({type,quantity,rate,amount})
    }
  }
  let roofUpgrade=0
  if(options.roofRate!=null) check(options.roofRate,'gable finish rate')
  if(project.roof?.type==='gable' && options.roofRate!==undefined){
    if(options.roofRate===null) unpriced.push('Gable finish')
    else roofUpgrade=money(quantities.roofArea*options.roofRate)
  }
  const extras=finish+upgrades+furniture+roofUpgrade
  const subtotal=base+extras
  const total=money(subtotal*factor)
  const range=r=>money((money(sqm*r)+extras)*factor)
  const savings=[]
  function offer(id,name,alternative,tradeoff){
    if(!unpriced.length && alternative<total) savings.push({id,name,amount:total-alternative,tradeoff})
  }
  if(roofUpgrade) offer('roof','Keep the included roof finish',money((subtotal-roofUpgrade)*factor),'Remove only the decorative premium after confirming equivalent weather protection')
  if(finish) offer('plain','Restore base finish',money((subtotal-finish)*factor),'Removes decorative wall upgrades')
  for(const item of items) if(item.optional) offer(item.id,item.name,money((subtotal-item.amount)*factor),'Defer optional addition')
  for(const a of alternatives) if(a.compatible===true && a.tradeoff && !a.unpriced?.length)
    offer(a.id,a.name,check(a.total,'alternative total',1),a.tradeoff)
  return {rate,sqm,area:sqm,base,roofUpgrade,finish,finishes,bandRate,furniture,furnitureItems,upgrades,items,contingency:total-subtotal,
    total,low:range(lowRate),high:range(highRate),remaining:budget==null?null:budget-total,
    utilization:budget?100*total/budget:null,costPerSqFt:money(total*.3048**2/sqm),
    quantities,unpriced,savings:savings.sort((a,b)=>b.amount-a.amount),
    source:{kind:'illustrative',name:'Planning scenario',date:null,region:'Unspecified',
      quality:'Standard',inclusions:'Base construction and standard finishes',...source},
    exclusions:['Land','Approvals','Professional fees','Unusual soil and foundations',
      'Unspecified external infrastructure','Unpriced additions and unquoted furnishing']}
}
