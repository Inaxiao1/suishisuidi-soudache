import { localFrame } from './oasis.js'

const pi=Math.PI
const sides=[-1,1]

// Vehicles face local +Z. Axles, tire sidewalls, wheel wells, reflectors
// and body lettering use the same transform as the solid footprint.
function wheels(f,z,r=.539,track=1.109,rear=true){
  const {B,C,tire}=f
  C(0,r,z,r*.298,track*2,'rubber','x')
  for(const s of sides){
    if(rear)tire((track-.328)*s,r,z,r,.313)
    tire(track*s,r,z,r,.332)
    const hub=(track+.156)*s
    C(hub,r,z,r*.661,.103,'aluminum','x')
    C(hub+s*.051,r,z,r*.515,.063,'steel','x')
    C(hub+s*.09,r,z,r*.29,.105,'aluminum','x')
    for(let i=0;i<8;i++){
      const a=i*pi/4
      C(hub+s*.096,r+r*.398*Math.cos(a),z+r*.398*Math.sin(a),.024,.062,'black','x')
    }
    B(s*track,r*.733,z-r-.097,.368,.661,.062,'rubber')
    B(s*track,r*.324,z-r-.129,.345,.053,.023,'cream')
    for(let j=-2;j<=2;j++) {
      const a=.428*j
      B(track*s,r+(r+.107)*Math.cos(a),z+(r+.107)*Math.sin(a),.352,.079,r*.534,'rubber',0,a)
    }
  }
}

function mirrors({B,panel},z,y,s){
  B(1.388*s,y+.366,z,.588,.063,.078,'rubber')
  B(1.611*s,y+.112,z,.075,.571,.075,'rubber')
  panel(1.604*s,y,z,.304,.454,.167,'rubber',s*.253)
  B(1.604*s,y,z-.084,.245,.392,.036,'aluminum',s*.253)
}
function windscreen({B,panel},z,h,mid,width,tilt){
  panel(0,mid,z,width,h,.205,'rubber',0,tilt)
  panel(0,mid,z+.056,width-.077,h-.109,.143,'glass',0,tilt)
  for(const s of sides){
    B((width/2-.048)*s,mid,z+.105,.075,h*.99,.056,'black',0,tilt)
    B(.443*s,mid-h*.321,z+.146-Math.sin(tilt)*h*.321,.764,.039,.044,'rubber',0,tilt,-.142)
    B(.326*s,mid-h*.394,z+.165-Math.sin(tilt)*h*.394,.503,.036,.029,'rubber',0,tilt,.381)
  }
}
function headlights({B,panel,C},z,y,s,style){
  const x=.931*s
  panel(x,y,z,.478,.264,.128,'rubber')
  panel(x,y,z+.062,.428,.18,.068,'aluminum')
  B(x+s*.184,y,z+.103,.062,.181,.038,'orange')
  for(const u of [-.083,.051])C(x+s*u,y,z+.094,.067,.045,'pearl','z')
  B(x,y-.244,z+.016,.318,.047,.078,style)
}
function backlights({B,panel},z,y,s){
  panel(s*.965,y,z,.412,.225,.116,'rubber')
  B(s*.944,y,z-.06,.287,.142,.047,'sunset')
  B(s*1.104,y,z-.062,.061,.144,.046,'safety')
  B(s*.863,y,z-.09,.068,.14,.013,'pearl')
}
function plate({B,L},z,y,id,s=1){
  B(0,y,z,.749,.23,.034,'rubber')
  L(0,y,z+s*.031,.679,.182,id,'gold',s>0?0:pi)
}
function cab(f,color,code){
  const {B,C,S,panel}=f
  S(0,0,0,2.48,3.404,2.612,null)
  panel(0,1.37,.054,2.494,1.425,2.611,color)
  panel(0,2.502,-.028,2.398,1.17,2.296,color)
  panel(0,3.14,-.113,2.448,.351,2.419,color)
  panel(0,3.387,-.31,2.375,.333,1.946,color)
  panel(0,.652,.187,2.481,.475,2.506,'steel')
  panel(0,1.422,1.377,1.623,1.046,.113,'rubber')
  panel(0,.558,1.417,1.332,.241,.081,'rubber')
  for(let j=0;j<7;j++)B(0,1.088+j*.123,1.442,1.547,.052,.023,j%3===0?'aluminum':'steel')
  B(0,1.65,1.479,.295,.15,.028,'aluminum')
  B(0,1.65,1.5,.157,.091,.024,color)
  plate(f,1.471,.821,code)
  windscreen(f,1.103,1.225,2.525,2.302,-.198)
  panel(0,3.161,1.116,2.437,.196,.574,'rubber',0,.117)
  for(const s of sides){
    panel(1.193*s,2.432,.294,.092,.966,1.391,'rubber')
    panel(1.229*s,2.445,.308,.069,.842,1.242,'glass')
    B(s*1.244,2.468,.761,.052,.917,.052,'rubber')
    B(s*1.246,1.862,.327,.049,.063,1.391,'aluminum')
    B(s*1.247,1.841,-.187,.077,.12,.286,'rubber')
    B(s*1.257,1.371,-.481,.031,.91,.077,'steel')
    B(s*1.253,1.304,.172,.039,.167,1.264,'cream')
    B(s*1.148,2.613,-.979,.187,.419,.156,'steel')
    B(s*1.162,.629,1.067,.28,.546,.433,'rubber')
    for(let j=0;j<3;j++)B(s*1.23,.395+j*.202,1.052,.194,.057,.394,'aluminum')
    C(s*1.041,2.228,-1.319,.094,2.56,'steel')
    C(s*1.041,2.061,-1.319,.12,1.511,'aluminum')
    panel(s*.945,3.288,1.113,.269,.108,.119,'safety')
    mirrors(f,1.107,2.417,s)
    headlights(f,1.381,1.026,s,'safety')
  }
  wheels(f,-.103,.539,1.146,false)
}
export function freightTruck(f,color='pearl',trailer='paint',code='S · 1726',type='dry'){
  const {B,C,S,L,panel,frame}=f
  cab(frame(0,5.571),color,code)
  B(0,.81,3.2,1.167,.351,6.491,'rubber')
  B(0,1.127,-1.453,2.54,.26,10.58,'steel')
  B(0,1.06,1.769,1.263,.106,1.22,'aluminum')
  for(const s of sides){
    B(s*.538,.8,-2.47,.179,.518,8.607,'steel')
    panel(s*.897,.773,3.862,.694,.725,1.397,'aluminum')
    for(const k of sides)B(s*.909,.764,3.862+k*.441,.717,.758,.12,'rubber')
    B(s*1.267,.674,-.719,.064,.136,3.176,'cream')
    B(s*1.267,.908,-.719,.064,.115,3.176,'steel')
    for(let i=0;i<4;i++)B(s*1.24,.839,.742-i*.947,.086,.567,.071,'steel')
    for(let i=0;i<9;i++)B(s*1.294,1.171,3.17-i*1.157,.052,.091,.336,i%2?'pearl':'sunset')
    backlights(f,-6.792,.91,s)
  }
  B(0,.519,-6.676,2.59,.182,.208,'steel')
  plate(f,-6.816,.727,code,-1)
  for(const z of [-5.636,-4.396,-3.156,1.631,2.885])wheels(f,z)
  if(type==='liquid'){
    S(0,0,-1.476,2.39,3.567,10.57,null)
    C(0,2.377,-1.411,1.163,10.292,'pearl','z')
    for(let k=-3;k<=3;k++) {
      const z=-1.411+k*1.633
      C(0,2.377,z,1.182,.104,'aluminum','z')
      if(k%2===0){
        C(0,3.482,z,.339,.354,'steel')
        C(0,3.68,z,.368,.102,'sunset')
      }
    }
    for(const s of sides){
      C(0,2.377,-1.411+s*4.9,1.177,.418,trailer,'z')
      B(s*1.151,2.392,-1.411,.077,.49,9.74,trailer)
      B(s*.427,3.906,-1.411,.044,.061,9.875,'aluminum')
      for(let j=-3;j<=3;j++)B(s*.427,3.642,-1.411+1.612*j,.041,.523,.067,'steel')
      L(s*1.202,2.392,-1.411,2.681,.427,'P17   /   水 务','teal',s*pi/2)
      B(s*.254,2.347,-6.621,.058,2.541,.062,'aluminum')
    }
    for(let j=0;j<8;j++) B(0,1.272+j*.297,-6.641,.51,.057,.054,'aluminum')
  }else{
    S(0,0,-1.459,2.535,3.913,10.536,null)
    panel(0,2.612,-1.446,2.493,2.718,10.421,trailer)
    for(const s of sides){
      B(s*1.251,2.642,-1.446,.058,2.529,10.386,trailer)
      for(let k=0;k<32;k++)B(s*1.281,2.594,3.435-k*.314,.044,2.439,.109,trailer)
      for(const y of [1.279,3.882]) B(s*1.243,y,-1.441,.161,.129,10.55,'steel')
      for(const z of [-6.629,3.766])B(s*1.241,2.596,z,.141,2.759,.152,'steel')
      for(let i=0;i<3;i++)B(s*1.31,3.575-i*.139,3.13,.035,.087,.693,'cream')
      B(s*1.312,2.617,-2.279,.028,.883,5.127,'teal')
      L(s*1.343,2.631,-2.279,4.899,.807,'17   /   山 海 货 运','teal',s*pi/2)
      B(s*.617,2.576,-6.673,1.149,2.483,.1,trailer)
      for(const z of [.28,.942]){
        C(s*z,2.587,-6.762,.034,2.376,'aluminum')
        B(s*z,2.177,-6.797,.25,.067,.064,'steel')
      }
      for(let i=0;i<4;i++)B(s*1.129,1.643+i*.612,-6.751,.224,.117,.079,'aluminum')
    }
  }
}

export function coach(f,tone='paint',line='南湾  ⇄  东湖',code='S · 0768'){
  const {B,C,S,L,panel}=f
  S(0,0,0,2.541,3.481,11.964,null)
  panel(0,1.221,0,2.581,1.474,11.976,'pearl')
  panel(0,2.562,-.075,2.567,1.668,11.83,'rubber')
  panel(0,3.419,-.145,2.576,.281,11.772,'pearl')
  panel(0,3.646,-1.177,1.726,.359,4.44,'aluminum')
  for(let j=0;j<2;j++){
    C(0,3.817,-2.314+j*2.334,.571,.094,'black')
    for(let k=0;k<9;k++)B(-.44+k*.11,3.882,-2.314+j*2.334,.031,.028,.821,'steel')
  }
  B(0,.683,0,2.507,.381,11.884,tone)
  B(0,.491,0,2.393,.103,11.893,'steel')
  B(0,1.77,-.081,2.597,.257,11.912,tone)
  windscreen(f,5.798,1.55,2.384,2.483,-.165)
  panel(0,3.172,5.68,2.39,.347,.17,'rubber',0,-.16)
  L(0,3.156,5.796,1.789,.247,line,'black')
  B(0,1.329,5.986,2.202,.239,.082,tone)
  B(0,1.128,6.038,.295,.251,.051,'aluminum')
  B(0,.823,5.983,1.462,.35,.088,'rubber')
  for(let i=0;i<3;i++)B(0,.738+i*.101,6.043,1.29,.043,.042,'steel')
  plate(f,6.057,.672,code)
  plate(f,-6.021,1.394,code,-1)
  for(const z of [-3.391,3.601])wheels(f,z,.512,1.148,z<0)
  for(const s of sides){
    headlights(f,6.01,1.013,s,'sunset')
    backlights(f,-5.981,.897,s)
    mirrors(f,5.726,2.687,s)
    for(let j=0;j<7;j++){
      const z=-4.94+j*1.602
      panel(s*1.282,2.592,z,.059,1.222,1.531,'glass')
      B(s*1.316,2.921,z,.024,.042,1.55,'rubber')
      B(s*1.296,3.357,z,.055,.094,1.627,tone)
      B(s*1.294,.565,z,.047,.137,1.616,tone)
      if(j!==1&&j!==5){
        B(s*1.295,1.22,z-.601,.022,.722,.022,'steel')
        B(s*1.294,1.47,z,.04,.084,.31,'steel')
      }
      if(j%2===0)B(s*1.329,1.806,z,.027,.067,.153,'safety')
    }
    if(s===-1)for(const z of [4.864,-1.956]){
      panel(-1.313,1.834,z,.064,2.789,1.05,'rubber')
      for(const k of sides)B(-1.348,1.864,z+k*.249,.014,2.56,.422,'glass')
      B(-1.356,1.61,z,.023,.051,1.027,'safety')
    }
    B(s*1.302,1.763,.551,.047,.367,3.701,tone)
    L(s*1.339,1.769,.551,3.452,.316,'南湾客运  /  TRANSIT',tone==='sunset'?'rust':'blue',s*pi/2)
  }
  panel(0,2.549,-5.941,2.339,1.274,.139,'glass')
  for(let j=0;j<5;j++)B(0,.842+j*.087,-5.983,1.72,.041,.067,'steel')
  L(0,2.776,-6.042,1.95,.288,line,'black',pi)
}

export function loadingYard(api,x,z,terminal){
  const f=localFrame(api,x,z)
  const {frame,B,S,C,L,bush,palm}=f
  B(0,-.058,0,43.3,.148,41.91,'road')
  for(const s of sides){
    B(s*20.917,.044,0,.26,.028,40.159,'cream')
    B(0,.044,s*20.371,41.873,.028,.26,'cream')
  }
  if(terminal){
    const stations=['南湾  ⇄  东湖','水务总署  /  专线','南湾  ⇄  海角']
    for(let j=0;j<3;j++){
      const u=-13.4+j*8.983
      const t=frame(u,-1.497,pi-.174)
      coach(t,['paint','forest','sunset'][j],stations[j],'S · 17'+(36+13*j))
      for(const s of sides)t.B(s*1.88,.047,0,.107,.028,15.67,'cream')
      t.B(2.747,.017,0,1.508,.055,15.813,'cement')
      t.B(2.747,3.822,0,3.827,.171,15.881,'ivory',0,0,.062)
      t.B(4.666,3.939,0,.106,.281,15.978,'paint')
      for(let i=-1;i<=1;i++){
        const v=i*6.16
        t.S(3.227,0,v,.177,3.808,.177,'teal')
        t.B(3.227,3.671,v,3.44,.159,.289,'steel',0,0,.062)
        t.B(3.161,3.54,v,1.657,.119,.161,'light')
      }
      t.B(3.149,3.335,7.892,2.851,1.051,.171,'paint')
      t.L(3.149,3.335,8.017,2.627,.817,'0'+(j+1)+' / 站台','blue')
      for(let k=0;k<6;k++)B(u-2.481+k*.911,.055,-13.43,.541,.019,3.066,'cream')
    }
    for(const k of [-1,0,1]){
      const v=k*13.596
      S(16.557,0,v,4.457,.638,7.217,'ivory')
      B(16.557,.668,v,4.621,.142,7.412,'floor')
      palm(16.557,.67,v,8.776+k*.546)
      S(16.557,.62,v,.54,7.78,.54,null)
      for(let j=-2;j<=2;j++)bush(16.557+.936*Math.sin(j),.64,v+j*1.372,1.692,1.286,j===k?3:0)
    }
  }else{
    for(let j=0;j<4;j++){
      const u=-14.2+9.116*j
      const t=frame(u,j%2?-2.67:3.046,j===1?-.56:pi-.326)
      const tones=['paint','sunset','forest','gold']
      freightTruck(t,j===2?'paint':'pearl',tones[j],'S · 8'+(167+j*57),j===2?'liquid':'dry')
      for(const s of sides)t.B(s*2.102,.047,0,.103,.027,15.483,'cream')
      for(let i=-2;i<=2;i++)t.B(i*.804,.049,-8.071,.436,.036,1.426,'gold',-.38)
    }
    for(let j=0;j<8;j++){
      const u=19.543,v=-18+j*5.138
      C(u,1.167,v,.094,2.331,'steel')
      for(let i=0;i<5;i++)C(u,.19+i*.373,v,.108,.215,i%2?'gold':'steel')
      if(j<7)f.wire([u,1.511,v],[u,1.511,v+5.138],.586,.029)
    }
    for(const j of [-1,1])for(let k=-1;k<=1;k++){
      const u=k*12
      S(u,0,15.461*j,2.996,1.21,1.041,null)
      api.asset('concrete_road_barrier',x+u,0,z+15.461*j,1.894,.045)
    }
  }
  // Shared lighting gantry over the apron, anchored on concrete feet.
  for(const k of sides){
    const u=k*18.497,v=terminal?10.624:12.133
    S(u,0,v,.948,1.127,.941,'cement')
    C(u,5.133,v,.158,10.279,'steel')
    B(u,10.255,v,3.37,.188,.284,'steel')
    for(const j of sides){
      B(u+j,10.227,v,1.217,.577,.266,'teal',0,-.521)
      B(u+j,10.111,v-.174,.987,.412,.147,'light',0,-.521)
    }
  }
  if(!terminal){
    B(0,9.38,12.133,37.114,.474,.476,'steel')
    B(0,8.258,12.133,37.114,.268,.334,'steel')
    for(let j=0;j<26;j++)B(-17.819+j*1.428,8.823,12.133,.207,1.841,.153,'steel',0,0,j%2?.939:-.939)
    for(const k of sides){
      B(k*8.44,8.794,12.133,9.132,2.735,.814,'teal')
      L(k*8.44,8.812,12.58,8.941,2.46,k<0?'←  石英工厂':'东湖泵站  ↑','green')
      L(k*8.44,8.812,11.686,8.941,2.46,k<0?'沙洲  ⇧  农场':'南湾客运  ↗','green',pi)
    }
  }
}

// Light rescue vehicle with a high patient compartment and a lower cab.
export function rescueVan(f){
  const {S,B,C,panel,L}=f
  S(0,0,0,2.27,2.644,5.946,null)
  B(0,.478,-.069,2.132,.191,5.83,'steel')
  for(const v of [-1.796,1.769])wheels(f,v,.403,1.021,false)
  panel(0,1.753,-.617,2.159,1.989,4.897,'pearl')
  panel(0,1.086,1.74,2.148,.773,2.525,'pearl')
  panel(0,1.996,1.464,2.081,1.263,1.329,'pearl')
  panel(0,2.527,.911,2.213,.351,2.697,'pearl')
  windscreen(f,2.456,1.129,1.977,2.139,-.519)
  B(0,1.429,2.773,2.149,.116,.544,'pearl',0,.12)
  panel(0,.62,2.997,2.23,.261,.21,'rubber')
  B(0,1.125,3.011,1.298,.481,.144,'rubber')
  for(let j=-1;j<=1;j++)B(0,1.131+j*.131,3.09,1.288,.029,.032,'aluminum')
  B(0,.752,3.109,.719,.193,.043,'steel')
  L(0,.749,3.137,.689,.144,'CW  7615','blue')
  panel(0,2.789,1.014,1.822,.131,.356,'rubber')
  for(const k of sides){
    const x=1.099*k
    panel(.715*k,2.923,1.016,.459,.21,.308,'paint')
    panel(.866*k,1.186,2.997,.376,.311,.138,'linen')
    B(k*1.003,1.214,3.063,.083,.203,.074,'safety')
    B(x,1.272,-.597,.059,.267,4.862,'paint')
    B(x,.993,-.593,.059,.077,4.863,'paint')
    for(const v of [-2.367,-1.085,.186]){
      panel(x,2.161,v,.136,.746,1.138,'rubber')
      panel(x+.045*k,2.161,v,.098,.651,1.054,'glass')
    }
    B(x,1.864,.875,.081,1.491,.048,'steel')
    panel(x,2.134,1.478,.079,.823,1.064,'glass')
    B(x+.063*k,1.641,1.181,.097,.087,.271,'rubber')
    B(x+.128*k,1.946,2.046,.32,.051,.112,'black')
    panel(x+k*.307,2.06,2.039,.198,.344,.179,'black')
    B(.516*k,1.739,-3.043,1.008,1.852,.154,'pearl')
    B(.512*k,2.092,-3.137,.89,.697,.116,'glass')
    B(.88*k,.98,-3.166,.166,.547,.104,'sunset')
    B(.875*k,1.247,-3.186,.172,.131,.121,'gold')
    L(x+k*.041,1.542,-1.042,2.93,.421,'岸 线   /   医 疗 救 护','blue',k*pi/2)
  }
  B(0,2.857,1.022,.923,.141,.269,'cream')
  B(0,.57,-3.167,2.154,.176,.349,'steel')
  L(0,1.437,-3.15,1.396,.427,'S  17   /   EMS','blue',pi)
  for(const s of sides)B(s*.82,2.801,-1.148,.111,.133,2.918,'aluminum')
}

export function forkLift(f,tone='gold') {
  const {S,B,C,panel,L}=f
  S(0,0,-.123,1.875,2.37,2.972,null)
  S(0,0,1.357,1.766,3.646,.429,null)
  B(0,.484,0,1.76,.246,3.094,'steel')
  panel(0,.966,-1.163,1.863,1.089,1.087,tone)
  panel(0,.824,-.296,1.587,.509,1.237,tone)
  panel(0,1.177,-.282,1.016,.178,.857,'rubber')
  panel(0,1.61,-.647,1,.918,.186,'rubber',0,-.176)
  C(0,1.111,.639,.127,1.457,'black')
  C(0,1.767,.637,.338,.069,'rubber')
  C(-.616,1.046,.271,.037,.983,'steel')
  C(-.616,1.561,.271,.097,.206,'black')
  C(0,2.934,-1.144,.114,.184,'safety')
  L(0,1.087,-1.716,1.121,.296,'LY   /   35','black',pi)
  for(const s of sides){
    for(const v of [-1.122,.846]) {
      f.tire(.863*s,.438,v,.441,.338)
      C(.993*s,.437,v,.28,.111,'steel','x')
      C(1.036*s,.437,v,.166,.107,tone,'x')
      B(.849*s,1.809,v,.127,1.936,.124,'black')
      B(.793*s,.972,v,.588,.144,1.093,'steel')
    }
    B(.786*s,2.819,-.171,.16,.177,2.366,'steel')
    B(.726*s,1.885,1.334,.166,3.644,.241,'black')
    B(.521*s,1.817,1.354,.171,3.607,.203,'steel')
    B(.496*s,.79,1.591,.191,1.25,.133,'rubber')
    B(.494*s,.204,2.388,.216,.123,1.771,'steel')
    B(s*.761,2.673,.951,.369,.167,.117,'linen')
    B(.836*s,.831,-.079,.096,.286,.861,tone)
  }
  for(let i=0;i<5;i++)B(0,2.823,-1.129+i*.478,1.663,.103,.161,'black')
  for(const y of [.671,1.142,3.51]) B(0,y,1.421,1.736,.139,.248,'steel')
  C(0,1.845,1.112,.143,3.074,tone)
  C(0,2.823,1.112,.117,1.398,'aluminum')
}

export function maintenanceTruck(f,serial,open){
  const {B,S,C,L,panel,frame}=f
  const paint=open?'forest':'gold'
  const code='A · '+String(1033+serial*137)
  cab(frame(0,1.732),paint,code)
  S(0,0,-1.419,2.533,open?2.181:3.191,3.562,null)
  B(0,.729,-1.052,1.944,.388,4.572,'rubber')
  B(0,1.106,-1.368,2.54,.243,3.706,'steel')
  wheels(f,-1.905,.529,1.149)
  for(const s of sides){
    B(1.212*s,.75,-.372,.369,.611,1.162,'rubber')
    B(1.241*s,.76,-.372,.314,.424,.976,'steel')
    B(1.246*s,.795,-.367,.32,.088,.913,'aluminum')
    backlights(f,-3.195,.791,s)
  }
  plate(f,-3.216,.671,code,-1)
  B(0,.537,-3.08,2.644,.191,.231,'steel')
  if(open){
    for(const s of sides){
      B(s*1.232,1.567,-1.376,.127,.869,3.624,paint)
      B(0,1.587,-1.365+s*1.762,2.448,.86,.12,paint)
      for(let j=-1;j<=1;j++){
        B(s*1.304,1.556,-1.387+1.594*j,.083,.932,.109,'steel')
        B(s*1.311,1.213,-1.387+1.594*j,.086,.082,.281,'safety')
        B(j*1.07,1.556,-3.226,.116,.864,.084,'steel')
      }
      for(const k of sides)B(s*1.298,1.571+k*.262,-1.33,.037,.059,3.579,'teal')
    }
    for(let j=-2;j<=2;j++){
      C(j*.381,1.487,-1.331,.177,3.204,'steel','z')
      if(j!==2)C(j*.381+.188,1.801,-1.356,.176,3.222,'aluminum','z')
    }
    for(const v of [-2.357,-.519])B(0,1.653,v,2.393,.696,.097,'safety')
  }else{
    panel(0,2.217,-1.449,2.513,2.169,3.311,paint)
    B(0,3.326,-1.449,2.631,.163,3.461,'steel')
    for(const s of sides){
      panel(s*1.269,2.081,-1.371,.089,1.459,2.912,'rubber')
      for(let j=0;j<14;j++)B(s*1.299,1.47+j*.096,-1.379,.065,.084,2.736,'aluminum')
      B(s*1.333,1.569,-1.372,.093,.061,.436,'rubber')
      B(s*1.31,2.831,-1.436,.067,.092,3.286,'steel')
      L(s*1.268,3.01,-1.373,2.283,.333,'水 电   /   检 修','teal',s*pi*.5)
      B(s*.631,2.174,-3.163,1.178,1.967,.128,'teal')
      B(s*.219,1.999,-3.264,.059,1.331,.084,'aluminum')
      B(s*.271,1.833,-3.321,.241,.038,.066,'rubber')
      for(const k of sides)B(s*.982,1.957+k*.53,-3.249,.283,.116,.088,'steel')
      B(s*1.12,3.447,-1.39,.093,.23,3.51,'teal')
    }
    for(let i=-2;i<=2;i++)B(0,3.479,-1.419+i*.753,2.241,.084,.071,'aluminum')
  }
}
