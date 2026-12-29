import * as T from 'three'

// Repeatable 1 m square swatches. Values modulate the user's wall colour.
export function swatch(kind) {
  const size=128, data=new Uint8Array(size*size*4)
  let seed=71
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    seed=(seed*16807)%2147483647
    const grain=seed/2147483647
    const row=Math.floor(y/16), col=x+16*(row%2)
    let v=255
    if(kind==='bands') v=y%32<3?156:255
    if(kind==='brick') v=y%16===0||col%32===0?255:168+(row*7+Math.floor(col/32)*13)%43+grain*15
    if(kind==='timber') v=x%16===0?107:208+22*Math.sin(x*4+Math.sin(y*.098+x*.12))+grain*20
    if(kind==='stone') v=173+grain*46+26*Math.sin(x*.147+y*.245+Math.sin(x*.049)*4)
    data.set([v,v,v,255],(y*size+x)*4)
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

export function gable(box,group,cx,cz,h,w,d,rise=1.1){
  const profile=new T.Shape()
  profile.moveTo(-w/2,0)
  profile.lineTo(w/2,0)
  profile.lineTo(0,rise)
  profile.closePath()
  const panel=new T.ShapeGeometry(profile)
  const run=w/2+.36, pitch=Math.atan2(rise,w/2), length=run/Math.cos(pitch)
  for(const sign of [-1,1]){
    const face=box(cx,h,cz+sign*d/2,1,1,1,'#f4e4ce',group,panel)
    if(sign<0) face.rotation.y=Math.PI
    const x=cx+sign*run/2, y=h+rise-run*Math.tan(pitch)/2
    const slope=box(x,y,cz,length+.05,.14,d+.8,'#954c37',group)
    slope.rotation.z=-sign*pitch
    for(let i=0;i<=12;i++){
      const rib=box(x,y+.078,cz+(i/12-.5)*(d+.74),length,.04,.045,'#ba6847',group)
      rib.rotation.z=-sign*pitch
    }
    box(cx+sign*run,h-.36*Math.tan(pitch),cz,.1,.19,d+.82,'#45382f',group)
  }
  box(cx,h+rise+.085,cz,.18,.12,d+.85,'#733b2c',group)
  return panel
}
