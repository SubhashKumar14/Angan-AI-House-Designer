import {addFurniture} from '../geometry.js'

const colours={sage:'#70856c',terracotta:'#cd8766',cream:'#f5ead6',charcoal:'#35494c',
  white:'#ffffff',blue:'#3375b8',green:'#398060',grey:'#808080',gray:'#808080'}

function resolveRoom(floor,target){
  const key=target.replace(/^the /,'').replace(/ room$/,'')
  const matches=floor.rooms.filter(room=>[room.name,room.type,room.id].some(
    value=>value.toLowerCase()===key))
  if(matches.length>1)throw Error('Choose one room: '+matches.map(r=>r.name).join(', '))
  if(!matches.length)throw Error('Room not found. Use a name from the room schedule.')
  return matches[0]
}

// Return one edit for one history entry. The caller owns scene state and undo.
export function request(project,input,selection=[]){
  const text=input.trim().toLowerCase().replace(/[.!]+$/,'').replace(/\s+/g,' ')
  const floor=project.floors[0]
  if(text==='undo')return {kind:'undo'}
  if(/^(show|hide) (the )?roof$/.test(text))return {kind:'roof',show:text.startsWith('show')}
  if(text.startsWith('visit '))return {kind:'visit',room:resolveRoom(floor,text.slice(6))}
  const add=text.match(/^add (?:a )?(sofa|bed|(?:kitchen )?counter) (?:in|to) (.+)$/)
  if(add){
    const room=resolveRoom(floor,add[2])
    const result=addFurniture(project,room.id,add[1].replace('kitchen ',''))
    if(result.errors.length)throw Error(result.errors.join(' · '))
    return {kind:'add',project:result.project,message:'Added '+add[1]+' in '+room.name+'.'}
  }
  const paint=text.match(/^paint (?:the )?(.+?) walls? (.+)$/)
  if(!paint)throw Error('Try “Paint living room walls sage”, “Visit bedroom 1”, “Add a sofa in living”, “Hide roof” or “Undo”.')
  const [,target,colour]=paint
  const hex=/^#[0-9a-f]{6}$/.test(colour)?colour:Object.hasOwn(colours,colour)?colours[colour]:null
  if(!hex)throw Error('Use a colour such as sage, terracotta, cream, charcoal or #336699.')
  const selected=target==='selected',exterior=target==='exterior'
  const room=selected||exterior?null:resolveRoom(floor,target)
  const next=structuredClone(project),changes=[]
  next.floors[0].walls.forEach((w,i)=>{
    const side=selected?(String(i)===String(selection[0])?selection[1]:null):
      exterior?(w.exterior?'outside':null):['inside','outside'][w.rooms.indexOf(room.id)]
    if(!['inside','outside'].includes(side) || w[side]===hex)return
    w.defaults??={inside:w.inside,outside:w.outside}
    w[side]=hex
    changes.push([w.id,side,hex,w[side+'Finish']||'plain'])
  })
  if(!changes.length)throw Error('No colour changes. Check the selected face or choose a different colour.')
  return {kind:'paint',project:next,changes,message:'Painted '+changes.length+(changes.length===1?' wall face ':' wall faces ')+colour+'. Finishes retained.'}
}
