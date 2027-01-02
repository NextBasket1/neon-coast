// Particles: smoke, dust, sparks, flames, water, splinters and confetti. They use
// Math.random, so the seeded random numbers of the game stay untouched.
(function(root){
 const SMOKE=0,SPARK=1,FLAME=2,SHARD=3,DROP=4,list=[],SIZE=16;
 let limit=420,room=false,program=null,buffer=null,context=null,places=null;
 const R=(a,b)=>a+Math.random()*(b-a),hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255);
 function add(kind,x,y,z,o={}){
  if(list.length>=limit){if(kind===SMOKE||kind===DROP)return;list.shift()}
  list.push({kind,x,y,z,vx:0,vy:0,vz:0,size:1,grow:0,t:1,life:1,c:[1,1,1],alpha:1,drag:1,fall:0,rot:R(0,6.3),spin:0,seed:Math.random(),room,...o,...(o.t?{life:o.t}:{})});
 }
 const scaled=n=>{n*=limit/420;return Math.floor(n)+(Math.random()<n%1?1:0)};
 const api={
  list,add,
  smoke(x,y,z,n=1,o={}){for(let i=scaled(n);i>0;i--)add(SMOKE,x+R(-2,2),y+R(-2,2),z,{vx:R(-6,6)+(o.vx||0),vy:R(-6,6)+(o.vy||0),vz:R(5,13)*(o.rise??1),size:R(2.4,4)*(o.size||1),grow:R(7,12)*(o.size||1),t:R(.9,1.9)*(o.time||1),c:o.c||[.78,.78,.77],alpha:o.alpha??.4,drag:1.5})},
  dust(x,y,n=1,c=[.62,.54,.4]){for(let i=scaled(n);i>0;i--)add(SMOKE,x+R(-2,2),y+R(-2,2),1.5,{vx:R(-14,14),vy:R(-14,14),vz:R(4,15),size:R(1.8,3),grow:R(8,13),t:R(.6,1.3),c,alpha:.34,drag:2.2})},
  sparks(x,y,z,n=10,dx=0,dy=0){for(let i=scaled(n);i>0;i--){const a=R(0,6.3),v=R(20,120);add(SPARK,x,y,z,{vx:Math.cos(a)*v+dx*R(.2,1),vy:Math.sin(a)*v+dy*R(.2,1),vz:R(5,85),size:R(.18,.38),t:R(.25,.8),c:[1,R(.55,.85),R(.18,.4)],drag:.7,fall:150})}},
  shards(x,y,z,n=10,c=[.75,.86,.9],size=1,dx=0,dy=0){for(let i=scaled(n);i>0;i--){const a=R(0,6.3),v=R(8,60);add(SHARD,x+R(-3,3),y+R(-3,3),z+R(-2,3),{vx:Math.cos(a)*v+dx*R(.1,.7),vy:Math.sin(a)*v+dy*R(.1,.7),vz:R(15,70),size:R(.35,1)*size,t:R(1.6,3.4),c,drag:.35,fall:130,spin:R(-13,13)})}},
  flame(x,y,z,n=1,o={}){for(let i=scaled(n);i>0;i--)add(FLAME,x+R(-2,2)*(o.size||1),y+R(-2,2)*(o.size||1),z,{vx:R(-4,4)+(o.vx||0),vy:R(-4,4)+(o.vy||0),vz:R(10,24)*(o.rise??1),size:R(2,3.6)*(o.size||1),grow:-1.6*(o.size||1),t:R(.25,.6)*(o.time||1),c:o.c||[1,.42,.1],alpha:o.alpha??.8,drag:1.2})},
  drops(x,y,z,n=1,dx=0,dy=0,c=[.72,.8,.86]){for(let i=scaled(n);i>0;i--)add(DROP,x+R(-1.5,1.5),y+R(-1.5,1.5),z,{vx:dx*R(.3,1)+R(-9,9),vy:dy*R(.3,1)+R(-9,9),vz:R(8,30),size:R(.5,1.5),grow:3.5,t:R(.25,.55),c,alpha:.34,drag:1,fall:95})},
  // What used to be only coloured dots seen from above.
  burst(x,y,z,color,n){
   if(n>=30){for(const c of ['#a6f5c5','#ffd36b','#ef7d74','#6ec3e8','#f6f0e2'])api.shards(x,y,z+14,n/5,hex(c),1.1);return}
   if(color==='#c7c7b1'){api.smoke(x,y,z,2,{c:[.72,.69,.62],size:.6,alpha:.45,time:.6});api.shards(x,y,z,3,[.6,.57,.5],.6);api.sparks(x,y,z,3);return}
   api.smoke(x,y,z,Math.min(4,n/3),{c:[.85,.79,.68],size:.55,alpha:.3,time:.5});
  },
  // A crash: k is the strength from CarRig.hit, (dx,dy) the way things fly.
  crash(x,y,k,color='#c8ced0',dx=0,dy=0){
   api.sparks(x,y,7,8+k*60,dx,dy);if(k>.08)api.shards(x,y,9,4+k*26,hex(/^#[\da-f]{6}$/i.test(color)?color:'#c8ced0'),1,dx,dy);
   if(k>.15){api.shards(x,y,11,k*46,[.74,.88,.9],.7,dx,dy);api.shards(x,y,6,k*14,[.09,.1,.11],2.1,dx,dy)}
   api.smoke(x,y,6,1+k*9,{c:[.62,.6,.57],alpha:.34});
  },
  // Trails of one car for one frame. o: brake, boost, wet, soil, near.
  car(c,dt,o={}){
   const speed=Math.abs(c.speed||0),fx=Math.cos(c.a),fy=Math.sin(c.a),slide=Math.hypot(c.slideX||0,c.slideY||0),rate=n=>n*dt;
   const at=(u,v)=>[c.x+u*fx-v*fy,c.y+u*fy+v*fx],rear=[at(-15,-9),at(-15,9)],lift=c.rig?.h||0;
   if((c.altitude||0)>3)return;
   const grip=o.brake&&speed>75&&!(o.wet>.4)?speed/4.5:o.boost&&speed<125&&speed>4?42:slide>38?slide/5:0;
   if(grip)for(const [x,y] of o.brake?[...rear,at(15,-9),at(15,9)]:rear)api.smoke(x,y,1.2,rate(grip),{c:[.86,.86,.85],alpha:.42,size:.9,vx:fx*c.speed*.15,vy:fy*c.speed*.15,rise:.6});
   if(o.soil&&speed>22)for(const [x,y] of rear)api.dust(x,y,rate(speed/9),o.soil);
   if(o.wet>.25&&speed>40)for(const [x,y] of rear)api.drops(x,y,1.5,rate(speed/4*o.wet),-fx*c.speed*.2,-fy*c.speed*.2);
   if(o.boost)for(const v of [-5,5]){const [x,y]=at(-25,v);api.flame(x,y,3.6,rate(46),{size:.42,c:[.25,.55,1],vx:-fx*40+fx*c.speed*.9,vy:-fy*40+fy*c.speed*.9,rise:.1,time:.4})}
   const hurt=root.CarRig?.isCar(c)?root.CarRig.engine(c):0;
   if(hurt>.38){const [x,y]=at(13,0),dark=Math.max(.2,.78-hurt*.6),burns=hurt>.93;api.smoke(x,y,(burns?24:15.5)+lift,rate(5+hurt*15),{c:[dark,dark,dark*.98],size:.75+hurt*.6,alpha:.24+hurt*.22,time:1+hurt*.7,rise:1.7,vx:fx*c.speed*.5,vy:fy*c.speed*.5})}
   if(hurt>.93){const [x,y]=at(12,0);api.flame(x,y,16+lift,rate(55),{size:1.75,time:1.25,alpha:.3,vx:fx*c.speed*.7,vy:fy*c.speed*.7})}
  },
  setDetail(d,touch){limit=Math.round((touch?190:420)*(d>.74?1:d>.61?.7:.45))},
  setRoom(v){room=!!v},
  tick(dt,ground=()=>0){
   for(let i=list.length-1;i>=0;i--){
    const p=list[i];p.t-=dt;if(p.t<=0){list[i]=list[list.length-1];list.pop();continue}
    const d=Math.exp(-p.drag*dt);p.vx*=d;p.vy*=d;p.vz=p.vz*d-p.fall*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.size=Math.max(.05,p.size+p.grow*dt);p.rot+=p.spin*dt;
    if(p.kind===SHARD||p.kind===SPARK){const g=ground(p.x,p.y)+.15;if(p.z<g){p.z=g;p.vz=Math.abs(p.vz)>14?-p.vz*.32:0;p.vx*=.6;p.vy*=.6;p.spin*=.5;if(!p.vz){p.vx*=.5;p.vy*=.5;p.spin=0;p.flat=1}}}
   }
  },
  // Farthest first, so smoke in front covers smoke behind.
  rows(s){
   const co=Math.cos(s.yaw),si=Math.sin(s.yaw),seen=[];
   for(const p of list){if(p.room!==!!s.inside)continue;const d=(p.x-s.x)*co+(p.y-s.y)*si;if(d>4&&d<700)seen.push([d,p])}
   seen.sort((a,b)=>b[0]-a[0]);const out=new Float32Array(seen.length*SIZE);
   seen.forEach(([,p],i)=>{const k=p.t/p.life,fade=p.kind===SMOKE?Math.min(1,(1-k)*7)*k:p.kind===SHARD?Math.min(1,k*5):Math.min(1,k*2.5);
    out.set([p.x,p.y,p.z,p.size,...p.c,p.alpha*fade,p.vx,p.vy,p.vz,p.kind,p.flat?0:p.rot,p.seed,k,p.flat||0],i*SIZE)});
   return out;
  },
  reset(){program=buffer=places=null},
  draw(gl,s,v){
   const data=api.rows(s);if(!data.length)return;
   if(context!==gl||!program){context=gl;build(gl)}
   const u=n=>places[n]??=gl.getUniformLocation(program,n);
   gl.useProgram(program);gl.uniform4f(u('camera'),s.x,s.y,v.eye,s.yaw);gl.uniform4f(u('projection'),...v.projection);
   gl.uniform3f(u('light'),s.daylight??1,s.dusk??0,s.time||0);gl.uniform1i(u('surface'),1);gl.uniform1f(u('indoors'),s.inside?1:0);
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
   for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,SIZE*4,i*16);gl.vertexAttribDivisor(i,1)}
   // The canvas itself has to stay opaque, so only the colours are mixed.
   gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);gl.depthMask(false);
   gl.drawArraysInstanced(gl.TRIANGLES,0,6,data.length/SIZE);
   gl.depthMask(true);gl.disable(gl.BLEND);for(let i=0;i<4;i++)gl.vertexAttribDivisor(i,0);
  }
 };
 const vertex=`#version 300 es
 precision highp float;
 layout(location=0)in vec4 place;layout(location=1)in vec4 tint;layout(location=2)in vec4 flight;layout(location=3)in vec4 extra;
 uniform vec4 camera;uniform vec4 projection;
 out vec2 vUV;out vec4 vTint;flat out vec3 vInfo;out float vHeight;
 void main(){
  vec2 q=vec2[6](vec2(-1.,-1.),vec2(1.,-1.),vec2(1.,1.),vec2(-1.,-1.),vec2(1.,1.),vec2(-1.,1.))[gl_VertexID];
  vec3 right=vec3(-sin(camera.w),cos(camera.w),0.),ahead=vec3(cos(camera.w),sin(camera.w),0.),p=place.xyz;float kind=flight.w,c=cos(extra.x),s=sin(extra.x);
  if(kind==1.||kind==4.){
   // Sparks and drops are drawn out along their way.
   vec2 way=vec2(dot(flight.xyz,right),flight.z)+vec2(0.,.001);float len=length(way);way/=len;
   vec2 o=way*q.y*(place.w+len*(kind==1.?.022:.03))+vec2(-way.y,way.x)*q.x*place.w;p+=right*o.x+vec3(0.,0.,o.y);
  }else if(kind==3.){
   vec3 a=vec3(c,s,0.),b=vec3(-s*s,c*s,c);if(extra.w>.5){a=vec3(cos(extra.y*6.),sin(extra.y*6.),0.);b=vec3(-a.y,a.x,0.);}
   p+=(a*q.x+b*q.y*(.45+.5*extra.y))*place.w*.5;
  }else{vec2 o=mat2(c,s,-s,c)*q*place.w;p+=right*o.x+vec3(0.,0.,o.y);}
  vec2 delta=p.xy-camera.xy;float d=dot(delta,ahead.xy),side=dot(delta,right.xy);
  gl_Position=vec4(side*projection.x,(p.z-camera.z)*projection.y+projection.z*d,((projection.w+1.)*d-2.*projection.w)/(projection.w-1.),d);
  vUV=q;vTint=tint;if(kind!=3.&&kind!=1.)vTint.a*=smoothstep(6.,34.,d);vInfo=vec3(kind,extra.y,extra.z);vHeight=p.z/max(1.,place.w);
  if(kind==3.)vTint.rgb*=.7+.5*abs(sin(extra.x*2.+extra.y*5.));
 }`;
 const fragment=`#version 300 es
 precision highp float;
 in vec2 vUV;in vec4 vTint;flat in vec3 vInfo;in float vHeight;uniform sampler2D surface;uniform vec3 light;uniform float indoors;out vec4 color;
 void main(){
  float r=length(vUV),day=mix(light.x,.85,indoors);vec3 sun=mix(vec3(.2,.25,.36),mix(vec3(1.),vec3(1.,.77,.62),light.y),day);
  if(vInfo.x==3.){color=vec4(vTint.rgb*sun*vTint.a,vTint.a);return;}
  if(vInfo.x==1.){float a=(1.-abs(vUV.x))*smoothstep(1.,.2,abs(vUV.y))*vTint.a;color=vec4(mix(vTint.rgb,vec3(1.,.95,.8),.45*vInfo.z)*a*1.5,0.);return;}
  if(vInfo.x==4.){float a=(1.-smoothstep(.2,1.,r))*vTint.a;color=vec4(vTint.rgb*sun*a,a);return;}
  vec2 uv=vUV*.13+vInfo.y*vec2(7.3,3.7)+(1.-vInfo.z)*.05;
  float n=texture(surface,uv).g*.65+texture(surface,uv*2.7+.3).b*.35;
  float body=smoothstep(1.,.15,r+(n-.5)*1.5)*smoothstep(1.,.8,r);
  if(vInfo.x==2.){float a=body*vTint.a;color=vec4(mix(vTint.rgb,vec3(1.,.88,.55),smoothstep(.35,.95,body)*vInfo.z)*a*1.4,a*.25);return;}
  float a=body*vTint.a*smoothstep(0.,.5,vHeight);
  color=vec4(vTint.rgb*sun*(.78+.22*vUV.y+.35*(n-.5))*a,a);
 }`;
 function build(gl){
  const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
  program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));buffer=gl.createBuffer();places={};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Effects=api;
})(typeof window==='undefined'?globalThis:window);
