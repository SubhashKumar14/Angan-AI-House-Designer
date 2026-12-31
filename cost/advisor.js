// Conditional prompts for review. No inferred savings or market prices.
export function advise(project){
  const f={...project.requirements,...project.features}
  const rooms=project.floors.flatMap(level=>level.rooms)
  const house=['house','villa'].includes(f.property)
  const result=[]
  function add(id,name,reason,prerequisites,optional=true){
    result.push({id,name,reason,prerequisites,optional,price:null})
  }
  if(rooms.some(r=>r.type==='hall')) add('motion','Motion lighting','A hall serves circulation','Confirm sensor coverage and manual override')
  const wet=rooms.filter(r=>['kitchen','bathroom'].includes(r.type))
  if(wet.length) add('leak','Leak sensors',wet.length+(wet.length===1?' wet room':' wet rooms')+' to inspect for leak points','Identify water points and alarm access')
  const windows=project.floors.flatMap(level=>level.openings||[]).filter(o=>o.type==='window')
  if(house){
    add('tank','Tank monitor','Individual house may have private water storage','Confirm tank, power and sensor compatibility')
    add('rain','Rainwater collection','Individual house has roof catchment potential','Check local requirements, rainfall, runoff and drainage',false)
    if(project.roof?.polygon?.length) add('solar','Solar survey',project.cost?.quantities?.roofFootprint ? project.cost.quantities.roofFootprint.toFixed(1)+' m² roof footprint before obstructions' : 'A roof footprint is available','Verify shading, roof rights, structural capacity and grid approval')
  }
  if(f.parking) add('ev','EV charging provision','Parking requested','Check sanctioned load, earthing, cable route and permissions')
  if(f.garden) add('irrigation','Irrigation timer','Garden requested','Confirm water supply, zones and manual override')
  if(f.elderly||f.accessibility) add('access','Accessible controls','Accessibility requested','Review reach heights and maintain manual access',false)
  if(f.ventilation) add('shade','Shading review','Natural ventilation requested · '+windows.length+(windows.length===1?' window to review':' windows to review'),'Check actual sun path and unobstructed airflow',false)
  if(rooms.length){
    add('switch','Smart switches','Room lighting can be grouped','Check wiring, local control and accessible bypass')
    add('energy','Energy monitor','A residential unit is planned','Confirm meter access and installer compatibility')
    if(rooms.length>1) add('automation','Local automation scenes','Multiple rooms can share controls','Check device interoperability and offline operation')
  }
  return result
}
