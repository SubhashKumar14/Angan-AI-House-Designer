// Bare plots use feet. All dimensions leaving this module are metres.
const numbers = {one:1,two:2,three:3,four:4,five:5,six:6,single:1,double:2}
const words = {
  parking:'parking|carport|garage', garden:'garden|lawn', pooja:'pooja|puja|prayer room',
  elderly:'elderly|senior citizens?|aging parents|wheelchair', balcony:'balcony|balconies',
  office:'office|study room|work from home|wfh', ventilation:'ventilation|airy|cross breeze'
}

export function parse(input) {
  const issues = []
  const text = String(input).toLowerCase().replace(/(?<=\d),(?=\d)/g,'')
    .replace(/(?<=[a-z])-(?=[a-z])/g,' ')
    .replace(/\b(one|two|three|four|five|six|single|double)\b/g, w=>numbers[w])
  function read(label, pattern, fallback, convert=m=>m[1]) {
    const values = [...new Set(Array.from(text.matchAll(pattern), convert))]
    if (values.length > 1) issues.push('Resolve conflicting '+label+'.')
    return values[0] ?? fallback
  }
  const plot = read('plot sizes', /(-?\d+(?:\.\d+)?)\s*(ft|feet|m|metres?|meters?|')?\s*(?:x|×|by|\*)\s*(-?\d+(?:\.\d+)?)\s*(ft|feet|metres?|meters?|m\b|')?/g,'0,0',
    ([,w,u,d,v])=>[+w*((u||v)?.startsWith('m')?1:.3048),+d*((v||u)?.startsWith('m')?1:.3048)].join(','))
  const [width,depth] = plot.split(',').map(Number)
  const budget = read('budgets', /(-?\d+(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|cr|l|rupees?|inr|rs)\b|(?:₹|inr\b|rs\.?|rupees?\b|budget(?: of)?[: ]*)\s*(-?\d+(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|cr|l)?\b|\b(\d{5,})\b/g,0,
    ([,value,unit,prefixed,suffix,bare]) => {
      unit ||= suffix
      return Math.round(Number(value??prefixed??bare)*(unit?.startsWith('l')?1e5:unit?.startsWith('c')?1e7:1))
    })
  const count = (name,re,def=0)=>read(name,re,def,m=>Number(m[1]))
  const bhk = count('bedroom counts',/\b(\d+)[ -]*(?:b\s*h\s*k|bed(?:rooms?|s)?)\b/g)
  const attached = count('attached bathroom counts',/\b(\d+)\s+(?:attached|en suite)\b/g,/\b(attached bath|en suite)/.test(text)?1:0)
  const baths = count('bathroom counts',/\b(\d+)\s*(?:bath(?:room)?s?|toilets?)\b/g,Math.max(1,attached))
  const floors = count('floor counts',/\b(\d+)[ -]*(?:floors?|stor(?:ey|ie|y)s?)\b/g,/duplex/.test(text)?2:1)
  if (!(width>0 && depth>0)) issues.push('Supply positive plot dimensions.')
  if (!(budget>0)) issues.push('Supply a positive INR budget.')
  if (!(bhk>=1 && bhk<=4)) issues.push('Choose 1–4 bedrooms.')
  if (baths<1 || attached>baths || attached>bhk) issues.push('Check bathroom counts.')
  if (floors!==1) issues.push('Only single-storey layouts are available.')
  const requirements = {
    width,depth,budget,bhk,baths,attached,floors,
    property:read('property types',/\b(house|villa|apartment|flat)\b/g,'house',m=>m[1]==='flat'?'apartment':m[1]),
    facing:read('directions',/\b(north|south|east|west)\b/g,'east'),
    kitchen:read('kitchen types',/\b(open|closed|separate|enclosed)(?: plan)? kitchen/g,'closed',m=>m[1]==='open'?'open':'closed'),
    style:read('styles',/\b(modern|traditional|contemporary|minimalist|colonial|rustic)\b/g,''),
    materials:[...text.matchAll(/\b(brick|wood|timber|marble|granite|concrete|stone|steel)\b/g)].map(m=>m[0]).join(', ')
  }
  for (const [key,aliases] of Object.entries(words)) {
    requirements[key]=read(key,new RegExp('\\b(?:(no|without) (?:a )?)?(?:'+aliases+')\\b','g'),false,m=>!m[1])
  }
  return {requirements,issues,method:'Offline rules'}
}

// Precondition: geometry.validate already passed. Constraints always precede scoring.
function conflicts(r,p) {
  const reasons = [], f = p.features ?? {}, plot = p.plot
  const price = p.cost?.total
  if (!Number.isFinite(price) || price<=0) reasons.push('Missing cost')
  else if (!Number.isFinite(r.budget) || price>r.budget) reasons.push('Over budget')
  if (!(plot?.width>0 && plot.depth>0 && plot.width<=r.width+1e-6 && plot.depth<=r.depth+1e-6)) reasons.push('Plot mismatch')
  if (plot?.facing!==r.facing) reasons.push('Facing mismatch')
  if (p.floors?.length!==r.floors || r.floors!==1) reasons.push('Floor count mismatch')
  for (const key of ['property','bhk','kitchen']) if (!r[key] || f[key]!==r[key]) reasons.push('Different '+key)
  for (const key of ['baths','attached']) if (!(Number.isInteger(r[key]) && (f[key]??0)>=r[key])) reasons.push('Check '+key+' count')
  for (const key of ['parking','garden','pooja','office','balcony']) if (r[key] && !f[key]) reasons.push('Missing '+key)
  return reasons
}

function area(poly) {
  return Math.abs(poly.reduce((sum,[x,z],i)=>{
    const [u,v]=poly[(i+1)%poly.length]
    return sum+x*v-z*u
  },0))/2
}

// Optional similarities are precomputed normalized [0,1] scores indexed by project id.
// Weights are design hypotheses, never confidence estimates.
export function rank(r,projects,similarities=new Map()) {
  const accepted=[], rejected=[]
  for (const project of projects) {
    const reasons=conflicts(r,project)
    if (reasons.length) {
      rejected.push({project,score:0,reasons})
      continue
    }
    const f=project.features, floor=project.floors[0]
    const wants=['style','materials','elderly'].filter(key=>r[key])
    const matches=wants.filter(key=>r[key]===f[key])
    const embedding=similarities?.get?.(project.id)
    const semantic=Number.isFinite(embedding) && embedding>=0 && embedding<=1
    const preference=semantic?embedding:matches.length/Math.max(1,wants.length)
    const savings=1-project.cost.total/r.budget
    const rooms=floor.rooms
    const coverage=Math.min(1,rooms.reduce((n,room)=>n+area(room.polygon),0)/(r.width*r.depth))
    const links=Math.min(1,(floor.relationships?.length??0)/Math.max(1,rooms.length))
    const air=Number(r.ventilation && !!f.ventilation)
    const score=Math.round(30*preference+25*savings+20*coverage+15*links+10*air)
    reasons.push(semantic?'Semantic similarity':'Offline preference rules',
      '₹'+Math.round(r.budget-project.cost.total).toLocaleString('en-IN')+' remaining',
      Math.round(100*coverage)+'% room coverage', ...matches.map(key=>'Matches '+key))
    if (air) reasons.push('Ventilation preference matched')
    for (const key of [...wants,'ventilation']) if (r[key] && f[key]!==r[key]) reasons.push('Unconfirmed '+key)
    accepted.push({project,score,reasons})
  }
  return {accepted:accepted.sort((a,b)=>b.score-a.score || a.project.cost.total-b.project.cost.total),rejected}
}
