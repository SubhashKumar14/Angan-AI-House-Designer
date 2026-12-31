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

export function gable(box,group,cx,cz,h,w,d,rise=1.1,traditional=true){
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
    const slope=box(x,y,cz,length+.05,.14,d+.8,traditional?'#954c37':'#384650',group)
    slope.rotation.z=-sign*pitch
    if(traditional){
      for(let edge of [-1,1]){
        box(x,y-.06,cz+edge*(d/2+.365),length,.205,.095,'#613824',group).rotation.z=-sign*pitch
        box(x,y-.07,cz+edge*(d/2+.418),length,.034,.02,'#e8b16d',group).rotation.z=-sign*pitch
      }
      // Overlapping courses across the pitch, with raised clay rolls down it.
      const courses=Math.ceil(length/.34)
      for(let j=1;j<courses;j++){
        const u=j/courses
        box(cx+sign*run*u,h+rise-run*Math.tan(pitch)*u+.082,cz,.055,.026,d+.8,'#763824',group).rotation.z=-sign*pitch
      }
    }
    const rolls=Math.ceil((d+.74)/(traditional?.2:.65))
    for(let i=0;i<=rolls;i++){
      const rib=box(x,y+.078,cz+(i/rolls-.5)*(d+.74),length,.04,.045,traditional?'#c06a42':'#53636d',group)
      rib.rotation.z=-sign*pitch
    }
    box(cx+sign*run,h-.36*Math.tan(pitch),cz,.1,.19,d+.82,traditional?'#45382f':'#293135',group)
  }
  box(cx,h+rise+.085,cz,.18,.12,d+.85,traditional?'#733b2c':'#283339',group)
  return panel
}

// A small deterministic map per room gives grout joints a consistent size
// in metres. The darkened perimeter approximates diffuse contact at walls.
export function floorMap(w,d,wood){
  const n=256, pixels=new Uint8Array(n*n*4)
  for(let row=0;row<n;row++)for(let col=0;col<n;col++){
    const x=w*(col+.5)/n, z=d*(row+.5)/n
    const edge=Math.min(x,z,w-x,d-z)
    const strip=Math.floor(x/.19)
    const seam=wood?Math.min(x%.19,(z+strip*.61)%1.4):Math.min(x%.64,z%.64)
    const tone=wood?218+13*Math.sin(17*strip)+8*Math.sin(x*180+Math.sin(z*5)):239+6*Math.sin(x*8+z*4)
    const shade=tone*(1-.42*Math.exp(-edge*8))*(seam<Math.max(.006,Math.max(w,d)/n*.7)?.78:1)
    pixels.set([shade,shade,shade,255],(row*n+col)*4)
  }
  const map=new T.DataTexture(pixels,n,n)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

export const keralaStyle=style=>/\b(kerala|traditional)\b/i.test(style??'')

// A recessed dark screen or timber sash and sloping rain hood.
// All offsets are local to the actual window centreline.
export function shadeWindow(box,group,w,d,low,high,traditional){
  const mid=(low+high)/2, height=high-low
  if(traditional){
    const timber='#623723'
    box(0,mid,0,w,.044,d+.02,timber,group)
    for(const sign of [-1,1]){
      box(sign*w*.25,mid,0,.035,height,d,timber,group)
      box(sign*(w/2+.026),mid,-d/2-.04,.085,height+.21,.105,timber,group)
      box(sign*w*.39,high-.04,-.28,.06,.07,.41,timber,group).rotation.x=-.55
    }
    box(0,high+.105,-.3,w+.43,.075,.61,'#af5031',group).rotation.x=-.32
    box(0,high-.014,-.57,w+.45,.09,.065,timber,group)
    for(let i=-4;i<=4;i++)
      box(i*(w+.33)/8,high+.146,-.3,.048,.035,.62,'#c36a44',group).rotation.x=-.32
  }else{
    const charcoal='#263539'
    box(0,high+.085,-.17,w+.33,.115,.54,charcoal,group)
    box(0,low-.045,-.17,w+.33,.095,.54,charcoal,group)
    for(const sign of [-1,1])
      box(sign*(w/2+.105),mid,-.17,.12,height+.11,.54,charcoal,group)
    if(w>1)for(let i=0;i<4;i++)
      box(-w/2+.06+i*.112,mid,-.24,.046,height+.05,.26,'#a56943',group).rotation.y=.32
  }
}
