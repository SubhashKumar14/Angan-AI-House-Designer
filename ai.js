// Bare plots use feet. All dimensions leaving this module are metres.
const numbers = {one:1,two:2,three:3,four:4,five:5,six:6,single:1,double:2}
const words = {
  utility:'utility room|utility area|utility space|laundry room|laundry area|laundry|utility(?! bills?\\b)',
  parking:'parking|carport|garage', garden:'garden|lawn', pooja:'pooja|puja|prayer room',
  elderly:'elderly|senior citizens?|aging parents|wheelchair', balcony:'balcony|balconies',
  office:'office|study room|work from home|wfh', ventilation:'ventilation|airy|cross breeze'
}

export function parse(input) {
  const issues = []
  const text = String(input).toLowerCase().replace(/(?<=\d),(?=\d)/g,'')
    .replace(/[′’]/g,"'").replace(/[″”]/g,'"')
    .replace(/(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*-?\s*(\d+(?:\.\d+)?)\s*(?:"|inches|inch|in\b)/g,
      (_,feet,inches)=>{
        if(+inches>=12 || !Number.isInteger(+feet)){
          issues.push('Use whole feet and inches below 12.')
          return '0ft'
        }
        return (+feet + Number(inches)/12)+'ft'
      })
    .replace(/\b(?:traditional kerala|kerala traditional) (?:style|architecture|design)/g,'kerala style')
    .replace(/(?<=[a-z])-(?=[a-z])/g,' ')
    .replace(/\b(one|two|three|four|five|six|single|double)\b/g, w=>numbers[w])
    // Combine adjacent crore and lakh components before checking competing budgets.
    .replace(/(?<![.\d])(\d+)\s*(?:crores?|cr)\s+(\d{1,2}(?:\.\d+)?)\s*(?:lakhs?|lacs?|l)\b/g,
      (_,crores,lakhs)=>(Number(crores)*100+Number(lakhs))+' lakh')
  function read(label, pattern, fallback, convert=m=>m[1]) {
    const values = [...new Set(Array.from(text.matchAll(pattern), convert))]
    if (values.length > 1) issues.push('Resolve conflicting '+label+'.')
    return values[0] ?? fallback
  }
  const plot = read('plot sizes', /(?<![\w.'"])(-?\d+(?:\.\d+)?)\s*(ft|feet|m|metres?|meters?|')?\s*(?:x|×|by|\*)\s*(-?\d+(?:\.\d+)?)\s*(ft|feet|metres?|meters?|m\b|')?(?![\w"']|\.\d)/g,'0,0',
    ([,w,u,d,v])=>[+w*((u||v)?.startsWith('m')?1:.3048),+d*((v||u)?.startsWith('m')?1:.3048)].join(','))
  const [width,depth] = plot.split(',').map(Number)
  // Bare six-digit values may be Indian PIN codes. Require a money marker for these.
  const budget = read('budgets', /(-?\d+(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|cr|l|rupees?|inr|rs)\b|(?:₹|inr\b|rs\.?|rupees?\b|budget(?: of)?[: ]*)\s*(-?\d+(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|cr|l)?\b|\b(\d{7,})\b/g,0,
    ([,value,unit,prefixed,suffix,bare]) => {
      unit ||= suffix
      return Math.round(Number(value??prefixed??bare)*(unit?.startsWith('l')?1e5:unit?.startsWith('c')?1e7:1))
    })
  const count = (name,re,def=0)=>read(name,re,def,m=>Number(m[1]))
  const bhk = count('bedroom counts',/\b(\d+)[ -]*(?:b\s*h\s*k|bed(?:rooms?|s)?)\b/g)
  const attached = count('attached bathroom counts',/\b(\d+)\s+(?:attached|en ?suite)\b/g,
    /\b(?:no|without) (?:an? )?(?:attached|en ?suite)/.test(text)?0:
    /\b(?:attached (?:bath|toilet|washroom)|en ?suite)/.test(text)?1:0)
  const common = count('common bathroom counts',/\b(\d+)\s+(?:common|shared|guest)\s+(?:bath(?:room)?s?|washrooms?|toilets?)\b/g,
    /\b(?:no|without) (?:a )?(?:common|shared|guest)/.test(text)?0:
    /\b(?:common|shared|guest) (?:bath|toilet|washroom)/.test(text)?1:0)
  const baths = count('bathroom counts',/\b(\d+)\s*(?:total )?(?:bath(?:room)?s?|washrooms?|toilets?)\b/g,Math.max(1,attached+common))
  const floors = read('floor counts',/\b(?:g|ground)\s*(?:\+|plus)\s*(\d+)\b|\b(\d+)[ -]*(?:floors?|stor(?:ey|ie|y)s?)\b|\bduplex\b/g,1,
    m=>m[1]!=null?1+Number(m[1]):Number(m[2]??2))
  if (!(width>0 && depth>0)) issues.push('Supply positive plot dimensions.')
  if (!(budget>0)) issues.push('Supply a positive INR budget.')
  if (!(bhk>=1 && bhk<=4)) issues.push('Choose 1–4 bedrooms.')
  if (baths<1 || attached+common>baths || attached>bhk) issues.push('Check bathroom counts.')
  if (floors!==1) issues.push('Only single-storey layouts are available.')
  const diagonal=/\b(?:(?:north|south)\s*(?:east|west)|[ns]\s*[ew])\b/.test(text)
  if(diagonal) issues.push('Diagonal facing is unsupported. Select north, south, east or west before comparing.')
  const requirements = {
    width,depth,budget,bhk,baths,attached,floors,
    property:read('property types',/\b(house|villa|apartment|flat(?!\s+roof))\b/g,'house',m=>m[1]==='flat'?'apartment':m[1]),
    facing:diagonal?'':read('directions',/\b(north|south|east|west)\b/g,'east'),
    kitchen:read('kitchen types',/\b(?:(no|not|without|avoid)(?: an?)? )?(open|closed|separate|enclosed)(?: plan)? kitchen/g,
      'closed',m=>(m[2]==='open')!==Boolean(m[1])?'open':'closed'),
    style:read('styles',/\b(kerala(?= (?:style|architecture|design|inspired|traditional))|modern|traditional|contemporary|minimalist|colonial|rustic)\b/g,''),
    materials:[...text.matchAll(/\b(brick|wood|timber|marble|granite|concrete|stone|steel)\b/g)].map(m=>m[0]).join(', ')
  }
  // Extend negation over coordinated amenities, but stop at a new clause.
  const mentions=new Map()
  const feature=new RegExp('\\b(?:'+Object.values(words).join('|')+')\\b','g')
  const modifier='(?:(?:a|an|any|small|private|car|covered|natural|home)\\s+)*'
  const negate=new RegExp('\\b(?:no|without|neither|avoid|skip|exclude|omit|remove|do not (?:need|want|include)|don[’\']t (?:want|need|include))\\s+'+modifier+'$')
  const join=new RegExp('^\\s*(?:room\\s*)?,?\\s*(?:and|or|nor|&)\\s*'+modifier+'$')
  let end=0,negative=false
  for (const match of text.matchAll(feature)) {
    const gap=text.slice(end,match.index)
    negative=negate.test(gap) || (negative && join.test(gap))
    end=match.index+match[0].length
    const key=Object.keys(words).find(k=>new RegExp('^(?:'+words[k]+')$').test(match[0]))
    if(/^\s+(?:is )?(?:not (?:required|needed|wanted)|unnecessary)\b/.test(text.slice(end))) negative=true
    if(mentions.has(key) && mentions.get(key)===negative) issues.push('Resolve conflicting '+key+'.')
    mentions.set(key,!negative)
  }
  for(const key of Object.keys(words)){
    if(key==='utility' && !mentions.get(key)) continue
    requirements[key]=mentions.get(key)??false
  }
  const missing=[]
  if(!(width>0 && depth>0)) missing.push('plot')
  if(!budget) missing.push('budget')
  if(!bhk) missing.push('bhk')
  return {requirements,issues,missing,method:'Offline rules'}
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
  for (const key of ['parking','garden','pooja','office','balcony','utility']) if (r[key] && !f[key]) reasons.push('Missing '+key)
  return reasons
}

function area(poly) {
  return Math.abs(poly.reduce((sum,[x,z],i)=>{
    const [u,v]=poly[(i+1)%poly.length]
    return sum+x*v-z*u
  },0))/2
}

// Explicit placement and roof cues are optional preferences, never eligibility rules.
function designPreferences(brief) {
  const text=brief.toLowerCase().replace(/[-\s]+/g,' ')
  const cues={living:new Set(),roof:new Set()}
  const pattern=/\b(?:(front|rear|back)(?: facing)? (?:living|lounge)|(?:living(?: room| area)?|lounge) (?:at |on |in |towards? )?(?:the )?(front|rear|back)|(flat|gabled?) roof(?:ed)?)\b/g
  for(const m of text.matchAll(pattern)){
    if(/\b(?:no|not|without|avoid)(?: a| the)? $/.test(text.slice(0,m.index))) continue
    if(m[3]) cues.roof.add(m[3]==='flat'?'flat':'gable')
    else cues.living.add((m[1]||m[2])==='front'?'front':'rear')
  }
  const room='(kitchen|living(?: room| area)?|lounge|office|utility(?: room)?|laundry|bedrooms?|bath(?:rooms?)?|toilet)'
  const relation='(away from|far from|next to|near|adjacent to|beside|close to)'
  const pairs=new RegExp('\\b'+room+' (not )?'+relation+' (?:the |a |an )?'+room+'\\b','g')
  const type=name=>name.replace(/^(utility.*|laundry)$/,'utility').replace(/^(living.*|lounge)$/,'living').replace(/^(bath.*|toilet)$/,'bathroom').replace(/s$/,'')
  for(const m of text.matchAll(pairs)){
    if(/\b(?:no|not|without|avoid)(?: a| the)? $/.test(text.slice(0,m.index))) continue
    const pair=[type(m[1]),type(m[4])].sort()
    if(pair[0]===pair[1]) continue
    const key=pair.join('/')
    const separate=/^(away|far)/.test(m[3])!==Boolean(m[2])
    cues[key]??=new Set()
    cues[key].add(separate?'no shared wall':'shared wall')
  }
  // Contradictory requests leave that criterion unweighted.
  return Object.entries(cues).filter(([,v])=>v.size===1).map(([key,v])=>[key,[...v][0]])
}

function livingPosition(rooms) {
  const living=rooms.find(room=>room.type==='living')
  if(!living) return 'unknown'
  const bounds=room=>room.polygon.map(point=>point[1])
  const depths=rooms.filter(r=>r.type!=='balcony').flatMap(bounds)
  const near=Math.abs(Math.min(...bounds(living))-Math.min(...depths))<.01
  const far=Math.abs(Math.max(...bounds(living))-Math.max(...depths))<.01
  return near && far?'full depth':near?'front':far?'rear':'interior'
}

// Near means at least one shared wall. Away means no pair shares a wall.
// A shared wall need not contain a door. Neither result implies a distance.
function adjacency(floor,key){
  const types=new Map(floor.rooms.map(room=>[room.id,room.type]))
  if(!floor.walls?.length || !key.split('/').every(t=>floor.rooms.some(room=>room.type===t))) return 'unknown'
  const shared=floor.walls.filter(w=>w.rooms?.length===2 &&
    w.rooms.map(id=>types.get(id)).sort().join('/')===key)
  if(!shared.length) return 'no shared wall'
  const door=shared.some(w=>floor.openings?.some(o=>o.wallId===w.id && o.type==='door'))
  return door?'shared wall with doorway':'shared wall'
}

// Optional similarities are precomputed normalized [0,1] scores indexed by project id.
// Weights are design hypotheses, never confidence estimates.
export function rank(r,projects,similarities=new Map(),{brief=""}={}) {
  const cues=designPreferences(brief)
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
    let preference=semantic?embedding:matches.length/Math.max(1,wants.length)
    if(cues.length){
      let hits=0
      for(const [key,wanted] of cues){
        if(key.includes('/')){
          const actual=adjacency(floor,key)
          const matched=actual.startsWith(wanted)
          if(matched) hits++
          reasons.push(key+': '+actual+(matched?' (matches)':' (requested '+wanted+')'))
          continue
        }
        const actual=key==='living'?livingPosition(floor.rooms):project.roof?.type??'unknown'
        const label=key==='living'?'Living room':'Roof'
        if(actual===wanted) hits++
        reasons.push(label+': '+actual+(actual===wanted?' (matches)':' (requested '+wanted+')'))
      }
      // Retain the 30-point preference cap. Allocate 20 to explicitly requested details.
      preference=(preference+2*hits/cues.length)/3
    }
    const savings=1-project.cost.total/r.budget
    const rooms=floor.rooms
    const coverage=Math.min(1,rooms.reduce((n,room)=>n+area(room.polygon),0)/(r.width*r.depth))
    const links=Math.min(1,(floor.relationships?.length??0)/Math.max(1,rooms.length))
    const air=Number(r.ventilation && !!f.ventilation)
    const score=Math.round(30*preference+25*savings+20*coverage+15*links+10*air)
    reasons.push(semantic?'Semantic similarity':'Offline preference rules',
      '₹'+Math.round(r.budget-project.cost.total).toLocaleString('en-IN')+' remaining',
      Math.round(100*coverage)+'% room coverage', ...matches.map(key=>'Matches '+key))
    if(r.utility && f.utility) reasons.push('Includes a utility room')
    if(matches.includes('style')) reasons.push('Exterior: '+f.style)
    if (air) reasons.push('Ventilation preference matched')
    for (const key of [...wants,'ventilation']) if (r[key] && f[key]!==r[key]) reasons.push('Unconfirmed '+key)
    accepted.push({project,score,reasons})
  }
  return {accepted:accepted.sort((a,b)=>b.score-a.score || a.project.cost.total-b.project.cost.total),rejected}
}

// Static pretrained word vectors. A local vocabulary subset keeps ranking offline.
// Never embed the original request as part of a candidate's description.
function describe(project) {
  const f=project.features
  const rooms=project.floors[0].rooms
  const living=rooms.find(room=>room.type==='living')
  const tags=[project.name,f.property,f.kitchen,...rooms.map(room=>room.type)]
  for (const key of ['parking','garden','balcony','office','pooja']) if (f[key]) tags.push(key)
  if (living) {
    const bounds=room=>room.polygon.map(point=>point[1])
    const depths=rooms.filter(r=>r.type!=='balcony').flatMap(bounds)
    const near=Math.abs(Math.min(...bounds(living))-Math.min(...depths))<.01
    const far=Math.abs(Math.max(...bounds(living))-Math.max(...depths))<.01
    // Context for retrieval, not an acoustic or privacy guarantee.
    if (near) tags.push('front entrance visitors reception')
    else if (far) tags.push('rear back private family retreat')
    else tags.push('side separate salon')
  }
  return tags.join(' ')
}

function vector(text,table) {
  const tokens=new Set(text.toLowerCase().match(/[a-z]+/g))
  let sum
  for (const token of tokens) {
    if (!Object.hasOwn(table,token)) continue
    const row=table[token]
    if (!Array.isArray(row) || !row.length || row.length>2048 || !row.every(Number.isFinite)) return
    sum ??= new Float64Array(row.length)
    if (sum.length!==row.length) return
    for (let i=0;i<sum.length;i++) sum[i]+=row[i]
  }
  if (!sum) return
  const length=Math.hypot(...sum)
  if (length && Number.isFinite(length)) return sum.map(x=>x/length)
}

// A missing model or an unrepresentable candidate switches the entire comparison
// to offline rules so that unrelated score scales are never mixed in one list.
export async function semantic(text,projects,load=globalThis.fetch) {
  if (!projects.length || !text?.trim()) return new Map()
  try {
    const response=await load('/vectors.json',{signal:AbortSignal.timeout(3000)})
    if (!response.ok) return new Map()
    const table=await response.json()
    const query=vector(text,table)
    if (!query) return new Map()
    const scores=new Map()
    for (const project of projects) {
      const candidate=vector(describe(project),table)
      if (candidate?.length!==query.length) return new Map()
      const cosine=query.reduce((sum,value,i)=>sum+value*candidate[i],0)
      scores.set(project.id,Math.max(0,Math.min(1,(1+cosine)/2)))
    }
    return scores
  } catch {
    return new Map()
  }
}
