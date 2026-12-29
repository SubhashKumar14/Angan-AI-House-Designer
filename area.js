export function area(points){
  return Math.abs(points.reduce((sum,[x,z],i)=>{
    const [a,b]=points[(i+1)%points.length]
    return sum+x*b-z*a
  },0))/2
}
