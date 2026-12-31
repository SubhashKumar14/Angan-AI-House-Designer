# ANGAN v1
ES modules at root. Plan metres [x,z] right/down, y up. Plot local front at z=0, facing compass metadata. 1 foot=0.3048m. INR.
A2 ai.js parse(text) returns {requirements,issues:string[],method}. requirements {width,depth,budget,bhk,baths,facing:'east',property:'house'|'villa'|'apartment',floors:1,kitchen:'open'|'closed',parking,garden,pooja,elderly,balcony,office,attached:number,style,materials,ventilation}. flags boolean. rank(requirements,projects) returns {accepted,rejected} arrays of {project,score,reasons:string[]}, use project.cost.total INR and project.features (same keys as requirements). 
A3 geometry.js generate(requirements) returns Project[] or [] (A1 adds cost before ranking). validate(project) returns string[]. Project {id,name,schemaVersion:1,metadata,requirements,plot:{width,depth,facing},buildable,features,floors:[{elevation:0,rooms:[{id,name,type,polygon:[[x,z],...]}],walls:[{id,a:[x,z],b:[x,z],height,thickness,exterior:boolean,inside:'#hex',outside:'#hex'}],openings:[{id,wallId,type:'door'|'window',offset,width,height,sill}],furniture:[{id,type,x,z,width,depth,height}],relationships}],roof:{type,polygon},stairs:[],assets:[],materials,cost:{rate,total},upgrades:[]}. offset metres to opening CENTRE from a. exterior walls oriented with interior on right in plan. 
A4 view.js mount(container,project,onSelect) returns {dispose(),orbit(),walk(),guide(roomId),roof(visible),paint(wallId,side,color)}. onSelect(wallId,side) side inside/outside. A1 persists changes. 
A1 owns index.html main.js style.css model.js package config docs. A2/A3/A4 each own module plus matching .test.js, up to 4 files each. B1 integration docs and CI, B2 ui/, B3 cost/, B4 qa/. B3 export estimate(project,rate) returning {rate,total} INR/m². B2 mountUI(root,services). B1 coordinate entrypoint changes. No current blockers for offline modules. 69 hard cap. No certification.

## Optional controls added on the partition branch

No new persisted fields. Existing call signatures remain valid.
- movePartition(project,wallId,delta) returns {project,errors}. Use metres and a signed shift, positive right for vertical walls and down for horizontal walls. A rectangular side and the connected pieces that share it move together. Exterior footprint, topology, IDs, finishes and fixed furniture are preserved. Openings retain their proportional offset on resized segments. Invalid edits return the unchanged project with reasons. Recalculate the estimate before persisting a success, as with edit().
- viewer.focusWall(id,side) returns a boolean indicating whether inspection could start. Drag to look around and use Escape to leave inspection. Narrow rooms may crop a wall. The exterior camera can sit beyond the plot. Inspection is a stationary view, separate from walking.
- rank(requirements,projects,similarities,{brief}) optionally considers explicit front/rear living position and flat/gable roof cues after hard filters. When provided and unambiguous, these cues share 20 of the existing 30 preference points. They are preferences only. The frozen research runner keeps the original scoring baseline.

## Optional assembly and furniture controls

The serialized v1 schema is unchanged. All changes use the current project.

- addFurniture(project,roomId,type) accepts bed, sofa or counter. removeFurniture(project,id) removes one instance. Both return {project,errors} and preserve the input on rejection. Placement searches corners and obstacle edges with fixed orientation and protects doorway approaches. It does not prove that every walk path is accessible. The caller re-estimates the project and manages undo. Furniture purchases are excluded by default. Opt-in pricing is described below.
- Call viewer.orbit(true) for an elevated orbit and viewer.roof(true) before playback. viewer.assemble(progress) takes an absolute position from 0 to 6. The stages are site, floors, walls, doors and windows, furniture, grounds, roof. Restore progress 6 before navigating. This visual sequence has no schedule or structural meaning.
- Optional rank argument {brief} also recognizes adjacency preferences. Near means any pair of requested room types shares a wall. Away means none share a wall. Direct doorways are reported separately. These cues share the existing preference allowance and make no claim about travel distance.

## Optional furniture orientation and direct placement

An absent furniture.turns means zero. If present it is an integer from 0 to 3 counting clockwise quarter turns in plan coordinates. Width and depth always measure the world-aligned footprint. A rotation swaps these values. Existing saved projects and rectangular collision checks remain compatible. The 3D mesh uses the same centre and reconstructs local extents before rotating. Older apps will not show the new orientation correctly.

rotateFurniture(project,id,step) accepts +1 or -1 and returns {project,errors}. It tries the current centre, then a clear position in the same room. Successful relocation is disclosed in the editor. The plan drag uses edit() with 1 cm increments and commits only a valid drop. Rejected attempts do not change project history.

Diagonal directions yield an empty facing and an issue during extraction. Select a supported cardinal direction in review before generating. Plot dimensions accept feet and inches including Unicode prime marks.

## Optional furniture estimate

Existing v1 projects require no migration. When enabled in Costs, metadata.pricing.furnitureRates stores incremental installed INR per piece for bed, sofa and counter. Missing quotes on placed items mark the estimate incomplete. Explicit zero means included. The engine returns furniture and furnitureItems as derived values. Always recalculate from placed objects after changes. No furniture quote affects geometry or placement eligibility.

## Phase 2 optional catalogue contract

The API generate(requirements, {catalogue:true}) requests up to 30 validated layouts. Callers that omit this option retain their existing three or six recipe pool. The catalogue deduplicates by the multiset of functions sharing walls, front rooms and door connections. This conservative signature can discard some distinct arrangements. It ignores dimensions, bedroom numbering and surface colours. The comparison shows the highest-ranked option per family before the next round. Fewer than six matches are possible.

The opt-in utility flag requests a utility room, sometimes connected through the kitchen. A second hall may divide public and private circulation. For a single apartment unit, balcony:true can add a covered 1.45 m deep rear loggia connected to the lounge. The open window above the 1.1 m sill has no glazing. Its dimensions are fixed, furniture placement is rejected, and its full footprint is included at the base rate. These dimensions are illustrative. This is a single unit study without a complete apartment block or structural assessment. Earlier builds cannot read all new configurations. Previous v1 saves still open in this build.

The viewer reads the existing style field. Modern and traditional treatments share dimensions and collision geometry. Garden gates and entrance leaves open in walkthrough mode. Decorative canopy, gate and furnishing details are visual and have no new automatic price. Estimates require independent quotes. The command parser handles single local requests, uses existing transaction history, and rejects ambiguous room names. No chat service receives user data.
