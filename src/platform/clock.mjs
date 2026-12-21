export function clock(hz,limit){
  let pending=0
  return {
    reset(){pending=0},
    advance(ms,tick){
      pending+=ms*hz
      const count=Math.floor((pending+1e-7)/1000)
      pending-=count*1000
      for(let i=0;i<Math.min(limit,count);i++) tick()
    }
  }
}
