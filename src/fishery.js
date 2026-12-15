import * as T from 'three'
import { V,randomSequence } from './render.js'
import { sprout } from './planting.js'

// A single silver fish mesh, laid on its side. Vertex colours follow the
// dark dorsal band, pale belly, fans, eye and the gill cover.
export function catchMesh(){
  const {vertex,faces,geometry}=sprout()
  const rng=randomSequence(852)
  const shape=[[0,.003],[.053,.051],[.113,.082],[.183,.11],[.198,.104],[.212,.112],[.278,.119],[.38,.116],[.488,.099],[.61,.077],[.698,.052],[.779,.03],[.839,.024],[.856,.013]]
  for(const [j,[s,r]] of shape.entries()) for(let k=0;k<=20;k++){
    const a=k*Math.PI/10,t=Math.cos(a),v=Math.sin(a)
    const color=new T.Color(0xcbd6cc).lerp(new T.Color(0x154753),T.MathUtils.smoothstep(t,-.12,.97))
    const speckle=j>5&&k%3===0&&t>.081?.61:.854+rng()*.298
    color.multiplyScalar(j===4?.42:speckle)
    const i=vertex(new V(t*r,v*r*.624-.029,.5-s),color)
    if(j&&k)faces.push(i-22,i-1,i,i-22,i,i-21)
  }
  function fin(x,z,outer){
    const pivot=vertex(new V(x,.006,z),new T.Color(0x537782))
    for(const [j,[u,v]] of outer.entries()){
      const i=vertex(new V(u,.009,v),new T.Color(j%2?0x8a9392:0x336372))
      if(j)faces.push(pivot,i-1,i)
    }
  }
  fin(0,-.258,[[-.094,-.498],[-.056,-.455],[0,-.38],[.056,-.455],[.104,-.5]])
  fin(.071,.116,[[.179,.081],[.132,.047],[.089,-.143]])
  fin(-.063,.232,[[-.132,.04],[-.086,.028],[-.049,.032]])
  fin(.011,.297,[[.096,.124],[.064,.172],[.03,.151]])
  for(const [r,y,c] of [[.024,.019,0xe6d397],[.016,.022,0x112226],[.004,.024,0xffffff]]){
    const m=new T.Color(c)
    const o=vertex(new V(.018,y+.004,.387),m)
    for(let j=0;j<=16;j++){
      const a=j*Math.PI*.125
      const i=vertex(new V(.018+r*Math.sin(a),y,.387+r*Math.cos(a)),m)
      if(j)faces.push(o,i-1,i)
    }
  }
  return geometry()
}

export function fishStand(f,s){
  const {B,C,L,S,panel,fish}=f
  const rng=randomSequence(s<0?848:1953)
  S(0,0,0,4.331,1.076,1.597,'teak')
  B(0,.992,0,4.473,.17,1.659,'teal')
  const labels=s<0?['西 溪','水 库','南 湾']:['南 湾','外 海','海 角']
  for(let i=-1;i<=1;i++){
    const u=i*1.419
    B(u,1.121,0,1.391,.134,1.581,'linen')
    B(u,1.192,0,1.331,.082,1.482,'pearl')
    for(const k of [-1,1]){
      B(u+.681*k,1.204,0,.038,.238,1.59,'paint')
      B(u,1.204,.771*k,1.391,.238,.043,'paint')
    }
    for(let j=0;j<65;j++){
      const w=.051+rng()*.111
      B(u+(rng()-.5)*1.217,1.212,(rng()-.5)*1.343,w,w*.62,w*.77,j%4?'pearl':'linen',rng()*6.27,.61*rng())
    }
    for(let k=-2;k<=2;k++)
      for(const row of [-1,1]){
        const size=.489+.154*rng()
        fish(u+.254*k,1.248+size*.079,row*.336,size,(row>0?0:Math.PI)+rng()*.183-.079)
      }
    B(u,1.548,-.69,.052,.613,.048,'steel')
    panel(u,1.78,-.69,.863,.319,.11,'teal')
    L(u,1.78,-.621,.826,.296,labels[i+1],'teal')
  }
  for(let j=-4;j<=4;j++)B(j*.462,.511,.807,.082,.927,.054,'drift')
  panel(0,.622,.879,2.694,.561,.116,'teal')
  L(0,.622,.953,2.573,.489,s<0?'当 日 鲜 鱼':'海 角   /   鱼 市','teal')
  for(const k of [-1,1]){
    C(k*1.706,.65,.881,.161,.052,'aluminum','z')
    C(k*1.706,.65,.918,.123,.043,'paint','z')
  }
}
