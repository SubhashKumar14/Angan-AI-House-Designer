export const metres = feet => feet * 0.3048
export function area(points){
  return Math.abs(points.reduce((sum,[x,z],i)=>{
    const [a,b]=points[(i+1)%points.length]
    return sum+x*b-z*a
  },0))/2
}
export function price(p,rate){
  const sqm=p.floors.reduce((n,f)=>n+f.rooms.reduce((s,r)=>s+area(r.polygon),0),0)
  const finish=p.floors.flatMap(f=>f.walls).reduce((n,w)=>n+
    ['inside','outside'].filter(k=>w[k+'Finish']==='bands').length*
    Math.hypot(w.a[0]-w.b[0],w.a[1]-w.b[1])*w.height*180,0)
  p.cost={sqm,rate,finish,total:Math.round(rate*sqm+finish)}
  return p
}
