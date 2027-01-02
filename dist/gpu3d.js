/* GPU world renderer. Canvas remains responsible for HUD and the safe fallback. */
(function(root){
 'use strict';
 let canvas,gl,program,skyProgram,surfaceMap,cityMap,signMap,coastMap,shadowProgram,staticBuffer,dynamicBuffer,restBuffer,shadowMap,shadowFB,nearMap,nearFB,sceneKey='',staticCount=0,lost=false,failed=false;
 // Phones keep the smaller shadow map. Desktops get sharper, softer edged shadows.
 const coarse=!!root.matchMedia?.('(pointer: coarse)').matches;
 // Layers of the photo stack: body and head of everybody, then hair and masks, four people to a layer.
 const photoLayers={hair:34,masks:39};
 const STRIDE=10*4,SHADOW=coarse?1024:2048,colors=new Map();
 // Same outline as BRIDGE in game.js. A test compares both.
 // The coast itself and the cathedral quarter live in shore.js and cologne.js.
 const MAP={size:5400,bridge:{y:2160,from:2200,to:3560}},GRID={w:512,h:576};
 // Asking the driver for a uniform address is slow. Look each one up once.
 let places=new WeakMap();
 function at(pr,name){
  let list=places.get(pr);if(!list)places.set(pr,list=new Map());
  if(!list.has(name))list.set(name,gl.getUniformLocation(pr,name));
  return list.get(name);
 }
 // A single, tileable noise texture supplies filtered aggregate, variation in
 // concrete and cloud detail. Generate once and let the GPU choose the mip.
 function surfacePixels(){
  const n=256,pixels=new Uint8Array(n*n*4);
  let seed=94253;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const a=Float32Array.from({length:n*n},rand);
  function field(x,y,period){
   const u=x/period,v=y/period,i=Math.floor(u),j=Math.floor(v),m=n/period-1;
   let tx=u-i,ty=v-j;tx*=tx*(3-2*tx);ty*=ty*(3-2*ty);
   const v0=(i,j)=>a[(i&m)+((j&m)<<8)];
   return (1-ty)*((1-tx)*v0(i,j)+tx*v0(i+1,j))+ty*((1-tx)*v0(i,j+1)+tx*v0(i+1,j+1));
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const k=y*n+x,l=field(x,y,32)*.44+field(x+64,y,16)*.28+field(x,y+128,8)*.16+field(x+52,y,4)*.08+field(x,y,2)*.04;
   pixels[k*4]=a[k]*255;pixels[k*4+1]=l*255;pixels[k*4+2]=field(x,y,8)*255;pixels[k*4+3]=255;
  }
  return pixels;
 }
 // A plan of real roof heights and wall colours for parallax in reflective surfaces.
 function districtPixels(buildings){
  const pixels=new Uint8Array(GRID.w*GRID.h*4);
  for(const building of buildings)for(const b of buildingTiers(building)){
   const c=rgb(building.color),x0=Math.max(0,Math.round((b.x+128)/10)),y0=Math.max(0,Math.round((b.y+128)/10));
   for(let y=y0;y<Math.min(GRID.h,Math.round((b.y+b.h+128)/10));y++)for(let x=x0;x<Math.min(GRID.w,Math.round((b.x+b.w+128)/10));x++){
    const i=4*(y*GRID.w+x);
    pixels[i]=255*c[0];pixels[i+1]=255*c[1];pixels[i+2]=255*c[2];pixels[i+3]=Math.max(pixels[i+3],Math.min(255,b.top));
   }
  }
  return pixels;
 }
 function makeMap(unit,width,height,data,nearest=false){
  const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
  if(width)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,data);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,nearest?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  if(nearest)for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,edge,gl.CLAMP_TO_EDGE);
  if(!nearest)gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);return t;
 }
 const skyVertex=`#version 300 es
 out vec2 ndc;
 void main(){ndc=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(ndc,1.,1.);}`;
 const skyFragment=`#version 300 es
 precision highp float;
 in vec2 ndc;out vec4 frag;
 uniform vec4 projection;uniform vec3 weather;uniform vec3 sunlight;
 uniform sampler2D surface;uniform float heading;uniform vec2 rain;
 void main(){
  vec2 side=vec2(cos(heading),sin(heading));
  vec3 ray=normalize(vec3(side+vec2(-side.y,side.x)*ndc.x/projection.x,(ndc.y-projection.z)/projection.y));
  float d=weather.x,e=weather.y,t=weather.z,alt=max(0.,ray.z),sunDist=length(ray-sunlight);
  float nearSun=exp(-sunDist*2.35);
  vec3 high=mix(vec3(.016,.038,.112),vec3(.055,.34,.61),d);
  vec3 low=mix(vec3(.17,.21,.33),vec3(.8,.875,.915),d);
  low=mix(low,mix(vec3(.87,.51,.49),vec3(1.,.79,.44),nearSun*1.8),e);
  high=mix(high,vec3(.19,.21,.45),e*.74);low=mix(low,mix(vec3(.09,.11,.16),vec3(.62,.67,.7),d),rain.x*.9);
  vec3 sky=mix(low,high,1.-exp(-alt*4.3));
  vec2 q=ray.xy/(.17+alt)*.21+vec2(t*.00065,-t*.00021);
  float p=texture(surface,q).g*.73+texture(surface,q*2.73).g*.22+texture(surface,q*8.).g*.05;
  float cloud=smoothstep(.495-.42*rain.x,.678-.3*rain.x,p)*smoothstep(.007-.1*rain.x,.112-.1*rain.x,alt);
  float contour=texture(surface,q+.014*sunlight.xy).g;
  vec3 cloudColor=mix(vec3(.105,.14,.245),mix(vec3(.62,.722,.8),vec3(1.,.99,.96),clamp(.65+(p-contour)*3.,0.,1.)),d);
  cloudColor=mix(cloudColor,vec3(1.,.48,.27)+vec3(.29,.27,.11)*nearSun,e*.8);
  cloudColor=mix(cloudColor,mix(vec3(.07,.085,.13),vec3(.53,.58,.62)+(p-.5)*.34,d),rain.x*.9);
  sky=mix(sky,cloudColor,cloud*.94);
  float moon=(1.-smoothstep(.02,.4,d))*(1.-e);
  vec2 stars=vec2(atan(ray.y,ray.x),asin(ray.z))*156.;
  float star=textureLod(surface,(floor(stars)+.5)/256.,0.).r;
  sky+=moon*step(.993,star)*(1.-smoothstep(.0,.145,length(fract(stars)-.5)))*(1.-cloud);
  vec3 disc=mix(vec3(1.,.81,.49),vec3(.73,.85,1.),moon);
  sky+=disc*(1.-.97*rain.x)*(1.-.86*cloud)*(.22*nearSun+exp(-sunDist*16.)*.64+(1.-smoothstep(projection.w,projection.w+.002,sunDist))*.91);
  if(ray.z<0.)sky=mix(low,mix(vec3(.105,.18,.31),mix(vec3(.63,.77,.82),vec3(.5,.56,.6),rain.x),d),smoothstep(0.,.055,-ray.z));
  frag=vec4(sky,1.);
 }`;
 function solar(s){
  const a=s.sunYaw??-.88,h=(s.daylight??1)<.05&&(s.dusk||0)<.1?.31:s.sunElevation??(s.intro?.148:.65);
  return [Math.cos(a)*Math.cos(h),Math.sin(a)*Math.cos(h),Math.sin(h)];
 }
 const basis=`
 uniform vec3 sunlight;uniform float elapsed;
 vec3 lightCoords(vec3 p){
  vec3 right=normalize(vec3(-sunlight.y,sunlight.x,0.));
  return vec3(dot(p,right)/490.,dot(p,cross(sunlight,right))/490.,-dot(p,sunlight)/1350.);
 }
 `;
 const instanceGL=` // Position and rotation, deformation parameters and paint are per instance.
 layout(location=4) in vec4 placement;
 layout(location=5) in vec4 shape;
 layout(location=6) in vec4 paint;
 // Cars only, see CarRig.row: body movement, wheel heights and six dents.
 layout(location=10) in vec4 ride;layout(location=11) in vec4 wheels;layout(location=12) in vec4 bumps;layout(location=13) in vec4 flanks;
 // Crushed sheet metal at a point of the body. w is how badly it is scratched there.
 vec4 crush(vec3 p){
  vec3 q=p;float L=24.*shape.y,W=11.6*shape.y,side=clamp(p.y/W,-1.,1.),s=.5+.5*side,t=p.x/L,front=mix(bumps.x,bumps.y,s),rear=mix(bumps.z,bumps.w,s);
  float n=.5*sin(p.y*1.25+p.z*.9+flanks.z)+.5*sin(p.y*.6-p.z*1.5+flanks.z*2.3),m=sin(p.x*.9+p.z*1.3+flanks.z);
  float f=smoothstep(.34,1.,t)*front,r=smoothstep(.4,1.,-t)*rear;
  p.x-=f*(4.7+1.1*n)-r*(4.1+1.*n);
  p.y-=side*(f+r)*.8;
  float top=smoothstep(8.,12.,p.z);
  p.z+=top*(1.-smoothstep(13.5,17.5,q.z))*(front*smoothstep(.34,.6,t)*(1.-smoothstep(.72,1.,t))*(2.6+.8*n)+rear*smoothstep(.5,.72,-t)*(1.-smoothstep(.8,1.,-t))*(1.3+.5*n));
  p.z-=(1.-top)*(f+r)*(.8+.5*m);
  float l=smoothstep(.35,1.,-side)*flanks.x,o=smoothstep(.35,1.,side)*flanks.y,mid=1.-smoothstep(.3,.95,abs(t));
  p.y+=(l-o)*mid*(2.5+.55*m);
  return vec4(p,clamp(max(f+r,(l+o)*mid)*(1.05+.35*n),0.,1.));
 }
 // Photographed people: up to four bones move each point.
 layout(location=8) in vec4 boneId;layout(location=9) in vec4 boneWeight;uniform highp sampler2D bones;
 void skinRows(out vec4 a,out vec4 b,out vec4 c){
  a=b=c=vec4(0.);int row=int(shape.y+.5);
  for(int i=0;i<4;i++){float w=boneWeight[i];if(w<.002)continue;int x=int(boneId[i]+.5)*3;a+=w*texelFetch(bones,ivec2(x,row),0);b+=w*texelFetch(bones,ivec2(x+1,row),0);c+=w*texelFetch(bones,ivec2(x+2,row),0);}
 }
 mat2 rotate2(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
 vec3 worldPos(vec3 p,float mat){
  if(shape.x<.5)return p;
  if(shape.x>8.5){vec4 a,b,c,q=vec4(p*.01,1.);skinRows(a,b,c);p=vec3(dot(a,q),dot(b,q),dot(c,q))*shape.w;p.xy=rotate2(placement.w)*p.xy;return placement.xyz+p;}
  if(shape.x<1.5){
   float t=clamp(p.z/49.,0.,1.);
   if(mat>5.5){
    float reach=length(p.xy)/31.;
    p.xy=p.xy*shape.w+shape.yz;
    float wave=sin(elapsed*1.68+placement.x*.07+placement.y*.031+p.y*.067);
    p.x+=wave*reach*reach*1.18*shape.w;p.z+=wave*reach*1.05;
   }
   else p.xy+=shape.yz*(t*(.7+.3*t));
  }else if(shape.x>2.5&&mat==9.){
   vec2 pivot=vec2(15.*sign(p.x),4.8);
   p.xz=(pivot+rotate2(shape.w)*(p.xz/shape.yz-pivot))*shape.yz;
  }
  if(shape.x>2.5&&mat!=9.){
   if(mat<31.){
    if(flanks.w>.01)p=crush(p).xyz;
    p.z+=ride.x+ride.y*p.x+ride.z*p.y;p.x-=ride.y*(p.z-5.);p.y-=ride.z*(p.z-5.);
   }
  }
  if(shape.x>2.5&&(mat==9.||mat>31.)){
   // Each wheel follows the road, the front ones steer, bent axles lean.
   bool ahead=p.x>0.,right=p.y>0.;vec2 hub=vec2(ahead?15.:-15.,right?10.:-10.)*shape.y;
   float bent=ahead?(right?bumps.y:bumps.x):(right?bumps.w:bumps.z),lean=smoothstep(.35,1.,bent)*.3*(right?1.:-1.);
   if(ahead)p.xy=hub+rotate2(ride.w+lean*.4)*(p.xy-hub);
   p.y-=lean*(p.z-4.8*shape.z);p.x-=(ahead?1.:-1.)*bent*1.1;
   p.z+=ahead?(right?wheels.y:wheels.x):(right?wheels.w:wheels.z);
  }
  p.xy=rotate2(placement.w)*p.xy;
  return placement.xyz+p;
 }
`;
 const vertex=`#version 300 es
 precision highp float;
 layout(location=0) in vec3 position;layout(location=1) in vec3 color;layout(location=2) in float material;layout(location=3) in vec3 normal;
 uniform vec4 camera;uniform vec4 projection;uniform vec3 shadowCenter;
 out vec3 vWorld;out vec3 vNormal;out vec3 vColor;flat out float vKind;out vec3 vShadow;
 layout(location=7)in vec4 bodyPlace;out vec3 vBody;flat out float vOwner;
 out vec3 vLocal;flat out float vWear;flat out vec3 vCab;flat out vec4 vPhoto;out vec2 vBruise;

 ${basis}
 ${instanceGL}
 void main(){vec3 pos=worldPos(position,material);vec2 delta=pos.xy-camera.xy;float d=dot(delta,vec2(cos(camera.w),sin(camera.w)));float side=dot(delta,vec2(-sin(camera.w),cos(camera.w)));
 gl_Position=vec4(side*projection.x,(pos.z-camera.z)*projection.y+projection.z*d,((projection.w+1.)*d-2.*projection.w)/(projection.w-1.),d);
 vWorld=pos;vNormal=normal;if(shape.x>8.5){vec4 a,b,c;skinRows(a,b,c);vNormal=vec3(dot(a.xyz,normal),dot(b.xyz,normal),dot(c.xyz,normal));}if(shape.x>.5)vNormal.xy=rotate2(placement.w)*normal.xy;
 // A signal head right in front of the chase camera would cover the road: leave it out.
 if(shape.x<.5&&pos.x<2300.&&camera.z>30.&&pos.z>36.&&pos.z<60.){
  vec2 cross=mod(pos.xy+180.,360.)-180.,a=abs(cross);
  if(max(a.x,a.y)>66.5&&max(a.x,a.y)<73.2&&min(a.x,a.y)>24.7&&min(a.x,a.y)<35.3){
   vec2 head=pos.xy-cross+sign(cross)*(a.x>a.y?vec2(71.5,30.):vec2(30.,71.5));
   if(distance(head,camera.xy)<66.)gl_Position=vec4(2.,2.,2.,1.);
  }
 }
 // Cars tell the glass how high their roof is, where they point and who drives.
 vBruise=vec2(0.);bool car=shape.x>2.5&&shape.x<8.5;
 if(car&&flanks.w>.01&&material<31.&&material!=9.){
  vec4 here=crush(position);float end=position.x>1.?max(bumps.x,bumps.y):max(bumps.z,bumps.w);vBruise=vec2(here.w,max(end*(abs(normal.x)>.35?1.:.45),position.y>0.?flanks.y:flanks.x));
  if(dot(normal,normal)>.01){
   vec3 a=normalize(abs(normal.z)<.9?cross(normal,vec3(0.,0.,1.)):cross(normal,vec3(1.,0.,0.))),b=cross(normal,a);
   vec3 bent=cross(crush(position+a*.5).xyz-here.xyz,crush(position+b*.5).xyz-here.xyz);
   vNormal=normalize(bent+normal*.0001);vNormal.xy=rotate2(placement.w)*vNormal.xy;
  }
 }
 if(car&&material>31.&&position.x>0.)vNormal.xy=rotate2(ride.w)*vNormal.xy;
 vCab=shape.x>2.5?vec3(shape.y<.9?19.4:shape.y<1.03?19.7:shape.y<1.08?17.:shape.y<1.11?24.6:25.6,placement.w,shape.x-3.):vec3(0.);
 vLocal=position;vWear=fract(sin(dot(paint.rgb,vec3(41.3,27.1,63.7)))*437.5);
 vColor=material==8.?color*paint.rgb:color;
 // Beacons flash on both sides in turn while the vehicle is on duty.
 if(shape.x>3.2&&material==7.&&color.b>color.r*1.6)vColor=color*(fract(elapsed*1.9+(position.y>0.?.5:0.))<.5?1.35:.42);
 if(shape.x>2.5&&material==7.&&color.r>color.g&&color.g<.82)
   vColor*=paint.a<-.22?vec3(1.52,1.06,1.02):vec3(.77,.48,.41);
 // Smashed lamps stay dark.
 bool lamp=car&&material==7.&&abs(position.x)>17.*shape.y&&position.z<14.,out1=lamp&&(position.x>0.?(position.y>0.?bumps.y:bumps.x):(position.y>0.?bumps.w:bumps.z))>.42;
 if(out1)vColor=vec3(.07);
 vBody=bodyPlace.xyz/400.;vOwner=bodyPlace.w/400.;
 vKind=out1?0.:material>31.?material-32.:material;vPhoto=vec4(0.);if(shape.x>8.5){vBody=vec3(bodyPlace.x,1.-bodyPlace.y,0.);vPhoto=vec4(shape.z,shape.y,color.r,material);vOwner=-1.;vKind=material<.5?15.:material<1.5?13.:14.;vColor=vec3(1.);}vec3 p=pos-shadowCenter;vShadow=lightCoords(p)*${coarse?'vec3(.85,.85,.5)':'.5'}+.5;
 }`;
 const fragment=`#version 300 es
 precision highp float;
 in vec3 vWorld;in vec3 vNormal;in vec3 vColor;flat in float vKind;in vec3 vShadow;in vec3 vLocal;flat in float vWear;flat in vec3 vCab;in vec3 vBody;in vec2 vBruise;flat in float vOwner;
 float vMaterial;uniform mediump sampler2DArray people;uniform highp sampler2D bones;flat in vec4 vPhoto;
 uniform vec4 camera;uniform sampler2D shadows,shadowsNear;uniform float nearShadow;uniform float detail;uniform float indoors;
 uniform vec3 sunlight;uniform sampler2D surface,city,signs,townPhoto;uniform float townReady;uniform vec2 rain;
 uniform vec3 weather; // daylight, sunset blend, scene time
 uniform vec2 townLamps[${coarse?6:12}];uniform vec4 swimmer;uniform vec4 footprints[8];uniform int footCount;
 uniform vec4 trafficLights[8];uniform int vehicleCount;
 uniform vec4 headlamps;uniform vec2 carSize; // local vehicle xy and forward unit vector
 out vec4 outputColor;
 // Distance into the water (negative on land) and width of the beach, see shore.js.
 uniform highp sampler2D coastline;
 vec2 coastAt(vec2 p){return texture(coastline,((p-vec2(${root.Shore?.GRID.x??-1024}.,${root.Shore?.GRID.y??-4608}.))/32.+.5)/vec2(${root.Shore?.GRID.w??744}.,${root.Shore?.GRID.h??632}.)).rg;}
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
${`
 // Seats and driver behind the windows of a car, found along the line of sight.
 float oval(vec3 o,vec3 d,vec3 c,vec3 r,inout vec3 n,float best){
  vec3 p=(o-c)/r,q=d/r;float a=dot(q,q),b=dot(p,q),h=b*b-a*(dot(p,p)-1.);
  if(h<0.)return best;float t=(-b-sqrt(h))/a;if(t<0.||t>best)return best;n=normalize((p+q*t)/r);return t;
 }
 vec3 cabin(vec3 o,vec3 d,vec3 outside,float day){
  float top=vCab.x,best=99.,t;vec3 n=vec3(0.,0.,1.),tone=vec3(.02),fabric=mix(vec3(.05,.052,.06),vec3(.2,.155,.11),step(.66,vWear));
  for(int i=0;i<${coarse?2:4};i++){
   float side=mod(float(i),2.)<.5?-5.:5.,x=i<2?-3.8:-13.;if(i>1&&top<18.)break;
   t=oval(o,d,vec3(x,side,top-9.2),vec3(1.5,3.1,5.2),n,best);if(t<best){best=t;tone=fabric;}
   t=oval(o,d,vec3(x-.3,side,top-3.6),vec3(.7,1.6,1.25),n,best);if(t<best){best=t;tone=fabric*.9;}
  }
  float distanceToDriver=length(vWorld-camera.xyz);
  if(vCab.z>.5){
   vec3 skin=vWear<.5?vec3(.47,.29,.18):vec3(.24,.13,.08),cloth=mix(vec3(.1,.17,.26),vec3(.42,.38,.3),step(.4,fract(vWear*7.))),hair=mix(vec3(.05,.035,.025),vec3(.2,.11,.05),step(.5,fract(vWear*13.)));
   // Police officers and medics wear a uniform; the officer's cap hides the hair.
   if(vCab.z>1.2){cloth=vCab.x>24.?vec3(.5,.07,.04):vec3(.035,.07,.14);if(vCab.x<24.)hair=vec3(.02,.04,.08);}
   t=oval(o,d,vec3(-1.7,-5.,top-8.6),vec3(1.8,3.3,4.2),n,best);if(t<best){best=t;tone=cloth;}
   t=oval(o,d,vec3(-1.5,-5.,top-3.3),vec3(1.35,1.15,1.6),n,best);if(t<best){best=t;tone=skin;}
   t=oval(o,d,vec3(-1.95,-5.,top-2.7),vec3(1.4,1.25,1.5),n,best);if(t<best){best=t;tone=hair;}
   t=oval(o,d,vec3(-1.6,-5.,top-5.1),vec3(.7,.75,1.2),n,best);if(t<best){best=t;tone=skin;}
   // Both arms reach the steering wheel.
   if(distanceToDriver<110.)for(int i=0;i<2;i++){float side=i<1?-1.:1.;
    t=oval(o,d,vec3(-.6,-5.+side*2.9,top-7.7),vec3(1.5,.75,1.3),n,best);if(t<best){best=t;tone=cloth;}
    t=oval(o,d,vec3(1.1,-5.+side*2.2,top-8.),vec3(1.5,.55,.6),n,best);if(t<best){best=t;tone=skin;}}
   t=oval(o,d,vec3(2.2,-5.,top-8.4),vec3(.4,2.4,2.1),n,best);if(t<best){best=t;tone=vec3(.015);}
  }
  vec3 e=(vec3(12.,9.5,top)*sign(d)+vec3(-5.,0.,0.)*abs(sign(d.x))-o)/(d+vec3(.0001));
  e.z=((d.z>0.?top-1.:top-12.)-o.z)/(abs(d.z)<.001?.001:d.z);
  float away=min(min(max(e.x,0.),max(e.y,0.)),max(e.z,0.)),z=o.z+d.z*away;
  if(best<99.)return tone*(.42+.58*max(0.,n.z*.7+abs(n.y)*.5))*(.06+.95*day);
  return z>top-7.6&&z<top-1.4?outside*.5:vec3(.018,.02,.023)*(.2+day);
 }`}
${coarse?'':`
 // Soft sun shadows. A few samples find what blocks the sun; the further away it is,
 // the wider the edge. Feet and kerbs stay crisp, roof edges blur on the street.
 float occlusion(sampler2D map,vec3 s,float span,float bias){
  float turn=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  float found=0.,total=0.,search=3.2/span;
  for(int i=0;i<6;i++){float r=sqrt((float(i)+.5)/6.)*search,a=float(i)*2.39996+turn;float z=textureLod(map,s.xy+r*vec2(cos(a),sin(a)),0.).r;if(z<s.z-bias*2.){found++;total+=z;}}
  if(found<.5)return 0.;
  float width=clamp((s.z-total/found)*2700.*.042,.16,4.6)/span,hit=0.;
  for(int i=0;i<14;i++){float r=sqrt((float(i)+.5)/14.)*width,a=float(i)*2.39996+turn;hit+=step(textureLod(map,s.xy+r*vec2(cos(a),sin(a)),0.).r,s.z-bias-r*span*.00016);}
  return hit/14.;
 }`}
 void main(){
 bool room=vKind>16.5&&vKind<19.5;vMaterial=room?4.:vKind;
 vec3 N=vMaterial!=10.&&length(vNormal)>.1?normalize(vNormal):normalize(cross(dFdx(vWorld),dFdy(vWorld)));vec3 V=normalize(vec3(camera.xy,camera.z)-vWorld);if(dot(N,V)<0.)N=-N;
 vec3 L=sunlight;float diffuse=max(0.,dot(N,L));float distanceToEye=length(vWorld.xy-camera.xy);
 float day=max(indoors,weather.x),dusk=(1.-indoors)*weather.y,night=1.-day;
 vec3 base=vColor;float rough=.85;
 vec3 glow=vec3(0.);
 // Look through a window into a furnished room: follow the sightline to the first
 // wall, floor or ceiling. Every room has its own colours, curtains and habits.
 vec3 inside=vec3(0.);float grime=0.,pane=0.;
 if(room){
  float cw=vColor.x*100.,z0=vColor.y*400.,sh=length(vNormal);
  bool alongY=abs(N.x)>.7071;
  float u=alongY?vWorld.y:vWorld.x;
  vec2 grid=vec2(u/cw-vColor.z,(vWorld.z-z0)/sh),cell=floor(grid),f=fract(grid);
  float a=hash(cell+vec2(0.,floor(z0/sh+.5))+floor(vWorld.xy*.0088)*3.7),b=fract(a*17.31),c=fract(a*71.7),e=fract(a*193.3);
  vec3 D=-V;float du=alongY?D.y:D.x,dn=max(.06,abs(dot(D,N))),deep=13.+9.*b;
  float x=f.x*cw,z=f.y*sh;
  float tb=deep/dn,ts=abs(du)>.001?(du>0.?cw-x:x)/abs(du):9999.,tz=abs(D.z)>.001?(D.z>0.?sh-z:z)/abs(D.z):9999.;
  float t=min(tb,min(ts,tz)),px=x+du*t,pz=z+D.z*t,pd=dn*t;
  vec3 paper=mix(mix(vec3(.74,.69,.58),vec3(.53,.62,.6),step(.4,b)),vec3(.71,.52,.43),step(.75,b));
  vec3 tone=paper*.8;
  if(t==tz)tone=D.z>0.?vec3(.8,.78,.72):mix(vec3(.34,.22,.13),vec3(.43,.4,.37),step(.5,c));
  else if(t==tb){
   float q=px/cw,h=pz/sh;
   if(h<.34+.1*c&&q>.12+.3*e&&q<.55+.4*e)tone=mix(vec3(.27,.17,.1),vec3(.2,.27,.33),step(.5,e));
   else if(h>.44&&h<.68&&abs(q-.3-.4*c)<.11)tone=mix(vec3(.72,.55,.3),vec3(.24,.42,.52),b);
   else if(e>.62&&q>.66&&q<.9&&h<.74)tone=vec3(.42,.33,.24);
  }
  float lit0=step(.57,a),near=exp(-pd/10.);
  inside=pow(tone,vec3(2.2))*(day*(.05+.34*near)+night*(.02+lit0*mix(vec3(1.25,.78,.36),vec3(.62,.85,1.),step(.86,a))*(.55+.6*pz/sh)));
  // Curtains at the sides and blinds from the top hang right behind the glass.
  float fold=.78+.22*sin(u*5.2+2.*sin(vWorld.z*.13)),side=.06+.26*c,drop=step(.52,e)*c*.75;
  vec3 cloth=pow(mix(mix(vec3(.82,.79,.72),vec3(.62,.44,.38),step(.72,b)),vec3(.5,.58,.62),step(.5,b)*step(b,.72)),vec3(2.2));
  float curtain=step(.34,e)*max(step(f.x,side),step(1.-side,f.x));
  inside=mix(inside,cloth*fold*(day*.36+night*(.03+lit0*.42*vec3(1.,.72,.42))),curtain);
  float slat=.8+.2*step(.3,fract(vWorld.z*1.1));
  inside=mix(inside,vec3(.5,.5,.47)*slat*(day*.34+night*(.03+lit0*.3)),step(1.-drop,f.y));
  // Dust, dried rain and a film in the lower corners. No two panes are alike.
  float film=texture(surface,vec2(u/41.,vWorld.z/57.)+a).g,run=texture(surface,vec2(u/8.5,vWorld.z/190.)+b).b;
  grime=clamp(.62*smoothstep(.47,.7,film)+.5*smoothstep(.54,.74,run)*(1.-.6*f.y)+.5*smoothstep(.3,.05,f.y)*film*1.5,0.,1.)*(.3+.7*hash(floor(vWorld.xy*.0088)+2.));
  vec3 T=alongY?vec3(0.,1.,0.):vec3(1.,0.,0.);
  N=normalize(N+T*(a-.5)*.045+vec3(0.,0.,(b-.5)*.035)+T*(film-.5)*.02);
  base=vec3(.05,.07,.08);
 }
 vec2 block=mod(vWorld.xy,360.);
 // Street lamps are spaced along the west pavements. Fade their pools at noon.
 if(indoors<.5 && night>.05 && vWorld.z<45. && vWorld.x>3400.){
  for(int i=0;i<${coarse?6:12};i++){vec2 q=vWorld.xy-townLamps[i];float lamp=max(0.,1.-dot(q,q)/4200.);glow+=vec3(.41,.235,.09)*lamp*lamp*night*(1.-smoothstep(14.,44.,vWorld.z));}
 }else if(indoors<.5 && night>.05 && vWorld.z<45. && (vWorld.x<2237.||coastAt(vWorld.xy).x<0.)){
   vec2 under=vec2(block.x-59.,block.y-(block.y<180.?116.:244.));
   if(vWorld.y>2520.||vWorld.x>2320.)under.y=block.y-168.;
   // The quarter by the river has its own two rows of lamps.
   if(vWorld.x>2237.&&vWorld.x<3000.){under=vec2(vWorld.x-(vWorld.x>2570.?2806.:2332.),mod(vWorld.y-(vWorld.x>2570.?1500.:1320.)+60.,120.)-60.);if(vWorld.y<1260.||vWorld.y>3060.||abs(vWorld.y-2160.)<30.)under=vec2(99.);}
   float lamp=max(0.,1.-dot(under,under)/3600.);
   glow+=vec3(.41,.235,.09)*lamp*lamp*night*(1.-smoothstep(14.,44.,vWorld.z));
  }
 if(indoors<.5 && night>.05){
   if(vWorld.z<15. && dot(headlamps.zw,headlamps.zw)>.5){
     vec2 offset=vWorld.xy-headlamps.xy;
     float f=dot(offset,headlamps.zw),lat=abs(dot(offset,vec2(-headlamps.w,headlamps.z)));
     float beam=(1.-smoothstep(.2,1.,abs(lat-9.)/max(2.,f*.35)))*smoothstep(16.,30.,f)*(1.-smoothstep(40.,170.,f));
     glow+=vec3(.65,.72,.72)*beam*night;
   }
 }
 if(vMaterial==0.&&indoors<.5&&abs(vWorld.z+.05)<.007){
  vec3 sand=texture(surface,vWorld.xy/92.).rgb;
  float coast=smoothstep(-15.,-1.,coastAt(vWorld.xy).x+3.*sin(weather.z+(vWorld.x+vWorld.y)*.2));
  base=vec3(.93,.822,.64)*(.89+.22*sand.g+.15*(sand.r-.5)-.24*coast);
 }
 if(vMaterial==0.&&indoors<.5&&abs(vWorld.z-.11)<.015){
  vec3 wear=texture(surface,vWorld.xy/76.).rgb;
  base*=.77+.23*wear.g+.24*(wear.r-.5);
  base=mix(base,vec3(.29),.72*smoothstep(.72,.93,wear.b)*step(.49,wear.r));
 }
 if(vMaterial>.5&&vMaterial<1.5){
   vec2 world=vWorld.xy;
   vec2 lane=abs(mod(world+180.,360.)-180.);
   float sideDist=min(lane.x,lane.y);
   vec2 uv=lane.x<lane.y?world:world.yx;
   vec3 aggregate=texture(surface,world/122.).rgb,fine=texture(surface,world/23.).rgb;
   vec3 macro=texture(surface,world/804.).rgb;
   float near=1.-smoothstep(60.,260.,distanceToEye);
   base=vec3(.315,.314,.312)*(.79+.4*macro.g+.2*(aggregate.b-.5)+.26*(aggregate.r-.5)+.3*near*(fine.r-.5));
   // Polished wheel tracks, an oil stripe between them and dust along the gutter.
   float tire=abs(sideDist-30.)-9.;
   base*=1.+.07*exp(-tire*tire/16.)-.13*exp(-(sideDist-30.)*(sideDist-30.)/22.)*(.5+aggregate.g);
   base=mix(base,vec3(.36,.335,.29)*(.7+.5*aggregate.g),.55*smoothstep(57.,66.5,sideDist+5.*(aggregate.b-.5)));
   float fade=1.-smoothstep(115.,360.,distanceToEye),relief=0.;
   // Repairs: here and there a darker, slightly raised patch with a sealed edge.
   vec2 field=world/vec2(94.,71.),spot=floor(field),in2=(fract(field)-.5)*vec2(94.,71.);float pick=hash(spot+3.);
   if(pick>.72){
    vec2 half2=vec2(9.+20.*hash(spot),6.+13.*hash(spot+9.)),off=(vec2(hash(spot+1.),hash(spot+2.))-.5)*26.;
    float edge=max(abs(in2.x-off.x)-half2.x,abs(in2.y-off.y)-half2.y)+.5*(aggregate.r-.5);
    base*=1.-.2*smoothstep(.6,-.6,edge);base=mix(base,vec3(.1),.6*fade*smoothstep(.55,.15,abs(edge)));relief+=.5*smoothstep(1.2,-1.,edge);
   }
   // Fine branching cracks, only where the surface is old.
   if(distanceToEye<${coarse?'150.':'240.'}&&macro.b>.36){
    float old=smoothstep(.5,.66,macro.b+.25*(aggregate.g-.5));
    vec2 q=world/27.+.22*sin(world.yx*.19+2.*sin(world*.071))+.1*(aggregate.rg-.5),c=floor(q),f=fract(q);float a=9.,b=9.;
    for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 g=vec2(float(i),float(j)),r=g+vec2(hash(c+g),hash(c+g+17.))-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}
    float line=sqrt(b)-sqrt(a);base*=1.-.5*fade*old*(1.-smoothstep(.004,.022+.016*aggregate.g,line));relief-=.6*old*(1.-smoothstep(.0,.05,line));
   }
   float abscissa=mod(uv.x+180.,360.)-180.;
   float joint=abs(abscissa-14.+1.9*(aggregate.g-.5)+6.*(macro.b-.5));
   base*=1.-.43*fade*(1.-smoothstep(.06,.45,joint))*(.4+aggregate.b);
   // Ironwork inset into the asphalt, in street coordinates.
   vec2 hub=vec2(abscissa+15.,mod(uv.y,360.)-152.);
   float r=length(hub);
   if(r<7.6){
    vec2 grid=abs(fract(hub*.75)-.5);
    float ridge=step(.32,max(grid.x,grid.y))*.09;
    base*=1.-.3*smoothstep(7.5,6.2,r);
    if(r<6.4)base=mix(base,vec3(.105+.12*step(.4,abs(r-5.3))+ridge*step(r,4.9)),fade);
   }
   // Gentle dips and bumps, and coarse grain close to the eye.
   float here=texture(surface,world/260.).g,ex=texture(surface,(world+vec2(5.,0.))/260.).g-here,ey=texture(surface,(world+vec2(0.,5.))/260.).g-here;
   N=normalize(vec3(-vec2(ex,ey)*(.9+.5*relief)-near*.34*(fine.rg-.5)-.05*vec2(dFdx(relief),dFdy(relief)),1.));diffuse=max(0.,dot(N,L));
   vec3 bounce=normalize(L+V);
   glow+=vec3(.74,.58,.43)*pow(max(dot(N,bounce),0.),22.)*day*(.1+.3*macro.g);
   rough=.92;
 }
 if(vMaterial>1.5&&vMaterial<2.5){
   vec2 tile=mod(vWorld.xy,12.);
   if(indoors>.5){
    float seam=1.-smoothstep(.10,.30,min(min(tile.x,tile.y),min(12.-tile.x,12.-tile.y)));
    base*=(.87+.185*texture(surface,vWorld.xy/86.).g+.16*hash(floor(vWorld.xy/12.)))*(1.-seam*.31);
   }else{
    // Laid slabs: broken bond, each one tilted a little, worn corners, moss and stains.
    vec2 q=vWorld.xy/vec2(6.,6.);q.x+=.5*mod(floor(q.y),2.);vec2 id=floor(q),f=fract(q);float own=hash(id);
    vec3 stain=texture(surface,vWorld.xy/71.).rgb,grain=texture(surface,vWorld.xy/17.).rgb;
    float chip=.09*(grain.g-.5),d=min(min(f.x,f.y),min(1.-f.x,1.-f.y))*6.+chip,corner=length(max(abs(f-.5)-.42,0.))*6.;
    float near=1.-smoothstep(90.,300.,distanceToEye),seam=max(1.-smoothstep(.06,.3,d),smoothstep(.45,.62,corner));
    base*=.8+.2*stain.g+.13*own+.1*(grain.r-.5);base=mix(base,base*vec3(.86,.84,.8),step(.9,own));
    base=mix(base,mix(vec3(.3,.29,.26),vec3(.3,.36,.2),smoothstep(.5,.66,stain.b)),seam*.62*near);
    base*=1.-.1*smoothstep(.5,.9,stain.r)-.16*step(.985,hash(floor(vWorld.xy*1.4)))*near;
    vec2 tilt=(vec2(hash(id+5.),hash(id+8.))-.5)*.07;N=normalize(vec3(N.xy+tilt+near*.16*(grain.rg-.5),N.z));diffuse=max(0.,dot(N,L));
   }
   rough=.9;
 }
 if(vMaterial>2.5&&vMaterial<3.5){
   vec2 uv=abs(N.z)>.7?vWorld.xy:abs(N.x)>.7?vWorld.yz:vWorld.xz;
   float seam=1.-smoothstep(.08,.30,min(mod(uv.x,24.),mod(uv.y,8.)));
   vec3 plaster=texture(surface,uv/104.).rgb;
   base*=.87+.25*plaster.g+.095*(plaster.r-.5);base*=1.-seam*.113;
   if(base.r>base.b*1.38&&abs(N.z)<.2){
    vec2 brick=vec2(uv.x+5.*mod(floor(uv.y/3.5),2.),uv.y)/vec2(10.,3.5);
    vec2 grout=abs(fract(brick)-.5);
    base=mix(base*(.79+.31*hash(floor(brick))),vec3(.66,.62,.56),.48*smoothstep(.43,.5,max(grout.x,grout.y)));
   }
   base*=1.-.15*(1.-smoothstep(.0,2.4,mod(uv.y-10.,26.)))*step(36.,uv.y);
   if(indoors<.5&&abs(N.z)<.2){
    base*=.74+.26*smoothstep(0.,19.,vWorld.z);
    // Weather: faded areas, dark runs below ledges and a slightly rough surface.
    float faded=texture(surface,uv/330.+.31).g,run=texture(surface,vec2(uv.x/15.,uv.y/360.)).b;
    base*=.86+.28*faded;base*=1.-.11*smoothstep(.56,.84,run)*smoothstep(.42,.66,faded);
    float near=1.-smoothstep(60.,230.,distanceToEye);
    if(near>.01){
     vec2 q=uv/17.;float here=texture(surface,q).g,along=texture(surface,q+vec2(.014,0.)).g-here,rise=texture(surface,q+vec2(0.,.014)).g-here;
     vec3 T=abs(N.x)>.7?vec3(0.,1.,0.):vec3(1.,0.,0.);
     N=normalize(N-near*.6*(T*along+vec3(0.,0.,rise)));diffuse=max(0.,dot(N,L));
    }
   }else if(indoors<.5){float pool=texture(surface,uv/88.).g;base*=.84+.3*pool;base*=1.-.16*smoothstep(.55,.75,texture(surface,uv/29.+.4).b);}
 }
 if(vMaterial>3.5&&vMaterial<4.5){
   rough=.14;
   float fresnel=pow(1.-clamp(dot(N,V),0.,1.),3.);
   vec3 refl=reflect(-V,N);
   vec3 tint=mix(vec3(.33,.73,.85),vec3(1.,.62,.42),dusk);
   float reflection=.5+.5*refl.z;
   base=mix(base,tint,.08+fresnel*.47+reflection*.24);
   if(vWorld.z<.5&&abs(N.z)>.9){
    float time=weather.z;
    vec2 seaUV=vWorld.xy/190.;
    vec2 noise=vec2(texture(surface,seaUV+vec2(time*.013,0.)).g,texture(surface,seaUV.yx*1.63+vec2(-time*.021,.03)).g)-.5;
    float swell=sin(vWorld.y*.32+time*1.9+noise.x*3.)*.52+sin(vWorld.x*.45+vWorld.y*.2-time*2.+noise.y*4.)*.48;
    vec2 shore=coastAt(vWorld.xy);bool ocean=vWorld.z<0.;
    float away=max(0.,shore.x),quay=1.-smoothstep(3.,22.,shore.y);
    float shallows=ocean?(1.-smoothstep(0.,94.,away))*(1.-quay):.58;
    base=mix(vec3(.016,.285,.44),vec3(.14,.81,.76),shallows)+noise.x*.115;
    // The river is deeper and greener than the open sea.
    if(ocean)base=mix(base,vec3(.045,.2,.22)+noise.x*.09,.75*(1.-smoothstep(260.,620.,away))*quay);
    if(!ocean)base=vWorld.x>3300.?mix(base,vec3(.075,.2,.17)+noise.x*.08,.82):base+vec3(.02,.06,.12);
    float band=abs(away-6.-3.2*sin(time*1.2+vWorld.y*.067)-noise.x*9.);
    if(ocean)base+=vec3(.55,.53,.42)*(1.-smoothstep(.0,4.5,band))*(1.-.8*quay);
    vec2 offset=vWorld.xy-swimmer.xy;
    float r=length(offset),aft=-dot(offset,vec2(cos(swimmer.z),sin(swimmer.z)));
    float foam=0.;
    if(r<42.){
     float ripple=.5+.5*cos(r*1.34-time*4.8+noise.x*9.+noise.y*6.);
     float trail=exp(-abs(r-aft*1.32)*.64)*smoothstep(3.,11.,aft)*swimmer.w;
     foam=(pow(ripple,5.)*(.18+.41*swimmer.w)+trail)*smoothstep(2.,6.,r)*(1.-smoothstep(8.,38.,r));
     base+=vec3(.6,.81,.77)*foam;
    }
    N=normalize(vec3(noise.x*.52+swell*.047,noise.y*.52-swell*.067,1.));
    glow+=vec3(.45,.76,.82)*foam*(.32+.68*day);
   }else if(!room&&vWorld.z>35.&&abs(N.z)<.1){
    // Separate warm occupied rooms from cool reflective panes.
    vec2 grid=vec2(abs(N.x)>.7?vWorld.y:vWorld.x,vWorld.z);
    vec2 unit=(grid-vec2(1.,36.))/vec2(20.,26.);
    float slot=hash(floor(unit));
    vec2 win=fract(unit);
    float blind=step(win.y,slot*.82)*smoothstep(.34,.7,slot);
    base*=.62+.49*slot;
    base+=blind*vec3(.14,.126,.112)*(.7+.3*sin(grid.y*4.3));
    base*=1.-.34*smoothstep(.74,1.,win.y);
    vec3 pane=mix(vec3(.98,.48,.15),vec3(.39,.8,.94),step(.74,slot));
    glow+=pane*night*smoothstep(.54,.56,slot)*(.52+.61*slot)*(.85+.15*step(.46,win.x));
   }
 }
 if(vMaterial>4.5&&vMaterial<5.5){
  rough=.19;
  base+=vec3(.13,.21,.23)*pow(1.-clamp(dot(N,V),0.,1.),3.);
 }
 if(vMaterial>5.5&&vMaterial<6.5){
  if(vWorld.z<.12&&N.z>.9){
   // Uneven lawn: clumps, single blades, dry patches, clover and bare earth.
   vec2 w=vWorld.xy;vec3 turf=texture(surface,w/210.).rgb,clump=texture(surface,w/37.).rgb;
   vec2 lay=vec2(w.x*.8+w.y*.3,w.y*.14-w.x*.05)+.9*clump.rg;
   float near=1.-smoothstep(70.,260.,distanceToEye),blades=texture(surface,lay/5.3).r,cross2=texture(surface,lay.yx/4.1+.4).g;
   base=mix(vec3(.34,.47,.2),vec3(.47,.59,.27),turf.g);
   base*=.72+.36*clump.g+near*.62*(blades-.5)+near*.34*(cross2-.5);
   base=mix(base,vec3(.6,.57,.33)*(.7+.5*blades),smoothstep(.56,.76,turf.b)*.5);
   base=mix(base,vec3(.37,.29,.2)*(.7+.5*clump.r),smoothstep(.68,.8,turf.r*.6+clump.b*.42)*.75);
   float soft=1.;
   // In Bad Lippspringe gardens, drives and terraces come from an aerial photo.
   if(townReady>.5&&w.x>3400.){
    vec3 seen=texture(townPhoto,(w-vec2(${root.Lippe?.GROUND?.x??0}.,${root.Lippe?.GROUND?.y??0}.))/${root.Lippe?.GROUND?.size??1}.).rgb;
    float town=1.-smoothstep(8360.,8560.,length(w-vec2(12500.,5536.))),lush=smoothstep(-.02,.06,seen.g-max(seen.r,seen.b)*.97);
    float grit=.86+.26*turf.g+.16*(clump.r-.5)+near*.3*(texture(surface,w/9.).r-.5),turfy=dot(base,vec3(.3,.59,.11))/.45;
    vec3 tinted=mix(seen*.86*grit*(1.-.16*near*(1.-smoothstep(.02,.07,min(abs(fract(w.x/7.4+.5*mod(floor(w.y/7.4),2.))-.5),abs(fract(w.y/7.4)-.5))))),mix(seen*1.3*turfy,base,.3),lush);base=mix(base,tinted,town);soft=mix(1.,mix(.25,1.,lush),town);
   }
   float here=clump.g,ex=texture(surface,(w+vec2(1.6,0.))/37.).g-here,ey=texture(surface,(w+vec2(0.,1.6))/37.).g-here;
   N=normalize(vec3((-2.1*vec2(ex,ey)-near*.5*vec2(blades-.5,cross2-.5))*soft,1.));diffuse=max(0.,dot(N,L));
  }else{
   // Leaves: small light and dark tufts instead of one smooth colour.
   vec2 leaf=abs(N.z)>.6?vWorld.xy:abs(N.x)>.7?vWorld.yz:vWorld.xz;vec3 tuft=texture(surface,leaf/13.).rgb;float near=1.-smoothstep(70.,260.,distanceToEye);
   base*=.84+.3*tuft.g+near*.5*(texture(surface,leaf/3.1).r-.5);N=normalize(N+near*.55*(tuft-.5));diffuse=max(0.,dot(N,L));
  }
  }
 // Bad Lippspringe: asphalt of curved streets, façades and roofs.
 if(vMaterial>19.5&&vMaterial<22.5){
  float near=1.-smoothstep(60.,260.,distanceToEye);
  if(vMaterial<20.5){
   vec2 world=vWorld.xy;vec3 a=texture(surface,world/122.).rgb,fine=texture(surface,world/23.).rgb,macro=texture(surface,world/804.).rgb;
   base=vColor*.9*(.79+.4*macro.g+.2*(a.b-.5)+.26*(a.r-.5)+.3*near*(fine.r-.5));
   vec2 field=world/vec2(94.,71.),in2=(fract(field)-.5)*vec2(94.,71.);vec2 spot=floor(field);float pick=hash(spot+3.);
   if(pick>.78){vec2 h=vec2(9.+20.*hash(spot),6.+13.*hash(spot+9.)),off=(vec2(hash(spot+1.),hash(spot+2.))-.5)*26.;float e=max(abs(in2.x-off.x)-h.x,abs(in2.y-off.y)-h.y)+.5*(a.r-.5);base*=1.-.16*smoothstep(.6,-.6,e);}
   N=normalize(vec3(-near*.34*(fine.rg-.5),1.));diffuse=max(0.,dot(N,L));
   glow+=vec3(.74,.58,.43)*pow(max(dot(N,normalize(L+V)),0.),22.)*day*(.08+.22*macro.g);vMaterial=1.;
  }else if(vMaterial<21.5){
   float size=length(vNormal.xy),shop=step(150.,size);size-=200.*shop;N=vec3(normalize(vNormal.xy),0.);if(dot(N,V)<0.)N=-N;diffuse=max(0.,dot(N,L));
   vec2 uv=vec2(dot(vWorld.xy,vec2(-N.y,N.x)),vWorld.z);vec3 p=texture(surface,uv/104.).rgb;float faded=texture(surface,uv/330.+.31).g;
   bool brick=base.r>base.b*1.6&&base.g<base.r*.76;
   if(brick){vec2 b=vec2(uv.x+2.6*mod(floor(uv.y/1.9),2.),uv.y)/vec2(5.2,1.9);vec2 g=abs(fract(b)-.5);float clear2=1.-smoothstep(60.,190.,distanceToEye);base=mix(base*(.95),base*(.8+.3*hash(floor(b))),clear2);base=mix(base,vec3(.66,.62,.56),.45*clear2*smoothstep(.4,.48,max(g.x,g.y)));}
   base*=.84+.2*p.g+.08*(p.r-.5)+.1*faded;base*=.8+.2*smoothstep(0.,14.,vWorld.z);
   base=mix(base,base*vec3(.62,.6,.57),step(vWorld.z,5.5));
   if(vNormal.z>-.5){
    vec2 grid=vec2(vNormal.z,vWorld.z/size),cell=floor(grid),f=fract(grid);bool front=shop>.5&&cell.y<.5;
    float id=hash(cell+floor(vWorld.xy/90.)*3.7),soft=max(fwidth(vNormal.z),.004),softz=max(fwidth(grid.y),.004);
    vec2 lo=front?vec2(.06,.14):vec2(.28,.3),hi=front?vec2(.94,.82):vec2(.72,min(.8,.3+17./size));
    float w=smoothstep(lo.x-soft,lo.x+soft,f.x)*(1.-smoothstep(hi.x-soft,hi.x+soft,f.x))*smoothstep(lo.y-softz,lo.y+softz,f.y)*(1.-smoothstep(hi.y-softz,hi.y+softz,f.y));
    vec2 e=vec2(.035,.03);float glass=step(lo.x+e.x,f.x)*step(f.x,hi.x-e.x)*step(lo.y+e.y,f.y)*step(f.y,hi.y-e.y);
    if(!front)glass*=step(.018,abs(f.x-.5));
    float sill=step(lo.x-.04,f.x)*step(f.x,hi.x+.04)*step(lo.y-.045,f.y)*step(f.y,lo.y);
    base=mix(base,vec3(.86,.85,.81),max(w*(1.-glass),sill));
    if(w*glass>.5){
     float fold=.8+.2*sin(grid.x*130.),drape=front?0.:step(.35,id)*step(.13+.1*fract(id*7.),abs(f.x-.5)),blind=front?0.:step(.8,id)*step(hi.y-.3*fract(id*13.),f.y),lamp=step(front?.25:.52,fract(id*31.7));
     // Behind the pane lies a room: the sightline ends at its back wall, a side, the floor or the ceiling.
     vec3 D=-V;float du=dot(D.xy,vec2(-N.y,N.x))*(dFdx(vNormal.z)*dFdx(uv.x)+dFdy(vNormal.z)*dFdy(uv.x)>0.?1.:-1.),dn=max(.08,-dot(D,N)),wide=28.,px=f.x*wide,pz=f.y*size,t1=(18.+14.*fract(id*17.))/dn,t2=abs(du)>.001?(du>0.?wide-px:px)/abs(du):999.,t3=abs(D.z)>.001?(D.z>0.?size-pz:pz)/abs(D.z):999.,t0=min(t1,min(t2,t3));
     vec3 paper=mix(mix(vec3(.78,.74,.64),vec3(.58,.66,.66),step(.5,fract(id*3.))),vec3(.74,.56,.47),step(.8,fract(id*9.)));
     vec3 tone=t0==t3?(D.z>0.?vec3(.86,.85,.8):vec3(.42,.3,.2)):t0==t2?paper*.75:paper;float qx=(px+du*t0)/wide,qz=(pz+D.z*t0)/size;
     if(t0==t1&&qz<.34+.2*fract(id*23.)&&abs(qx-.5)<.33)tone=mix(vec3(.3,.2,.13),vec3(.25,.33,.4),step(.5,fract(id*41.)));
     if(t0==t1&&qz>.5&&qz<.72&&abs(qx-.3-.4*fract(id*29.))<.1)tone=vec3(.3,.42,.5);
     float deep=exp(-dn*t0/15.);pane=1.;
     base=mix(tone*(.1+.42*deep),vec3(.84,.82,.77)*fold,.8*max(drape,blind));
     if(front)base=mix(base,mix(vec3(.5,.34,.2),vec3(.26,.34,.38),id)*(.6+.5*p.r),.55*step(f.y,.26+.3*hash(vec2(floor(grid.x*5.),id))));
     glow+=mix(vec3(1.,.66,.33),vec3(.75,.88,1.),step(.86,id))*night*lamp*(front?1.:.8)*(.6+.4*f.y)*(1.-.45*drape);
     vMaterial=4.;
    }
   }
   if(vMaterial>20.)vMaterial=3.;
  }else{
   if(N.z>.985){vec3 g=texture(surface,vWorld.xy/31.).rgb;base*=.8+.3*g.g+near*.3*(texture(surface,vWorld.xy/6.).r-.5);}
   else{
    vec2 down=normalize(vNormal.xy);vec2 t=vec2(dot(vWorld.xy,vec2(-down.y,down.x)),dot(vWorld.xy,down)/max(.2,vNormal.z))/vec2(3.7,4.3);float fadeTile=1.-smoothstep(110.,330.,distanceToEye);
    vec2 f=fract(t);float one=hash(floor(t)),wave=sin(f.x*6.2832);
    vec3 moss=texture(surface,vWorld.xy/87.).rgb;base*=.84+.3*moss.g+fadeTile*(.16*(one-.5)-.3*smoothstep(.84,1.,f.y)+.1*wave);
    base=mix(base,base*vec3(.8,.84,.72),.4*smoothstep(.6,.8,moss.b));
    N=normalize(N+fadeTile*.3*vec3(-down.y,down.x,0.)*wave);diffuse=max(0.,dot(N,L));
   }
   vMaterial=0.;
  }
 }
 if(vOwner<-.5){
  // The photo, and a mask that tells cloth, skin and hair apart for other colours.
  int slot=int(vPhoto.x+.5),row=int(vPhoto.y+.5),part=int(vPhoto.z+.5),kind=int(vPhoto.w+.5);
  vec2 quarter=(clamp(vBody.xy,.003,.997)+vec2(float(slot&1),float((slot>>1)&1)))*.5;
  vec4 mask=texture(people,vec3(quarter,float(${photoLayers.masks}+slot/4)));
  vec3 photo=kind==2?texture(people,vec3(quarter,float(${photoLayers.hair}+slot/4))).rgb:texture(people,vec3(vBody.xy,float(slot*2+kind))).rgb;
  if(kind==2&&mask.b<.42)discard;
  float grey=dot(photo,vec3(.3,.59,.11));vec3 skinned=photo*texelFetch(bones,ivec2(81,row),0).rgb;
  if(kind==0){
   if(part==3)base=vec3(.045,.05,.058);
   else{vec4 dye=texelFetch(bones,ivec2(78+part,row),0);base=mix(skinned,mix(photo,dye.rgb*min(grey,1.9/max(.01,max(dye.r,max(dye.g,dye.b)))),dye.a),mask.r);}
  }else{
   vec4 dye=texelFetch(bones,ivec2(82,row),0);vec2 tone=texelFetch(bones,ivec2(83,row),0).xy;
   vec3 dyed=mix(photo,dye.rgb*min(2.2,grey*(kind==2?tone.y:tone.x)),dye.a);
   base=kind==2?dyed:mix(mix(photo,skinned,mask.g),dyed,mask.a*(1.-mask.g));
  }
 }
 // People up close: pores and uneven skin, single strands of hair, folds and weave.
 if(vOwner>.5&&vMaterial>12.5&&vMaterial<15.5){
  vec3 T=vBody;vec2 q=vec2(T.y+T.x*.62,T.z)+vOwner*5.3;float near=1.-smoothstep(40.,130.,distanceToEye),h=0.,strength=0.;
  if(vMaterial<13.5){
   vec3 cloud=texture(surface,q*.11).rgb,pore=texture(surface,q*.75).rgb;
   base*=.94+.12*cloud.g;base=mix(base,base*vec3(1.06,.86,.82),near*.3*smoothstep(.42,.75,cloud.r));
   base*=1.+near*.09*(pore.r-.5);h=pore.r*.006+textureLod(surface,q*.3,3.).g*.02;strength=near;
  }else if(vMaterial<14.5){
   float a=atan(T.y,T.x+.18);vec2 lane=vec2(a*1.9+.03*sin(T.z*1.3),T.z*.021);
   float fibre=texture(surface,lane*vec2(2.6,1.)).r,lock2=texture(surface,lane*.55+.3).g;
   base*=.62+.5*fibre+.34*lock2;N=normalize(N+vec3(-N.y,N.x,0.)*(fibre-.5)*1.1*near+vec3(0.,0.,.25*(lock2-.5)));
  }else{
   // Wide folds run across the body, small ones gather between them.
   float pull=sin(q.y*1.12+q.x*.6+1.7*sin(q.x*.47+q.y*.33)),crease=sin(q.y*2.5-q.x*1.25+2.1*sin(q.x*.83-q.y*.39)),soft=sin(q.x*1.5+1.3*sin(q.y*.7));
   float wide=.5+.5*pull*abs(pull),small=.5+.5*crease*(.35+.65*wide);
   float weave=sin(q.x*58.)*sin(T.z*58.)*(1.-smoothstep(.25,.9,fwidth(T.z*58.)+fwidth(q.x*58.)));
   base*=.9+.1*wide+.08*small+.07*weave+.05*(texture(surface,q*.3).r-.5);h=(wide*.22+small*.11+soft*.03)*(1.-step(26.5,T.z));strength=near*.9+.1;
  }
  ${coarse?'':`if(strength>.01){vec3 sx=dFdx(vWorld),sy=dFdy(vWorld),r1=cross(sy,N),r2=cross(N,sx);float det=dot(sx,r1);N=normalize(abs(det)*N-strength*sign(det)*(dFdx(h)*r1+dFdy(h)*r2)+N*1e-9);}`}
  diffuse=max(0.,dot(N,L));
 }
 // Scratched and bare metal where the body is crushed.
 if(vBruise.x>.03&&vMaterial<12.){
  float flake=texture(surface,vLocal.yz*.09+vWear).g*.6+texture(surface,vLocal.xz*.3+vWear).b*.4,bare=smoothstep(.72,.9,vBruise.x*.62+flake*.62);
  base=mix(base*(1.-.3*vBruise.x),vec3(.36,.35,.34)*(.55+.7*flake),bare*.75);
 }
 // Used paint: road spray behind the wheels and along the sills, dust on flat
 // panels and slightly uneven gloss. The amount differs from car to car.
 float dirt=0.;
 if(vMaterial==8.){
  vec2 skin=vec2(vLocal.x,vLocal.z+vLocal.y*.8);
  float cloud=texture(surface,skin*.0075+vWear).g,grain=texture(surface,skin*.045+vWear*3.).r;
  float spray=exp(-pow(max(0.,abs(abs(vLocal.x+2.)-16.)-3.)/5.,2.));
  float low=1.-smoothstep(3.,8.5+3.5*spray,vLocal.z);
  float dust=smoothstep(.35,.95,N.z)*(.10+.34*cloud);
  dirt=clamp(low*(.55+.8*spray)*(.5+1.2*grain)+dust*(.5+.8*grain),0.,1.)*(.62+.38*vWear);
  base*=.74+.18*cloud;
  base=mix(base,vec3(.43,.385,.33)*(.8+.3*grain),dirt*.88);
 }
 float shade=1.;if(indoors<.5&&day>.06&&detail>.61&&abs(vMaterial-7.)>.1&&all(greaterThan(vShadow,vec3(0.)))&&all(lessThan(vShadow,vec3(1.)))){float face2=abs(dot(normalize(cross(dFdx(vWorld),dFdy(vWorld))),L)),bias=.0010+.0016*(1.-min(diffuse,face2))+.0011*smoothstep(.35,.0,face2)+(vMaterial>14.5&&vMaterial<15.5?.0024:vMaterial>12.5&&vMaterial<14.5?.0013:0.)+(vOwner<-.5?.0016:0.)+(vMaterial>4.5&&vMaterial<5.5?.0015:0.);${coarse?'':'vec2 close=(vShadow.xy-.5)*4.+.5;float inset=min(min(close.x,close.y),min(1.-close.x,1.-close.y));float far=occlusion(shadows,vShadow,980.,bias);if(nearShadow>.5&&inset>.02)far=mix(far,occlusion(shadowsNear,vec3(close,vShadow.z),245.,bias*.42),smoothstep(.02,.1,inset));vec2 rim=smoothstep(.0,.06,vShadow.xy)*(1.-smoothstep(.94,1.,vShadow.xy));shade=1.-far*.84*rim.x*rim.y;}/*'}float hit=0.;vec2 texel=1./vec2(textureSize(shadows,0));float soft=texel.x<.0006?1.35:1.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){float depth=textureLod(shadows,vShadow.xy+vec2(x,y)*texel*soft,0.).r;hit+=vShadow.z-bias>depth?1.:0.;}vec2 rim=smoothstep(.0,.06,vShadow.xy)*(1.-smoothstep(.94,1.,vShadow.xy));shade=1.-hit*.084*rim.x*rim.y;}${coarse?'':'*/'}
 if(vMaterial>12.5)shade=mix(1.,shade,smoothstep(.06,.36,min(diffuse,dot(normalize(vNormal),L))));
 vec3 ambient=mix(vec3(.41,.50,.61),vec3(.61,.68,.69),max(0.,N.z));
 if(indoors<.5)ambient*=mix(vec3(.64,.67,.72),vec3(.8),dusk);
 vec3 sun=mix(vec3(1.,.91,.73),vec3(1.18,.56,.27),dusk);
 sun*=1.-.82*rain.x;ambient*=1.-.16*rain.x;
 vec3 light=mix(vec3(.115,.19,.33)+vec3(.06,.08,.15)*max(0.,N.z),ambient+sun*(indoors>.5?diffuse*.74:pow(diffuse,.72)*mix(1.3,1.,dusk))*shade,day);
 // Sunlit ground throws warm light back onto the walls above it.
 if(indoors<.5&&vMaterial>2.5&&vMaterial<3.5)light+=vec3(.27,.205,.125)*day*(1.-.75*rain.x)*(1.-abs(N.z))*(1.-.6*diffuse)*exp(-vWorld.z/75.);
 // Cook-Torrance microfacet BRDF in linear light. Metallic paint has a dielectric
 // clear coat, bright metal trim and glass use separate reflectance and roughness.
 vec3 albedo=pow(clamp(base,0.,1.),vec3(2.2));
 vec3 lit=albedo*light;
 if((vMaterial>3.5&&vMaterial<5.5)||(vMaterial>7.5&&vMaterial<9.5)){
  bool glass=vMaterial<4.5;
  bool coating=vMaterial>7.5&&vMaterial<8.5;
  float metal=glass?0.:(coating?.10*(1.-dirt):.62);
  rough=glass?.17:(coating?mix(.36+.12*vWear,.9,min(1.,dirt*1.4)):.42);
  vec3 H=normalize(L+V);
  float nv=clamp(dot(N,V),.002,1.),nl=max(dot(N,L),0.);
  float nh=max(dot(N,H),0.),vh=clamp(dot(V,H),0.,1.);
  float alpha=rough*rough,a2=alpha*alpha;
  float den=nh*nh*(a2-1.)+1.;
  float D=a2/max(.00001,3.141593*den*den);
  float k=(rough+1.)*(rough+1.)*.125;
  float G=(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k));
  vec3 f0=mix(vec3(glass?.055:.04),albedo,metal);
  vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
  vec3 glossy=D*G*F/max(.001,4.*nv*nl);
  vec3 diffuseBRDF=(1.-F)*(1.-metal)*albedo/3.141593;
  vec3 R=reflect(-V,N);
  vec3 skyTint=mix(vec3(.055,.105,.23),mix(vec3(.32,.68,.99),vec3(.99,.42,.25),dusk),day);
  vec3 horizon=mix(vec3(.14,.20,.38),mix(vec3(.8,.83,.82),vec3(1.,.67,.33),dusk),day);
  vec3 env=mix(horizon,skyTint,smoothstep(.04,.82,R.z));
  // Follow the reflected sightline across the actual city height map. Use
  // a fixed budget near the camera and a sky approximation at long range.
  vec3 foot=vec3(.055,.058,.063)*(.25+day);
  env=mix(foot,env,smoothstep(-.17,.02,R.z));
  if(indoors<.5&&detail>.61&&distanceToEye<395.){
   vec3 origin=vWorld+N*7.;
   float weight=1.-smoothstep(255.,395.,distanceToEye);
   vec3 reflected=env;
   if(R.z>.02){
    float cloud=textureLod(surface,R.xy/(R.z+.17)*.21+vec2(.00065,-.00021)*weather.z,1.3).g;
    reflected=mix(env,vec3(.98,.94,.87),day*smoothstep(.51,.68,cloud)*.68);
   }
   for(int i=0;i<12;i++){
    float u=float(i);
    vec3 probe=origin+R*(6.+u*(7.+u*2.1));
    if(probe.z<0.||probe.z>254.)break;
    vec2 mapUV=(probe.xy+128.)/vec2(5120.,5760.);
    if(min(mapUV.x,mapUV.y)<0.||max(mapUV.x,mapUV.y)>1.)break;
    vec4 wall=textureLod(city,mapUV,0.);
    float cover=smoothstep(-9.,15.,wall.a*255.-probe.z);
    if(cover>.02){
     vec2 grid=vec2((probe.x+probe.y)/23.,probe.z/26.);
     vec2 cell=fract(grid);
     float pane=smoothstep(.2,.36,cell.x)*smoothstep(.25,.41,cell.y);
     vec3 facade=mix(wall.rgb*wall.rgb*vec3(.66,.63,.54),vec3(.047,.105,.15),pane)*(.12+day*.92);
     facade+=pane*night*step(.63,hash(floor(grid)))*vec3(.96,.54,.24);
     reflected=mix(reflected,facade,cover);
     break;
    }
   }
   // Worn clear coat blurs the street into a soft tone.
   env=mix(env,reflected,weight*(coating?.34:1.));
  }
  if(glass&&vWorld.z<.5&&abs(N.z)>.9){
   vec2 waveUV=vWorld.xy*.0024;
   float ripples=texture(surface,waveUV+weather.z*.004).g-texture(surface,waveUV*1.74-weather.z*.007).b;
   env+=vec3(.42,.61,.66)*ripples+.76*sun*day*pow(max(0.,dot(R,L)+ripples*.055),68.);
  }
  vec3 fresnel=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  vec3 indirect=mix(vec3(.095,.16,.29),ambient,day)*albedo*(1.-metal*.65);
  lit=indirect+sun*shade*day*nl*(diffuseBRDF*2.85+glossy*1.35);
  lit+=env*fresnel*(glass?1.18:coating?.5:.97);
  if(room){
   float rim=pow(1.-nv,4.);
   lit=inside*(1.-.3*grime)*(1.-.5*rim)+env*vec3(.72,.88,1.)*(.17+.6*rim)*(1.-.55*grime)+sun*shade*day*pow(nh,420.)*1.4*(1.-grime);
   lit=mix(lit,vec3(.3,.29,.26)*(light*.5+.02),grime*.26);
  }${`else if(glass&&vCab.x>1.&&distanceToEye<${coarse?'130.':'260.'}){
   float a=-vCab.y,c=cos(a),s=sin(a);vec3 d=-V;d.xy=vec2(c*d.x-s*d.y,s*d.x+c*d.y);
   float rim=pow(1.-nv,4.);
   vec3 seen=cabin(vLocal+d*.1,d,mix(horizon,skyTint,.25)*.8,day);
   lit=seen*vec3(.78,.86,.86)*(1.-rim)+env*(.05+.6*rim)+sun*shade*day*pow(nh,260.)*1.2;
   lit=mix(lit,vec3(.3,.28,.25)*light*.5,.015+.09*vWear*texture(surface,vLocal.xz*.02+vWear).g);
   if(vBruise.y>.3){
    // Cracks run out from the blow and are crossed by rings.
    vec2 q=abs(N.x)+N.z>abs(N.y)?vec2(vLocal.y+2.5-5.*vWear,vLocal.z-15.5+vLocal.x*.12):vec2(vLocal.x+1.-4.*vWear,vLocal.z-15.5);
    float r=length(q),a=atan(q.y,q.x)*(2.2+vWear),w=.035+.03*r,ray=abs(fract(a+.12*sin(r*1.7))-.5),ring=abs(fract(r*.42+.25*sin(a*3.1))-.5);
    float crack=max(1.-smoothstep(0.,w/max(r,.4)*1.6,ray),.7*(1.-smoothstep(0.,.045,ring))*step(r,7.))*smoothstep(.3,.55,vBruise.y)*(1.-smoothstep(5.+9.*vBruise.y,14.+9.*vBruise.y,r));
    lit=mix(lit,vec3(.72,.8,.82)*(light*.6+.03),crack*.55);
   }
  }`}else if(glass&&vWorld.z>.5){
   float rim=pow(1.-nv,3.);
   if(pane>.5)lit=albedo*(light*.62+.02)+env*(.035+.6*rim)*day;else lit=lit*.52+env*(.16+.31*rim);
   if(vWorld.z<35.)lit*=.62+.25*smoothstep(7.,24.,vWorld.z);
  }
  if(coating)lit+=(env*(.025+.2*pow(1.-nv,4.))+sun*shade*day*pow(nh,90.)*.09)*(1.-dirt);
 }
 // Skin lets light bleed softly around the edge, hair shines in a band across the
 // strands and woven cloth catches a little light at grazing angles.
 if(vMaterial>12.5&&vMaterial<16.5){
  float facing=clamp(dot(N,V),0.,1.);vec3 H=normalize(L+V);
  if(vMaterial<13.5){
   float wrap=clamp((dot(N,L)+.42)/1.42,0.,1.);
   lit=albedo*mix(light,ambient*.94+sun*wrap*wrap*.78*mix(.55,1.,shade),day);
   lit+=albedo*vec3(.34,.07,.03)*day*(smoothstep(-.3,.12,dot(N,L))-smoothstep(.12,.55,dot(N,L)))*.5;
   lit+=(sun*shade*day*pow(max(dot(N,H),0.),26.)*.07+ambient*pow(1.-facing,4.)*.07)*(.25+day);
  }else if(vMaterial<14.5){
   vec3 T=normalize(cross(N,vec3(-N.y,N.x,.0001)));float across=dot(T,H),band=sqrt(max(0.,1.-across*across));
   lit*=.9;lit+=(sun*shade*day*(pow(band,60.)*.11+pow(band,14.)*.05)*max(0.,.3+dot(N,L))+ambient*pow(1.-facing,3.)*.05*day)*(.5+albedo*2.);
  }else if(vMaterial<15.5)lit+=albedo*ambient*pow(1.-facing,3.)*.42*(.2+day);
  else{float ring=sin(vWorld.z*9.+vWorld.x*1.3+vWorld.y*1.1);lit*=.94+.06*ring;lit+=sun*shade*day*pow(max(dot(N,H),0.),40.)*.09;}
 }
 if(vMaterial==4.&&abs(vWorld.z)<.5&&N.z>.85){
   vec3 R=reflect(-V,N);
   float rim=pow(1.-clamp(dot(N,V),0.,1.),4.);
   vec3 waterSky=mix(vec3(.06,.12,.19),mix(vec3(.39,.66,.82),vec3(1.,.51,.27),dusk),day);
   vec3 ocean=pow(max(vec3(.0),base),vec3(2.2))*(.13+.66*day);
   vec3 tint=mix(vec3(.02,.07,.17),vec3(.04,.45,.59),day);
   vec3 reflection=mix(lit*tint,waterSky,.17+.34*rim);
   lit=mix(ocean,reflection,.34+.43*rim)+sun*day*pow(max(0.,dot(R,L)),145.)*1.16;
 }
 lit+=glow*(.24+base*.8);
 // Leaves let the sun through from behind.
 if(vMaterial>5.5&&vMaterial<6.5&&vWorld.z>1.)lit+=albedo*vec3(1.15,1.25,.5)*sun*day*shade*.34*max(0.,dot(-N,L)*.5+.5);
 // Less sky reaches the ground beside tall walls.
 if(indoors<.5&&vWorld.z<1.2&&N.z>.8&&detail>.5){
  vec2 m=vec2(5120.,5760.),q=vWorld.xy+128.;
  float walls=0.;for(int i=0;i<4;i++){vec2 o=i==0?vec2(9.,0.):i==1?vec2(-9.,0.):i==2?vec2(0.,9.):vec2(0.,-9.);walls+=smoothstep(4.,60.,textureLod(city,(q+o)/m,0.).a*255.)+.5*smoothstep(10.,120.,textureLod(city,(q+o*3.)/m,0.).a*255.);}
  lit*=1.-.1*walls*day-.04*walls*night;
 }
 // At night the asphalt mirrors lit façades as long, soft streaks.
 if(vMaterial==1.&&detail>.61&&night>.08&&distanceToEye<360.){
  float grain=texture(surface,vWorld.xy/61.).g;
  vec3 R=reflect(-V,vec3(0.,0.,1.));
  float fade=(1.-smoothstep(190.,360.,distanceToEye))*pow(1.-max(V.z,0.),2.5)*(.55+.45*grain);
  vec3 glow=vec3(0.);float open=1.;
  for(int i=0;i<8;i++){
   vec3 probe=vWorld+R*(12.+float(i)*(17.+float(i)*5.));
   vec4 wall=textureLod(city,(probe.xy+128.)/vec2(5120.,5760.),0.);
   float cover=smoothstep(-16.,26.,wall.a*255.-probe.z)*open;
   // Slow waves along the wall stand for groups of lit windows.
   float lights=.5+.5*sin((probe.x+probe.y)*.11)*sin(probe.z*.13+(probe.x-probe.y)*.043);
   float hue=.5+.5*sin((probe.x+probe.y)*.019);
   glow+=mix(vec3(1.,.58,.26),vec3(.28,.72,1.),hue*.7)*lights*cover;
   open*=1.-cover;
  }
  lit+=glow*fade*night*.13;
 }
 // Near traffic casts a soft contact shadow and lights the road at night.
 if(indoors<.5&&vWorld.z<1.3&&distanceToEye<420.){
  for(int i=0;i<8;i++){
   if(i>=footCount)break;
   vec4 feet=footprints[i];vec2 q=(vWorld.xy-feet.xy)/feet.z;
   lit*=1.-feet.w*max(0.,1.-dot(q,q));
  }
  for(int i=0;i<8;i++){
   if(i>=vehicleCount)break;
   vec4 car=trafficLights[i];
   vec2 delta=vWorld.xy-car.xy;
   float along=dot(delta,car.zw),offset=abs(dot(delta,vec2(-car.w,car.z)));
   float len=length(vec2(along,offset)/vec2(29.,16.));
   lit*=.31+.69*smoothstep(.55,1.18,len);
   if(night>.05){
    float beam=smoothstep(19.,33.,along)*(1.-smoothstep(39.,126.,along));
    lit+=vec3(.47,.44,.34)*night*beam*(1.-smoothstep(1.,max(2.,along*.32),abs(offset-7.)));
    vec2 red=vec2((along+26.)*.13,(offset-8.)*.24);
    lit+=vec3(.18,.006,.003)*night*exp(-dot(red,red));
   }
  }
 }
 // Soft contact and rear light reflections even at reduced shadow quality.
 if(vWorld.z<.24 && indoors<.5 && dot(headlamps.zw,headlamps.zw)>.5){
   vec2 offset=vWorld.xy-headlamps.xy;
   float f=dot(offset,headlamps.zw),lat=abs(dot(offset,vec2(-headlamps.w,headlamps.z)));
   float contact=length(vec2(f,lat)/carSize);
   lit*=.32+.68*smoothstep(.55,1.22,contact);
   vec2 rear=vec2((f+27.)/10.,(lat-8.)/6.);
   lit+=vec3(.23,.008,.003)*night*exp(-dot(rear,rear));
 }
 if(vMaterial==10.){
   vec3 signColor=texture(signs,vNormal.xy*vec2(.5,1.)).rgb;
   lit=pow(signColor,vec3(2.2))*(.62+night*.6+day*diffuse*shade*.42);
 }
 if(vMaterial==11.){
   float phase=mod(weather.z+(abs(N.x)>.7?10.:0.),20.);
   vec3 on=phase<7.8?vec3(.04,1.,.51):phase<9.2?vec3(1.,.64,.015):vec3(1.,.024,.012);
   bool activeLamp=distance(on,base)<.25;
   lit=activeLamp?on*1.6:base*.045;
 }
 if(vMaterial==12.)lit=pow(base,vec3(2.2))*(.34+night*2.5+dusk*.9);
 if(abs(vMaterial-7.)<.1)lit=pow(base,vec3(2.2))*(1.12+night*.62);
 // Wet ground: darker asphalt, puddles in the hollows and a stretched reflection.
 if(rain.y>.01&&indoors<.5&&N.z>.85&&vWorld.z<1.5&&vWorld.z>-.2&&vMaterial<2.5&&vMaterial>.5){
  float hollow=texture(surface,vWorld.xy/210.+.17).g*.7+texture(surface,vWorld.xy/64.).g*.3,pool=smoothstep(.6,.65,hollow+.03*rain.y)*rain.y;
  vec2 ring=vWorld.xy*.55;vec2 drop=floor(ring);float born=fract(weather.z*1.7+hash(drop)),wave=length(fract(ring)-.5);
  float splash=rain.x*pool*(1.-smoothstep(50.,150.,distanceToEye))*(1.-born)*sin((wave-born*.5)*42.)*smoothstep(.14,0.,abs(wave-born*.5));
  vec3 R=reflect(-V,normalize(vec3(splash*.16+(texture(surface,vWorld.xy/9.).g-.5)*.05*(1.-pool)*(1.-smoothstep(40.,160.,distanceToEye)),splash*.16,1.)));
  vec3 seen=mix(mix(vec3(.14,.2,.38),vec3(.72,.77,.8),day),mix(vec3(.05,.09,.2),vec3(.4,.55,.68),day),smoothstep(.03,.7,R.z));seen=mix(seen,vec3(.95,.55,.4),dusk*.5);
  if(detail>.61&&distanceToEye<420.)for(int i=0;i<9;i++){
   float u=float(i);vec3 probe=vWorld+R*(5.+u*(9.+u*3.));vec2 m=(probe.xy+128.)/vec2(5120.,5760.);if(min(m.x,m.y)<0.||max(m.x,m.y)>1.)break;
   vec4 wall=textureLod(city,m,0.);if(wall.a*255.>probe.z){float pane=step(.42,fract((probe.x+probe.y)/23.))*step(.4,fract(probe.z/26.));seen=wall.rgb*wall.rgb*(.1+.62*day)*(1.-.5*pane)+pane*night*step(.6,hash(floor(vec2((probe.x+probe.y)/23.,probe.z/26.))))*vec3(1.,.62,.28);break;}
  }
  float fres=.05+.95*pow(1.-max(V.z,0.),4.);
  lit*=1.-.44*rain.y;lit=mix(lit,seen*seen*.9+seen*.1,rain.y*(.2+.8*pool)*fres*.8+pool*.09);
 }
 vec3 haze=mix(vec3(.105,.18,.31),mix(vec3(.6,.755,.845),vec3(.6,.655,.69),rain.x),day);
 haze=mix(haze,vec3(.96,.57,.45),dusk*.68);
 float fog=indoors>.5?0.:1.-exp(-distanceToEye*distanceToEye*(.00000042+.00000065*rain.x));
 // Haze lies low: spires and the television tower stand out of it.
 fog*=1.-.38*smoothstep(110.,330.,vWorld.z);fog*=1.-.42*smoothstep(140.,420.,camera.z)*step(3000.,camera.x);
 lit=mix(lit,pow(haze,vec3(2.2)),min(.94,fog));
 lit=max(lit,vec3(0.));
 lit=lit/(lit*.38+vec3(.84));
 lit*=mix(vec3(.91,.97,1.04),vec3(1.05,1.,.94),smoothstep(.035,.48,dot(lit,vec3(.24,.68,.08))));outputColor=vec4(pow(clamp(lit,0.,1.),vec3(1./2.2)),1.);
 }`;
 const shadowVertex=`#version 300 es
 precision highp float;layout(location=0)in vec3 position;uniform vec3 shadowCenter;
 layout(location=2)in float material;
 ${basis}
 ${instanceGL}
 uniform float spread;
 void main(){vec3 p=worldPos(position,material)-shadowCenter;vec3 q=lightCoords(p);gl_Position=vec4(q.xy*spread,q.z,1.);}`;
 const shadowFragment=`#version 300 es
 precision highp float;void main(){}`;
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 function makeProgram(v,f){const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
 function init(){
  if(failed)return false;if(gl)return !lost;
  try{canvas=document.createElement('canvas');gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!gl){failed=true;return false}
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});canvas.addEventListener('webglcontextrestored',()=>{gl=null;lost=false;photoAsked=false;photoMap=null;sceneKey='';root.CityPeople?.reset();root.Effects?.reset();models.clear();places=new WeakMap()});
   program=makeProgram(vertex,fragment);skyProgram=makeProgram(skyVertex,skyFragment);
   surfaceMap=makeMap(1,256,256,surfacePixels());cityMap=makeMap(2,GRID.w,GRID.h,null,true);signMap=makeMap(3,0,0,signAtlas());coastMap=gl.createTexture();gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,coastMap);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,root.Shore.GRID.w,root.Shore.GRID.h,0,gl.RG,gl.FLOAT,root.Shore.field());for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.activeTexture(gl.TEXTURE0);
   gl.useProgram(program);
   for(const [name,unit] of [['surface',1],['city',2],['signs',3],['coastline',7],['townPhoto',8]])gl.uniform1i(gl.getUniformLocation(program,name),unit);
   gl.uniform1i(gl.getUniformLocation(program,'bones'),5);gl.uniform1i(gl.getUniformLocation(program,'people'),6);root.CityPeople?.load(gl,coarse);
   gl.useProgram(skyProgram);gl.uniform1i(gl.getUniformLocation(skyProgram,'surface'),1);
   shadowProgram=makeProgram(shadowVertex,shadowFragment);gl.useProgram(shadowProgram);gl.uniform1i(gl.getUniformLocation(shadowProgram,'bones'),5);staticBuffer=gl.createBuffer();dynamicBuffer=gl.createBuffer();restBuffer=gl.createBuffer();const depthTarget=()=>{const map=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,map);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,SHADOW,SHADOW,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const target=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer unavailable');return [map,target]};
   [shadowMap,shadowFB]=depthTarget();if(!coarse)[nearMap,nearFB]=depthTarget();gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);return true;
  }catch(e){failed=true;console.warn('3D-Grafik verwendet die kompatible Darstellung:',e.message);return false}
 }
 function rgb(c){if(Array.isArray(c))return c;if(!/^#[a-f\d]{6}$/i.test(c||''))c='#9cabac';if(!colors.has(c))colors.set(c,[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255));return colors.get(c)}
 let photoAsked=false,photoMap=null;
 const litColors=new Map(),zeroNormal=[0,0,0];
 function face(out,pts,color,mat=0,light=1,normals=null){const key=color+':'+light;let c=litColors.get(key);if(!c){c=rgb(color).map(v=>Math.min(1,v*light));litColors.set(key,c)}for(let i=1;i<pts.length-1;i++)for(let k=0;k<3;k++){const j=k===0?0:k===1?i:i+1,p=pts[j],n=normals?normals[j]:zeroNormal;out.push(p[0],p[1],p[2],c[0],c[1],c[2],mat,n[0],n[1],n[2])}}
 function quad(o,x,y,w,h,c,mat=0,z=.01){face(o,[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],c,mat)}
 function box(o,x,y,w,h,z,top,c,mat=0){const a=[x,y,z],b=[x+w,y,z],d=[x,y+h,z],e=[x+w,y+h,z],A=[x,y,top],B=[x+w,y,top],D=[x,y+h,top],E=[x+w,y+h,top];for(const q of [[a,b,B,A],[b,e,E,B],[e,d,D,E],[d,a,A,D],[A,B,E,D]])face(o,q,c,mat)}
 function signAtlas(){
  const paper=document.createElement('canvas');paper.width=1024;paper.height=4096;
  const g=paper.getContext('2d');g.textAlign='center';
  root.City3D.shops.forEach(({sign:[name,sub,bg,ink]},i)=>{
   const y=i*128;g.fillStyle=bg;g.fillRect(0,y,512,128);g.fillStyle=ink;
   g.font=i%2?'italic 800 84px Georgia':'800 80px Arial';g.fillText(name,256,y+80,474);
   g.font='bold 23px Arial';g.fillText(sub,256,y+110,460);
   g.fillRect(13,y+9,486,2);g.fillRect(13,y+117,486,2);
  });
  // Street names of Bad Lippspringe, white on blue.
  (root.Lippe?.streetNames||[]).forEach((name,i)=>{
   const y=i*48,w=Math.min(482,name.length*16+34);g.fillStyle='#164a94';g.fillRect(512,y,512,48);g.strokeStyle='#f4f6f8';g.lineWidth=2;g.strokeRect(516,y+4,w-4,38);
   g.fillStyle='#ffffff';g.font='bold 30px Arial Narrow, Arial';g.fillText(name,514+w/2,y+34,w-24);
  });
  return paper;
 }
 function facade(o,b,side,late=null){const x=b.x,y=b.y,w=b.w,h=b.h,H=b.bank?b.height:Math.min(39,b.height||95);
  function panel(u,z,pw,ph,c,mat=0){const eps=mat===4?.12:mat===3?.06:.18;let p;if(side===0)p=[[x+u,y-eps,z],[x+u+pw,y-eps,z],[x+u+pw,y-eps,z+ph],[x+u,y-eps,z+ph]];else if(side===1)p=[[x+u,y+h+eps,z],[x+u+pw,y+h+eps,z],[x+u+pw,y+h+eps,z+ph],[x+u,y+h+eps,z+ph]];else if(side===2)p=[[x-eps,y+u,z],[x-eps,y+u+pw,z],[x-eps,y+u+pw,z+ph],[x-eps,y+u,z+ph]];else p=[[x+w+eps,y+u,z],[x+w+eps,y+u+pw,z],[x+w+eps,y+u+pw,z+ph],[x+w+eps,y+u,z+ph]];face(o,p,c,mat)}
  const width=side<2?w:h,variant=Math.floor(x*.041+y*.027)%5;
  const office=b.style==='office'||b.style==='modern',cottage=(b.height||95)<65&&!b.bank;
  const accent=['#217c83','#e8704e','#497992','#deae57','#398275'][variant];
  const trim=b.style==='brick'?'#9c624a':office?'#335262':'#e9e1d3';
  const dwelling=cottage||b.villa;
  const canopy=(b.bank?'#23535a':dwelling?'#675748':accent);
  panel(CORNER,H-4,width-2*CORNER,4,trim,3);
  panel(width/2-12,0,24,32,'#d7cdbb',3);panel(width/2-10,0,20,30,'#18394a',4);
  panel(width/2-.6,0,1.2,30,trim);panel(width/2-2,12,4,.9,'#ffecb6',7);
  panel(width/2-15,32,30,3,canopy);
  if(dwelling&&width>96){
   // A deep loggia on the pool side, with a projecting window bay on the other.
   const warm=b.style==='cottage'||b.style==='terrace',span=width/2-20;
   for(const u of [4,width/2+16]){
    const bay=u>5&&warm,d=bay?4.8:.35,lo=warm?7:2,hi=warm?28:31;
    const profile=bay?[[u,0],[u+5,d],[u+span-5,d],[u+span,0]]:[[u,d],[u+span,d]];
    if(bay){
     face(o,profile.map(([v,k])=>local(v,k,hi+1)),trim,3);
     face(o,profile.map(([v,k])=>local(v,k,lo-1)),trim,3);
    }
    for(let i=1;i<profile.length;i++){
     const [a,k]=profile[i-1],[e,m]=profile[i];
     const pane=(z,Z,c,mat=0)=>face(o,[local(a,k,z),local(e,m,z),local(e,m,Z),local(a,k,Z)],c,mat);
     pane(lo,hi,'#22485c',4);pane(lo-1,lo,trim,3);pane(hi,hi+1.6,trim,3);
     if(m===k){
      const count=Math.ceil((e-a)/15);
      for(let j=0;j<=count;j++)slab(a-.49+(e-a)*j/count,k,lo,.98,.85,hi-lo,'#3b4544');
      slab(a,k,hi-5,e-a,.7,.79,'#433f39');
     }
    }
    if(!warm){
     slab(u-1,0,31.45,span+2,side===1?8:4.7,2.4,'#e1dbcd',3);
     for(const edge of [u-1,u+span-1])slab(edge,0,0,2.4,4.2,32,'#dcd5c7',3);
    }
   }
   if(!warm){
    for(let j=0;j<7;j++)slab(4+j*2.15,1,1,1.08,2.3,30.5,'#885936',0);
    slab(width*.5-14,0,0,2.2,4.5,34,'#674c37');
    slab(width*.5+12,0,0,2.2,4.5,34,'#674c37');
   }
  }else for(const u of [6,width-27]){
   const turn=side<2?[0,side?30:-30,0]:[side===2?-30:30,0,0],from=(side<2?x:y)+u;
   {const e=.12,p=side===0?[[x+u,y-e,7],[x+u+21,y-e,7],[x+u+21,y-e,28],[x+u,y-e,28]]:side===1?[[x+u,y+h+e,7],[x+u+21,y+h+e,7],[x+u+21,y+h+e,28],[x+u,y+h+e,28]]:side===2?[[x-e,y+u,7],[x-e,y+u+21,7],[x-e,y+u+21,28],[x-e,y+u,28]]:[[x+w+e,y+u,7],[x+w+e,y+u+21,7],[x+w+e,y+u+21,28],[x+w+e,y+u,28]];face(o,p,[.21,.0025,((from/21)%1+1)%1],17,1,[turn,turn,turn,turn])}
   panel(u+10,7,1,21,trim);
   panel(u,22,21,.85,trim);panel(u-1,5,23,2,trim,3);
   if(!cottage)panel(u,27,21,1.05,variant%2?'#ffcd87':'#95f5ed',7);
  }
  const trade=b.bank?-1:root.City3D?.shopOf(b)??-1,shop=trade>=0&&((side===2&&x%360===78)||(side===0&&y%360===78));
  const span=shop?width-5:30,depth=shop?8:5;
  if(!shop){
   // A small curved glass-and-metal porch roof on two stays.
   const from=(width-span)/2,bow=Array.from({length:4},(_,i)=>{const a=i*Math.PI/6;return [depth*Math.sin(a),35.4-2.6*(1-Math.cos(a))]}),n=i=>{const a=i*Math.PI/6,q=local(0,Math.sin(a),0),z=local(0,0,0),v=[q[0]-z[0],q[1]-z[1],Math.cos(a)];return v};
   for(let i=1;i<bow.length;i++){const [d,z]=bow[i-1],[D,Z]=bow[i];face(o,[local(from,d,z),local(from+span,d,z),local(from+span,D,Z),local(from,D,Z)],canopy,5,1,[n(i-1),n(i-1),n(i),n(i)]);}
   for(const u of [from,from+span])face(o,[local(u,0,32.2),...bow.map(([d,z])=>local(u,d,z))],canopy,5,.85);
   pipe(o,[local(from,depth,32.8),local(from+span,depth,32.8)],.32,'#39454a',5,4);
  }
  // Keep the doorway and entire pedestrian zone open below the balconies.
  const street=side===0?y%360===78:side===1?y%360===192:side===2?x%360===78:x%360===192;
  function local(u,d,z){return side===0?[x+u,y-d,z]:side===1?[x+width-u,y+h+d,z]:side===2?[x-d,y+width-u,z]:[x+w+d,y+u,z]}
  function slab(u,d,z,length,depth,height,col,mat=0){
   const a=local(u,d,z),b=local(u+length,d+depth,z);
   box(o,Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),z,z+height,col,mat);
  }
  if(street&&!cottage&&!b.bank){
   if(b.style==='brick'){
    // Recesses between projecting masonry piers, with splayed stone bases.
    for(const u of [2.8,width-6.3,width*.5-15,width*.5+11.5]){
     slab(u,.05,0,3.5,2.55,34,'#ac7054',3);
     slab(u-.6,0,0,4.7,3.2,4.1,'#978b79',3);
     slab(u-.42,0,29,4.36,3.1,1.24,'#dbc6a9',3);
    }
   }else if(b.style==='tower'){
    for(const u of [2.8,width-5.3]){
     slab(u,.05,0,2.5,3.3,38,'#eee8d7',3);
     slab(u+.65,3.3,4,1.2,.35,28,'#b59262',5);
    }
   }
   if(trade>=0)(late||(f=>f()))(()=>{
    const id=trade;
    const length=Math.min(43,width*.55),u=(width-length)*.5,z=shop?31.8:32.05,d=depth+.56;
    const edge=outline(u-.7,z-.7,length+1.4,10.9,2.4,3),front=outline(u,z,length,9.5,1.9,3),zero=local(0,0,0);
    for(let i=0;i<edge.length;i++){
     const a=edge[i],b=edge[(i+1)%edge.length],side3=q=>{const v=local(q[2],0,0);return [v[0]-zero[0],v[1]-zero[1],q[3]]};
     if(Math.hypot(a[0]-b[0],a[1]-b[1])>.01)face(o,[local(a[0],d-.7,a[1]),local(b[0],d-.7,b[1]),local(b[0],d+.3,b[1]),local(a[0],d+.3,a[1])],'#292f34',5,1,[side3(a),side3(b),side3(b),side3(a)]);
    }
    face(o,edge.map(q=>local(q[0],d+.3,q[1])),'#3a4247',5);face(o,edge.map(q=>local(q[0],d-.7,q[1])),'#292f34');
    face(o,front.map(q=>local(q[0],d+.42,q[1])),'#ffffff',10,1,front.map(q=>[1-(q[0]-u)/length,(id+1-(q[1]-z)/9.5)/32,0]));
    for(const f of [u+3,u+length-3]){pipe(o,[local(f,.1,z+10.6),local(f,d*.4,z+12.2),local(f,d-.5,z+12.5),local(f,d+.1,z+11.9)],.22,'#444a4d',5,3);pipe(o,[local(f,d+.1,z+12),local(f,d+.25,z+11.2)],[.3,.75],'#2c3438',5,6);slab(f-.3,.1,z+5,.6,d-.6,.6,'#444a4d')}
   });
   for(const u of [4,width-31]){
    slab(u,.2,4,27,1.6,1.25,trim,3);
    slab(u,.2,28,27,1.6,1.25,trim,3);
   }
  }
  if(shop)(late||(f=>f()))(()=>{
   // Alternating fabric folds on projecting shopfronts.
   // The cloth sags a little between its ribs and ends in a scalloped edge.
   const count=Math.max(8,Math.round(span/6.2)),point=(v,k,z)=>side===0?[x+v,y-k,z]:[x-k,y+v,z],away=side===0?[0,-1]:[-1,0],full=depth-.1,fold=[0,.5,1].map(t=>[full*t,39.2-4.6*t-1*Math.sin(t*Math.PI)*.8]);
   for(let j=0;j<count;j++){
    const u=(width-span)/2+j*span/count,du=span/count,c=j%2?'#f6ead0':accent,slope=i=>{const k=Math.PI*i/2,dz=-4.6-2.5*Math.cos(k),l=Math.hypot(dz,full);return [away[0]*-dz/l,away[1]*-dz/l,full/l]};
    for(let i=1;i<fold.length;i++){const [a,z]=fold[i-1],[b,q]=fold[i];face(o,[point(u,a,z),point(u+du,a,z),point(u+du,b,q),point(u,b,q)],c,15,1,[slope(i-1),slope(i-1),slope(i),slope(i)])}
    const lip=Array.from({length:5},(_,i)=>{const a=i/4;return point(u+du*a,full+.05+.12*Math.sin(a*Math.PI),32.6-1.5*Math.sin(a*Math.PI))});
    face(o,[point(u,full,34.6),...lip,point(u+du,full,34.6)],c,15);
   }
   const a=(width-span)/2,b=a+span;pipe(o,[point(a,full,34.6),point(b,full,34.6)],.28,'#dcd8cc',5,4);pipe(o,[point(a,.5,39.3),point(b,.5,39.3)],.75,'#dcd8cc',5,8);
   for(const u of [a,b])face(o,[point(u,0,39),...fold.map(([d,z])=>point(u,d,z)),point(u,0,34.6)],accent,15);
   for(const u of [a+2,b-2])pipe(o,[point(u,.2,33),point(u,full,34.5)],.2,'#8d989c',5,4);
  });
 }
 // Tier extents are shared by the roof renderer, reflections and aircraft clearance.
 // All upper stories sit on the same solid ground floor as the original entrances.
 function buildingTiers(b){
  const {x,y,w,h}=b,H=b.height||95;
  const levels=[],flip=(Math.floor(x/113)+Math.floor(y/117))%2;
  const add=(left,front,right,back,z,top,chamfer=0,style=b.style)=>{
   if(top>z+.3)levels.push({x:x+left,y:y+front,w:w-left-right,h:h-front-back,z,top,chamfer,style});
  };
  if(b.plain&&root.Cologne?.kinds[b.plain])return root.Cologne.tiers(b);
  if(b.bank||b.furniture||b.style==='altstadt'||!b.style&&!b.villa){add(0,0,0,0,0,H);return levels}
  add(0,0,0,0,0,Math.min(39,H));
  if(b.style==='cottage'||H<=42)return levels;
  if(b.style==='modern'){
   add(flip?8:w*.35,5,flip?w*.35:8,5,39,H,0,'clerestory');
  }else if(b.villa){
   add(flip?5:w*.32,7,flip?w*.32:5,3,39,Math.min(H,68),0,'modern');
   if(H>68)add(flip?12:w*.44,14,flip?w*.44:12,9,68,H,0,'modern');
  }else if(b.style==='tower'){
   const shoulder=H-54;
   add(3,3,3,3,39,shoulder,12);
   add(flip?8:17,9,flip?17:8,9,shoulder,H-27,9);
   add(flip?14:23,16,flip?23:14,16,H-27,H,6);
  }else if(b.style==='office'){
   const setback=flip?w*.27:w*.34,split=H-54;
   add(flip?setback:2,3,flip?2:setback,4,39,H,5);
   add(flip?2:w-setback,11,flip?w-setback:2,9,39,split,0,'wing');
  }else if(b.style==='brick'){
   add(1,1,1,1,39,Math.max(66,H-27));
   if(H>66)add(flip?5:13,10,flip?13:5,7,H-27,H);
  }else{
   add(3,4,3,4,39,H-14,0,'terrace');
  }
  return levels;
 }
 const CORNER=2.6;
 function rim(t,z,over=0){
  const x=t.x-over,y=t.y-over,X=t.x+t.w+over,Y=t.y+t.h+over;
  // Every corner is a curve: tight on plain walls, wide on the glass towers.
  const r=Math.min((t.chamfer||CORNER)+over*.6,t.w*.29,t.h*.29),n=t.chamfer?3:2;
  return [[x+r,y+r,2],[X-r,y+r,3],[X-r,Y-r,0],[x+r,Y-r,1]].flatMap(([u,v,q])=>Array.from({length:n+1},(_,i)=>{const a=(q+i/n)*Math.PI/2;return [u+r*Math.cos(a),v+r*Math.sin(a),z,Math.cos(a),Math.sin(a)]}));
 }
 function course(o,t,lo,hi,over,c,top=c){
  const base=rim(t,lo,over),roof=rim(t,hi,over);
  for(let i=0;i<base.length;i++){
   const j=(i+1)%base.length;
   const n=p=>[p[3],p[4],0];if(Math.hypot(base[i][0]-base[j][0],base[i][1]-base[j][1])<.01)continue;
   face(o,[base[i],base[j],roof[j],roof[i]],c,3,1,[n(base[i]),n(base[j]),n(base[j]),n(base[i])]);
  }
  face(o,roof,top,3);
  if(over>0)face(o,base,'#9b968b',3);
 }
 function pitchedRoof(o,t,z,rise,over,c){
  const x=t.x-over,y=t.y-over,X=t.x+t.w+over,Y=t.y+t.h+over;
  const a=[x,y,z],b=[X,y,z],e=[X,Y,z],d=[x,Y,z],m=(x+X)/2,n=(y+Y)/2;
  const r=Math.min(t.w,t.h)*.32;
  const f=t.w>t.h?[x+r,n,z+rise]:[m,y+r,z+rise],g=t.w>t.h?[X-r,n,z+rise]:[m,Y-r,z+rise];
  const surfaces=t.w>t.h?[[a,b,g,f],[b,e,g],[e,d,f,g],[d,a,f]]:[[a,b,f],[b,e,g,f],[e,d,g],[d,a,f,g]];
  for(const q of surfaces)face(o,q,c,3);
  course(o,t,z-1.6,z,over,'#e1d7c6');
 }
 // Mansard roof of a town house: steep slate with dormers, then a gentle hip and chimneys.
 function mansard(o,t,z,b){
  const over=2.2,m=z+17,i=6.5,slate=['#454b51','#3e444a','#50565c'][Math.floor(b.x*.07+b.y*.03)%3],q=(d,h)=>[[t.x-d,t.y-d,h],[t.x+t.w+d,t.y-d,h],[t.x+t.w+d,t.y+t.h+d,h],[t.x-d,t.y+t.h+d,h]],a=q(over,z),c=q(-i,m);
  course(o,t,z-1.8,z+.4,over,'#e4dccd');
  for(let k=0;k<4;k++){const j=(k+1)%4;face(o,[a[k],a[j],c[j],c[k]],slate,3)}
  pitchedRoof(o,{x:t.x+i,y:t.y+i,w:t.w-2*i,h:t.h-2*i},m,9,.6,slate);
  for(let side=0;side<4;side++){
   const W=side<2?t.w:t.h,n=Math.max(2,Math.round(W/22)),at=side===0?(u,d,h)=>[t.x+u,t.y-d,h]:side===1?(u,d,h)=>[t.x+W-u,t.y+t.h+d,h]:side===2?(u,d,h)=>[t.x-d,t.y+W-u,h]:(u,d,h)=>[t.x+t.w+d,t.y+u,h];
   for(let k=0;k<n;k++){
    const u=(k+.5)*W/n,w=4.4,p=at(u-w,-9,0),r=at(u+w,-1,0);if(u<11||u>W-11)continue;
    box(o,Math.min(p[0],r[0]),Math.min(p[1],r[1]),Math.abs(p[0]-r[0]),Math.abs(p[1]-r[1]),z+2,z+13.5,'#dcd5c6',3);
    face(o,[at(u-3,-.8,z+4.4),at(u+3,-.8,z+4.4),at(u+3,-.8,z+12.2),at(u-3,-.8,z+12.2)],'#2b414d',4);face(o,[at(u-.35,-.65,z+4.4),at(u+.35,-.65,z+4.4),at(u+.35,-.65,z+12.2),at(u-.35,-.65,z+12.2)],'#f0ece2');
    face(o,[at(u-w-.8,0,z+13.2),at(u+w+.8,0,z+13.2),at(u,0,z+17.6)],'#e8e1d3',3);for(const s of [-1,1])face(o,[at(u+s*(w+.9),.2,z+13),at(u,.2,z+17.8),at(u,-10,z+17.8),at(u+s*(w+.9),-10,z+13)],slate,3);
   }
  }
  for(const [u,v] of [[.24,.3],[.72,.66]])box(o,t.x+t.w*u,t.y+t.h*v,5,8,m,m+15,'#8a5f4d',3);
 }
 function upperFloor(o,t,b,late=null){
  const {z,top,style}=t,tower=style==='tower',office=style==='office'||style==='modern'||style==='clerestory';
  const trim=tower?'#efe6d6':office?'#bac5c7':style==='brick'?'#d7c7ae':'#f1e5d4';
  const facade=style==='wing'?'#536774':style==='brick'?b.x<3000&&b.y<3600?['#ece6d9','#b4563f','#d8c8a8','#c9c3b6'][Math.floor(b.x*.11+b.y*.07)%4]:'#b47a5f':tower?'#e7daca':b.color||'#c4c6be';
  course(o,t,z,top,0,facade,'#797f80');
  const ring=rim(t,z),floors=Math.max(1,Math.round((top-z)/27)),storey=(top-z)/floors;
  for(let j=0;j<floors;j++){
   const base=z+j*storey;
   if(office||tower)course(o,t,base,base+1.6,tower?2.45:1.04,trim);
   for(let i=0;i<ring.length;i++){
    const [x,y,,ax,ay]=ring[i],[X,Y,,bx,by]=ring[(i+1)%ring.length],span=Math.hypot(X-x,Y-y),dx=(X-x)/span,dy=(Y-y)/span;
    if(span<.01)continue;
    if(span<9){
     // Curved glass follows the corner of an office; plastered corners stay closed.
     if((office||tower)&&t.chamfer){
      const lo=base+3.2,hi=base+storey-2.4,g=(x,y,nx,ny,z)=>[x+nx*.16,y+ny*.16,z],n=[[ax,ay,0],[bx,by,0],[bx,by,0],[ax,ay,0]];
      face(o,[g(x,y,ax,ay,lo),g(X,Y,bx,by,lo),g(X,Y,bx,by,hi),g(x,y,ax,ay,hi)],office?'#31505f':'#3a5866',4,1,n);
      face(o,[g(x,y,ax*2,ay*2,hi),g(X,Y,bx*2,by*2,hi),g(X,Y,bx*2,by*2,hi+1.05),g(x,y,ax*2,ay*2,hi+1.05)],trim,3,1,n);
     }
     continue;
    }
    const at=(u,d,h)=>[x+dx*u+dy*d,y+dy*u-dx*d,base+h];
    const panel=(u,v,d,lo,hi,c,mat=0)=>face(o,[at(u,d,lo),at(v,d,lo),at(v,d,hi),at(u,d,hi)],c,mat);
    const bays=Math.max(1,Math.round(span/(office?18:24))),step=span/bays;
    const low=storey<16?2:office?3.2:5.8,high=storey-(office?2.4:4.2);
    // Real rooms behind the glass: cell width, floor height and origin travel in the
    // colour, the storey height in the length of the normal.
    const axis=Math.abs(dx)>Math.abs(dy)?x:y,cell=[step/100,base/400,((axis/step)%1+1)%1],out=[dy*storey,-dx*storey,0];
    const pane=(u,v,d,lo,hi)=>face(o,[at(u,d,lo),at(v,d,lo),at(v,d,hi),at(u,d,hi)],cell,17,1,[out,out,out,out]);
    if(office||tower){
     pane(.55,span-.55,.16,low,high);
     for(let k=1;k<bays;k++)panel(k*step-.55,k*step+.55,.27,low,high,office?'#253f4c':trim);
     panel(0,span,.18,high,high+1.05,trim,3);
     if(span>28)panel(.35,2.4,.28,0,storey,tower?'#d4c197':'#526a76',5);
    }else{
     for(let k=0;k<bays;k++){
      const a=k*step+step*.18,e=(k+1)*step-step*.18;
      panel(a-1,e+1,.13,low-1,high+1,trim,3);
      pane(a,e,.24,low,high);
      panel(a,e,.33,high-4.8,high-4,trim);
      panel((a+e)/2-.38,(a+e)/2+.38,.34,low,high,trim);
      face(o,[at(a-1,.16,low),at(e+1,.16,low),at(e+1,1.35,low),at(a-1,1.35,low)],trim,3);
     }
    }
    const street=(dy<-.99&&b.x%360===78)||(dy>.99&&b.x%360===192)||(dx>.99&&b.y%360===78)||(dx<-.99&&b.y%360===192);
    if((street||b.villa&&dx<-.99)&&(tower||style==='terrace'||b.villa)&&span>33){
     const u=style==='terrace'?span*.21:2,v=span-u;
     // Slab and railing share one outline with rounded corners.
     (late||(f=>f()))(()=>{const q=3.2,bow=[[u,0]],turn=k=>k*Math.PI/8;
     for(let k=0;k<5;k+=2)bow.push([u+q-q*Math.cos(turn(k)),7-q+q*Math.sin(turn(k))]);for(let k=4;k>=0;k-=2)bow.push([v-q+q*Math.cos(turn(k)),7-q+q*Math.sin(turn(k))]);bow.push([v,0]);
     face(o,bow.map(([a,d])=>at(a,d,1.5)),trim,3);face(o,bow.map(([a,d])=>at(a,d,.1)),trim,3,.8);
     for(let k=1;k<bow.length;k++)face(o,[at(...bow[k-1],.1),at(...bow[k],.1),at(...bow[k],1.5),at(...bow[k-1],1.5)],trim,3);
     const rail=(h,r,n)=>pipe(o,bow.map(([a,d],k)=>at(a+(k&&k<bow.length-1?0:0),Math.max(0,d-.35),h)),r,'#293b42',5,n);
     rail(10.6,.34,coarse?3:5);if(!coarse)rail(2.7,.2,3);
     const posts=[];for(let k=0,m=bays*(coarse?1:2)+1;k<=m;k++)posts.push([u+q+k*(v-u-2*q)/m,6.65]);for(const a of [u+.35,v-.35])posts.push([a,1.7],[a,3.6]);
     for(const [a,d] of posts)pipe(o,[at(a,d,1.5),at(a,d,10.5)],.17,'#3b4649',0,3);});
    }
   }
  }
  course(o,t,top-1.8,top,office?2.4:1.7,trim,'#747c81');
 }
 // Some towers carry a landing pad over their whole top floor.
 function helipad(b){
  if(b.style!=='tower'||b.bank||b.plain)return null;
  const t=buildingTiers(b).at(-1);if(t.w<46||t.h<46||(Math.floor(b.x/7)+Math.floor(b.y/11))%3===0)return null;
  return {x:t.x-13,y:t.y-13,w:t.w+26,h:t.h+26,z:t.top+5};
 }
 function landingPad(o,p,b){
  const cx=p.x+p.w/2,cy=p.y+p.h/2,r=Math.min(p.w,p.h)/2-3,z=p.z,disc=(r,d,c,m=0,n=32)=>face(o,Array.from({length:n},(_,i)=>[cx+r*Math.cos(i*2*Math.PI/n),cy+r*Math.sin(i*2*Math.PI/n),z+d]),c,m);
  box(o,p.x+13,p.y+13,p.w-26,p.h-26,z-5,z-2.2,'#9c9a92',3);box(o,p.x,p.y,p.w,p.h,z-2.2,z-.4,'#8d9092',5);
  // Steel girders carry the overhanging deck.
  for(let i=0;i<5;i++){const u=p.x+4+i*(p.w-9)/4,v=p.y+4+i*(p.h-9)/4;box(o,u,p.y+1,1.2,p.h-2,z-3.6,z-2.2,'#5d686c',5);box(o,p.x+1,v,p.w-2,1.2,z-3.6,z-2.2,'#5d686c',5)}quad(o,p.x,p.y,p.w,p.h,'#5b5f60',2,z-.38);
  disc(r,-.3,'#e9e4d4');disc(r-1.3,-.26,'#3f5b54');const k=r*.42;
  for(const s of [-1,1])quad(o,cx+s*k*.72-1.3,cy-k,2.6,k*2,'#f2eee0',0,z-.2);quad(o,cx-k*.72,cy-1.3,k*1.44,2.6,'#f2eee0',0,z-.19);
  for(let i=0;i<12;i++){const a=i*Math.PI/6;box(o,cx+(r+1)*Math.cos(a)-.5,cy+(r+1)*Math.sin(a)-.5,1,1,z-.4,z+.35,i%2?'#7dffb0':'#ffd36b',7)}
  // Low safety net rail around the edge.
  for(const q of [[p.x-1.6,p.y-1.6,p.w+3.2,.4],[p.x-1.6,p.y+p.h+1.2,p.w+3.2,.4],[p.x-1.6,p.y,.4,p.h],[p.x+p.w+1.2,p.y,.4,p.h]])box(o,...q,z-1.4,z-.9,'#c9a043',5);
 }
 function architecture(o,b,late=null){
  if(b.plain){const draw=root.Cologne?.kinds[b.plain];if(draw)draw(o,KIT,b);else plainBuilding(o,b);return}
  if(b.style==='altstadt'){root.Cologne.oldHouse(o,KIT,b,late||undefined);return}
  const tiers=buildingTiers(b),first=tiers[0],last=tiers.at(-1),H=b.height||95;
  if(b.bank)box(o,b.x,b.y,b.w,b.h,0,first.top,b.color||'#a7aaa3',3);
  else{softBox(o,b.x,b.y,b.w,b.h,0,first.top,CORNER,b.color||'#a7aaa3',3);softBox(o,b.x-.2,b.y-.2,b.w+.4,b.h+.4,0,4,CORNER+.2,'#49575b',3)}
  if(b.bank){specialBuilding(o,b);return}
  for(let side=0;side<4;side++)facade(o,b,side,late);
  course(o,first,first.top-1.9,first.top,1.5,'#e8ddcb','#969693');
  for(const tier of tiers.slice(1))upperFloor(o,tier,b,late);
  if(b.style==='cottage'||b.style==='terrace'){
   const eave=last.top;
   // Slate on the main island, warm tiles on Neon Island.
   const north=b.x<3000;if(north&&b.style==='terrace')mansard(o,last,eave,b);else pitchedRoof(o,last,eave,H-eave+(H<45?14:0),3.1,north?'#4d545a':b.style==='cottage'?'#af6244':'#8c5744');
   // A lower porch roof meets the main hip over the front entrance.
   const cx=b.x+b.w*.5,points=[[cx-21,b.y-7,35],[cx+21,b.y-7,35],[cx,b.y-7,44]];
   face(o,points,'#eee0ca',3);
   for(let i=0;i<2;i++){
    const a=points[i],v=points[2];face(o,[a,v,[v[0],b.y+12,v[2]],[a[0],b.y+12,a[2]]],north?'#464d53':'#974e36',3);
   }
   box(o,last.x+last.w*.71,last.y+last.h*.5,6,6,eave,eave+17,'#915946',3);
  }else if(b.style==='tower'){
   const cx=last.x+last.w*.5,cy=last.y+last.h*.5,pad=helipad(b);if(pad)landingPad(o,pad,b);else{
   box(o,cx-11,cy-10,22,20,H,H+6,'#d7cdbf',3);
   box(o,cx-.55,cy-.55,1.1,1.1,H+6,H+14,'#5d6771',5);
   box(o,cx-.68,cy-.68,1.36,1.36,H+14,H+15,'#fc6961',7);}
   // Neon outlines wake up at dusk and make each tower recognisable from afar.
   const hue=['#37e0ef','#ff5f8f','#ffb347','#9f7bff'][Math.floor(b.x*.013+b.y*.007)%4];
   for(const tier of tiers.slice(1)){
    const ring=rim(tier,tier.top,2.7),top=rim(tier,tier.top+1.1,2.7);
    for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;face(o,[ring[i],ring[j],top[j],top[i]],hue,12)}
   }
   if(H>190)for(const [u,v] of [[last.x+last.w*.5,last.y-.8],[last.x+last.w*.5,last.y+last.h+.2],[last.x-.8,last.y+last.h*.5],[last.x+last.w+.2,last.y+last.h*.5]])box(o,u-.6,v,1.2,.6,39,H,hue,12);
  }else if(b.style!=='modern'){
   if(b.style==='brick'&&b.x<3000&&b.y<3600)mansard(o,last,H,b);else rooftop(o,last,b);if(tiers.length>2)rooftop(o,tiers.at(-2),{...b,x:b.x+3});
  }
 }
 // Classical bank: paved forecourt, round columns, pediment with clock, tall
 // windows on every side and a glazed banking hall on the roof.
 function specialBuilding(o,b){
  const {x,y,w,h}=b,Y=y+h,H=b.height,cx=x+w/2,stone='#efdcb6',pale='#f8ecd2',grey='#aaa698',brass='#b08d4c',dark='#2c3638';
  const column=(u,v,z,r,top)=>{
   const n=14,ring=(z,r)=>Array.from({length:n},(_,i)=>[u+r*Math.cos(i*Math.PI*2/n),v+r*Math.sin(i*Math.PI*2/n),z]),out=Array.from({length:n},(_,i)=>[Math.cos(i*Math.PI*2/n),Math.sin(i*Math.PI*2/n),0]);
   const wall=(a,b,c)=>{for(let i=0;i<n;i++){const j=(i+1)%n;face(o,[a[i],a[j],b[j],b[i]],c,3,i%2?1:.95,[out[i],out[j],out[j],out[i]])}};
   box(o,u-r*1.45,v-r*1.45,r*2.9,r*2.9,z,z+1.2,pale,3);wall(ring(z+1.2,r*1.3),ring(z+2.3,r*1.12),pale);
   for(let k=0;k<4;k++){const a=k/4,c=(k+1)/4,L=top-z-6.4;wall(ring(z+2.3+L*a,r*(1+.05*Math.sin(a*3)-.16*a)),ring(z+2.3+L*c,r*(1+.05*Math.sin(c*3)-.16*c)),stone)}
   wall(ring(top-4.1,r*.86),ring(top-2.4,r*1.2),pale);wall(ring(top-2.4,r*1.2),ring(top-1.6,r*1.34),pale);box(o,u-r*1.5,v-r*1.5,r*3,r*3,top-1.6,top,pale,3);
  };
  // Forecourt instead of grass up to the kerb, planters and bollards.
  quad(o,x-8,Y,w+16,35.5,'#c9c2b2',2,.13);
  for(const u of [x+10,x+w-26]){box(o,u,Y+12.5,16,4.6,0,3.2,grey,3);box(o,u+.5,Y+13,15,3.6,3.2,3.5,'#46382a');for(let i=0;i<9;i++)crown(o,u+1.6+i*1.6,Y+14.8+(i%2?.5:-.5),4.5+(i%3)*.5,1.55,i%2?'#4f7d3d':'#416d38')}
  for(const u of [-58,-44,-30,30,44,58])polygonColumn(o,cx+u,Y+19.5,0,.6,4.2,dark,8);
  // Portico.
  box(o,cx-46,Y,92,9.6,0,.9,grey,3);box(o,cx-44,Y,88,7.6,.9,1.7,pale,3);
  for(const u of [-38,-24,-12.5,12.5,24,38])column(cx+u,Y+5.1,1.7,2.25,45);
  box(o,cx-44,Y-1,88,9.2,45,50.5,stone,3);box(o,cx-45.5,Y-1,91,10.4,50.5,52,pale,3);
  for(let i=0;i<30;i++)box(o,cx-44+i*3,Y+8.3,1.5,.9,49.3,50.5,pale,3);
  const peak=[cx,Y+8.2,70];
  face(o,[[cx-44,Y+8.2,52],[cx+44,Y+8.2,52],peak],'#cfc8b7',3);
  for(const s of [-1,1]){
   const a=[cx+s*46,Y+9.6,52],t=[cx,Y+9.6,71.4];
   face(o,[a,t,[cx,Y+9.6,69.2],[cx+s*41.2,Y+9.6,52]],pale,3);face(o,[a,t,[cx,Y-14,71.4],[cx+s*46,Y-14,52]],'#8d9894',3);
  }
  // Clock in the gable.
  const dial=(r,d,c,m=0)=>face(o,Array.from({length:18},(_,i)=>[cx+r*Math.cos(i*Math.PI/9),Y+d,59+r*Math.sin(i*Math.PI/9)]),c,m);
  dial(4.9,8.45,brass,5);dial(4.3,8.6,'#f6f1e2',7);
  for(let i=0;i<12;i++){const a=i*Math.PI/6;box(o,cx+3.6*Math.cos(a)-.17,Y+8.7,.34,.05,59+3.6*Math.sin(a)-.17,59+3.6*Math.sin(a)+.17,dark)}
  box(o,cx-.16,Y+8.72,.32,.06,59,62.3,dark);box(o,cx-.1,Y+8.72,2.4,.06,58.85,59.15,dark);
  // Carved name on the frieze.
  const q=[[cx-26,50],[cx+26,50],[cx+26,45.5],[cx-26,45.5]].map(([u,z])=>[u,Y+8.32,z]);face(o,q,'#ffffff',10,1,[[0,8/32,0],[1,8/32,0],[1,9/32,0],[0,9/32,0]]);
  // Bronze doors with glazing, side lights and a lit transom.
  box(o,cx-11.5,Y-.1,23,.8,1.7,35,pale,3);box(o,cx-9.7,Y+.5,19.4,.4,1.7,33,'#5a4526',5);
  for(const s of [-1,1]){const u=s<0?cx-9:cx+.5;face(o,[[u,Y+1.05,4],[u+8.5,Y+1.05,4],[u+8.5,Y+1.05,25],[u,Y+1.05,25]],'#2c4c58',4);for(const z of [10.5,17.5])box(o,u,Y+1.06,8.5,.2,z,z+.6,brass,5);box(o,cx+s*1.35-.25,Y+1.1,.5,.9,10,18,brass,5)}
  box(o,cx-9,Y+.95,18,.15,26.3,32,'#ffe2a6',7);
  // Brass lanterns between the columns and lights under the porch.
  for(const u of [-31,-18,18,31]){box(o,cx+u-.3,Y,.6,1.6,25.5,26.1,dark);box(o,cx+u-1.1,Y+.6,2.2,2.2,20.6,25.4,'#ffdf9a',7);box(o,cx+u-1.4,Y+.3,2.8,2.8,25.4,26.2,brass,5);box(o,cx+u-1.4,Y+.3,2.8,2.8,19.8,20.6,brass,5)}
  for(const u of [-31,-18,0,18,31])box(o,cx+u-3.5,Y+2,7,3.4,44.7,45,'#ffedc4',7);
  // Cash machine beside the entrance.
  box(o,cx+14.6,Y-.1,7,.9,6,19,'#2d4a60',5);box(o,cx+15.6,Y+.85,5,.1,13,17,'#8fe3ea',7);box(o,cx+15.6,Y+.8,5,.6,10.6,11.4,'#9aa5a8',5);
  // Tall arched windows between pilasters, on all four sides.
  const wall=(side,len,skip)=>{
   const at=(u,d,z)=>side===0?[x+u,y-d,z]:side===1?[x+w-u,Y+d,z]:side===2?[x-d,y+h-u,z]:[x+w+d,y+u,z];
   const panel=(a,c,d,lo,hi,col,mat=0)=>face(o,[at(a,d,lo),at(c,d,lo),at(c,d,hi),at(a,d,hi)],col,mat);
   const block=(a,c,d,lo,hi,col)=>{const p=at(a,0,lo),r=at(c,d,lo);box(o,Math.min(p[0],r[0]),Math.min(p[1],r[1]),Math.abs(p[0]-r[0]),Math.abs(p[1]-r[1]),lo,hi,col,3)};
   block(0,len,1.3,0,6,grey);block(0,len,1.6,45,47,pale);block(0,len,2.2,H-3,H-1,pale);
   const bays=Math.max(2,Math.round(len/24)),step=len/bays;
   for(let i=0;i<=bays;i++)block(Math.max(0,i*step-1.8),Math.min(len,i*step+1.8),.95,6,45,pale);
   for(let i=0;i<bays;i++){
    const m=(i+.5)*step;if(skip&&Math.abs(m-len/2)<skip)continue;
    const r=5.2,arch=Array.from({length:9},(_,k)=>[m+r*Math.cos(k*Math.PI/8),30+r*Math.sin(k*Math.PI/8)]);
    const rim=Array.from({length:9},(_,k)=>[m+(r+1.5)*Math.cos(k*Math.PI/8),30+(r+1.5)*Math.sin(k*Math.PI/8)]);
    face(o,[[m-r-1.5,10],[m+r+1.5,10],...rim].map(([u,z])=>at(u,.3,z)),pale,3);
    face(o,[[m-r,11],[m+r,11],...arch].map(([u,z])=>at(u,.5,z)),'#27465a',4);
    for(const u of [m-1.75,m+1.75])panel(u-.25,u+.25,.6,11,34,dark);for(const z of [17,23.5,30])panel(m-r,m+r,.6,z,z+.5,dark);
    block(m-r-1.8,m+r+1.8,1.9,9,10.2,pale);
   }
  };
  wall(1,w,48);wall(0,w,0);wall(2,h,0);wall(3,h,0);
  // Parapet, glass roof and plant.
  for(const [u,v,l,d] of [[x-1,y-1,w+2,3],[x-1,Y-2,w+2,3],[x-1,y-1,3,h+2],[x+w-2,y-1,3,h+2]])box(o,u,v,l,d,H-1,H+4,stone,3);
  box(o,cx-30,y+34,60,60,H,H+3,pale,3);
  const g=[[cx-28,y+36],[cx+28,y+36],[cx+28,y+92],[cx-28,y+92]];for(let i=0;i<4;i++){const a=g[i],c=g[(i+1)%4];face(o,[[...a,H+3],[...c,H+3],[cx,y+64,H+15]],'#5c8594',4)}
  box(o,x+16,y+22,18,14,H,H+7,'#8f9796',5);box(o,x+16,y+46,12,12,H,H+5,'#a2a8a5',5);
  polygonColumn(o,cx+62,Y-8,H,.45,26,'#d8dcd8',8);face(o,[[cx+62,Y-8,H+25],[cx+76,Y-7,H+24.4],[cx+76,Y-7,H+16.5],[cx+62,Y-8,H+17]],'#2b6f8f');
 }
 // Ends of the outer streets: a strip of pavement, a guard rail and warning boards. Along
 // the river and the harbour a stone quay with a white railing follows the coast.
 function cityEdge(o,mark){
  const end=(x,y,across)=>{
   const put=(u,v,w,h,z,top,c,m=0)=>across?box(o,x+u,y+v,w,h,z,top,c,m):box(o,x+v,y+u,h,w,z,top,c,m),out=(across?y:x)<2000?-1:1;
   if(across)quad(o,x-76,y+(out<0?-77:65),152,12,'#c5c6b8',2,.07);else quad(o,x+(out<0?-77:65),y-76,12,152,'#c5c6b8',2,.07);
   for(let i=0;i<8;i++)put(-34+i*8.5,out*72-.4,8.5,.8,2,6,i%2?'#f1ece0':'#c9382f');for(const u of [-33,33])put(u-.7,out*72-.7,1.4,1.4,0,8,'#59656a',5);
  };
  for(let n=0;n<7;n++){end(n*360,0,true);end(n*360,MAP.size,true)}for(let n=0;n<16;n++)end(0,n*360,false);
  const line=root.Shore.outlines[0];
  for(let i=0;i<line.length;i++){
   const a=line[i],b=line[(i+1)%line.length];if(!a.quay)continue;
   const start=o.length/10,l=Math.hypot(b.x-a.x,b.y-a.y),dx=(b.x-a.x)/l,dy=(b.y-a.y)/l,at=(u,d,z)=>[a.x+dx*u+dy*d,a.y+dy*u-dx*d,z];
   if(a.x>2600&&Math.abs((a.y+b.y)/2-MAP.bridge.y)<74)continue;
   const slab=(d,D,z,Z,c,m=3)=>{const p=[at(0,d,z),at(l,d,z),at(l,D,z),at(0,D,z)],q=[at(0,d,Z),at(l,d,Z),at(l,D,Z),at(0,D,Z)];for(let k=0;k<4;k++){const j=(k+1)%4;face(o,[p[k],p[j],q[j],q[k]],c,m)}face(o,q,c,m)};
   slab(-3.4,1.2,-.4,5,'#8f8879');slab(-4,1.8,5,6.2,'#b9b1a0');
   // Darker, wet stone at the waterline.
   face(o,[at(0,1.35,-.35),at(l,1.35,-.35),at(l,1.35,1.5),at(0,1.35,1.5)],'#4d5149',3);
   for(let u=0;u<l;u+=10){const p=at(u,-1,0);box(o,p[0]-.35,p[1]-.35,.7,.7,6.2,14,'#e9ebe8',5)}
   for(const z of [9.6,13.6])slab(-1.25,-.75,z,z+.55,'#eef0ed',5);
   mark?.(start,(a.x+b.x)/2,(a.y+b.y)/2,l,coarse?700:0);
  }
 }
 // Meadows, sand and water in the true shape of both islands.
 function landscape(o,mark){
  const S=root.Shore,flat=(c,m,z)=>p=>face(o,p.map(q=>[q[0],q[1],z]),c,m);
  S.mesh((x,y)=>S.sea(x,y)+S.sand(x,y),flat('#6a9c5e',6,-.08));
  S.mesh((x,y)=>Math.max(S.sea(x,y)-1,-S.sea(x,y)-S.sand(x,y)-3),flat('#e6c796',0,-.05));
  S.mesh((x,y)=>-S.sea(x,y)-1.5,flat('#397d91',4,-.3));
  const g=S.GRID,X=g.x+(g.w-1)*g.cell,Y=g.y+(g.h-1)*g.cell,far=14000;
  for(const q of [[g.x-far,g.y-far,X-g.x+2*far,far],[g.x-far,Y,X-g.x+2*far,far],[g.x-far,g.y,far,Y-g.y],[X,g.y,far,Y-g.y]])quad(o,...q,'#397d91',4,-.3);
 }
 // Paving, squares and flower beds between the riverside road and the river.
 function quarter(o,mark){
  const S=root.Shore,q=S.QUARTER,start=o.length/10;
  S.mesh((x,y)=>Math.max(S.sea(x,y)+3,q.x-x,x-3000,q.y-y,y-q.y-q.h,Math.min(y-MAP.bridge.y+66,MAP.bridge.y+66-y)),p=>face(o,p.map(v=>[v[0],v[1],.03]),'#bdb6a8',2),{x:2216,y:1216,w:42,h:118},16);
  // A darker carpet of stone with light bands in front of the cathedral.
  quad(o,2246,2246,122,286,'#a39c8f',2,.05);quad(o,2368,2486,380,46,'#a39c8f',2,.05);
  for(let y=2246;y<2540;y+=36)quad(o,2246,y,122,2,'#d8d2c4',2,.07);for(let x=2246;x<2372;x+=40)quad(o,x,2246,2,286,'#d8d2c4',2,.07);
  for(const b of S.beds)root.Cologne.bed(o,KIT,b.x,b.y);
  // Benches look at the river.
  for(let y=1470;y<2900;y+=60)if(Math.abs(y-MAP.bridge.y)>100&&!(y>1450&&y<1640)&&root.Shore.sea(2822,y)<-8){const x=2812;for(let i=0;i<3;i++)box(o,x+i*1.7,y-9,1.4,18,4.5,5.1,'#8d6039',16);for(let i=0;i<2;i++)box(o,x-.6,y-9,.5,18,6.4+i*1.9,7.8+i*1.9,'#8d6039',16);for(const v of [-7,6])box(o,x-.5,y+v,5.4,.9,0,4.5,'#2b3538',5)}
  mark(start,2520,2170,1000);
 }
 // Small things that make a flat roof and a bare wall look used.
 function rooftop(o,t,b){
  const r=k=>{const n=Math.sin(b.x*12.9898+b.y*78.233+k*37.719)*43758.5453;return n-Math.floor(n)},z=t.top,x=t.x+4,y=t.y+4,w=t.w-8,h=t.h-8;
  if(w<20||h<20)return;
  // Parapet with a dark roofing membrane behind it.
  quad(o,t.x+2.2,t.y+2.2,t.w-4.4,t.h-4.4,r(1)>.5?'#6d6b66':'#7c7a72',3,z+.14);
  if(!t.chamfer)for(const q of [[t.x,t.y,t.w,1.6],[t.x,t.y+t.h-1.6,t.w,1.6],[t.x,t.y,1.6,t.h],[t.x+t.w-1.6,t.y,1.6,t.h]])box(o,...q,z,z+3,'#a8a59b',3);
  const sx=x+2+r(2)*(w-24),sy=y+2+r(3)*(h-20);
  box(o,sx,sy,13,11,z,z+12,'#a9a296',3);box(o,sx+4,sy+11,5,.3,z,z+8.5,'#55636a',5);box(o,sx-.7,sy-.7,14.4,12.4,z+12,z+12.9,'#85827a',3);
  const units=2+Math.floor(r(4)*3);
  for(let i=0;i<units;i++){
   const u=x+r(5+i)*(w-9),v=y+r(9+i)*(h-8);if(u+9>sx-2&&u<sx+15&&v+8>sy-2&&v<sy+13)continue;
   box(o,u,v,8,6,z+.8,z+5,'#a7adab',5);box(o,u+.6,v+6,6.8,.15,z+1.4,z+4.5,'#4c5558');
   const fan=Array.from({length:10},(_,k)=>[u+4+2.3*Math.cos(k*Math.PI/5),v+3+2.3*Math.sin(k*Math.PI/5),z+5.1]);face(o,fan,'#3b4447');
  }
  polygonColumn(o,x+w*.8,y+h*.3,z,.5,5+4*r(15),'#8b8f8c',6);polygonColumn(o,x+w*.25,y+h*.75,z,.7,3.2,'#8b8f8c',6);
  if(r(16)>.62){const u=x+w*.75,v=y+h*.72;for(const [a,c] of [[-2.5,-2.5],[2.5,-2.5],[-2.5,2.5],[2.5,2.5]])box(o,u+a-.3,v+c-.3,.6,.6,z,z+5,'#4d4a44');polygonColumn(o,u,v,z+5,3.7,8,'#8a6c4c',12);const top=[u,v,z+15.6];for(let k=0;k<12;k++){const p=a=>[u+4*Math.cos(a*Math.PI/6),v+4*Math.sin(a*Math.PI/6),z+13];face(o,[p(k),p(k+1),top],'#6d5540')}}
  else if(r(17)>.4){polygonColumn(o,x+w*.6,y+h*.15,z,.22,15,'#5d6669',5);for(const k of [9,12,14.4])box(o,x+w*.6-3.4,y+h*.15-.12,6.8,.24,z+k,z+k+.25,'#5d6669')}
 }
 function coast(o,mark){
  for(const {x,y,i,island} of root.Shore.umbrellas()){
   const start=o.length/10;polygonColumn(o,x,y,0,.7,24,'#c7ab88',5);
   for(let j=0;j<10;j++){
    const point=k=>[x+20*Math.cos(k*Math.PI/5),y+20*Math.sin(k*Math.PI/5),19];
    face(o,[[x,y,25],point(j),point(j+1)],j%2?'#fff2d6':i%2?island?'#f2a651':'#f26651':'#28aba9');
   }
   for(const dy of [-13,2])quad(o,x+3,y+dy,24,9,'#fff6dd',0,.02);
   mark(start,x,y,34);
  }
  root.Shore.moorings().forEach(({x:ax,y},i)=>{
    const start=o.length/10,hull=(z,f)=>[[0,-36],[7,-23],[11,-6],[11,14],[8,30],[-8,30],[-11,14],[-11,-6],[-7,-23]].map(([u,v])=>[ax+u*f,y+v*f,z+Math.max(0,-v-13)*.074]);
    const rings=[hull(-3,.66),hull(1,.84),hull(2.2,.89),hull(7.5,1)];
    for(let n=1;n<rings.length;n++)for(let k=0;k<9;k++){
     const j=(k+1)%9,a=rings[n-1],b=rings[n];
     face(o,[a[k],a[j],b[j],b[k]],n===2?'#234358':'#faf3dd');
    }
    face(o,rings[3],'#b89266');
    box(o,ax-6,y-9,12,22,7.5,10.2,'#ede5d0');
    box(o,ax-5.8,y-7,11.6,18,10.2,12.4,'#254359',4);
    box(o,ax-6.3,y-7.5,12.6,19,12.4,13,'#fff5db');
    polygonColumn(o,ax,y,8,.95,74,'#c7dce0',5);
    face(o,[[ax,y,81],[ax,y,11],[ax+4,y-32,11]],'#f7e9ca');
    face(o,[[ax,y+3,72],[ax,y+3,11],[ax-6,y+29,11]],i%2?'#e26f57':'#63cdd4');
    mark(start,ax,y,60);
  });
 }
 // The road to the island crosses the river below green lattice arches.
 function bridge(o,mark){
  const {y}=MAP.bridge,x0=2215,x1=3534,start=o.length/10;
  quad(o,x0,y-66,x1-x0,132,'#b9bdb2',2,.045);quad(o,x0,y-52,x1-x0,104,'#39444e',1,.07);
  for(const d of [-1,1]){quad(o,x0,y+d*2.15-.65,x1-x0,1.3,'#f3bf5e',0,.11);quad(o,x0,y+d*48-.7,x1-x0,1.4,'#dbdfd4',0,.11)}
  mark(start,(x0+x1)/2,y,800);
  root.Cologne.bridge(o,KIT,mark,y,2832,3438);
 }
 // Shipping containers and the lighthouse share the collision box, not the façade.
 function plainBuilding(o,b){
  if(b.plain==='lighthouse'){
   const x=b.x+b.w/2,y=b.y+b.h/2,ring=(z,r)=>Array.from({length:16},(_,i)=>[x+r*Math.cos(i*Math.PI/8),y+r*Math.sin(i*Math.PI/8),z]);
   const wall=(z,r,Z,R,c,m=3)=>{const a=ring(z,r),d=ring(Z,R);for(let i=0;i<16;i++)face(o,[a[i],a[(i+1)%16],d[(i+1)%16],d[i]],c,m)};
   for(let j=0;j<6;j++)wall(j*17,14.5-j*.95,(j+1)*17,13.55-j*.95,j%2?'#d4503f':'#f4efe6');
   wall(102,12,105,12,'#39464c');face(o,ring(105,12),'#39464c');wall(105,6,117,6,'#ffe9a8',12);wall(117,8.5,128,.4,'#b93d31');
   box(o,x-4,b.y-.2,8,1,0,17,'#39464c');return;
  }
  const levels=b.height>30?2:1,dark=b.color,upper=['#4f6f86','#a3803a','#8a4436','#4b7062','#67707a'][Math.floor(b.x*.11+b.y*.07)%5];
  for(let n=0;n<levels;n++){
   const z=n*23,inset=n*1.5,X=b.x+inset,w=b.w-inset*2;
   box(o,X,b.y,w,b.h,z,z+22.4,n?upper:dark,0);
   for(let u=2;u<w-2;u+=4.6)for(const v of [b.y-.35,b.y+b.h-.15])box(o,X+u,v,2.1,.5,z+1.6,z+21,n?upper:dark,5);
   for(const u of [X-.3,X+w-.4])for(let v=2;v<b.h-2;v+=5.3)box(o,u,b.y+v,.7,.9,z+1.5,z+21,'#dcdcd2',5);
  }
 }
 // Rounded building blocks with smooth normals: pipes along a path, balls and
 // boxes whose vertical corners and upper edges are rounded off.
 function pipe(o,path,r,c,mat=0,n=6){
  const unit=v=>{const l=Math.hypot(...v)||1;return v.map(k=>k/l)},R=Array.isArray(r)?r:path.map(()=>r);
  let last=null;
  path.forEach((p,i)=>{
   const d=unit(path[Math.min(i+1,path.length-1)].map((v,k)=>v-path[Math.max(0,i-1)][k])),h=Math.abs(d[2])>.9?[1,0,0]:[0,0,1];
   const u=unit([d[1]*h[2]-d[2]*h[1],d[2]*h[0]-d[0]*h[2],d[0]*h[1]-d[1]*h[0]]),v=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];
   const out=Array.from({length:n},(_,j)=>{const a=j*2*Math.PI/n;return u.map((q,k)=>q*Math.cos(a)+v[k]*Math.sin(a))}),ring=out.map(q=>q.map((v,k)=>p[k]+v*R[i]));
   if(last)for(let j=0;j<n;j++){const k=(j+1)%n;face(o,[last.ring[j],last.ring[k],ring[k],ring[j]],c,mat,1,[last.out[j],last.out[k],out[k],out[j]])}
   if((!i||i===path.length-1)&&R[i]>.3)face(o,ring,c,mat);
   last={ring,out};
  });
 }
 function outline(x,y,w,h,r,n=3){
  r=Math.min(r,w/2,h/2);
  return [[x+w-r,y+h-r],[x+r,y+h-r],[x+r,y+r],[x+w-r,y+r]].flatMap(([u,v],q)=>Array.from({length:n+1},(_,i)=>{const a=(q+i/n)*Math.PI/2,c=Math.cos(a),s=Math.sin(a);return [u+r*c,v+r*s,c,s]}));
 }
 function softBox(o,x,y,w,h,z,top,r,c,mat=0,bevel=0,n=3){
  const edge=outline(x,y,w,h,r,n),inner=bevel?outline(x+bevel,y+bevel,w-2*bevel,h-2*bevel,Math.max(.05,r-bevel*.5),n):edge,hi=top-bevel;
  for(let i=0;i<edge.length;i++){
   const j=(i+1)%edge.length,a=edge[i],b=edge[j],p=inner[i],q=inner[j];if(Math.hypot(a[0]-b[0],a[1]-b[1])<.001)continue;
   face(o,[[a[0],a[1],z],[b[0],b[1],z],[b[0],b[1],hi],[a[0],a[1],hi]],c,mat,1,[[a[2],a[3],0],[b[2],b[3],0],[b[2],b[3],0],[a[2],a[3],0]]);
   if(bevel)face(o,[[a[0],a[1],hi],[b[0],b[1],hi],[q[0],q[1],top],[p[0],p[1],top]],c,mat,1,[[a[2],a[3],.02],[b[2],b[3],.02],[0,0,1],[0,0,1]].map(v=>{const l=Math.hypot(...v);return v.map(k=>k/l)}));
  }
  face(o,inner.map(q=>[q[0],q[1],top]),c,mat,1,inner.map(()=>[0,0,1]));
 }
 // The signal faces and the AI use the same 20 second two-phase junction cycle.
 // Lenses sit in round hoods; walkers have their own small signal and a button.
 function intersection(o,x,y){
  const iron='#39454a',shell='#1b2529';
  for(const [fx,fy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const at=(d,u,z)=>[x+d*fx-u*fy,y+d*fy+u*fx,z],P=71.5;
   const turned=(d,u,l,w)=>{const a=at(d,u,0),b=at(d+l,u+w,0);return [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])]};
   const foot=at(P,P,0);
   pipe(o,[[...foot.slice(0,2),.8],[...foot.slice(0,2),1.9]],[1.9,1.7],'#6f7672',0,10);
   pipe(o,[[...foot.slice(0,2),1.9],[...foot.slice(0,2),9],[...foot.slice(0,2),10]],[1.25,1.15,.82],iron,0,10);
   // One bent tube forms post and arm.
   pipe(o,[at(P,P,9),at(P,P,49),at(P,P-.7,53),at(P,P-2.8,55.6),at(P,P-6.5,57),at(P,48,58),at(P,24.4,58.3)],[.82,.68,.66,.62,.58,.5,.4],iron,0,6);
   for(const u of [30])pipe(o,[at(P,u,58.2),at(P,u,56)],.34,iron,0,6);
   softBox(o,...turned(P-1.9,26.9,3.2,6.2),38.6,56.2,1.5,shell,0,.5,2);
   // Dark board with a pale rim behind the lamps, rounded like the real thing.
   const plate=(grow,d,c)=>{const q=outline(30-4.6-grow,37-grow,9.2+grow*2,20.8+grow*2,2.2);face(o,q.map(([u,z])=>at(d,u,z)),c)};
   plate(.35,P+.2,'#d9d8cd');plate(0,P+.12,'#141b1e');plate(.35,P+.3,'#232c30');
   for(let j=0;j<3;j++){
    const z=42.2+j*5.3,disc=(r,d,n=12)=>Array.from({length:n},(_,k)=>at(d,30+r*Math.cos(k*2*Math.PI/n),z+r*Math.sin(k*2*Math.PI/n)));
    face(o,disc(2.3,P-1.95),'#0c1113');
    face(o,disc(1.95,P-2.02),['#0aff82','#ffa304','#ff0603'][j],11);
    // Hood over the upper two thirds of the lens.
    const hood=(d,r)=>Array.from({length:7},(_,k)=>{const a=-.35+(Math.PI+.7)*k/6;return at(d,30+r*Math.cos(a),z+r*Math.sin(a))}),p=hood(P-1.9,2.35),q=hood(P-4.5,2.2);
    for(let k=1;k<7;k++)face(o,[p[k-1],p[k],q[k],q[k-1]],shell);
   }
   // Signal for people crossing, seen from the other pavement, and a push button.
   softBox(o,...turned(P-1.3,P-3.6,2.6,2.4),25,34,.7,shell,0,0,2);
   for(const [z,c] of [[31.6,'#ff0603'],[27.4,'#0aff82']]){
    const u=P-3.68,point=(a,b)=>at(P+a,u,z+b),man=c==='#ff0603'?[[-.28,-1.5],[.28,-1.5],[.28,.55],[-.28,.55]]:[[-.75,-1.5],[-.3,-1.5],[.35,.5],[-.25,.55]];
    face(o,man.map(([a,b])=>point(a,b)),c,11);if(c!=='#ff0603')face(o,[[.75,-1.5],[.3,-1.5],[-.25,.5],[.3,.55]].map(([a,b])=>point(a,b)),c,11);
    face(o,Array.from({length:8},(_,k)=>point(.34*Math.cos(k*Math.PI/4),1.05+.34*Math.sin(k*Math.PI/4))),c,11);
   }
   softBox(o,...turned(P-1.5,P-.8,1,1.6),13,16.6,.35,'#d8a92e');
  }
 }
 // Bins, benches, letter boxes, hydrants and signs. Their places come from the
 // street plan, which keeps them out of houses and away from every door.
 function streetThings(o,s){
  const {x,y,vertical,k}=s,G=1;
  const spot=t=>({t,at:(u,v)=>vertical?[x+t.side*(67.6+v),y+t.u+u]:[x+t.u+u,y+t.side*(67.6+v)]});
  const block=({at},u,v,w,d,z,top,r,c,m=0,bevel=.2)=>{const a=at(u,v),b=at(u+w,v+d);softBox(o,Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),z+G,top+G,r,c,m,bevel,r>.5?3:1)};
  const rod=({at},path,r,c,m=0,n=6)=>pipe(o,path.map(([u,v,z])=>[...at(u,v),z+G]),r,c,m,n);
  if(s.bin){
   // Round litter bin with slats, a steel rim and a domed lid on two posts.
   const q=spot(s.bin),c=[2,2.2];
   rod(q,[[...c,0],[...c,.5],[...c,7.4]],[1.5,1.75,1.95],'#3d5f4e',0,12);
   for(let i=0;i<12;i++){const a=i*Math.PI/6,f=r=>[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];rod(q,[[...f(1.82),.7],[...f(2.02),7.2]],.19,'#4d7360',0,3)}
   for(const z of [.9,7.3])rod(q,[[...c,z],[...c,z+.45]],2.12,'#8d989c',5,12);
   rod(q,[[...c,7.7],[...c,7.75]],1.7,'#0f1513',0,12);
   for(const d of [-1.75,1.75])rod(q,[[c[0]+d,c[1],7.4],[c[0]+d,c[1],9.3]],.2,'#2a3f36',0,5);
   rod(q,[[...c,9.2],[...c,9.5],[...c,10.1],[...c,10.45]],[2.2,2.15,1.45,.35],'#2f4b3f',0,12);
  }
  if(s.bench){
   // Cast iron legs with curved backs, rounded wooden slats and arm rests.
   const q=spot(s.bench),wood=['#9a6b42','#8d6039','#a3744a'];
   for(let i=0;i<4;i++)block(q,0,.5+i*1.05,17,.86,4.35-.1*Math.abs(i-1.5),4.95-.1*Math.abs(i-1.5),.3,wood[i%3],16,.16);
   for(let i=0;i<3;i++)block(q,0,4.85+i*.28,17,.42,5.9+i*1.45,7.05+i*1.45,.2,wood[(i+1)%3],16,.16);
   for(const u of [1.3,15.7]){
    rod(q,[[u,.5,0],[u,.9,2.4],[u,.6,4.1],[u,2.6,4.25],[u,4.6,4.5],[u,5.15,6.6],[u,5.7,10.2]],.3,'#2b3538',0,5);
    rod(q,[[u,4.5,0],[u,4.1,2.2],[u,4.6,4.5]],.3,'#2b3538',0,4);
    rod(q,[[u,.7,4.2],[u,.5,6.3],[u,1.1,7.1],[u,3.4,7.1],[u,5.2,6.9]],.26,'#2b3538',0,4);
   }
  }
  if(s.box){
   const q=spot(s.box),c=[2.2,1.9];
   if(k<.34){
    // Hydrant.
    rod(q,[[...c,0],[...c,.5]],1.35,'#8f2620',0,10);rod(q,[[...c,.5],[...c,4.1],[...c,4.7],[...c,5.5],[...c,5.9]],[.95,.9,1.15,.8,.25],'#b8342c',0,12);rod(q,[[...c,5.8],[...c,6.3]],.3,'#d9d2c0',0,5);
    rod(q,[[c[0]-1.5,c[1],3.2],[c[0]+1.5,c[1],3.2]],.48,'#b8342c',0,8);for(const d of [-1.7,1.4])rod(q,[[c[0]+d,c[1],3.2],[c[0]+d+.3,c[1],3.2]],.58,'#d9d2c0',5,8);
    rod(q,[[c[0],c[1],2.6],[c[0],c[1]-1.45,2.6]],.6,'#b8342c',0,8);
   }else{
    // Letter box on a post, with a rounded hood.
    rod(q,[[...c,0],[...c,2.6]],.5,'#3b4144',0,8);block(q,0,.3,4.4,3.2,2.4,9.8,.9,'#d6a930',0,.7);block(q,.7,.05,3,.4,7.5,8.3,.2,'#3a2f14',0,.1);block(q,1.3,.12,1.8,.3,4.6,6.3,.2,'#f4efe2',0,.1);
   }
  }
  if(s.sign){
   const q=spot(s.sign),[px,py]=q.at(.5,1);pipe(o,[[px,py,G],[px,py,32]],.3,'#9aa3a6',5,7);
   const round=(r,d,c)=>{for(const f of [-1,1])face(o,Array.from({length:14},(_,i)=>{const a=i*Math.PI/7,u=r*Math.cos(a),z=30+r*Math.sin(a);return vertical?[px+u,py+f*(.34+d),z]:[px+f*(.34+d),py+u,z]}),c)};
   if(k>.3){round(2.5,0,'#c23a30');round(1.9,.04,'#2b62a8')}else{round(2.5,0,'#f4f2ea');round(2.2,.04,'#2b62a8')}
  }
 }
 function streetGrid(o,mark,boxes=[]){
  const plan=root.City3D?.streetPlan?.(boxes)||[];
  for(let n=0;n<16;n++){
   const q=n*360;
   if(n<7)quad(o,q-77,-77,154,MAP.size+154,'#c5c6b8',2);
   quad(o,-77,q-77,n===6?2292:2314,154,'#c5c6b8',2);
  }
  for(let n=0;n<16;n++){
   const q=n*360;
   if(n<7)quad(o,q-66,-66,132,MAP.size+132,'#39444e',1,.04);
   quad(o,-66,q-66,n===6?2281:2292,132,'#39444e',1,.04);
  }
  // Stop bars, double ochre median, lane edges and zebra crossings stay clear at intersections.
  for(let row=0;row<15;row++)for(let col=0;col<7;col++){
   const x=col*360,y=row*360,lights=o.length/10;
   if(col>0&&col<6&&(row>0&&row<=7||row>=10&&row<=13))intersection(o,x,y);
   if(o.length/10>lights)mark(lights,x,y,95);const start=o.length/10;
   for(const s of plan)if(s.x===x&&s.y===y)streetThings(o,s);
   if(plan.length)mark(start,x+110,y+110,230,coarse?300:430);
   const next=o.length/10;if(col<6)segment(o,x,y,false);segment(o,x,y,true);corners(o,x,y);
   mark(next,x+110,y+110,330);
  }
 }
 // Cross section of a pavement: gutter, rounded kerb stone, slabs and a soft verge.
 // Phones get the same shapes from fewer faces.
 const KERB=(coarse?q=>q.filter((_,i)=>i!==1&&i!==3):q=>q)([[-.1,.03,1,0],[.12,.45,.95,.3],[.4,.86,.7,.7],[.9,1.03,.12,.99],[2,1.04,0,1],[8.5,1,0,1],[13,-.04,-.22,.97]]);
 const KERB_STEPS=[[76,1],[78,.28],[85,.28],[87.5,1],[272.5,1],[275,.28],[282,.28],[284,1]];
 function kerb(o,line){
  for(let i=1;i<line.length;i++)for(let j=1;j<KERB.length;j++){
   const a=line[i-1],b=line[i],point=(q,[d,z])=>[...q.at(d),z>.1?.06+(z-.06)*q.low:z],normal=(q,[,,n,up])=>{const l=Math.hypot(n,up);return [q.out[0]*n/l,q.out[1]*n/l,up/l]},p=KERB[j-1],k=KERB[j];
   face(o,[point(a,p),point(b,p),point(b,k),point(a,k)],p[0]<1.5?'#b9b6a9':'#c5c6b8',p[0]<1.5?3:2,1,[normal(a,p),normal(b,p),normal(b,k),normal(a,k)]);
  }
 }
 // The pavement turns the corner in a curve, and the road fills the space it leaves.
 function corners(o,x,y){
  for(const sx of [-1,1])for(const sy of [-1,1]){
   quad(o,x+(sx>0?64:-76),y+(sy>0?64:-76),12,12,'#39444e',1,.045);
   kerb(o,Array.from({length:7},(_,i)=>{const a=i*Math.PI/12,c=Math.cos(a),s=Math.sin(a);return {low:1,out:[sx*-c,sy*-s],at:d=>{const r=Math.max(.02,10-d);return d>9.9?[x+sx*(76+(d-10)*(1-c)*.9),y+sy*(76+(d-10)*(1-s)*.9)]:[x+sx*(76-r*c),y+sy*(76-r*s)]}}}));
   face(o,[[74.5,74.5],[79,74.5],[79,79],[74.5,79]].map(([u,v])=>[x+sx*u,y+sy*v,.985]),'#c5c6b8',2,1,[[0,0,1],[0,0,1],[0,0,1],[0,0,1]]);
  }
 }
 // Blades, clover and small shrubs on every piece of lawn that is really free.
 function lawns(o,mark,s){
  const step=coarse?15:7.4,houses=s.boxes.filter(b=>!b.furniture),rnd=(a,b)=>{const n=Math.sin(a*12.9898+b*78.233)*43758.5453;return n-Math.floor(n)};
  const blocks=[];for(let row=0;row<15;row++)for(let col=0;col<6;col++)blocks.push([col*360,row*360]);
  for(const [X,Y] of blocks){
   const start=o.length/10,near=houses.filter(b=>b.x<X+300&&b.x+b.w>X+60&&b.y<Y+300&&b.y+b.h>Y+60);if(!near.length&&!(s.gardens||[]).some(g=>g.x>X&&g.x<X+300&&g.y>Y&&g.y<Y+300))continue;
   const pools=(s.pools||[]).filter(p=>p.x<X+300&&p.x+p.w>X&&p.y<Y+300&&p.y+p.h>Y),gardens=(s.gardens||[]).filter(g=>g.x<X+300&&g.x+g.w>X&&g.y<Y+300&&g.y+g.h>Y);
   for(let u=80;u<281;u+=step)for(let v=80;v<281;v+=step){
    const a=rnd(X+u,Y+v),b=rnd(Y+v*1.7,X+u),x=X+u+a*step,y=Y+v+b*step;
    if(near.some(q=>x>q.x-1.6&&x<q.x+q.w+1.6&&y>q.y-1.6&&y<q.y+q.h+1.6)||pools.some(q=>x>q.x-9&&x<q.x+q.w+9&&y>q.y-9&&y<q.y+q.h+9)||gardens.some(q=>Math.abs(x-q.x-q.w/2)<6.5&&y<q.y+127))continue;
    const tall=.8+1.5*rnd(a*91,b*37)+(a>.93?1.6:0),n=a>.93?8:5,tone=['#5f8f45','#6f9f4c','#537f3f','#83a853'][Math.floor(b*4)];
    for(let i=0;i<n;i++){
     const t=i*2.4+a*6.3,r=.35+.75*rnd(i,a*50),q=x+r*Math.cos(t),w=y+r*Math.sin(t),c=Math.cos(t*1.7)*.2,d=Math.sin(t*1.7)*.2,lean=.25+.5*rnd(b*9,i),h=tall*(.7+.5*rnd(i*3,b*20));
     face(o,[[q-c,w-d,0],[q+c,w+d,0],[q+lean*Math.cos(t),w+lean*Math.sin(t),h]],tone,6,.9+.2*rnd(i,b*8),[[0,0,1],[0,0,1],[0,0,1]]);
    }
    if(b>.965)for(let i=0;i<3;i++){const q=x+1.3*Math.cos(i*2.1+a*9),w=y+1.3*Math.sin(i*2.1+a*9),h=1.5+a*.8,c=['#f4f0df','#f2cf57','#e58aa4'][Math.floor(a*3)];face(o,Array.from({length:5},(_,k)=>[q+.3*Math.cos(k*1.257),w+.3*Math.sin(k*1.257),h]),c,0)}
   }
   mark(start,X+180,Y+180,145,coarse?160:270);
  }
 }
 function segment(o,x,y,vertical){
  for(const edge of [-1,1]){
   const v=edge===1?66:-68;
   const fixture=(u,v,w,h,z,top,c)=>vertical?box(o,x+v,y+u,h,w,z,top,c):box(o,x+u,y+v,w,h,z,top,c);
   kerb(o,KERB_STEPS.map(([u,k])=>({at:d=>vertical?[x+edge*(66+d),y+u]:[x+u,y+edge*(66+d)],out:vertical?[-edge,0]:[0,-edge],low:k})));
   for(const drain of [96,254]){
    const inset=edge===1?59:-65;
    fixture(drain,inset,10,6,.06,.14,'#32383a');
    for(let j=0;j<6;j++)fixture(drain+.43+1.66*j,inset,.53,6,.14,.21,'#636665');
   }
  }
  const mark=(u,v,w,h,c)=>vertical?quad(o,x+v,y+u,h,w,c,0,.11):quad(o,x+u,y+v,w,h,c,0,.11);
  for(const dir of [-1,1]){
   mark(68,dir*67-1,224,2,'#d4cfc1');
   mark(88,dir*54-1,184,1.4,'#dbdfd4');
   mark(88,dir*2.15-.65,184,1.3,'#f3bf5e');
  }
  for(const end of [71,276])for(let k=-5;k<=5;k++)mark(end,k*10-2.3,13,4.6,'#f2ede1');
  mark(87,vertical?4:-53,2,49,'#eee9d9');mark(271,vertical?-53:4,2,49,'#eee9d9');
 }
 // Ceiling and lights for every room. The bank adds marble, pilasters, deposit
 // boxes and a round vault door. Nothing here stands in anyone's way.
 // Furniture with rounded edges, turned legs, balls and lamp shades.
 function furniturePart(o,b){
  const z=b.z0||0,top=b.height,mat=b.mat||0,c=b.color,cx=b.x+b.w/2,cy=b.y+b.h/2,rad=b.w/2;
  if(!b.shape){box(o,b.x,b.y,b.w,b.h,z,top,c,mat);return}
  const ringOf=(n,r,at)=>Array.from({length:n},(_,i)=>{const a=(i+.5)*2*Math.PI/n;return [cx+r*Math.cos(a),cy+r*Math.sin(a),at]}),out=(n,up)=>Array.from({length:n},(_,i)=>{const a=(i+.5)*2*Math.PI/n,l=Math.hypot(1,up);return [Math.cos(a)/l,Math.sin(a)/l,up/l]});
  const band=(a,b2,na,nb)=>{for(let i=0;i<a.length;i++){const j=(i+1)%a.length;face(o,[a[i],a[j],b2[j],b2[i]],c,mat,1,[na[i],na[j],nb[j],nb[i]])}};
  const flat=(pts,up)=>face(o,pts,c,mat,1,pts.map(()=>[0,0,up]));
  if(b.shape==='soft'){
   const r=Math.min(b.r??1,b.w/2-.01,b.h/2-.01,(top-z)/2-.01),n=3,loop=(inset,at)=>{const q=Math.max(.01,r-inset),pts=[];for(const [x,y,a] of [[b.x+b.w-r,b.y+b.h-r,0],[b.x+r,b.y+b.h-r,1],[b.x+r,b.y+r,2],[b.x+b.w-r,b.y+r,3]])for(let i=0;i<=n;i++){const u=(a+i/n)*Math.PI/2;pts.push([x+q*Math.cos(u),y+q*Math.sin(u),at])}return pts},dir=up=>{const pts=[];for(let a=0;a<4;a++)for(let i=0;i<=n;i++){const u=(a+i/n)*Math.PI/2,l=Math.hypot(1,up);pts.push([Math.cos(u)/l,Math.sin(u)/l,up/l])}return pts};
   const rows=[[r*.9,z,-3],[r*.3,z+r*.35,-.8],[0,z+r,0],[0,top-r,0],[r*.3,top-r*.35,.8],[r*.9,top,3]];
   for(let i=1;i<rows.length;i++){const A=rows[i-1],B=rows[i];band(loop(A[0],A[1]),loop(B[0],B[1]),dir(A[2]),dir(B[2]))}
   flat(loop(r*.9,top),1);if(z>3)flat(loop(r*.9,z),-1);return;
  }
  if(b.shape==='car'){
   for(const f of root.City3D.carMesh({model:'compact',color:'#c99a3b'},true)){const q=f.color==='#31556a'||f.color==='#386b80'?4:f.color==='#c99a3b'?5:0;face(o,f.pts.map(([x,y,h])=>[cx-y,cy+x,h+top]),f.color,q,.9,f.normals?.map(([x,y,h])=>[-y,x,h]))}
   return;
  }
  const n=rad>2.4?20:rad>.8?12:7;
  if(b.shape==='ball'){
   const m=rad>1.2?10:7,k=rad>1.2?6:4;for(let j=0;j<k;j++){const a=-Math.PI/2+j*Math.PI/k,q=a+Math.PI/k,A=ringOf(m,rad*Math.cos(a),cy*0+(z+top)/2+rad*Math.sin(a)),B=ringOf(m,rad*Math.cos(q),(z+top)/2+rad*Math.sin(q));band(A,B,out(m,Math.tan(Math.max(-1.4,a))),out(m,Math.tan(Math.min(1.4,q))))}return;
  }
  if(b.shape==='cone'){const up=mat===7||z>12?.5:-.25,low=z>12?rad:rad*.72,high=z>12?rad*.45:rad,A=ringOf(n,low,z),B=ringOf(n,high,top);band(A,B,out(n,up),out(n,up));flat(B,1);return}
  if(b.shape==='tyre'){const r=.5,rows=[[2.6,z+.3],[rad-r,z],[rad,z+r],[rad,top-r],[rad-r,top],[2.6,top-.3]];for(let i=1;i<rows.length;i++)band(ringOf(18,...rows[i-1]),ringOf(18,...rows[i]),out(18,i<2?-3:i>4?3:0),out(18,i<2?-3:i>3?3:0));return}
  band(ringOf(n,rad,z),ringOf(n,rad,top),out(n,0),out(n,0));flat(ringOf(n,rad,top),1);if(z>12)flat(ringOf(n,rad,z),-1);
 }
 function roomDecor(o,s){
  const wall=s.boxes.find(b=>b.exit)||{x:0,y:250,w:300,height:85},H=wall.height,X=wall.x+10,R=wall.x+wall.w-10,B=wall.y,Y=(s.boxes.find(b=>!b.furniture&&!b.exit)?.y??0)+10,small=/^r\d+$/.test(s.room),base=small?.9:4;
  face(o,[[X-10,Y-10,H],[R+10,Y-10,H],[R+10,B+10,H],[X-10,B+10,H]],s.room==='r10'?'#2a2736':small?'#fffaf0':'#e4e0d5',0,small?1.18:1);
  const bay=(R-X)/Math.max(1,Math.round((R-X)/38));
  if(small){for(let x=X+bay/2;x<R-8;x+=bay)for(let y=Y+18;y<B-8;y+=34){const r=3.2,n=14,disc=(r,z,c,m)=>face(o,Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n),z]),c,m);disc(r+.5,H-.05,'#c9c5b8',0);disc(r,H-.12,'#fff4d6',7)}}
  else for(const x of [50,130,210])for(const y of [50,120,190]){box(o,x-1,y-1,42,17,H-1,H-.1,'#b9b6ac');face(o,[[x,y,H-1.1],[x+40,y,H-1.1],[x+40,y+15,H-1.1],[x,y+15,H-1.1]],'#fff4d6',7)}
  for(const q of [[X,Y,R-X,small?.3:1],[X,B-(small?.3:1),R-X,small?.3:1],[X,Y,small?.3:1,B-Y],[R-(small?.3:1),Y,small?.3:1,B-Y]])box(o,...q,0,base,'#ece6d8');
  if(small){
   const k=+s.room.slice(1),wood=[0,1,2,4,8,11].includes(k),tone=[['#a87d55','#9a7049','#b0875d'],['#8a6242','#7d5839','#936a48'],['#b08a60','#a37d54','#ba946a'],['#d6d8d2','#c9ccc6','#dddfd9'],['#8a6d52','#7e6249','#937659'],['#3c4449','#42494e','#394145'],['#dde4e2','#d3dbd8','#e3e9e7'],['#8b8b86','#84847f','#90908b'],['#7d5a3e','#735237','#886446'],['#e4dccb','#d3c7b0','#ece5d6'],['#22242e','#1c1e27','#282b36'],['#8f6a48','#835f3f','#9a7552'],['#e6e8e5','#dcdfdc','#eceeeb'],['#f4e9dc','#f0c9cf','#f7eee2']][k];
   // Plank or tile floor in real sizes.
   quad(o,X,Y,R-X,B-Y,['#6f5036','#593e29','#7a5b3c','#b3b6af','#5b4532','#2c3236','#bcc6c3','#6f6f6b','#553c28','#b3a68e','#14151b','#60452e','#c6cac7','#d8c3b4'][k],0,.03);
   if(wood)for(let x=X,i=0;x<R;x+=2.6,i++)for(let y=Y-(i*7%16);y<B;y+=18){const a=Math.max(Y,y),b=Math.min(B,y+17.9),w=Math.min(2.52,R-x);if(b>a)quad(o,x,a,w,b-a,tone[(i*5+Math.round(y)*3)%3<0?0:(i*5+Math.abs(Math.round(y))*3)%3],16,.05)}
   else for(let x=X,i=0;x<R-.1;x+=8,i++)for(let y=Y,j=0;y<B-.1;y+=8,j++)quad(o,x+.06,y+.06,Math.min(7.88,R-x),Math.min(7.88,B-y),tone[(i*3+j*5)%3],0,.05);
   const paint=['#d9c6a0','#c98f6b','#b9c7ae','#eee8d8','#c9d2d4','#8c9a9c','#e4efea','#b7ab97','#dfe6e2','#efe3cb','#2b2540','#c7b493','#f2f3ef','#fbeee6'][k],low=['#c9b287','#4f3526','#a3b295','#4f8f95','#8f9fa6','#3c4b50','#8fbfc0','#6b6a63','#1f5560','#7a2f38','#17141f','#5b3f2b','#c9d6d8','#9bd3c8'][k],panel=k===1?13:k===7||k===5?16:11;
   for(const [z,top,c,d] of [[0,panel,low,.16],[panel,panel+.7,k===1?'#6d4c36':'#efe8d8',.4],[panel+.7,H,paint,.1]]){
    face(o,[[X,Y+d,z],[R,Y+d,z],[R,Y+d,top],[X,Y+d,top]],c,0,1.28,Array(4).fill([0,1,0]));face(o,[[X,B-d,z],[R,B-d,z],[R,B-d,top],[X,B-d,top]],c,0,1,Array(4).fill([0,-1,0]));
    face(o,[[X+d,Y,z],[X+d,B,z],[X+d,B,top],[X+d,Y,top]],c,0,1,Array(4).fill([1,0,0]));face(o,[[R-d,Y,z],[R-d,B,z],[R-d,B,top],[R-d,Y,top]],c,0,1,Array(4).fill([-1,0,0]))}
   for(const q of [[X,Y,R-X,.9],[X,B-.9,R-X,.9],[X,Y,.9,B-Y],[R-.9,Y,.9,B-Y]])box(o,...q,H-1.3,H-.02,k===10?'#4a3f66':'#f4f0e4');
   // The same sign as outside hangs on the back wall.
   if(s.shop>=0){const a=150-15,z=H-8.4,t=(x,v)=>[(x-a)/30,(s.shop+1-v)/32,0];box(o,a-.6,Y+.12,31.2,.7,z-.6,z+7.2,'#292f34',5);face(o,[[a,Y+.9,z],[a+30,Y+.9,z],[a+30,Y+.9,z+6.6],[a,Y+.9,z+6.6]],'#ffffff',10,1,[t(a,0),t(a+30,0),t(a+30,1),t(a,1)])}
   // Entrance door with frame, handle and mat.
   box(o,142.6,B-.8,14.8,.8,0,27,'#efe8d8');box(o,143.8,B-1.1,12.4,.5,0,25.6,k===3||k===1||k>7?'#31556a':'#8a5f3e',k===3||k===1||k>7?4:16);box(o,154.2,B-1.8,.5,.9,12,13.8,'#c9a24a',5);quad(o,143,B-10,14,7,'#4a4038',15,.12);box(o,147,B-.95,6,.3,28.4,30.4,'#2e9b62',7);
   const night=s.daylight!==undefined&&s.daylight<.3,day=night?['#16233c','#22304a']:['#9fd0ea','#d9edf2'],curtain=['#b9624e','#3f6f6a','#6f8f8b','#c8594f','#7f8f98','#3c4b50','#9fd0cc','#6b6a63','#1f5560','#852b36','#3a2b55','#a5683b','#b9ccd0','#f0b9c2'][k];
   // Windows on the side walls: sky, skyline, frame, sill and curtains.
   if(k!==3&&k!==5&&k!==10)for(const [x,n] of k>7||k===6||k===1||k===2||k===4?[[X,1]]:[[X,1],[R,-1]])for(let y=Y+(B-Y)*.52,i=0;i<(B-Y>150?2:1);i++,y+=36){
    const at=d=>x+n*d,pane=(y0,y1,z0,z1,c,d,m=7)=>face(o,[[at(d),y0,z0],[at(d),y1,z0],[at(d),y1,z1],[at(d),y0,z1]],c,m,1,Array(4).fill([n,0,0])),bar=(y0,y1,z0,z1,d=.9,c='#f6f3ea')=>box(o,Math.min(at(0),at(d)),y0,d,y1-y0,z0,z1,c);
    pane(y,y+20,12,18,day[1],.5);pane(y,y+20,18,26,day[0],.5);for(let u=0;u<6;u++){const h=14+Math.abs(Math.sin(u*3.7+k+i))*6;pane(y+u*3.4,y+u*3.4+2.9,12,h,night?'#101a2b':'#a9bcc4',.55);if(night)pane(y+u*3.4+.8,y+u*3.4+1.5,13,h-1,'#e9b765',.6)}
    for(const u of [-.6,9.6,20])bar(y+u,y+u+.8,11.4,26.6);for(const z of [11.4,19,26])bar(y-.6,y+20.8,z,z+.7);bar(y-1.4,y+21.6,10.7,11.4,2);
    if(k!==7){bar(y-4.5,y+24.5,28,28.5,1.8,'#8a7a5a');for(const q of [-4,19.6])for(let u=0;u<4;u++)bar(y+q+u*1.15,y+q+u*1.15+1,2,28,1.1+(u%2)*.5,curtain)}
   }
   // Pictures, clock and a rug where people sit.
   const art=['#c9774f','#3f7d86','#7a5f8c','#5f8a4f','#a94f5d','#3b5f8f','#4f8f95','#b5862f'];
   if(k<7&&k!==3)for(const [u,w,h] of [[.4,9,7],[.52,6,8],[.62,8,6]]){const x=X+(R-X)*u;if(k===1||k===4||k===6&&u>.5||k===2&&u<.5)continue;const z=k===0||k===2?14:17;box(o,x,Y+.15,w,.5,z,z+h,'#3a2f27',16);box(o,x+.6,Y+.6,w-1.2,.1,z+.6,z+h-.6,'#efe7d3');box(o,x+1.2,Y+.7,w*.4,.05,z+1.3,z+h*.62,art[(k+w)%8]);box(o,x+w*.45,Y+.7,w*.34,.05,z+h*.35,z+h-1.3,art[(k+w+3)%8])}
   {const cx=R-.5,cy=B-14,z=24,disc=(r,d,c)=>face(o,Array.from({length:18},(_,i)=>[cx-d,cy+r*Math.cos(i*Math.PI/9),z+r*Math.sin(i*Math.PI/9)]),c,0,1,Array(18).fill([-1,0,0]));disc(2.2,0,'#2b3438');disc(1.95,.06,'#f8f5ea');for(const [a,l] of [[1,1.1],[2.6,1.6]])face(o,[[cx-.1,cy-.1,z],[cx-.1,cy+.1,z],[cx-.1,cy+l*Math.cos(a),z+l*Math.sin(a)]],'#1d2529')}
   const rug=(x,y,w,h,c,e)=>{quad(o,x,y,w,h,c,15,.1);quad(o,x+1.2,y+1.2,w-2.4,h-2.4,e,15,.12);quad(o,x+2,y+2,w-4,h-4,c,15,.14);for(let i=0;i<4;i++)quad(o,x+5+i*(w-10)/4,y+h/2-2,(w-10)/4-2,4,e,15,.16)};
   if(k===0)rug(R-46,B-36,38,25,'#7b3f44','#d9bd8a');if(k===2)rug(X+15,B-50,30,26,'#3f5f72','#d8cfb8');
   return;
  }
  if(s.room!=='bank')return;
  for(let i=0;i<14;i++)for(let j=0;j<12;j++)quad(o,10+i*20,10+j*20,20,20,(i+j)%2?'#cbc4b5':'#b3aca0',0,.05);
  quad(o,132,74,36,174,'#6f2a30',0,.1);for(const x of [133.5,165])quad(o,x,74,1.5,174,'#c39a55',0,.13);
  for(const y of [26,86,146,206])for(const x of [10,287]){box(o,x,y,3,11,0,78,'#e7e0d0',3);box(o,x-(x>100?1:0),y-1.5,4,14,76,82,'#d9d0bc',3);box(o,x-(x>100?1:0),y-1.5,4,14,0,5,'#b9b09e',3)}
  for(const x of [30,92,196,258])box(o,x,10,11,3,0,80,'#e7e0d0',3);
  for(const left of [44,210])for(let i=0;i<6;i++)for(let j=0;j<6;j++){const x=left+i*7.6,z=24+j*7;box(o,x,10,7,1.4,z,z+6.4,(i+j)%3?'#8d989d':'#7c878d',5);box(o,x+2.9,11.4,1.2,.3,z+2.6,z+3.6,'#d4a84f',5)}
  const open=s.boxes.some(b=>b.furniture&&b.w===6&&b.h===53),at=(r,a,d)=>open?[117.1+d,70+r*Math.cos(a),29+r*Math.sin(a)]:[150+r*Math.cos(a),44.1+d,29+r*Math.sin(a)];
  if(open){
   // Lit strong room with shelves full of gold bars.
   for(const z of [13,24,35]){box(o,119,34.1,62,1.6,z-.9,z,'#9aa5aa',5);if(z>13)for(let i=0;i<9;i++)box(o,121+i*6.6,34.2,5,1.5,z,z+2.2+(i*z%3)*1.7,'#e2b23e',5)}
   box(o,121,34.3,58,.8,46,46.8,'#fff2c8',7);
  }
  // Waiting benches, rope stands along the carpet and two plants.
  for(const x of [13,273])for(let i=0;i<3;i++)quad(o,x,110+i*14,14,12,'#6f2a30',0,.12);
  for(const x of [128,172])for(const y of [150,186]){polygonColumn(o,x,y,0,1.7,.8,'#b98d3f',10);polygonColumn(o,x,y,.8,.45,15,'#c39a55',8);polygonColumn(o,x,y,15.6,.95,1.4,'#d9b25f',8)}
  for(const x of [128,172])for(let i=0;i<8;i++){const a=i/8,b=(i+1)/8,z=t=>14.4-5*Math.sin(Math.PI*t);face(o,[[x-.35,150+36*a,z(a)],[x+.35,150+36*a,z(a)],[x+.35,150+36*b,z(b)],[x-.35,150+36*b,z(b)]],'#8c2330');face(o,[[x,150+36*a,z(a)-.6],[x,150+36*b,z(b)-.6],[x,150+36*b,z(b)+.4],[x,150+36*a,z(a)+.4]],'#8c2330')}
  const disc=(r,d,c,m,n=28)=>face(o,Array.from({length:n},(_,i)=>at(r,i*2*Math.PI/n,d)),c,m);
  const collar=(r,d,D,c)=>{for(let i=0;i<28;i++){const a=i*Math.PI/14,b=a+Math.PI/14;face(o,[at(r,a,d),at(r,b,d),at(r,b,D),at(r,a,D)],c,5)}};
  collar(17.2,0,2.6,'#6f7b82');disc(17.2,2.6,'#a9b3b7',5);disc(14.6,2.75,'#5d6a72',5);disc(13.9,2.9,'#8f9aa0',5);disc(4.4,3.1,'#c39a55',5,16);
  for(let i=0;i<12;i++){const a=i*Math.PI/6,p=at(15.9,a,2.8);ellipse(o,p,1,open,'#d9dee0')}
  for(let i=0;i<5;i++){const a=i*Math.PI*.4+.3,b=.09;face(o,[at(1,a-b*3,4.4),at(9.4,a-b*.6,4.4),at(9.4,a+b*.6,4.4),at(1,a+b*3,4.4)],'#dfe4e6',5);ellipse(o,at(9.6,a,4.5),1.1,open,'#b9853a')}
  function ellipse(o,p,r,side,c){face(o,Array.from({length:8},(_,i)=>{const a=i*Math.PI/4,u=r*Math.cos(a),v=r*Math.sin(a);return side?[p[0]+.2,p[1]+u,p[2]+v]:[p[0]+u,p[1]+.2,p[2]+v]}),c,5)}
 }
 // A clipped hedge is never quite straight: its outline swells and dips with the leaves.
 function hedge(o,x,y,X,Y){
  const len=Math.hypot(X-x,Y-y),n=Math.ceil(len/(coarse?9:6.5)),at=i=>{const t=i/n,a=Math.sin(i*12.9+x+y)*.5+.5,b=Math.sin(i*7.7+X)*.5+.5;return {p:[x+(X-x)*t,y+(Y-y)*t,3.6+.25*b],r:2.05+.45*a}};
  const cells=Array.from({length:n+1},(_,i)=>at(i));
    const wide=Y>y+1?[1,0]:[0,1],shape=[[-.98,0],[-1.08,.6],[-.8,1.12],[0,1.3],[.8,1.12],[1.08,.6],[.98,0]];
  for(let i=1;i<=n;i++)for(let j=1;j<shape.length;j++){
   const v=(q,[a,h])=>[q.p[0]+wide[0]*a*q.r,q.p[1]+wide[1]*a*q.r,h*5.4*(q.r/2.3)],m=([a,h])=>{const l=Math.hypot(a,h*.7);return [wide[0]*a/l,wide[1]*a/l,h*.7/l]},a=cells[i-1],b=cells[i],s=shape[j-1],t=shape[j];
   face(o,[v(a,s),v(b,s),v(b,t),v(a,t)],i%2?'#527a48':'#4c7343',6,1,[m(s),m(s),m(t),m(t)]);
  }
 }
 function growing(){return {data:new Float32Array(1<<19),length:0,push(...v){
  if(this.length+v.length>this.data.length){const more=new Float32Array(this.data.length*2);more.set(this.data);this.data=more}
  for(let i=0;i<v.length;i++)this.data[this.length++]=v[i];
 }}}
 // The whole city in 28 instead of 40 bytes per corner: exact positions, colours in
 // 16 bits and normals as half floats.
 const COMPACT=28;
 function compact(v){
  const n=v.length/10,out=new ArrayBuffer(n*COMPACT),f=new Float32Array(out),h=new Uint16Array(out),one=new Float32Array(1),bits=new Uint32Array(one.buffer);
  const half=x=>{one[0]=x;const b=bits[0],s=b>>>16&32768,e=(b>>>23&255)-112;return e<=0?s:e>30?s|31743:s|e<<10|b>>>13&1023};
  for(let i=0,a=0,p=0,q=6;i<n;i++,a+=10,p+=7,q+=14){
   f[p]=v[a];f[p+1]=v[a+1];f[p+2]=v[a+2];
   h[q]=v[a+3]*65535+.5;h[q+1]=v[a+4]*65535+.5;h[q+2]=v[a+5]*65535+.5;h[q+3]=v[a+6];
   h[q+4]=half(v[a+7]);h[q+5]=half(v[a+8]);h[q+6]=half(v[a+9]);
  }
  return out;
 }
 function bindStatic(buffer=staticBuffer){
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(let i=0;i<4;i++)gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,COMPACT,0);gl.vertexAttribPointer(1,3,gl.UNSIGNED_SHORT,true,COMPACT,12);
  gl.vertexAttribPointer(2,1,gl.UNSIGNED_SHORT,false,COMPACT,18);gl.vertexAttribPointer(3,3,gl.HALF_FLOAT,false,COMPACT,20);
 }
 function staticScene(s,ranges=null){
  const o=growing(),mark=(start,x,y,r,far=0)=>{if(ranges)ranges.push({start,end:o.length/10,x,y,r,far})};
  if(s.inside){quad(o,0,0,300,260,'#a28a70',2);quad(o,104,104,96,88,'#355960',0,.04);roomDecor(o,s)}else{
   landscape(o,mark);
   streetGrid(o,mark,s.boxes);lawns(o,mark,s);cityEdge(o,mark);coast(o,mark);bridge(o,mark);quarter(o,mark);
   for(const g of s.gardens||[]){quad(o,g.x,g.y,g.w,g.h,'#699456',6,.06);quad(o,g.x+g.w/2-5,g.y,10,125,'#c9bd9e',2,.08);hedge(o,g.x+1.5,g.y,g.x+1.5,g.y+g.h);hedge(o,g.x+g.w-1.5,g.y,g.x+g.w-1.5,g.y+g.h);hedge(o,g.x+1.5,g.y+g.h-1.5,g.x+g.w-1.5,g.y+g.h-1.5);for(const [u,v] of [[1.5,1],[g.w-1.5,1],[1.5,g.h-1.5],[g.w-1.5,g.h-1.5]])pipe(o,[0,3,5.2,6.4,6.9].map(z=>[g.x+u,g.y+v,z]),[2.3,2.5,2.35,1.5,.2],'#4f7745',6,10)}
   for(const p of s.pools||[]){quad(o,p.x-8,p.y-8,p.w+16,p.h+16,'#c1c4bc',2,.08);quad(o,p.x,p.y,p.w,p.h,'#2e8b9b',4,.12)}
  }
  for(const b of s.boxes){
   const start=o.length/10;
   const later=[];if(!s.inside&&!b.furniture)architecture(o,b,ranges?f=>later.push(f):null);
   else if(b.furniture)furniturePart(o,b);
   else box(o,b.x,b.y,b.w,b.h,b.z0||0,b.height||95,b.color||'#a7aaa3',3);
   if(ranges&&!s.inside){
    const at={x:b.x+b.w/2,y:b.y+b.h/2,r:Math.hypot(b.w,b.h)*.5+17},next=o.length/10;ranges.push({start,end:next,...at});
    // Railings, signs and awnings are separate, so distant ones cost nothing.
    for(const f of later)f();if(o.length/10>next)ranges.push({start:next,end:o.length/10,...at,far:coarse?420:620});
   }
  }
  if(!s.inside){const scenery=dynamicScene({...s,sprites:s.sprites.filter(p=>p.kind==='palm'||p.kind==='tree'||p.kind==='lamp'),routePoints:[],time:0},true);for(const v of scenery)o.push(v)}
  return o.data.subarray(0,o.length);
 }
 function polygonColumn(o,x,y,z,r,h,c,n=8){const top=[],bottom=[];for(let i=0;i<n;i++){const a=i*2*Math.PI/n;top.push([x+Math.cos(a)*r,y+Math.sin(a)*r,z+h]);bottom.push([x+Math.cos(a)*r,y+Math.sin(a)*r,z]);}face(o,top,c);for(let i=0;i<n;i++)face(o,[bottom[i],bottom[(i+1)%n],top[(i+1)%n],top[i]],c)}
 function crown(o,x,y,z,r,c){const n=8;for(let ring=0;ring<3;ring++){const a=-Math.PI/2+ring*Math.PI/3,b=a+Math.PI/3;for(let i=0;i<n;i++){const u=i*Math.PI*2/n,v=(i+1)*Math.PI*2/n;face(o,[[x+Math.cos(u)*Math.cos(a)*r,y+Math.sin(u)*Math.cos(a)*r,z+Math.sin(a)*r],[x+Math.cos(v)*Math.cos(a)*r,y+Math.sin(v)*Math.cos(a)*r,z+Math.sin(a)*r],[x+Math.cos(v)*Math.cos(b)*r,y+Math.sin(v)*Math.cos(b)*r,z+Math.sin(b)*r],[x+Math.cos(u)*Math.cos(b)*r,y+Math.sin(u)*Math.cos(b)*r,z+Math.sin(b)*r]],c,6)}}}
 // Vertices go straight into one growing typed array instead of a new list per frame.
 // pen.rest: where a vertex sits on the unposed body, four short numbers each.
 const pen={data:new Float32Array(1<<18),rest:new Int16Array(1<<17),length:0,push(...v){
  if(this.length+v.length>this.data.length){const more=new Float32Array(this.data.length*2);more.set(this.data);this.data=more}
  for(let i=0;i<v.length;i++)this.data[this.length++]=v[i];
 }};
 function reserveRest(n){if(n>pen.rest.length){const more=new Int16Array(Math.max(n,pen.rest.length*2));more.set(pen.rest);pen.rest=more}}
 function reserve(n){if(pen.length+n>pen.data.length){const more=new Float32Array(Math.max(pen.data.length*2,pen.length+n));more.set(pen.data);pen.data=more}}
 // People further away keep their pose for a few hundredths of a second. Their
 // position and direction still change on every frame, so they never stutter.
 const poses=new Map();let posesSwept=0;
 // Skin, hair, cloth and weapons have their own surfaces. Soft folds, darker hollows
 // and warmer cheeks are part of the vertex colours, so they move with the body.
 function paintBody(out,mesh,detail,plain=false){
  for(const f of mesh){
   const mat=f.mat??(f.color===mesh.skin?13:f.color===mesh.hair?14:15),base=rgb(f.color),light=(.84+Math.min(1.2,f.light)*.14)*(f.tone||1);
   const shadeAt=mat===15&&detail&&!plain?([x,y,z])=>.95+.055*Math.sin(z*1.9+y*1.15+1.7*Math.sin(x*1.3+z*.62))-(Math.abs(y)<.7&&z<9.4?.2:0)-(z>8.6&&z<9.7?.07:0):
    mat===13&&detail&&!plain?([x,y,z])=>z>18.1&&z<19.9&&x<1.5?.8:1:null;
   for(let i=1;i<f.pts.length-1;i++)for(const j of [0,i,i+1]){
    const p=f.pts[j],n=f.normals?f.normals[j]:zeroNormal,k=shadeAt?light*shadeAt(p):light,c=f.cols?f.cols[j]:base;
    out.push(p[0],p[1],p[2],Math.min(1,c[0]*k),Math.min(1,c[1]*k),Math.min(1,c[2]*k),mat,n[0],n[1],n[2]);
   }
  }
 }
 // Same vertices as paintBody, written straight into one buffer of the right size.
 function packBody(mesh,detail,person=0){
  let count=0;for(const f of mesh)count+=(f.pts.length-2)*3;
  const to=new Float32Array(count*10),rest=new Int16Array(count*4),mark=1+person%7;let w=0;
  for(const f of mesh){
   const mat=f.mat??(f.color===mesh.skin?13:f.color===mesh.hair?14:15),base=rgb(f.color),light=(.84+Math.min(1.2,f.light)*.14)*(f.tone||1),pts=f.pts,cloth=mat===15&&detail,skin=mat===13&&detail,start=w;
   for(let i=1;i<pts.length-1;i++)for(let v=0;v<3;v++){
    const j=v?i+v-1:0;
    // Corner already written by the previous triangle of this fan.
    const k4=w/10*4;if(i>1&&v<2){to.copyWithin(w,v?w-20:start,v?w-10:start+10);rest.copyWithin(k4,v?k4-8:start/10*4,v?k4-4:start/10*4+4);w+=10;continue}
    const own=(f.rest||pts)[j];rest[k4]=own[0]*400;rest[k4+1]=own[1]*400;rest[k4+2]=own[2]*400;rest[k4+3]=mark*400;
    const p=pts[j],c=f.cols?f.cols[j]:base,x=p[0],y=p[1],z=p[2];let n=f.normals?f.normals[j]:zeroNormal,k=light;
    if(cloth&&f.normals){
     // Creases gather at the waist, in the armpits, at elbows and knees.
     const deep=.1+.17*Math.exp(-(((z-10.6)/1.9)**2))+.13*Math.exp(-(((z-15.6)/1.8)**2))+.14*Math.exp(-(((z-5.4)/1.3)**2)),w=z*2.5+Math.abs(y)*1.5+1.3*Math.sin(y*1.7+x*.9),q=deep*Math.cos(w),a=n[0]+q*.5*Math.cos(y*2.1),b=n[1]+q*(y<0?-.6:.6),e=n[2]+q,l=Math.sqrt(a*a+b*b+e*e)||1;
     n=[a/l,b/l,e/l];k*=1+.28*deep*Math.sin(w);
    }
    if(cloth)k*=.95+.055*Math.sin(z*1.9+y*1.15+1.7*Math.sin(x*1.3+z*.62))-(Math.abs(y)<.7&&z<9.4?.2:0)-(z>8.6&&z<9.7?.07:0);
    else if(skin&&z>18.1&&z<19.9&&x<1.5)k*=.8;
    to[w]=x;to[w+1]=y;to[w+2]=z;to[w+3]=Math.min(1,c[0]*k);to[w+4]=Math.min(1,c[1]*k);to[w+5]=Math.min(1,c[2]*k);to[w+6]=mat;to[w+7]=n[0];to[w+8]=n[1];to[w+9]=n[2];w+=10;
   }
  }
  to.rest=rest;return to;
 }
 let poseFrame=-1,poseBudget=0;
 function personPose(p,d,s){
  const detail=p.own||d<(coarse?14:22)+(coarse?16:24)*(s.detail??1)?true:d<100+80*(s.detail??1)?'mid':false,id=p.own||p.officer?null:p.look!==undefined?'n'+p.look:p.id?'p'+p.id:null;
  const state=id===null?'':[detail,p.down,p.down?Math.round((p.fall??1)*14):0,p.swimming,p.walking,p.firing,p.punching,p.jumping,p.heldWeapon?.name,p.color,p.sitting,p.phone,p.bag,p.speechUntil>s.time,Math.round((p.depth||0)*20)].join();
  if(poseFrame!==s.time){poseFrame=s.time;poseBudget=5}
  const still=p.walking===false&&!p.firing&&!p.punching&&!p.down&&!p.swimming&&!p.jumping,hold=still?d<70?.045:.12:d<55?.012:d<120?.018:d<200?.034:.06,old=id===null?null:poses.get(id);
  if(old&&old.state===state&&s.time>=old.time&&(s.time-old.time<hold||d>70&&poseBudget<=0&&s.time-old.time<.1)){old.used=s.time;return old.data}
  if(d>70)poseBudget--;
  const data=packBody(root.City3D.personMesh(p,s.time,detail),detail,Math.abs(Math.floor(p.look||0)));
  if(id!==null){
   poses.set(id,{state,time:s.time,used:s.time,data});
   if(Math.abs(s.time-posesSwept)>5){posesSwept=s.time;for(const [k,v] of poses)if(Math.abs(s.time-v.used)>5)poses.delete(k)}
  }
  return data;
 }
 function personScene(o,p,d,s){
  const mesh=p.props?packBody(root.City3D.propMesh(p.props,d<150),true,0):personPose(p,d,s),size=root.City3D.PERSON,a=p.a||0,ca=Math.cos(a),sa=Math.sin(a);
  const lift=(p.altitude||0)+(root.City3D.kerbHeight&&!p.props&&!s.inside&&!(p.altitude>.9)?root.City3D.kerbHeight(p.x,p.y):0);
  const fast=o===pen;if(fast)reserve(mesh.length);
  const to=fast?pen.data:new Float32Array(mesh.length);let k=fast?pen.length:0;
  for(let i=0;i<mesh.length;i+=10,k+=10){
   const x=mesh[i]*size,z=mesh[i+2]*size,y=mesh[i+1]*size;
   to[k]=p.x+x*ca-y*sa;to[k+1]=p.y+x*sa+y*ca;to[k+2]=z+lift;
   to[k+3]=mesh[i+3];to[k+4]=mesh[i+4];to[k+5]=mesh[i+5];to[k+6]=mesh[i+6];
   to[k+7]=mesh[i+7]*ca-mesh[i+8]*sa;to[k+8]=mesh[i+7]*sa+mesh[i+8]*ca;to[k+9]=mesh[i+9];
  }
  if(fast){const at=pen.length/10*4;reserveRest(k/10*4);pen.rest.set(mesh.rest,at);pen.length=k}else for(const v of to)o.push(v);
 }
 // A planted palm: root ball with grass, ringed trunk, feathered fronds.
 // Everything but the crown uses a material below 6 (only the crown sways).
 function palmTree(o,p,time){
  const lx=p.leanX||0,ly=p.leanY||0,crown=p.crown||1,n=12,H=root.City3D?.palmHeight(p)??82,up0=H-49,royal=Math.floor(H*7)%3===0;
  const ring=(z,r,cx=p.x,cy=p.y)=>Array.from({length:n},(_,i)=>{const a=i*Math.PI*2/n;return [cx+r*Math.cos(a),cy+r*Math.sin(a),z]});
  const around=Array.from({length:n},(_,i)=>[Math.cos(i*Math.PI*2/n),Math.sin(i*Math.PI*2/n),.12]);
  const wrap=(a,b,color,light=1,smooth=true)=>{for(let i=0;i<n;i++){const j=(i+1)%n;face(o,[a[i],a[j],b[j],b[i]],color,0,light,smooth?[around[i],around[j],around[j],around[i]]:null)}};
  // The root ball pushes straight out of lawn or sand, with grass around it.
  wrap(ring(-.1,3),ring(.45,2.35),'#6b5539');wrap(ring(.45,2.35),ring(1.15,1.95),'#75603f');
  for(let i=0;i<14;i++){const a=i*.4488,b=a+.16,q=(t,r,z)=>[p.x+r*Math.cos(t),p.y+r*Math.sin(t),z];face(o,[q(a,1.9,1.3),q(b,1.9,1.3),q(b+.1,3.3+(i%3)*.35,.02),q(a+.06,3.3+(i%3)*.35,.02)],i%2?'#5f4a31':'#7d6644',0,1,[[0,0,1],[0,0,1],[0,0,1],[0,0,1]])}
  for(let i=0;i<22;i++){
   const a=i*2.399963,r=2.3+(i%5)*.3,x=p.x+r*Math.cos(a),y=p.y+r*Math.sin(a),h=1+.8*((i*7)%5)/5,u=Math.cos(a*3.1)*.34,v=Math.sin(a*3.1)*.34;
   face(o,[[x-u,y-v,0],[x+u,y+v,0],[x+v*.9,y-u*.9,.3+h]],['#4f7a35','#6a9440','#3f6a33'][i%3],0,1,[[0,0,1],[0,0,1],[0,0,1]]);
  }
  // Trunk with leaf scars: every section flares slightly over the one below.
  // Royal palms are smooth and pale with a slight swelling instead.
  const sections=royal?16:26,at=t=>t*(.7+.3*t),radius=royal?t=>1.75-.75*t+.42*Math.sin(Math.PI*Math.min(1,t*1.5))+.7*Math.exp(-t*18):t=>1.58-.55*t+.92*Math.exp(-t*18);
  for(let k=0;k<sections;k++){
   const a=k/sections,b=(k+1)/sections,low=ring(H*a,radius(a)*.985,p.x+lx*at(a),p.y+ly*at(a)),high=ring(H*b,radius(b)*1.045,p.x+lx*at(b),p.y+ly*at(b));
   if(royal){wrap(ring(H*a,radius(a),p.x+lx*at(a),p.y+ly*at(a)),ring(H*b,radius(b),p.x+lx*at(b),p.y+ly*at(b)),k%4===3?'#8d7c61':'#a3906f',.95+.07*((k*5)%4)/4);continue}
   wrap(low,high,k%2?'#8f7350':'#7c6141',.94+.1*((k*5)%4)/4);
   wrap(high,ring(H*b,radius(b)*.985,p.x+lx*at(b),p.y+ly*at(b)),'#553f29',1,false);
  }
  const X=p.x+lx,Y=p.y+ly;
  // Fibrous crown shaft, a few coconuts and old, dry fronds hanging at the trunk.
  const spot=(r,a,z)=>[X+r*Math.cos(a)*crown,Y+r*Math.sin(a)*crown,z+up0];
  if(royal)for(let i=0;i<10;i++){const a=i*Math.PI/5,b=a+Math.PI/5;face(o,[spot(1.02,a,41.5),spot(1.02,b,41.5),spot(1.32,b,43.4),spot(1.32,a,43.4)],i%2?'#7fa052':'#739549',6);face(o,[spot(1.32,a,43.4),spot(1.32,b,43.4),spot(.95,b,50),spot(.95,a,50)],i%2?'#86a758':'#7a9c4f',6)}
  if(!royal)for(let i=0;i<8;i++){const a=i*Math.PI/4,b=a+Math.PI/4;face(o,[spot(1.05,a,46.6),spot(1.05,b,46.6),spot(1.5,b,49.6),spot(1.5,a,49.6)],i%2?'#8a7a4d':'#76693f',6);face(o,[spot(1.5,a,49.6),spot(1.5,b,49.6),spot(.3,b,52.2),spot(.3,a,52.2)],'#7f9148',6)}
  for(let i=0;i<(royal?0:6);i++){
   const a=i*1.256+.4,c=spot(1.75,a,46.9-(i%2)*.7),r=.82*crown;
   const pole=z=>[c[0],c[1],c[2]+z],eq=Array.from({length:6},(_,k)=>[c[0]+r*Math.cos(k*Math.PI/3),c[1]+r*Math.sin(k*Math.PI/3),c[2]]);
   for(let k=0;k<6;k++){const e=eq[k],f=eq[(k+1)%6];face(o,[pole(.95),e,f],'#a08a45',6,1.05);face(o,[pole(-.95),f,e],'#6f6a33',6,.85)}
  }
  const fronds=royal?16:21,green=['#3d6b31','#547f37','#6d9340','#466f35','#80994a'];
  for(let i=0;i<fronds;i++){
   const a=i*2.399963,dx=Math.cos(a),dy=Math.sin(a),rx=-dy,ry=dx,age=i/fronds,dry=!royal&&i>=fronds-4;
   // Young fronds point upwards, older ones arch further and finally hang down.
   const length=dry?13:22+((i*5)%4)*2.4,up=dry?1:15-12*age,drop=dry?17:9+19*age;
   const spine=(t,side=0,down=0)=>{
    const r=length*Math.sin(t*(1.42+.18*age))/Math.sin(1.42+.18*age),z=49.6+up0+up*Math.sin(t*1.9)-drop*t*t-down;
    const wind=Math.sin(time*1.2+p.x*.03+i)*t*t*.6;
    return [X+(dx*r+rx*side+wind)*crown,Y+(dy*r+ry*side)*crown,z];
   };
   const color=dry?'#8d7748':green[i%5],steps=9;
   for(let j=0;j<steps;j++){const t=j/steps,T=(j+1)/steps,w=.3*(1-t)+.07;face(o,[spine(t,-w),spine(T,-w*.8),spine(T,w*.8),spine(t,w)],dry?'#7c6a44':'#8fa055',6)}
   const pairs=dry?9:19;
   for(let j=0;j<pairs;j++){
    const t=.1+.88*j/pairs,wide=(dry?2.4:6.4)*Math.sin(Math.PI*(.12+.82*t))**.7*(1-.35*t);
    for(const side of [-1,1]){
     const reach=wide*(.86+.2*((j*3+i+side)%4)/4),T=Math.min(1,t+.12+.05*((j+i)%3)),root=spine(t),end=Math.min(1,t+.075);
     const tip=spine(T,side*reach,reach*(.42+.5*age));
     // Keep the tips inside the crown radius used when planting.
     const far=Math.hypot(tip[0]-X,tip[1]-Y)/(31*crown);if(far>1){tip[0]=X+(tip[0]-X)/far;tip[1]=Y+(tip[1]-Y)/far}
     const mid=spine((t+T)/2+.02,side*reach*.55,reach*.1);
     face(o,[root,spine(end),mid],color,6,.86+.24*((j*7+i*3)%5)/5);face(o,[root,mid,tip],color,6,.8+.24*((j*7+i*3)%5)/5);face(o,[spine(end),tip,mid],color,6,.92);
    }
   }
  }
 }
 function dynamicScene(s,sceneryOnly=false){
  const co=Math.cos(s.yaw),si=Math.sin(s.yaw),halfAngle=Math.tan((s.fov||74)*Math.PI/360);
  const o=s.pen||[];for(const p of s.sprites){if(!sceneryOnly&&(p.kind==='palm'||p.kind==='tree'||p.kind==='lamp'))continue;const d=sceneryOnly?0:Math.hypot(p.x-s.x,p.y-s.y);if(d>1100)continue;const depth=sceneryOnly?0:(p.x-s.x)*co+(p.y-s.y)*si;
  if(!sceneryOnly&&!p.own&&(depth< -90||Math.abs((p.y-s.y)*co-(p.x-s.x)*si)>Math.max(depth,0)*halfAngle+145))continue;
  if(p.kind==='person')personScene(o,p,d,s);
  else if(p.kind==='car'){
   const detail=d<180+100*(s.detail??1)||p.own,a=p.a||0,ca=Math.cos(a),sa=Math.sin(a);
   for(const f of root.City3D.transportMesh(p,s.time,detail)){
    const mat=f.mat??(f.color==='#31556a'||f.color==='#386b80'?4:f.color==='#fff3ce'||f.color==='#ef4e62'||f.color==='#ffb2b5'?7:f.color===p.color||f.color==='#9aaeb5'||f.color==='#98aeb4'||f.color==='#a5bac1'?5:0);
    face(o,f.pts.map(([x,y,z])=>[p.x+x*ca-y*sa,p.y+x*sa+y*ca,z+(p.altitude||0)]),f.color,mat,.84+Math.min(1.2,f.light)*.14,f.normals?.map(([x,y,z])=>[x*ca-y*sa,x*sa+y*ca,z]));
   }
  }
  else if(p.kind==='palm')palmTree(o,p,s.time);
  else if(p.kind==='tree'){const start=o.length,c=p.crown||1;root.Cologne.tree(o,KIT,d>420);const v=o.data||o;for(let i=start;i<o.length;i+=10){v[i]=v[i]*c+p.x;v[i+1]=v[i+1]*c+p.y}}
  else if(p.kind==='lamp'){const a=p.a||0,ca=Math.cos(a),sa=Math.sin(a);for(const f of root.City3D.lampMesh(p))face(o,f.pts.map(([x,y,z])=>[p.x+x*ca-y*sa,p.y+x*sa+y*ca,z]),f.color,f.color==='#ffefba'?7:0,1,f.normals?.map(([x,y,z])=>[x*ca-y*sa,x*sa+y*ca,z]))}
  else if(p.kind==='pickup'){box(o,p.x-5,p.y-5,10,10,3,13,'#73bc83',7)}else if(p.kind==='estate'){box(o,p.x-3,p.y-3,6,6,0,15,p.owned?'#64b283':'#c4ac75',7)}
 }
 if(!sceneryOnly&&!s.chase&&!s.driving&&s.weapon&&s.viewport)paintBody(o,root.City3D.viewModel(s,...s.viewport),true,true);
 const route=s.routePoints||[];for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],len=Math.hypot(b.x-a.x,b.y-a.y);if(len<.1)continue;const x=-(b.y-a.y)/len*2.5,y=(b.x-a.x)/len*2.5;face(o,[[a.x+x,a.y+y,.19],[b.x+x,b.y+y,.19],[b.x-x,b.y-y,.19],[a.x-x,a.y-y,.19]],'#5bc1df',7)}return s.pen?o:new Float32Array(o)}
 function bind(buffer){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,STRIDE,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,STRIDE,12);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,1,gl.FLOAT,false,STRIDE,24);gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,3,gl.FLOAT,false,STRIDE,28)}
 // One persistent GPU mesh per model and detail level. Both passes share the
 // same transforms. A frame uploads only 112 bytes per instance.
 const models=new Map(),ROW=28,calm=Array(16).fill(0),SLOTS=[4,5,6,10,11,12,13];
 function splitScene(s){
  const groups=new Map(),rest=[];
  const cs=Math.cos(s.yaw),sn=Math.sin(s.yaw),tan=Math.tan((s.fov||74)*Math.PI/360);
  for(const p of s.sprites){
   const auto=p.kind==='car'&&(!p.vehicleType||p.vehicleType==='car');
   if(!auto&&p.kind!=='palm'&&p.kind!=='lamp'&&p.kind!=='tree'){rest.push(p);continue}
   const x=p.x-s.x,y=p.y-s.y,d=Math.hypot(x,y),z=cs*x+sn*y;
   const nearShadow=(s.daylight??1)>.06&&s.detail>.61&&d<430;
   if(!p.own&&!nearShadow&&(z< -75||z>1800||Math.abs(y*cs-x*sn)>z*tan+86*(1+tan)))continue;
   if(auto&&d>1100)continue;
   const model=['sport','suv','compact'].includes(p.model)?p.model:'sedan';
   const quality=s.detail??1;
   const lod=quality>.74&&(p.own||d<125)?'high':p.own||d<130+quality*125;
   const key=auto?[model,!!p.police,!!p.taxi,!!p.medic,lod].join(':'):p.kind==='tree'&&d>(coarse?260:420)*(.5+.5*quality)?'tree:far':p.kind;
   if(!groups.has(key))groups.set(key,{key,model,lod,kind:key==='tree:far'?key:p.kind,police:!!p.police,taxi:!!p.taxi,medic:!!p.medic,rows:[]});
   const data=groups.get(key).rows;
   data.push(p.x,p.y,p.altitude||0,p.a||0);
   if(auto){
    const [sx,sz]=p.medic?[1.12,1.1]:({sport:[1.06,1.06],suv:[1.1,1.1],compact:[.83,.83]})[model]||[1,1];
    const phase=p.wheelAngle??(Math.abs(p.speed||0)>.5?-(p.x*Math.cos(p.a||0)+p.y*Math.sin(p.a||0))/(4.8*sz):0);
    data.push(p.ai||p.own||p.occupied||p.remote||(p.police||p.medic)&&!p.empty?p.police||p.medic?4.4:4:p.police||p.medic?3.4:3,sx,sz,phase,...rgb(p.color||'#a6f5c5'),p.pitchLoad||0,...(root.CarRig?.row(p)||calm));
   }else data.push(p.kind==='palm'||p.kind==='tree'?1:2,p.leanX||0,p.leanY||0,p.crown||1,1,1,1,1,...calm);
  }
  return {groups:[...groups.values()],rest};
 }
 function modelData(g){
  if(g.kind==='tree'||g.kind==='tree:far'){const out=[];root.Cologne.tree(out,KIT,g.kind!=='tree');return new Float32Array(out)}
  if(g.kind!=='car')return dynamicScene({x:0,y:0,yaw:0,time:0,sprites:[{kind:g.kind,x:0,y:0,a:0}]},true);
  const out=[],marker='#fefdfc';
  const car={color:marker,model:g.model,taxi:g.taxi,police:g.police,medic:g.medic};
  for(const f of root.City3D.carMesh(car,g.lod)){
   const c=f.color,mat=f.axle?9:c===marker?8:
    ['#31556a','#386b80','#7599a5','#9bbdc5'].includes(c)?4:
    ['#fff3ce','#ef4e62','#ffb2b5','#56bbfa','#f4516e'].includes(c)?7:
    ['#adbdc5','#cadce1','#9aaeb5','#98aeb4','#a5bac1','#71828a','#8a9b9d'].includes(c)?5:0;
   face(out,f.pts,mat===8?'#ffffff':c,f.wheel&&mat!==9?mat+32:mat,.84+Math.min(1.2,f.light)*.14,f.normals);
  }
  return new Float32Array(out);
 }
 function prepare(groups){
  for(const g of groups){
   if(!models.has(g.key)){
    const vertices=modelData(g),mesh=gl.createBuffer(),instances=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    models.set(g.key,{mesh,instances,size:vertices.length/10});
   }
   g.buffers=models.get(g.key);
   gl.bindBuffer(gl.ARRAY_BUFFER,g.buffers.instances);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g.rows),gl.DYNAMIC_DRAW);
  }
 }
 function drawInstances(groups){
  if(!groups.length)return;
  for(const g of groups){
   const {mesh,instances,size}=g.buffers;bind(mesh);
   gl.bindBuffer(gl.ARRAY_BUFFER,instances);
   SLOTS.forEach((i,k)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,ROW*4,16*k);gl.vertexAttribDivisor(i,1)});
   gl.drawArraysInstanced(gl.TRIANGLES,0,size,g.rows.length/ROW);
  }
  for(const i of SLOTS){gl.disableVertexAttribArray(i);gl.vertexAttribDivisor(i,0);gl.vertexAttrib4f(i,0,0,0,0)}
 }
 let cachedBoxes=[],cachedPools=[],cachedInside=null;
 const buildingRanges=[];
 // Submit contiguous runs of visible blocks. The roads and vegetation span the map.
 function drawStatic(s,shadow,reach=1100){
  bindStatic();
  const co=Math.cos(s.yaw),si=Math.sin(s.yaw),tan=Math.tan((s.fov||74)*Math.PI/360);
  const near=(s.detail??1)>.74?1:.6;let first=0;
  for(const b of buildingRanges){
   const dx=b.x-s.x,dy=b.y-s.y,depth=dx*co+dy*si;
   const outside=b.far&&(shadow&&b.far<300||dx*dx+dy*dy>(b.far*(shadow?.5:near)+b.r)**2)?true:shadow?dx*dx+dy*dy>(reach+b.r)**2:
    depth+b.r<0||depth-b.r>1800||Math.abs(dy*co-dx*si)>depth*tan+b.r*(1+tan);
   if(outside){
    if(first<b.start)gl.drawArrays(gl.TRIANGLES,first,b.start-first);
    first=b.end;
   }
  }
  if(first<staticCount)gl.drawArrays(gl.TRIANGLES,first,staticCount-first);
  root.Lippe3D?.draw(s,gl,bindStatic,shadow,reach);
 }
 function draw(ctx,W,H,dpr,s){if(!init())return false;
  try{
   const resolution=Math.min(dpr,(s.detail??1)<.75?1:1.6),pw=Math.round(W*resolution),ph=Math.round(H*resolution);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
   if(!s.portrait&&(cachedInside!==s.inside||cachedBoxes.length!==s.boxes.length||cachedBoxes.some((b,i)=>b!==s.boxes[i])||cachedPools.length!==(s.pools||[]).length||sceneKey==='')){buildingRanges.length=0;
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,cityMap);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GRID.w,GRID.h,gl.RGBA,gl.UNSIGNED_BYTE,districtPixels(s.boxes));gl.activeTexture(gl.TEXTURE0);
   const vertices=staticScene({...s,sprites:[]},buildingRanges);staticCount=vertices.length/10;gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,compact(vertices),gl.STATIC_DRAW);cachedBoxes=s.boxes.slice();cachedPools=(s.pools||[]).slice();cachedInside=s.inside;sceneKey='ready'}
   if(!s.portrait)root.Lippe3D?.tick(s,gl,KIT,{growing,compact});
   const sun=solar(s);
   function lightUniforms(pr){
    gl.uniform3fv(at(pr,'sunlight'),sun);
    gl.uniform1f(at(pr,'elapsed'),s.time||0);
   }
   const {groups,rest:others}=splitScene(s);prepare(groups);
   const crowd=root.CityPeople?.ready&&!s.plainPeople?root.CityPeople.collect(others,s):null,rest=crowd?crowd.rest:others;if(crowd)root.CityPeople.upload(gl,crowd);
   pen.length=0;pen.rest.fill(0);dynamicScene({...s,sprites:rest,pen,viewport:[W,H]});const dynamicCount=pen.length/10;gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,pen.data.subarray(0,pen.length),gl.DYNAMIC_DRAW);reserveRest(dynamicCount*4);gl.bindBuffer(gl.ARRAY_BUFFER,restBuffer);gl.bufferData(gl.ARRAY_BUFFER,pen.rest.subarray(0,dynamicCount*4),gl.DYNAMIC_DRAW);// Move the shadow maps in whole texels, so edges do not shimmer while driving.
   const flat=Math.hypot(sun[0],sun[1])||1,right=[-sun[1]/flat,sun[0]/flat,0],rise=[sun[1]*right[2]-sun[2]*right[1],sun[2]*right[0]-sun[0]*right[2],sun[0]*right[1]-sun[1]*right[0]];
   const grid=980/SHADOW,across=Math.round((s.x*right[0]+s.y*right[1])/grid)*grid,above=Math.round((s.x*rise[0]+s.y*rise[1])/grid)*grid,toSun=s.x*sun[0]+s.y*sun[1];
   const center=[0,1,2].map(i=>right[i]*across+rise[i]*above+sun[i]*toSun);
   const crisp=!coarse&&(s.detail??1)>.74;
   if(!s.inside&&(s.daylight??1)>.06&&(s.detail??1)>.61){
   for(const [target,spread,reach] of crisp?[[shadowFB,1,Math.min(1100,500/Math.max(.2,sun[2])+40)],[nearFB,4,420]]:[[shadowFB,coarse?1.7:1,Math.min(1100,500/Math.max(.2,sun[2])+40)]]){
   gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,SHADOW,SHADOW);gl.clear(gl.DEPTH_BUFFER_BIT);gl.colorMask(false,false,false,false);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(2,3);gl.useProgram(shadowProgram);lightUniforms(shadowProgram);gl.uniform3fv(at(shadowProgram,'shadowCenter'),center);gl.uniform1f(at(shadowProgram,'spread'),spread);drawStatic(s,true,reach);bind(dynamicBuffer);gl.drawArrays(gl.TRIANGLES,0,dynamicCount);drawInstances(groups);if(crowd)root.CityPeople.draw(gl,crowd,true);gl.disable(gl.POLYGON_OFFSET_FILL);gl.colorMask(true,true,true,true);
   }}
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,pw,ph);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);lightUniforms(program);const proj=s.fov?W/(2*Math.tan(s.fov*Math.PI/360)):W*.66,eye=s.eye??22,horizon=H*(.44+(s.pitch||0));gl.uniform4f(at(program,'camera'),s.x,s.y,eye,s.yaw);gl.uniform4f(at(program,'projection'),2*proj/W,2*proj/H,1-2*horizon/H,s.x>3000?coarse?2200:3600:1800);gl.uniform3fv(at(program,'shadowCenter'),center);gl.uniform1f(at(program,'detail'),s.detail??1);gl.uniform1f(at(program,'indoors'),s.inside?1:0);gl.uniform2f(at(program,'rain'),s.inside?0:s.rain||0,s.inside?0:s.wet||0);gl.uniform3f(at(program,'weather'),s.daylight??1,s.dusk??0,s.time||0);
   const own=s.driving&&s.sprites.find(p=>p.kind==='car'&&p.own&&(p.altitude||0)<4&&(!p.vehicleType||['car','motorcycle'].includes(p.vehicleType)));
   if(!photoAsked&&s.x>1300&&root.Lippe?.GROUND&&typeof Image!=='undefined'){photoAsked=true;const im=new Image();im.onload=()=>{try{photoMap=makeMap(8,0,0,im);gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,photoMap);for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,edge,gl.CLAMP_TO_EDGE);gl.activeTexture(gl.TEXTURE0)}catch{}};im.src='town/ground.jpg?v=62'}
   gl.uniform1f(at(program,'townReady'),photoMap?1:0);
   if((s.daylight??1)<.95&&s.x>3000&&root.Lippe){const n=coarse?6:12,near=root.Lippe.lampsNear(s.x+Math.cos(s.yaw)*120,s.y+Math.sin(s.yaw)*120,n),v=new Float32Array(n*2).fill(-9999);near.forEach((l,i)=>{v[2*i]=l.x;v[2*i+1]=l.y});gl.uniform2fv(at(program,'townLamps[0]'),v)}
   const wake=s.water;
   gl.uniform4f(at(program,'swimmer'),wake?wake.x:-999,wake?wake.y:-999,wake?wake.dir:0,wake?.moving?1:0);
   const nearby=s.sprites.filter(p=>p.kind==='car'&&p!==own&&(!p.vehicleType||p.vehicleType==='car')&&(p.altitude||0)<3&&Math.hypot(p.x-s.x,p.y-s.y)<380);
   const dist=p=>(p.x-s.x)**2+(p.y-s.y)**2;
   const actors=s.sprites.filter(p=>p.kind==='person'&&!p.depth&&dist(p)<220*220&&(p.altitude||0)<12).sort((a,b)=>dist(a)-dist(b)).slice(0,8);
   gl.uniform1i(at(program,'footCount'),actors.length);
   if(actors.length)gl.uniform4fv(at(program,'footprints[0]'),actors.flatMap(p=>[p.x,p.y,p.down?10:6,.65-(p.altitude||0)*.043]));
   const beams=nearby.sort((a,b)=>dist(a)-dist(b)).slice(0,(s.detail??1)>.61?8:3);
   gl.uniform1i(at(program,'vehicleCount'),beams.length);
   if(beams.length)gl.uniform4fv(at(program,'trafficLights[0]'),beams.flatMap(p=>[p.x,p.y,Math.cos(p.a||0),Math.sin(p.a||0)]));
   const bike=own&&own.vehicleType==='motorcycle';gl.uniform2f(at(program,'carSize'),bike?14:31,bike?5:17);
   gl.uniform4f(at(program,'headlamps'),own?own.x:0,own?own.y:0,own?Math.cos(own.a):0,own?Math.sin(own.a):0);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shadowMap);gl.uniform1i(at(program,'shadows'),0);if(crisp){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,nearMap);gl.activeTexture(gl.TEXTURE0)}if(!coarse){gl.uniform1i(at(program,'shadowsNear'),4);gl.uniform1f(at(program,'nearShadow'),crisp?1:0)}gl.vertexAttrib4f(7,0,0,0,0);if(!s.portrait)drawStatic(s,false);bind(dynamicBuffer);gl.bindBuffer(gl.ARRAY_BUFFER,restBuffer);gl.enableVertexAttribArray(7);gl.vertexAttribPointer(7,4,gl.SHORT,false,8,0);gl.drawArrays(gl.TRIANGLES,0,dynamicCount);gl.disableVertexAttribArray(7);gl.vertexAttrib4f(7,0,0,0,0);drawInstances(groups);if(crowd)root.CityPeople.draw(gl,crowd,false);
   if(!s.inside){
    // Draw the far plane last so opaque architecture rejects hidden sky pixels.
    gl.useProgram(skyProgram);
    gl.uniform3fv(at(skyProgram,'sunlight'),sun);
    gl.uniform1f(at(skyProgram,'heading'),s.yaw);gl.uniform2f(at(skyProgram,'rain'),s.rain||0,s.wet||0);
    gl.uniform4f(at(skyProgram,'projection'),2*proj/W,2*proj/H,1-2*horizon/H,s.intro?.054:.014);
    gl.uniform3f(at(skyProgram,'weather'),s.daylight??1,s.dusk??0,s.time||0);
    gl.drawArrays(gl.TRIANGLES,0,3);
   }
   if(!s.portrait)root.Effects?.draw(gl,s,{eye,projection:[2*proj/W,2*proj/H,1-2*horizon/H,s.x>3000?coarse?2200:3600:1800]});
   if(s.inside){ctx.fillStyle='#415562';ctx.fillRect(0,0,W,H)}
   ctx.drawImage(canvas,0,0,W,H);
   // Preserve the multiplayer labels and opponent health without drawing through walls.
   for(const p of s.sprites){if(!p.remote&&!p.angry)continue;const dx=p.x-s.x,dy=p.y-s.y,d=dx*Math.cos(s.yaw)+dy*Math.sin(s.yaw);if(d<5||d>650)continue;const len=Math.hypot(dx,dy);if(s.boxes.some(b=>{const hit=root.City3D.rayBox(s.x,s.y,dx/len,dy/len,b);return hit&&hit.d<len-20})||root.Lippe&&root.Lippe.ray(s.x,s.y,dx,dy,1-20/len)<1)continue;const k=proj/Math.max(d,110),x=W/2+(-dx*Math.sin(s.yaw)+dy*Math.cos(s.yaw))*proj/d,y=horizon+(eye-(p.kind==='car'?31:25)-(p.altitude||0))*proj/d;if(p.remote){ctx.font='bold '+Math.max(10,6*k)+'px Arial';ctx.textAlign='center';ctx.fillStyle='#14222ddd';ctx.fillRect(x-21*k,y-8*k,42*k,9*k);ctx.fillStyle='#fff3d8';ctx.fillText(p.name||'',x,y,42*k)}if(p.angry||p.remote){ctx.fillStyle='#172c38';ctx.fillRect(x-8*k,y,16*k,2*k);ctx.fillStyle='#e99a7c';ctx.fillRect(x-8*k,y,16*k*Math.max(0,p.remote?p.health:p.hp)/100,2*k)}}
document.documentElement.dataset.renderer='webgl2';return true;
  }catch(e){failed=true;console.warn('3D-Grafik zurückgesetzt:',e.message);return false}
 }
 const KIT={face,quad,box,softBox,pipe,rgb,coarse};
 root.CityGPU={MAP,GRID,buildingTiers,helipad,solar,districtPixels,surfacePixels,draw,house:b=>{const o=[];architecture(o,b);return o},staticScene,dynamicScene,splitScene,modelData};
})(typeof window==='undefined'?globalThis:window);
