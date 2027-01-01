/* GPU world renderer. Canvas remains responsible for HUD and the safe fallback. */
(function(root){
 'use strict';
 let canvas,gl,program,skyProgram,surfaceMap,cityMap,signMap,shadowProgram,staticBuffer,dynamicBuffer,shadowMap,shadowFB,sceneKey='',staticCount=0,lost=false,failed=false;
 // Phones keep the smaller shadow map. Desktops get sharper, softer edged shadows.
 const coarse=!!root.matchMedia?.('(pointer: coarse)').matches;
 const STRIDE=10*4,SHADOW=coarse?1024:2048,colors=new Map();
 // Same outline as BRIDGE and ISLAND in game.js. A test compares both.
 const MAP={size:5400,bridge:{y:2160,from:2200,to:3560},island:{x:3450,y:1650,w:1020,h:1020}},GRID={w:512,h:576};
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
 uniform sampler2D surface;uniform float heading;
 void main(){
  vec2 side=vec2(cos(heading),sin(heading));
  vec3 ray=normalize(vec3(side+vec2(-side.y,side.x)*ndc.x/projection.x,(ndc.y-projection.z)/projection.y));
  float d=weather.x,e=weather.y,t=weather.z,alt=max(0.,ray.z),sunDist=length(ray-sunlight);
  float nearSun=exp(-sunDist*2.35);
  vec3 high=mix(vec3(.016,.038,.112),vec3(.055,.34,.61),d);
  vec3 low=mix(vec3(.17,.21,.33),vec3(.87,.914,.92),d);
  low=mix(low,mix(vec3(.87,.51,.49),vec3(1.,.79,.44),nearSun*1.8),e);
  high=mix(high,vec3(.19,.21,.45),e*.74);
  vec3 sky=mix(low,high,1.-exp(-alt*4.3));
  vec2 q=ray.xy/(.17+alt)*.21+vec2(t*.00065,-t*.00021);
  float p=texture(surface,q).g*.73+texture(surface,q*2.73).g*.22+texture(surface,q*8.).g*.05;
  float cloud=smoothstep(.495,.678,p)*smoothstep(.007,.112,alt);
  float contour=texture(surface,q+.014*sunlight.xy).g;
  vec3 cloudColor=mix(vec3(.105,.14,.245),mix(vec3(.62,.722,.8),vec3(1.,.99,.96),clamp(.65+(p-contour)*3.,0.,1.)),d);
  cloudColor=mix(cloudColor,vec3(1.,.48,.27)+vec3(.29,.27,.11)*nearSun,e*.8);
  sky=mix(sky,cloudColor,cloud*.94);
  float moon=(1.-smoothstep(.02,.4,d))*(1.-e);
  vec2 stars=vec2(atan(ray.y,ray.x),asin(ray.z))*156.;
  float star=textureLod(surface,(floor(stars)+.5)/256.,0.).r;
  sky+=moon*step(.993,star)*(1.-smoothstep(.0,.145,length(fract(stars)-.5)))*(1.-cloud);
  vec3 disc=mix(vec3(1.,.81,.49),vec3(.73,.85,1.),moon);
  sky+=disc*(1.-.86*cloud)*(.22*nearSun+exp(-sunDist*16.)*.64+(1.-smoothstep(projection.w,projection.w+.002,sunDist))*.91);
  if(ray.z<0.)sky=mix(low,mix(vec3(.105,.18,.31),vec3(.63,.77,.82),d),smoothstep(0.,.055,-ray.z));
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
 mat2 rotate2(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
 vec3 worldPos(vec3 p,float mat){
  if(shape.x<.5)return p;
  if(shape.x<1.5){
   float t=clamp(p.z/49.,0.,1.);
   if(mat>5.5){
    float reach=length(p.xy)/31.;
    p.xy=p.xy*shape.w+shape.yz;
    float wave=sin(elapsed*1.68+placement.x*.07+placement.y*.031+p.y*.067);
    p.x+=wave*reach*reach*1.18*shape.w;p.z+=wave*reach*1.05;
   }
   else p.xy+=shape.yz*(t*(.7+.3*t));
  }else if(shape.x>2.5&&mat>8.5){
   vec2 pivot=vec2(15.*sign(p.x),4.8);
   p.xz=(pivot+rotate2(shape.w)*(p.xz/shape.yz-pivot))*shape.yz;
  }
  if(shape.x>2.5&&mat!=9.){
   float mass=smoothstep(3.,11.,p.z);
   p.z+=mass*(paint.a*p.x*.033);
  }
  p.xy=rotate2(placement.w)*p.xy;
  return placement.xyz+p;
 }
`;
 const vertex=`#version 300 es
 precision highp float;
 layout(location=0) in vec3 position;layout(location=1) in vec3 color;layout(location=2) in float material;layout(location=3) in vec3 normal;
 uniform vec4 camera;uniform vec4 projection;uniform vec3 shadowCenter;
 out vec3 vWorld;out vec3 vNormal;out vec3 vColor;flat out float vMaterial;out vec3 vShadow;
 out vec3 vLocal;flat out float vWear;

 ${basis}
 ${instanceGL}
 void main(){vec3 pos=worldPos(position,material);vec2 delta=pos.xy-camera.xy;float d=dot(delta,vec2(cos(camera.w),sin(camera.w)));float side=dot(delta,vec2(-sin(camera.w),cos(camera.w)));
 gl_Position=vec4(side*projection.x,(pos.z-camera.z)*projection.y+projection.z*d,1.0011117*d-2.0011117,d);
 vWorld=pos;vNormal=normal;if(shape.x>.5)vNormal.xy=rotate2(placement.w)*normal.xy;
 vLocal=position;vWear=fract(sin(dot(paint.rgb,vec3(41.3,27.1,63.7)))*437.5);
 vColor=material==8.?color*paint.rgb:color;
 if(shape.x>2.5&&material==7.&&color.r>color.g&&color.g<.82)
   vColor*=paint.a<-.22?vec3(1.52,1.06,1.02):vec3(.77,.48,.41);
 vMaterial=material;vec3 p=pos-shadowCenter;vShadow=lightCoords(p)*.5+.5;
 }`;
 const fragment=`#version 300 es
 precision highp float;
 in vec3 vWorld;in vec3 vNormal;in vec3 vColor;flat in float vMaterial;in vec3 vShadow;in vec3 vLocal;flat in float vWear;
 uniform vec4 camera;uniform sampler2D shadows;uniform float detail;uniform float indoors;
 uniform vec3 sunlight;uniform sampler2D surface,city,signs;
 uniform vec3 weather; // daylight, sunset blend, scene time
 uniform vec4 swimmer;uniform vec4 footprints[8];uniform int footCount;
 uniform vec4 trafficLights[8];uniform int vehicleCount;
 uniform vec4 headlamps;uniform vec2 carSize; // local vehicle xy and forward unit vector
 out vec4 outputColor;
 // Signed distance to the built-up part of Neon Island. Its waterline is at 30.
 float isle(vec2 p){vec2 q=abs(p-vec2(3960.,2160.))-510.;return length(max(q,0.))+min(max(q.x,q.y),0.);}
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 void main(){
 vec3 N=vMaterial!=10.&&length(vNormal)>.1?normalize(vNormal):normalize(cross(dFdx(vWorld),dFdy(vWorld)));vec3 V=normalize(vec3(camera.xy,camera.z)-vWorld);if(dot(N,V)<0.)N=-N;
 vec3 L=sunlight;float diffuse=max(0.,dot(N,L));float distanceToEye=length(vWorld.xy-camera.xy);
 float day=max(indoors,weather.x),dusk=(1.-indoors)*weather.y,night=1.-day;
 vec3 base=vColor;float rough=.85;
 vec3 glow=vec3(0.);
 vec2 block=mod(vWorld.xy,360.);
 // Street lamps are spaced along the west pavements. Fade their pools at noon.
 if(indoors<.5 && night>.05 && vWorld.z<45. && (vWorld.x<2300.||isle(vWorld.xy)<0.)){
   vec2 under=vec2(block.x-59.,block.y-(block.y<180.?116.:244.));
   if(vWorld.y>2520.||vWorld.x>2320.)under.y=block.y-168.;
   float lamp=max(0.,1.-dot(under,under)/3600.);
   glow+=vec3(.41,.235,.09)*lamp*lamp*night;
  }
 if(indoors<.5 && night>.05){
   if(vWorld.z<15. && dot(headlamps.zw,headlamps.zw)>.5){
     vec2 offset=vWorld.xy-headlamps.xy;
     float f=dot(offset,headlamps.zw),lat=abs(dot(offset,vec2(-headlamps.w,headlamps.z)));
     float beam=(1.-smoothstep(.2,1.,abs(lat-9.)/max(2.,f*.35)))*smoothstep(16.,30.,f)*(1.-smoothstep(40.,170.,f));
     glow+=vec3(.65,.72,.72)*beam*night;
   }
 }
 if(vMaterial==0.&&vWorld.x>=2220.&&abs(vWorld.z+.05)<.007){
  vec3 sand=texture(surface,vWorld.xy/92.).rgb;
  float coast=vWorld.x<3000.?smoothstep(2306.,2320.,vWorld.x+3.*sin(weather.z+vWorld.y*.2)):smoothstep(16.,30.,isle(vWorld.xy)+3.*sin(weather.z+(vWorld.x+vWorld.y)*.2));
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
   vec3 aggregate=texture(surface,world/122.).rgb;
   vec3 macro=texture(surface,world/804.).rgb;
   base=vec3(.305,.306,.311)*(.75+.48*macro.g+.28*(aggregate.b-.5)+.52*(aggregate.r-.5));
   float tire=abs(sideDist-30.)-9.;
   base*=1.-.18*exp(-tire*tire/14.)*smoothstep(42.,73.,max(lane.x,lane.y));
   base*=1.-.32*smoothstep(56.,66.,sideDist);
   float abscissa=mod(uv.x+180.,360.)-180.;
   float joint=abs(abscissa-14.+1.9*(aggregate.g-.5)+6.*(macro.b-.5));
   float fade=1.-smoothstep(115.,360.,distanceToEye);
   base*=1.-.43*fade*(1.-smoothstep(.06,.45,joint))*(.4+aggregate.b);
   // Ironwork inset into the asphalt, in street coordinates.
   vec2 hub=vec2(abscissa+15.,mod(uv.y,360.)-152.);
   float r=length(hub);
   if(r<6.4){
    vec2 grid=abs(fract(hub*.75)-.5);
    float ridge=step(.32,max(grid.x,grid.y))*.09;
    base=mix(base,vec3(.105+.12*step(.4,abs(r-5.3))+ridge*step(r,4.9)),fade);
   }
   vec3 bounce=normalize(L+V);
   glow+=vec3(.74,.58,.43)*pow(max(bounce.z,0.),22.)*day*(.1+.36*macro.g);
   rough=.92;
 }
 if(vMaterial>1.5&&vMaterial<2.5){
   vec2 tile=mod(vWorld.xy,12.);
   float seam=1.-smoothstep(.10,.30,min(min(tile.x,tile.y),min(12.-tile.x,12.-tile.y)));
   base*=(.87+.185*texture(surface,vWorld.xy/86.).g+.16*hash(floor(vWorld.xy/12.)))*(1.-seam*.31);rough=.9;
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
   if(indoors<.5&&abs(N.z)<.2)base*=.74+.26*smoothstep(0.,19.,vWorld.z);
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
    bool ocean=vWorld.x>=2319.9;
    float away=min(max(0.,vWorld.x-2320.),max(0.,isle(vWorld.xy)-30.));
    float shallows=ocean?1.-smoothstep(0.,94.,away):.58;
    base=mix(vec3(.016,.285,.44),vec3(.14,.81,.76),shallows)+noise.x*.115;
    if(!ocean)base+=vec3(.02,.06,.12);
    float band=abs(away-6.-3.2*sin(time*1.2+vWorld.y*.067)-noise.x*9.);
    if(ocean)base+=vec3(.55,.53,.42)*(1.-smoothstep(.0,4.5,band));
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
   }else if(vWorld.z>35.&&abs(N.z)<.1){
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
 if(vMaterial>5.5&&vMaterial<6.5){base*=.87+hash(floor(vWorld.xy*1.5))*.17;
  if(vWorld.z<.12){
   // Mown lawn with dry patches and clover instead of one flat green.
   vec3 turf=texture(surface,vWorld.xy/210.).rgb;float blades=texture(surface,vWorld.xy/19.).r;
   base*=.72+.5*turf.g+.22*(blades-.5);base=mix(base,base*vec3(1.22,1.06,.72),smoothstep(.5,.72,turf.b)*.7);
  }}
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
 float shade=1.;if(indoors<.5&&day>.06&&detail>.61&&abs(vMaterial-7.)>.1&&all(greaterThan(vShadow,vec3(0.)))&&all(lessThan(vShadow,vec3(1.)))){float hit=0.;float bias=.0010+.0012*(1.-diffuse)+(vMaterial>4.5&&vMaterial<5.5?.0015:0.);vec2 texel=1./vec2(textureSize(shadows,0));float soft=texel.x<.0006?1.35:1.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){float depth=textureLod(shadows,vShadow.xy+vec2(x,y)*texel*soft,0.).r;hit+=vShadow.z-bias>depth?1.:0.;}vec2 rim=smoothstep(.0,.06,vShadow.xy)*(1.-smoothstep(.94,1.,vShadow.xy));shade=1.-hit*.079*rim.x*rim.y;}
 vec3 ambient=mix(vec3(.41,.50,.61),vec3(.61,.68,.69),max(0.,N.z));
 vec3 sun=mix(vec3(1.,.91,.73),vec3(1.18,.56,.27),dusk);
 vec3 light=mix(vec3(.115,.19,.33)+vec3(.06,.08,.15)*max(0.,N.z),ambient+sun*diffuse*.74*shade,day);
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
  vec3 horizon=mix(vec3(.14,.20,.38),mix(vec3(.98,.94,.81),vec3(1.,.67,.33),dusk),day);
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
  if(glass&&vWorld.z>.5){
   float rim=pow(1.-nv,3.);
   lit=lit*.52+env*(.16+.31*rim);
   if(vWorld.z<35.)lit*=.62+.25*smoothstep(7.,24.,vWorld.z);
  }
  if(coating)lit+=(env*(.025+.2*pow(1.-nv,4.))+sun*shade*day*pow(nh,90.)*.09)*(1.-dirt);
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
   vec3 signColor=texture(signs,vNormal.xy).rgb;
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
 vec3 haze=mix(vec3(.105,.18,.31),vec3(.68,.82,.86),day);
 haze=mix(haze,vec3(.96,.57,.45),dusk*.68);
 float fog=indoors>.5?0.:1.-exp(-distanceToEye*distanceToEye*.00000076);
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
 void main(){vec3 p=worldPos(position,material)-shadowCenter;gl_Position=vec4(lightCoords(p),1.);}`;
 const shadowFragment=`#version 300 es
 precision highp float;void main(){}`;
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 function makeProgram(v,f){const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
 function init(){
  if(failed)return false;if(gl)return !lost;
  try{canvas=document.createElement('canvas');gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!gl){failed=true;return false}
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});canvas.addEventListener('webglcontextrestored',()=>{gl=null;lost=false;sceneKey='';models.clear();places=new WeakMap()});
   program=makeProgram(vertex,fragment);skyProgram=makeProgram(skyVertex,skyFragment);
   surfaceMap=makeMap(1,256,256,surfacePixels());cityMap=makeMap(2,GRID.w,GRID.h,null,true);signMap=makeMap(3,0,0,signAtlas());
   gl.useProgram(program);
   for(const [name,unit] of [['surface',1],['city',2],['signs',3]])gl.uniform1i(gl.getUniformLocation(program,name),unit);
   gl.useProgram(skyProgram);gl.uniform1i(gl.getUniformLocation(skyProgram,'surface'),1);
   shadowProgram=makeProgram(shadowVertex,shadowFragment);staticBuffer=gl.createBuffer();dynamicBuffer=gl.createBuffer();shadowMap=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,shadowMap);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,SHADOW,SHADOW,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);shadowFB=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowMap,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer unavailable');gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);return true;
  }catch(e){failed=true;console.warn('3D-Grafik verwendet die kompatible Darstellung:',e.message);return false}
 }
 function rgb(c){if(!/^#[a-f\d]{6}$/i.test(c||''))c='#9cabac';if(!colors.has(c))colors.set(c,[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255));return colors.get(c)}
 const litColors=new Map(),zeroNormal=[0,0,0];
 function face(out,pts,color,mat=0,light=1,normals=null){const key=color+':'+light;let c=litColors.get(key);if(!c){c=rgb(color).map(v=>Math.min(1,v*light));litColors.set(key,c)}for(let i=1;i<pts.length-1;i++)for(let k=0;k<3;k++){const j=k===0?0:k===1?i:i+1,p=pts[j],n=normals?normals[j]:zeroNormal;out.push(p[0],p[1],p[2],c[0],c[1],c[2],mat,n[0],n[1],n[2])}}
 function quad(o,x,y,w,h,c,mat=0,z=.01){face(o,[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],c,mat)}
 function box(o,x,y,w,h,z,top,c,mat=0){const a=[x,y,z],b=[x+w,y,z],d=[x,y+h,z],e=[x+w,y+h,z],A=[x,y,top],B=[x+w,y,top],D=[x,y+h,top],E=[x+w,y+h,top];for(const q of [[a,b,B,A],[b,e,E,B],[e,d,D,E],[d,a,A,D],[A,B,E,D]])face(o,q,c,mat)}
 const storefronts=[
  ['MARINA','COASTAL   KITCHEN','#10424d','#ffe3ad'],['LIDO','HOTEL   &   SUITES','#852b36','#ffdeb1'],
  ['OCEAN  CLUB','SOUTH   BEACH','#233853','#98eced'],['PALMA','COFFEE   ROASTERS','#1b483d','#fff3d4'],
  ['RIVIERA','RECORDS   &   BOOKS','#e6b45e','#37242a'],['VISTA','OPTICAL','#f5ebd7','#1b3544'],
  ['24 / 7','CORNER   MARKET','#ab412e','#fff6c1'],['CIELO','GELATERIA','#226373','#fff6d8']
 ];
 function signAtlas(){
  const paper=document.createElement('canvas');paper.width=512;paper.height=1024;
  const g=paper.getContext('2d');g.textAlign='center';
  storefronts.forEach(([name,sub,bg,ink],i)=>{
   const y=i*128;g.fillStyle=bg;g.fillRect(0,y,512,128);g.fillStyle=ink;
   g.font=i%2?'italic 800 72px Georgia':'800 68px Arial';g.fillText(name,256,y+76,460);
   g.font='bold 20px Arial';g.fillText(sub,256,y+107,448);
   g.fillRect(13,y+9,486,2);g.fillRect(13,y+117,486,2);
  });
  return paper;
 }
 function facade(o,b,side){const x=b.x,y=b.y,w=b.w,h=b.h,H=b.bank?b.height:Math.min(39,b.height||95);
  function panel(u,z,pw,ph,c,mat=0){const eps=mat===4?.12:mat===3?.06:.18;let p;if(side===0)p=[[x+u,y-eps,z],[x+u+pw,y-eps,z],[x+u+pw,y-eps,z+ph],[x+u,y-eps,z+ph]];else if(side===1)p=[[x+u,y+h+eps,z],[x+u+pw,y+h+eps,z],[x+u+pw,y+h+eps,z+ph],[x+u,y+h+eps,z+ph]];else if(side===2)p=[[x-eps,y+u,z],[x-eps,y+u+pw,z],[x-eps,y+u+pw,z+ph],[x-eps,y+u,z+ph]];else p=[[x+w+eps,y+u,z],[x+w+eps,y+u+pw,z],[x+w+eps,y+u+pw,z+ph],[x+w+eps,y+u,z+ph]];face(o,p,c,mat)}
  const width=side<2?w:h,variant=Math.floor(x*.041+y*.027)%5;
  const office=b.style==='office'||b.style==='modern',cottage=(b.height||95)<65&&!b.bank;
  const accent=['#217c83','#e8704e','#497992','#deae57','#398275'][variant];
  const trim=b.style==='brick'?'#9c624a':office?'#335262':'#e9e1d3';
  const dwelling=cottage||b.villa;
  const canopy=(b.bank?'#23535a':dwelling?'#675748':accent);
  panel(0,0,width,4,'#49575b',3);panel(0,H-4,width,4,trim,3);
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
   panel(u,7,21,21,office?'#356b7f':'#305568',4);panel(u+10,7,1,21,trim);
   panel(u,22,21,.85,trim);panel(u-1,5,23,2,trim,3);
   if(!cottage)panel(u,27,21,1.05,variant%2?'#ffcd87':'#95f5ed',7);
  }
  const shop=!cottage&&!b.bank&&((side===2&&x%360===78)||(side===0&&y%360===78));
  const span=shop?width-5:30,depth=shop?8:5;
  if(side<2)box(o,x+(width-span)/2,side===0?y-depth:y+h,span,depth,32,35,canopy);
  else box(o,side===2?x-depth:x+w,y+(width-span)/2,depth,span,32,35,canopy);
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
    for(const u of [1,width-4.5,width*.5-15,width*.5+11.5]){
     slab(u,.05,0,3.5,2.55,34,'#ac7054',3);
     slab(u-.6,0,0,4.7,3.2,4.1,'#978b79',3);
     slab(u-.42,0,29,4.36,3.1,1.24,'#dbc6a9',3);
    }
   }else if(b.style==='tower'){
    for(const u of [1,width-3.5]){
     slab(u,.05,0,2.5,3.3,38,'#eee8d7',3);
     slab(u+.65,3.3,4,1.2,.35,28,'#b59262',5);
    }
   }
   if(shop||b.sign){
    const id=Math.abs(Math.floor(x/114)*3+Math.floor(y/114)*5+side)%8;
    const length=Math.min(43,width*.55),u=(width-length)*.5,z=shop?31.8:32.05,d=depth+.56;
    slab(u-.6,d-.35,z-.55,length+1.2,.56,10.6,'#292f34');
    const pts=[[u,z+9.5],[u+length,z+9.5],[u+length,z],[u,z]].map(([v,h])=>local(v,d+.26,h));
    face(o,pts,'#ffffff',10,1,[[1,id/8,0],[0,id/8,0],[0,(id+1)/8,0],[1,(id+1)/8,0]]);
    for(const f of [u+1,u+length-2])slab(f,.1,z+6,1,d,.82,'#444a4d');
   }
   for(const u of [4,width-31]){
    slab(u,.2,4,27,1.6,1.25,trim,3);
    slab(u,.2,28,27,1.6,1.25,trim,3);
   }
  }
  if(shop){
   // Alternating fabric folds on projecting shopfronts.
   for(let j=0;j<12;j++){
    const u=(width-span)/2+j*span/12,du=span/12;
    const c=j%2?'#fff3cd':accent;
    const point=(v,k,z)=>side===0?[x+v,y-k,z]:[x-k,y+v,z];
    face(o,[point(u,0,39),point(u+du,0,39),point(u+du,depth+.2,35),point(u,depth+.2,35)],c);
    face(o,[point(u,depth+.2,35),point(u+du,depth+.2,35),point(u+du,depth+.2,31),point(u,depth+.2,31)],c);
   }
  }
 }
 // Tier extents are shared by the roof renderer, reflections and aircraft clearance.
 // All upper stories sit on the same solid ground floor as the original entrances.
 function buildingTiers(b){
  const {x,y,w,h}=b,H=b.height||95;
  const levels=[],flip=(Math.floor(x/113)+Math.floor(y/117))%2;
  const add=(left,front,right,back,z,top,chamfer=0,style=b.style)=>{
   if(top>z+.3)levels.push({x:x+left,y:y+front,w:w-left-right,h:h-front-back,z,top,chamfer,style});
  };
  if(b.bank||b.furniture||!b.style&&!b.villa){add(0,0,0,0,0,H);return levels}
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
 function rim(t,z,over=0){
  const x=t.x-over,y=t.y-over,X=t.x+t.w+over,Y=t.y+t.h+over;
  const r=t.chamfer?Math.min(t.chamfer+over*.5,t.w*.29,t.h*.29):0;
  return (r?[[x+r,y],[X-r,y],[X,y+r],[X,Y-r],[X-r,Y],[x+r,Y],[x,Y-r],[x,y+r]]:
   [[x,y],[X,y],[X,Y],[x,Y]]).map(([a,b])=>[a,b,z]);
 }
 function course(o,t,lo,hi,over,c,top=c){
  const base=rim(t,lo,over),roof=rim(t,hi,over);
  for(let i=0;i<base.length;i++){
   const j=(i+1)%base.length;
   face(o,[base[i],base[j],roof[j],roof[i]],c,3);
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
 function upperFloor(o,t,b){
  const {z,top,style}=t,tower=style==='tower',office=style==='office'||style==='modern'||style==='clerestory';
  const trim=tower?'#efe6d6':office?'#bac5c7':style==='brick'?'#d7c7ae':'#f1e5d4';
  const facade=style==='wing'?'#536774':style==='brick'?'#b47a5f':tower?'#e7daca':b.color||'#c4c6be';
  course(o,t,z,top,0,facade,'#797f80');
  const ring=rim(t,z),floors=Math.max(1,Math.round((top-z)/27)),storey=(top-z)/floors;
  for(let j=0;j<floors;j++){
   const base=z+j*storey;
   if(office||tower)course(o,t,base,base+1.6,tower?2.45:1.04,trim);
   for(let i=0;i<ring.length;i++){
    const [x,y]=ring[i],[X,Y]=ring[(i+1)%ring.length],span=Math.hypot(X-x,Y-y),dx=(X-x)/span,dy=(Y-y)/span;
    const at=(u,d,h)=>[x+dx*u+dy*d,y+dy*u-dx*d,base+h];
    const panel=(u,v,d,lo,hi,c,mat=0)=>face(o,[at(u,d,lo),at(v,d,lo),at(v,d,hi),at(u,d,hi)],c,mat);
    const bays=Math.max(1,Math.round(span/(office?18:24))),step=span/bays;
    const low=storey<16?2:office?3.2:5.8,high=storey-(office?2.4:4.2);
    if(office||tower){
     panel(.55,span-.55,.16,low,high,tower?'#387585':'#254859',4);
     for(let k=1;k<bays;k++)panel(k*step-.55,k*step+.55,.27,low,high,office?'#253f4c':trim);
     panel(0,span,.18,high,high+1.05,trim,3);
     if(span>28)panel(.35,2.4,.28,0,storey,tower?'#d4c197':'#526a76',5);
    }else{
     for(let k=0;k<bays;k++){
      const a=k*step+step*.18,e=(k+1)*step-step*.18;
      panel(a-1,e+1,.13,low-1,high+1,trim,3);
      panel(a,e,.24,low,high,'#335c70',4);
      panel(a,e,.33,high-4.8,high-4,trim);
      panel((a+e)/2-.38,(a+e)/2+.38,.34,low,high,trim);
      face(o,[at(a-1,.16,low),at(e+1,.16,low),at(e+1,1.35,low),at(a-1,1.35,low)],trim,3);
     }
    }
    const street=(dy<-.99&&b.x%360===78)||(dy>.99&&b.x%360===192)||(dx>.99&&b.y%360===78)||(dx<-.99&&b.y%360===192);
    if((street||b.villa&&dx<-.99)&&(tower||style==='terrace'||b.villa)&&span>33){
     const u=style==='terrace'?span*.21:2,v=span-u;
     face(o,[at(u,0,1.5),at(v,0,1.5),at(v,7,1.5),at(u,7,1.5)],trim,3);
     panel(u,v,7,0,1.5,trim,3);panel(u,v,7,10,10.6,'#293b42',5);
     for(let k=0;k<=bays*3;k++){const a=u+k*(v-u-.4)/(bays*3);panel(a,a+.4,7,1.5,10,'#3b4649')}
     for(const a of [u,v])face(o,[at(a,0,10),at(a,7,10),at(a,7,10.6),at(a,0,10.6)],'#293b42',5);
    }
   }
  }
  course(o,t,top-1.8,top,office?2.4:1.7,trim,'#747c81');
 }
 function architecture(o,b){
  if(b.plain){plainBuilding(o,b);return}
  const tiers=buildingTiers(b),first=tiers[0],last=tiers.at(-1),H=b.height||95;
  box(o,b.x,b.y,b.w,b.h,0,first.top,b.color||'#a7aaa3',3);
  for(let side=0;side<4;side++)facade(o,b,side);
  if(b.bank){specialBuilding(o,b);return}
  course(o,first,first.top-1.9,first.top,1.5,'#e8ddcb','#969693');
  for(const tier of tiers.slice(1))upperFloor(o,tier,b);
  if(b.style==='cottage'||b.style==='terrace'){
   const eave=last.top;
   pitchedRoof(o,last,eave,H-eave+(H<45?14:0),3.1,b.style==='cottage'?'#af6244':'#8c5744');
   // A lower porch roof meets the main hip over the front entrance.
   const cx=b.x+b.w*.5,points=[[cx-21,b.y-7,35],[cx+21,b.y-7,35],[cx,b.y-7,44]];
   face(o,points,'#eee0ca',3);
   for(let i=0;i<2;i++){
    const a=points[i],v=points[2];face(o,[a,v,[v[0],b.y+12,v[2]],[a[0],b.y+12,a[2]]],'#974e36',3);
   }
   box(o,last.x+last.w*.71,last.y+last.h*.5,6,6,eave,eave+17,'#915946',3);
  }else if(b.style==='tower'){
   const cx=last.x+last.w*.5,cy=last.y+last.h*.5;
   box(o,cx-11,cy-10,22,20,H,H+6,'#d7cdbf',3);
   box(o,cx-.55,cy-.55,1.1,1.1,H+6,H+14,'#5d6771',5);
   box(o,cx-.68,cy-.68,1.36,1.36,H+14,H+15,'#fc6961',7);
   // Neon outlines wake up at dusk and make each tower recognisable from afar.
   const hue=['#37e0ef','#ff5f8f','#ffb347','#9f7bff'][Math.floor(b.x*.013+b.y*.007)%4];
   for(const tier of tiers.slice(1)){
    const ring=rim(tier,tier.top,2.7),top=rim(tier,tier.top+1.1,2.7);
    for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;face(o,[ring[i],ring[j],top[j],top[i]],hue,12)}
   }
   if(H>190)for(const [u,v] of [[last.x+last.w*.5,last.y-.8],[last.x+last.w*.5,last.y+last.h+.2],[last.x-.8,last.y+last.h*.5],[last.x+last.w+.2,last.y+last.h*.5]])box(o,u-.6,v,1.2,.6,39,H,hue,12);
  }else if(b.style!=='modern'){
   box(o,last.x+8,last.y+10,15,12,last.top,last.top+5,'#939a9b');
   box(o,last.x+10,last.y+11,11,10,last.top+5,last.top+5.25,'#4e585a');
  }
 }
 function specialBuilding(o,b){const H=b.height||95;
  if(b.bank){const y=b.y+b.h;for(const dx of [13,43,b.w-49,b.w-19]){box(o,b.x+dx,y+1,6,6,0,44,'#e7e1d3',3);box(o,b.x+dx-2,y,10,9,0,3,'#bbbcb0',3);box(o,b.x+dx-2,y,10,9,41,44,'#bbbcb0',3)}box(o,b.x-3,y-1,b.w+6,10,44,49,'#b4b8ad',3);face(o,[[b.x-3,y+10,49],[b.x+b.w+3,y+10,49],[b.x+b.w/2,y+10,65]],'#d3d0be',3);box(o,b.x+b.w/2-32,y+10,64,1,48,61,'#183b43');const letters=['111101111101101','110101110101110','101111111111101','101110100110101'];const patterns={B:['110','101','110','101','110'],A:['010','101','111','101','101'],N:['101','111','111','111','101'],K:['101','110','100','110','101']};for(let n=0;n<4;n++)for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(patterns['BANK'[n]][r][c]==='1')box(o,b.x+b.w/2-27+n*14+c*3,y+11,2.4,.4,58-r*1.6,59.3-r*1.6,'#ebd69b',7);return}
 }
 function coast(o,mark){
  // The beach lies beyond the driveable promenade.
  for(let i=0;i<42;i++){
   const x=2280+(i%3)*10,y=60+i*126,start=o.length/10;
   // Keep the access to the bridge open.
   if(Math.abs(y-MAP.bridge.y)<84)continue;
   polygonColumn(o,x,y,0,.7,24,'#c7ab88',5);
   for(let j=0;j<10;j++){
    const point=k=>[x+20*Math.cos(k*Math.PI/5),y+20*Math.sin(k*Math.PI/5),19];
    face(o,[[x,y,25],point(j),point(j+1)],j%2?'#fff2d6':i%2?'#f26651':'#28aba9');
   }
   for(const dy of [-13,2])quad(o,x+3,y+dy,24,9,'#fff6dd',0,.02);
   if(i%3===0){
    const ax=x+202+(i*109)%312;
    const hull=(z,f)=>[[0,-36],[7,-23],[11,-6],[11,14],[8,30],[-8,30],[-11,14],[-11,-6],[-7,-23]].map(([u,v])=>[ax+u*f,y+v*f,z+Math.max(0,-v-13)*.074]);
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
   }
   mark(start,x+150,y,230);
  }
 }
 // A cable-stayed bridge: flat deck, four pylons, railings and a neon handrail.
 function bridge(o,mark){
  const {y,to}=MAP.bridge,x0=2215,x1=3534;
  let start=o.length/10;
  quad(o,x0,y-66,x1-x0,132,'#b9bdb2',2,.015);quad(o,x0,y-52,x1-x0,104,'#39444e',1,.045);
  for(const d of [-1,1]){quad(o,x0,y+d*2.15-.65,x1-x0,1.3,'#f3bf5e',0,.11);quad(o,x0,y+d*48-.7,x1-x0,1.4,'#dbdfd4',0,.11)}
  mark(start,(x0+x1)/2,y,800);
  const sag=x=>{const d=Math.min(Math.abs(x-2600),Math.abs(x-3160));return 20+118*Math.max(0,1-d/285)**1.7};
  for(let x=2330;x<3430;x+=55){
   start=o.length/10;
   for(const d of [-1,1]){
    const v=y+d*66,X=Math.min(x+55,3430);
    box(o,x,v-1.2,X-x,2.4,-1,3.2,'#a7b0ae',3);
    box(o,x,v-.5,X-x,1,8.2,9.3,d>0?'#ff5f8f':'#37e0ef',12);
    for(let k=0;k<2;k++)box(o,x+k*27.5,v-.7,1.4,1.4,3,8.2,'#e8654f');
    const a=sag(x),b=sag(X);
    for(const w of [0,1.5])face(o,w?[[x,v,a],[X,v,b],[X,v,b+w],[x,v,a+w]]:[[x,v-.8,a],[X,v-.8,b],[X,v+.8,b],[x,v+.8,a]],'#e8654f');
    face(o,[[x-.3,v,9],[x+.3,v,9],[x+.3,v,a],[x-.3,v,a]],'#d9dcd3');
   }
   mark(start,x+27,y,90);
  }
  for(const x of [2600,3160]){
   start=o.length/10;
   for(const d of [-1,1]){
    const v=y+d*70;
    box(o,x-6,v-4,12,8,-2,142,'#e8654f');box(o,x-7.5,v-5.5,15,11,-2,7,'#c9cdc3',3);box(o,x-7,v-5,14,10,142,146,'#f2e9da');
    box(o,x-.8,v-d*4.3-.3,1.6,.6,12,136,d>0?'#ff5f8f':'#37e0ef',12);
   }
   for(const z of [62,126])box(o,x-4,y-66,8,132,z,z+8,'#e8654f');
   mark(start,x,y,110);
  }
 }
 function island(o,mark){
  const {x,y,w,h}=MAP.island,start=o.length/10,X=x-30,Y=y-30,W=w+60,H=h+60;
  // A ring of sand around the lawn. The roads use the city's own lane markings.
  for(const q of [[X,Y,W,75],[X,Y+H-75,W,75],[X,Y+75,75,H-150],[X+W-75,Y+75,75,H-150]])quad(o,...q,'#e6c796',0,-.05);
  quad(o,X+75,Y+75,W-150,H-150,'#6a9c5e',6,-.08);
  for(const q of [3600,3960,4320])quad(o,q-77,1723,154,874,'#c5c6b8',2);
  for(const q of [1800,2160,2520])quad(o,3523,q-77,874,154,'#c5c6b8',2);
  for(const q of [3600,3960,4320])quad(o,q-66,1734,132,852,'#39444e',1,.04);
  for(const q of [1800,2160,2520])quad(o,3534,q-66,852,132,'#39444e',1,.04);
  for(let r=0;r<3;r++)for(let c=0;c<3;c++){if(c<2)segment(o,3600+c*360,1800+r*360,false);if(r<2)segment(o,3600+c*360,1800+r*360,true)}
  for(let i=0;i<16;i++){
   const side=i%2,px=x+70+Math.floor(i/2)*125,py=side?y+h+4:y-8;
   polygonColumn(o,px,py,0,.7,24,'#c7ab88',5);
   for(let j=0;j<10;j++){
    const point=k=>[px+20*Math.cos(k*Math.PI/5),py+20*Math.sin(k*Math.PI/5),19];
    face(o,[[px,py,25],point(j),point(j+1)],j%2?'#fff2d6':i%3?'#28aba9':'#f2a651');
   }
   for(const dy of [-13,2])quad(o,px+3,py+dy,24,9,'#fff6dd',0,.02);
  }
  mark(start,x+w/2,y+h/2,780);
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
 // The signal faces and the AI use the same 20 second two-phase junction cycle.
 function intersection(o,x,y){
  for(const [fx,fy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const at=(d,u,z)=>[x+d*fx-u*fy,y+d*fy+u*fx,z];
   const p=at(68,69,0);
   polygonColumn(o,p[0],p[1],0,.88,57,'#424d53',6);
   const prism=(d,u,z,l,w,h,c)=>{
    const a=at(d,u,z),b=at(d+l,u+w,z);
    box(o,Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),z,z+h,c);
   };
   prism(67.3,25,55,1.4,45,1.42,'#424d53');
   prism(66,27,39,4,6,16,'#19252b');
   for(let j=0;j<3;j++){
    const z=42+j*5;
    prism(64.8,27.5,z+1.84,1.42,5,.34,'#1b2529');
    face(o,Array.from({length:10},(_,k)=>at(65.93,30+1.93*Math.cos(k*Math.PI/5),z+1.93*Math.sin(k*Math.PI/5))),['#0aff82','#ffa304','#ff0603'][j],11);
   }
  }
 }
 function streetGrid(o,mark){
  for(let n=0;n<16;n++){
   const q=n*360;
   if(n<7)quad(o,q-77,-100,154,MAP.size+220,'#c5c6b8',2);
   quad(o,-100,q-77,2320,154,'#c5c6b8',2);
  }
  for(let n=0;n<16;n++){
   const q=n*360;
   if(n<7)quad(o,q-66,-100,132,MAP.size+220,'#39444e',1,.04);
   quad(o,-100,q-66,2320,132,'#39444e',1,.04);
  }
  // Stop bars, double ochre median, lane edges and zebra crossings stay clear at intersections.
  for(let row=0;row<15;row++)for(let col=0;col<7;col++){
   const x=col*360,y=row*360,start=o.length/10;
   if(col>0&&col<6&&(row>0&&row<=7||row>=10&&row<=13))intersection(o,x,y);
   if(col<6)segment(o,x,y,false);
   segment(o,x,y,true);
   mark(start,x+110,y+110,330);
  }
 }
 function segment(o,x,y,vertical){
  for(const edge of [-1,1]){
   const v=edge===1?66:-68;
   const fixture=(u,v,w,h,z,top,c)=>vertical?box(o,x+v,y+u,h,w,z,top,c):box(o,x+u,y+v,w,h,z,top,c);
   fixture(79,v,202,2,0,1.08,'#b4b1a3');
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
 function staticScene(s,ranges=null){
  const o=[],mark=(start,x,y,r)=>{if(ranges)ranges.push({start,end:o.length/10,x,y,r})};
  if(s.inside){quad(o,0,0,300,260,'#a28a70',2);quad(o,104,104,96,88,'#355960',0,.04)}else{
   quad(o,-120,-120,2440,MAP.size+240,'#6a9c5e',6,-.08);
   quad(o,2220,-120,100,MAP.size+240,'#e6c796',0,-.05);
   quad(o,2320,-1900,5600,MAP.size+3800,'#397d91',4,-.3);
   streetGrid(o,mark);coast(o,mark);bridge(o,mark);island(o,mark);
   for(const g of s.gardens||[]){quad(o,g.x,g.y,g.w,g.h,'#699456',6,.06);quad(o,g.x+g.w/2-5,g.y,10,125,'#c9bd9e',2,.08);for(const x of [g.x,g.x+g.w-3])box(o,x,g.y,3,g.h,0,7,'#527a48',6);box(o,g.x,g.y+g.h-3,g.w,3,0,7,'#527a48',6)}
   for(const p of s.pools||[]){quad(o,p.x-8,p.y-8,p.w+16,p.h+16,'#c1c4bc',2,.08);quad(o,p.x,p.y,p.w,p.h,'#2e8b9b',4,.12)}
  }
  for(const b of s.boxes){
   const start=o.length/10;
   if(!s.inside&&!b.furniture)architecture(o,b);
   else box(o,b.x,b.y,b.w,b.h,b.z0||0,b.height||95,b.color||'#a7aaa3',b.furniture?0:3);
   if(ranges&&!s.inside)ranges.push({start,end:o.length/10,x:b.x+b.w/2,y:b.y+b.h/2,r:Math.hypot(b.w,b.h)*.5+17});
  }
  if(!s.inside){const scenery=dynamicScene({...s,sprites:s.sprites.filter(p=>p.kind==='palm'||p.kind==='tree'||p.kind==='lamp'),routePoints:[],time:0},true);for(const v of scenery)o.push(v)}
  return new Float32Array(o);
 }
 function polygonColumn(o,x,y,z,r,h,c,n=8){const top=[],bottom=[];for(let i=0;i<n;i++){const a=i*2*Math.PI/n;top.push([x+Math.cos(a)*r,y+Math.sin(a)*r,z+h]);bottom.push([x+Math.cos(a)*r,y+Math.sin(a)*r,z]);}face(o,top,c);for(let i=0;i<n;i++)face(o,[bottom[i],bottom[(i+1)%n],top[(i+1)%n],top[i]],c)}
 function crown(o,x,y,z,r,c){const n=8;for(let ring=0;ring<3;ring++){const a=-Math.PI/2+ring*Math.PI/3,b=a+Math.PI/3;for(let i=0;i<n;i++){const u=i*Math.PI*2/n,v=(i+1)*Math.PI*2/n;face(o,[[x+Math.cos(u)*Math.cos(a)*r,y+Math.sin(u)*Math.cos(a)*r,z+Math.sin(a)*r],[x+Math.cos(v)*Math.cos(a)*r,y+Math.sin(v)*Math.cos(a)*r,z+Math.sin(a)*r],[x+Math.cos(v)*Math.cos(b)*r,y+Math.sin(v)*Math.cos(b)*r,z+Math.sin(b)*r],[x+Math.cos(u)*Math.cos(b)*r,y+Math.sin(u)*Math.cos(b)*r,z+Math.sin(b)*r]],c,6)}}}
 // Vertices go straight into one growing typed array instead of a new list per frame.
 const pen={data:new Float32Array(1<<18),length:0,push(...v){
  if(this.length+v.length>this.data.length){const more=new Float32Array(this.data.length*2);more.set(this.data);this.data=more}
  for(let i=0;i<v.length;i++)this.data[this.length++]=v[i];
 }};
 function reserve(n){if(pen.length+n>pen.data.length){const more=new Float32Array(Math.max(pen.data.length*2,pen.length+n));more.set(pen.data);pen.data=more}}
 // People further away keep their pose for a few hundredths of a second. Their
 // position and direction still change on every frame, so they never stutter.
 const poses=new Map();let posesSwept=0;
 function personPose(p,d,s){
  const detail=d<100+80*(s.detail??1)||p.own,id=p.own||p.officer?null:p.look!==undefined?'n'+p.look:p.id?'p'+p.id:null;
  const state=id===null?'':[detail,p.down,p.swimming,p.walking,p.firing,p.punching,p.jumping,p.heldWeapon?.name,p.color,p.speechUntil>s.time,Math.round((p.depth||0)*20)].join();
  const hold=d<70?0:d<180?.034:.067,old=id===null?null:poses.get(id);
  if(old&&old.state===state&&s.time>=old.time&&s.time-old.time<hold){old.used=s.time;return old.data}
  const list=[];
  for(const f of root.City3D.personMesh(p,s.time,detail))face(list,f.pts,f.color,0,.84+Math.min(1.2,f.light)*.14,f.normals);
  const data=new Float32Array(list);
  if(id!==null){
   poses.set(id,{state,time:s.time,used:s.time,data});
   if(Math.abs(s.time-posesSwept)>5){posesSwept=s.time;for(const [k,v] of poses)if(Math.abs(s.time-v.used)>5)poses.delete(k)}
  }
  return data;
 }
 function personScene(o,p,d,s){
  const mesh=personPose(p,d,s),a=p.a||0,ca=Math.cos(a),sa=Math.sin(a);
  const moving=!p.down&&(typeof p.walking==='boolean'?p.walking:!p.remote),phase=s.time*8+(p.x+p.y)*.035;
  const bob=moving?(1-Math.cos(phase*2))*.18:0,sway=moving?Math.sin(phase)*.12:0,lift=p.altitude||0;
  const fast=o===pen;if(fast)reserve(mesh.length);
  const to=fast?pen.data:new Float32Array(mesh.length);let k=fast?pen.length:0;
  for(let i=0;i<mesh.length;i+=10,k+=10){
   const x=mesh[i],z=mesh[i+2],y=mesh[i+1]+sway*Math.max(0,z-9.36)/15.84;
   to[k]=p.x+x*ca-y*sa;to[k+1]=p.y+x*sa+y*ca;to[k+2]=z+lift+bob*Math.min(1,z/10.08);
   to[k+3]=mesh[i+3];to[k+4]=mesh[i+4];to[k+5]=mesh[i+5];to[k+6]=mesh[i+6];
   to[k+7]=mesh[i+7]*ca-mesh[i+8]*sa;to[k+8]=mesh[i+7]*sa+mesh[i+8]*ca;to[k+9]=mesh[i+9];
  }
  if(fast)pen.length=k;else for(const v of to)o.push(v);
 }
 function dynamicScene(s,sceneryOnly=false){
  const co=Math.cos(s.yaw),si=Math.sin(s.yaw),halfAngle=Math.tan((s.fov||74)*Math.PI/360);
  const o=s.pen||[];for(const p of s.sprites){if(!sceneryOnly&&(p.kind==='palm'||p.kind==='tree'||p.kind==='lamp'))continue;const d=sceneryOnly?0:Math.hypot(p.x-s.x,p.y-s.y);if(d>1100)continue;const depth=sceneryOnly?0:(p.x-s.x)*co+(p.y-s.y)*si;
  if(!sceneryOnly&&!p.own&&(depth< -90||Math.abs((p.y-s.y)*co-(p.x-s.x)*si)>Math.max(depth,0)*halfAngle+145))continue;
  if(p.kind==='person')personScene(o,p,d,s);
  else if(p.kind==='car'){
   const detail=d<180+100*(s.detail??1)||p.own,a=p.a||0,ca=Math.cos(a),sa=Math.sin(a);
   for(const f of root.City3D.transportMesh(p,s.time,detail)){
    const mat=f.color==='#31556a'||f.color==='#386b80'?4:f.color==='#fff3ce'||f.color==='#ef4e62'||f.color==='#ffb2b5'?7:f.color===p.color||f.color==='#9aaeb5'||f.color==='#98aeb4'||f.color==='#a5bac1'?5:0;
    face(o,f.pts.map(([x,y,z])=>[p.x+x*ca-y*sa,p.y+x*sa+y*ca,z+(p.altitude||0)]),f.color,mat,.84+Math.min(1.2,f.light)*.14,f.normals?.map(([x,y,z])=>[x*ca-y*sa,x*sa+y*ca,z]));
   }
  }
  else if(p.kind==='palm'){
   const lx=p.leanX||0,ly=p.leanY||0,crown=p.crown||1;
   // Bend the trunk out toward the free side, never move its roots into traffic.
   let lastRing;
   for(let h=0;h<=4;h++){
    const t=h/4,bend=t*(.7+.3*t),r=2.4-.92*t,ring=[];
    for(let i=0;i<8;i++){
     const a=i*Math.PI/4;
     ring.push([p.x+lx*bend+r*Math.cos(a),p.y+ly*bend+r*Math.sin(a),49*t]);
    }
    if(lastRing)for(let i=0;i<8;i++){
     const j=(i+1)%8;
     face(o,[lastRing[i],lastRing[j],ring[j],ring[i]],h%2?'#806d50':'#877255');
    }
    lastRing=ring;
   }
   face(o,lastRing,'#806d50');
   const segments=6;for(let i=0;i<12;i++){const a=i*2.399963,dx=Math.cos(a),dy=Math.sin(a),rx=-dy,ry=dx;function leaf(t,side){const r=t*(23+(i%3)*3.7),w=Math.sin(t*Math.PI)*(3.1+i%3*.44),z=49+(7+i%5)*Math.sin(t*Math.PI)-(i%3===0?16:i%3===1?7:-3)*t*t-Math.abs(side)*w*.48,wind=Math.sin(s.time*1.2+p.x*.03+i)*t*t*.6;return[p.x+lx+(dx*r+rx*w*side+wind)*crown,p.y+ly+(dy*r+ry*w*side)*crown,z]}for(let j=0;j<segments;j++){const a=j/segments,b=(j+1)/segments;for(const side of [-1,1]){
    const col=['#205638','#427134','#748f37','#286542'][i%4];
    face(o,[leaf(a,0),leaf(b,0),leaf(b,side*.54),leaf(a,side*.54)],col,6);
    for(let k=0;k<3;k++){
     const v=a+(b-a)*k/3,w=Math.min(1,v+.064);
     const tip=leaf(w,side*(.91+.14*Math.sin(i+v*93)));tip[2]-=1.28;
     face(o,[leaf(v,side*.42),leaf(Math.min(1,v+.055),side*.43),tip],col,6,.82+.16*Math.cos(k*5+i));
    }
   }}}}
  else if(p.kind==='tree'){polygonColumn(o,p.x,p.y,0,3,30,'#77634a');crown(o,p.x,p.y,40,18,'#4e7045');crown(o,p.x-8,p.y+5,45,12,'#668252')}
  else if(p.kind==='lamp'){const a=p.a||0,ca=Math.cos(a),sa=Math.sin(a);for(const f of root.City3D.lampMesh(p))face(o,f.pts.map(([x,y,z])=>[p.x+x*ca-y*sa,p.y+x*sa+y*ca,z]),f.color,f.color==='#ffefba'?7:0)}
  else if(p.kind==='pickup'){box(o,p.x-5,p.y-5,10,10,3,13,'#73bc83',7)}else if(p.kind==='estate'){box(o,p.x-3,p.y-3,6,6,0,15,p.owned?'#64b283':'#c4ac75',7)}
 }
 const route=s.routePoints||[];for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],len=Math.hypot(b.x-a.x,b.y-a.y);if(len<.1)continue;const x=-(b.y-a.y)/len*2.5,y=(b.x-a.x)/len*2.5;face(o,[[a.x+x,a.y+y,.19],[b.x+x,b.y+y,.19],[b.x-x,b.y-y,.19],[a.x-x,a.y-y,.19]],'#5bc1df',7)}return s.pen?o:new Float32Array(o)}
 function bind(buffer){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,STRIDE,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,STRIDE,12);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,1,gl.FLOAT,false,STRIDE,24);gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,3,gl.FLOAT,false,STRIDE,28)}
 // One persistent GPU mesh per model and detail level. Both passes share the
 // same transforms. A frame uploads only 48 bytes per instance.
 const models=new Map();
 function splitScene(s){
  const groups=new Map(),rest=[];
  const cs=Math.cos(s.yaw),sn=Math.sin(s.yaw),tan=Math.tan((s.fov||74)*Math.PI/360);
  for(const p of s.sprites){
   const auto=p.kind==='car'&&(!p.vehicleType||p.vehicleType==='car');
   if(!auto&&p.kind!=='palm'&&p.kind!=='lamp'){rest.push(p);continue}
   const x=p.x-s.x,y=p.y-s.y,d=Math.hypot(x,y),z=cs*x+sn*y;
   const nearShadow=(s.daylight??1)>.06&&s.detail>.61&&d<430;
   if(!p.own&&!nearShadow&&(z< -75||z>1800||Math.abs(y*cs-x*sn)>z*tan+86*(1+tan)))continue;
   if(auto&&d>1100)continue;
   const model=['sport','suv','compact'].includes(p.model)?p.model:'sedan';
   const quality=s.detail??1;
   const lod=quality>.74&&(p.own||d<125)?'high':p.own||d<130+quality*125;
   const key=auto?[model,!!p.police,!!p.taxi,lod].join(':'):p.kind;
   if(!groups.has(key))groups.set(key,{key,model,lod,kind:p.kind,police:!!p.police,taxi:!!p.taxi,rows:[]});
   const data=groups.get(key).rows;
   data.push(p.x,p.y,p.altitude||0,p.a||0);
   if(auto){
    const [sx,sz]=({sport:[1.06,1.06],suv:[1.1,1.1],compact:[.83,.83]})[model]||[1,1];
    const phase=p.wheelAngle??(Math.abs(p.speed||0)>.5?-(p.x*Math.cos(p.a||0)+p.y*Math.sin(p.a||0))/(4.8*sz):0);
    data.push(3,sx,sz,phase,...rgb(p.color||'#a6f5c5'),p.pitchLoad||0);
   }else data.push(p.kind==='palm'?1:2,p.leanX||0,p.leanY||0,p.crown||1,1,1,1,1);
  }
  return {groups:[...groups.values()],rest};
 }
 function modelData(g){
  if(g.kind!=='car')return dynamicScene({x:0,y:0,yaw:0,time:0,sprites:[{kind:g.kind,x:0,y:0,a:0}]},true);
  const out=[],marker='#fefdfc';
  const car={color:marker,model:g.model,taxi:g.taxi,police:g.police};
  for(const f of root.City3D.carMesh(car,g.lod)){
   const c=f.color,mat=f.axle?9:c===marker?8:
    ['#31556a','#386b80','#7599a5','#9bbdc5'].includes(c)?4:
    ['#fff3ce','#ef4e62','#ffb2b5','#56bbfa','#f4516e'].includes(c)?7:
    ['#adbdc5','#cadce1','#9aaeb5','#98aeb4','#a5bac1','#71828a','#8a9b9d'].includes(c)?5:0;
   face(out,f.pts,mat===8?'#ffffff':c,mat,.84+Math.min(1.2,f.light)*.14,f.normals);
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
   for(let i=4;i<7;i++){
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,48,16*(i-4));gl.vertexAttribDivisor(i,1);
   }
   gl.drawArraysInstanced(gl.TRIANGLES,0,size,g.rows.length/12);
  }
  for(let i=4;i<7;i++){gl.disableVertexAttribArray(i);gl.vertexAttribDivisor(i,0);gl.vertexAttrib4f(i,0,0,0,0)}
 }
 let cachedBoxes=[],cachedPools=[],cachedInside=null;
 const buildingRanges=[];
 // Submit contiguous runs of visible blocks. The roads and vegetation span the map.
 function drawStatic(s,shadow,reach=1100){
  bind(staticBuffer);
  const co=Math.cos(s.yaw),si=Math.sin(s.yaw),tan=Math.tan((s.fov||74)*Math.PI/360);
  let first=0;
  for(const b of buildingRanges){
   const dx=b.x-s.x,dy=b.y-s.y,depth=dx*co+dy*si;
   const outside=shadow?dx*dx+dy*dy>(reach+b.r)**2:
    depth+b.r<0||depth-b.r>1800||Math.abs(dy*co-dx*si)>depth*tan+b.r*(1+tan);
   if(outside){
    if(first<b.start)gl.drawArrays(gl.TRIANGLES,first,b.start-first);
    first=b.end;
   }
  }
  if(first<staticCount)gl.drawArrays(gl.TRIANGLES,first,staticCount-first);
 }
 function draw(ctx,W,H,dpr,s){if(!init())return false;
  try{
   const resolution=Math.min(dpr,(s.detail??1)<.75?1:1.6),pw=Math.round(W*resolution),ph=Math.round(H*resolution);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
   if(cachedInside!==s.inside||cachedBoxes.length!==s.boxes.length||cachedBoxes.some((b,i)=>b!==s.boxes[i])||cachedPools.length!==(s.pools||[]).length||sceneKey===''){buildingRanges.length=0;
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,cityMap);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GRID.w,GRID.h,gl.RGBA,gl.UNSIGNED_BYTE,districtPixels(s.boxes));gl.activeTexture(gl.TEXTURE0);
   const vertices=staticScene({...s,sprites:s.sprites.filter(p=>p.kind==='tree')},buildingRanges);staticCount=vertices.length/10;gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);cachedBoxes=s.boxes.slice();cachedPools=(s.pools||[]).slice();cachedInside=s.inside;sceneKey='ready'}
   const sun=solar(s);
   function lightUniforms(pr){
    gl.uniform3fv(at(pr,'sunlight'),sun);
    gl.uniform1f(at(pr,'elapsed'),s.time||0);
   }
   const {groups,rest}=splitScene(s);prepare(groups);
   pen.length=0;dynamicScene({...s,sprites:rest,pen});const dynamicCount=pen.length/10;gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,pen.data.subarray(0,pen.length),gl.DYNAMIC_DRAW);const center=[Math.round(s.x/16)*16,Math.round(s.y/16)*16,0];
   if(!s.inside&&(s.daylight??1)>.06&&(s.detail??1)>.61){
   gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);gl.viewport(0,0,SHADOW,SHADOW);gl.clear(gl.DEPTH_BUFFER_BIT);gl.colorMask(false,false,false,false);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(2,3);gl.useProgram(shadowProgram);lightUniforms(shadowProgram);gl.uniform3fv(at(shadowProgram,'shadowCenter'),center);drawStatic(s,true,Math.min(1100,500/Math.max(.2,sun[2])+40));bind(dynamicBuffer);gl.drawArrays(gl.TRIANGLES,0,dynamicCount);drawInstances(groups);gl.disable(gl.POLYGON_OFFSET_FILL);gl.colorMask(true,true,true,true);
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,pw,ph);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);lightUniforms(program);const proj=s.fov?W/(2*Math.tan(s.fov*Math.PI/360)):W*.66,eye=s.eye??22,horizon=H*(.44+(s.pitch||0));gl.uniform4f(at(program,'camera'),s.x,s.y,eye,s.yaw);gl.uniform4f(at(program,'projection'),2*proj/W,2*proj/H,1-2*horizon/H,0);gl.uniform3fv(at(program,'shadowCenter'),center);gl.uniform1f(at(program,'detail'),s.detail??1);gl.uniform1f(at(program,'indoors'),s.inside?1:0);gl.uniform3f(at(program,'weather'),s.daylight??1,s.dusk??0,s.time||0);
   const own=s.driving&&s.sprites.find(p=>p.kind==='car'&&p.own&&(p.altitude||0)<4&&(!p.vehicleType||['car','motorcycle'].includes(p.vehicleType)));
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
   const bike=own&&own.vehicleType==='motorcycle';gl.uniform2f(at(program,'carSize'),bike?18:31,bike?6:17);
   gl.uniform4f(at(program,'headlamps'),own?own.x:0,own?own.y:0,own?Math.cos(own.a):0,own?Math.sin(own.a):0);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shadowMap);gl.uniform1i(at(program,'shadows'),0);drawStatic(s,false);bind(dynamicBuffer);gl.drawArrays(gl.TRIANGLES,0,dynamicCount);drawInstances(groups);
   if(!s.inside){
    // Draw the far plane last so opaque architecture rejects hidden sky pixels.
    gl.useProgram(skyProgram);
    gl.uniform3fv(at(skyProgram,'sunlight'),sun);
    gl.uniform1f(at(skyProgram,'heading'),s.yaw);
    gl.uniform4f(at(skyProgram,'projection'),2*proj/W,2*proj/H,1-2*horizon/H,s.intro?.054:.014);
    gl.uniform3f(at(skyProgram,'weather'),s.daylight??1,s.dusk??0,s.time||0);
    gl.drawArrays(gl.TRIANGLES,0,3);
   }else{ctx.fillStyle='#415562';ctx.fillRect(0,0,W,H)}
   ctx.drawImage(canvas,0,0,W,H);
   // Preserve the multiplayer labels and opponent health without drawing through walls.
   for(const p of s.sprites){if(!p.remote&&!p.angry)continue;const dx=p.x-s.x,dy=p.y-s.y,d=dx*Math.cos(s.yaw)+dy*Math.sin(s.yaw);if(d<5||d>650)continue;const len=Math.hypot(dx,dy);if(s.boxes.some(b=>{const hit=root.City3D.rayBox(s.x,s.y,dx/len,dy/len,b);return hit&&hit.d<len-20}))continue;const k=proj/d,x=W/2+(-dx*Math.sin(s.yaw)+dy*Math.cos(s.yaw))*k,y=horizon+(eye-(p.kind==='car'?43:31)-(p.altitude||0))*k;if(p.remote){ctx.font='bold '+Math.max(10,6*k)+'px Arial';ctx.textAlign='center';ctx.fillStyle='#14222ddd';ctx.fillRect(x-21*k,y-8*k,42*k,9*k);ctx.fillStyle='#fff3d8';ctx.fillText(p.name||'',x,y,42*k)}if(p.angry||p.remote){ctx.fillStyle='#172c38';ctx.fillRect(x-8*k,y,16*k,2*k);ctx.fillStyle='#e99a7c';ctx.fillRect(x-8*k,y,16*k*Math.max(0,p.remote?p.health:p.hp)/100,2*k)}}
document.documentElement.dataset.renderer='webgl2';return true;
  }catch(e){failed=true;console.warn('3D-Grafik zurückgesetzt:',e.message);return false}
 }
 root.CityGPU={MAP,GRID,buildingTiers,solar,districtPixels,surfacePixels,draw,staticScene,dynamicScene,splitScene,modelData};
})(typeof window==='undefined'?globalThis:window);
