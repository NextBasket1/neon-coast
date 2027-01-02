/* The landmarks of the main island, modelled on Cologne: cathedral, main station, Musical
   Dome, television tower, arched bridge, Great St. Martin, the old town and its trees.
   Every function writes faces through the small kit of shapes from gpu3d.js. */
(function(root){
 const TAU=Math.PI*2,noise=(a,b=0)=>{const n=Math.sin(a*12.9898+b*78.233)*43758.5453;return n-Math.floor(n)};
 const ringOf=(x,y,z,r,n,turn=0)=>Array.from({length:n},(_,i)=>{const a=turn+i*TAU/n;return [x+r*Math.cos(a),y+r*Math.sin(a),z]});
 // A round or angular tower part. Rounded parts get smooth shading.
 function drum(o,k,x,y,z,r,Z,R,n,c,mat=3,turn=0,smooth=false){
  const a=ringOf(x,y,z,r,n,turn),b=ringOf(x,y,Z,R,n,turn);
  for(let i=0;i<n;i++){const j=(i+1)%n,N=smooth?[i,j,j,i].map(q=>[Math.cos(turn+q*TAU/n),Math.sin(turn+q*TAU/n),0]):null;k.face(o,R>.05?[a[i],a[j],b[j],b[i]]:[a[i],a[j],b[i]],c,mat,1,N&&(R>.05?N:N.slice(0,3)))}
  return b;
 }
 const lid=(o,k,x,y,z,r,n,c,mat=3,turn=0)=>k.face(o,ringOf(x,y,z,r,n,turn),c,mat);
 // A square shaft with four small gables and a slender point.
 function pinnacle(o,k,x,y,z,w,h,c,C=c){
  k.box(o,x-w/2,y-w/2,w,w,z,z+h*.42,c,3);
  drum(o,k,x,y,z+h*.42,w*.86,z+h,.0,4,C,3,Math.PI/4);
  k.box(o,x-w*.62,y-w*.62,w*1.24,w*1.24,z+h*.4,z+h*.44,C,3);
  k.box(o,x-w*.2,y-w*.2,w*.4,w*.4,z+h*.95,z+h*1.03,C,3);
 }
 // at(u,d,z) describes a wall: u along it, d out of it.
 const wallAt=(x,y,dx,dy)=>(u,d,z)=>[x+dx*u+dy*d,y+dy*u-dx*d,z];
 const arch=(u,w,z,h,n=5)=>{
  // Pointed arch: two arcs that meet above the middle.
  const s=z+h-w*.95,p=[[u-w/2,z],[u+w/2,z],[u+w/2,s]];
  for(let i=1;i<n;i++){const t=i/n;p.push([u+w/2*Math.cos(t*Math.PI/2)**.8,s+w*.95*Math.sin(t*Math.PI/2)**1.12])}
  p.push([u,z+h]);for(let i=n-1;i>0;i--){const t=i/n;p.push([u-w/2*Math.cos(t*Math.PI/2)**.8,s+w*.95*Math.sin(t*Math.PI/2)**1.12])}p.push([u-w/2,s]);return p;
 };
 function lancet(o,k,at,u,w,z,h,stone,glass='#1d2a33',bars=1){
  k.face(o,arch(u,w*1.3,z-1,h+w*.34).map(([a,b])=>at(a,.3,b)),stone,3,1.12);
  k.face(o,arch(u,w,z,h).map(([a,b])=>at(a,.55,b)),glass,4);
  for(let i=1;i<=bars;i++){const q=u-w/2+w*i/(bars+1);k.face(o,[at(q-.35,.8,z),at(q+.35,.8,z),at(q+.35,.8,z+h-w*.5),at(q-.35,.8,z+h-w*.5)],stone,3)}
  for(const f of [.34,.66])k.face(o,[at(u-w/2,.75,z+h*f*.8),at(u+w/2,.75,z+h*f*.8),at(u+w/2,.75,z+h*f*.8+.7),at(u-w/2,.75,z+h*f*.8+.7)],stone,3);
 }
 // Steep ornamental gable over a window or a portal.
 function wimperg(o,k,at,u,w,z,h,c){
  const q=(a,b,d)=>at(u+a,d,z+b);
  for(const s of [-1,1]){k.face(o,[q(s*w/2,0,1.6),q(s*w/2-s*w*.13,0,1.6),q(0,h*.84,1.6),q(0,h,1.6)],c,3,1.1);k.face(o,[q(s*w/2,0,.2),q(s*w/2,0,1.6),q(0,h,1.6),q(0,h,.2)],c,3)}
  const p=q(0,h,1);k.box(o,p[0]-.5,p[1]-.5,1,1,z+h-1,z+h+4,c,3);
 }
 function beam(o,k,a,b,w,t,c,mat=3){
  const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,x=-dy/l*w/2,y=dx/l*w/2,A=[a[0]+x,a[1]+y],B=[a[0]-x,a[1]-y],C=[b[0]+x,b[1]+y],D=[b[0]-x,b[1]-y];
  k.face(o,[[...A,a[2]],[...B,a[2]],[...D,b[2]],[...C,b[2]]],c,mat);k.face(o,[[...A,a[2]-t],[...C,b[2]-t],[...D,b[2]-t],[...B,a[2]-t]],c,mat,.8);
  k.face(o,[[...A,a[2]],[...C,b[2]],[...C,b[2]-t],[...A,a[2]-t]],c,mat);k.face(o,[[...B,a[2]],[...B,a[2]-t],[...D,b[2]-t],[...D,b[2]]],c,mat);
 }
 // The cathedral. Length, height and plan keep the real proportions as far as the
 // quarter allows: two open spires, a cross-shaped nave, flying buttresses and a choir.
 const S1='#575049',S2='#686057',S3='#7a7166',LEAD='#98a1a6';
 function dom(o,k){
  const {x:X,y:Y}=root.Shore.DOM,fine=!k.coarse,x0=X+54,cx=X+190,x1=X+300,top=112,ridge=150;
  k.box(o,X-5,Y-72,310,144,0,1.2,'#8d867b',2);
  // Side aisles and high nave.
  k.box(o,x0,Y-58,x1-x0,116,0,48,S1,3);k.box(o,x0,Y-20,x1-x0,40,48,top,S2,3);
  const roof=(a,b,c,d,along)=>{ // gable roof between two corners
   if(along){const m=(b+d)/2;k.face(o,[[a,b,top],[c,b,top],[c,m,ridge],[a,m,ridge]],LEAD,3);k.face(o,[[a,d,top],[c,d,top],[c,m,ridge],[a,m,ridge]],LEAD,3)}
   else{const m=(a+c)/2;k.face(o,[[a,b,top],[a,d,top],[m,d,ridge],[m,b,ridge]],LEAD,3);k.face(o,[[c,b,top],[c,d,top],[m,d,ridge],[m,b,ridge]],LEAD,3)}
  };
  roof(x0-2,Y-23,x1,Y+23,true);roof(cx-25,Y-94,cx+25,Y+94,false);
  for(const s of [-1,1])k.face(o,[[x0,Y+s*58,48],[x1,Y+s*58,48],[x1,Y+s*20,60],[x0,Y+s*20,60]],'#7f878a',3);
  for(let x=x0+4;x<x1;x+=fine?6:12)if(Math.abs(x-cx)>10)k.box(o,x-.3,Y-.5,.6,1,ridge,ridge+4,'#6d757a',5);
  // Bays: buttress, pinnacles, two flying arches and windows on both floors.
  for(const s of [-1,1]){
   const low=s<0?wallAt(x0,Y-58,1,0):wallAt(x1,Y+58,-1,0),high=s<0?wallAt(x0,Y-20,1,0):wallAt(x1,Y+20,-1,0),len=x1-x0;
   for(let i=0;i<=9;i++){
    const x=x0+6+i*26.2;if(x>x1+1||Math.abs(x-cx)<29)continue;
    const y=Y+s*61,m=Y+s*41;
    k.box(o,x-2.6,Math.min(Y+s*57,Y+s*67),5.2,10,0,34,S1,3);k.box(o,x-2.1,y-3,4.2,6,34,66,S2,3);pinnacle(o,k,x,y,66,4.4,34,S2,S1);
    k.box(o,x-1.7,m-2.4,3.4,4.8,48,82,S2,3);pinnacle(o,k,x,m,82,3.6,30,S3,S1);
    beam(o,k,[x,y,70],[x,m,84],1.7,2.6,S2);beam(o,k,[x,m,84],[x,Y+s*20,100],1.7,2.6,S2);
    if(fine){beam(o,k,[x,y,54],[x,m,66],1.5,2.2,S3);beam(o,k,[x,m,66],[x,Y+s*20,80],1.5,2.2,S3)}
    pinnacle(o,k,x,Y+s*21,top-4,2.8,20,S3,S1);
    const q=x+13.1;if(q>x1-4||Math.abs(q-cx)<30)continue;
    const u=s<0?q-x0:x1-q;
    lancet(o,k,low,u,13,9,32,S3,'#1d2a33',2);wimperg(o,k,low,u,18,40,19,S3);
    lancet(o,k,high,u,14,62,44,S3,'#22323d',3);wimperg(o,k,high,u,17,104,17,S3);
   }
   // Pierced parapets along the eaves.
   for(let u=2;u<len;u+=fine?3.4:7){if(Math.abs(x0+(s<0?u:len-u)-cx)<27)continue;const p=high(u,.6,0),q=low(u,.8,0);k.box(o,p[0]-.35,p[1]-.35,.7,.7,top,top+4.4,S3,3);k.box(o,q[0]-.35,q[1]-.35,.7,.7,48,52,S3,3)}
   for(const [at,z] of [[high,top+4.2],[low,51.8]])for(const [a,b] of [[0,len/2-27-(cx-(x0+x1)/2)*(s<0?-1:1)],[len/2+27-(cx-(x0+x1)/2)*(s<0?-1:1),len]])k.face(o,[at(a,.9,z),at(b,.9,z),at(b,.9,z+1),at(a,.9,z+1)],S3,3);
  }
  // Transept with its two great fronts.
  k.box(o,cx-25,Y-94,50,188,0,top,S1,3);
  for(const s of [-1,1]){
   const at=s<0?wallAt(cx-25,Y-94,1,0):wallAt(cx+25,Y+94,-1,0),f=Y+s*94;
   k.face(o,[[cx-25,f,top],[cx+25,f,top],[cx,f,ridge+2]],S2,3);wimperg(o,k,at,25,50,top-2,46,S3);
   lancet(o,k,at,25,24,50,58,S3,'#2b3d49',4);wimperg(o,k,at,25,31,98,36,S3);
   for(const [u,w,h] of [[25,13,30],[9.5,8,23],[40.5,8,23]]){
    k.face(o,arch(u,w*1.5,0,h+5).map(([a,b])=>at(a,.9,b)),S3,3);k.face(o,arch(u,w*1.2,0,h+2).map(([a,b])=>at(a,1.1,b)),S1,3);k.face(o,arch(u,w,0,h).map(([a,b])=>at(a,1.3,b)),'#3a2a1f',16);wimperg(o,k,at,u,w*1.9,h-4,w>10?28:20,S3);
   }
   for(const u of [1,18,32,49]){const p=at(u,2,0),big=u<2||u>48;k.box(o,p[0]-(big?4:1.7),p[1]-(big?4:1.7),big?8:3.4,big?8:3.4,0,big?top+2:48,S2,3);pinnacle(o,k,p[0],p[1],big?top+2:48,big?7:3,big?46:22,S2,S1)}
   for(const side of [-1,1])for(let i=0;i<2;i++){const wall=(a,d,z)=>[cx+side*(25+d),Y+s*(94-a),z];lancet(o,k,wall,12+i*17,10,58,44,S3,'#22323d',2)}
  }
  // Slim crossing spire over the roof.
  drum(o,k,cx,Y,ridge-14,7,ridge+22,6,8,'#7e868b',3);for(let i=0;i<8;i++){const a=i*TAU/8;pinnacle(o,k,cx+7*Math.cos(a),Y+7*Math.sin(a),ridge+4,1.6,34,'#8a9297')}
  drum(o,k,cx,Y,ridge+22,5,ridge+42,4.6,8,'#4b5358',3);drum(o,k,cx,Y,ridge+42,6,ridge+118,0,8,'#8d969b',3);k.box(o,cx-.4,Y-.4,.8,.8,ridge+114,ridge+124,'#c9a24e',5);k.box(o,cx-.4,Y-2.2,.8,4.4,ridge+119,ridge+120,'#c9a24e',5);
  // Choir: high apse, ring of chapels and radial flying buttresses towards the river.
  const half=(r,n)=>Array.from({length:n+1},(_,i)=>{const a=-Math.PI/2+i*Math.PI/n;return [x1+r*Math.cos(a),Y+r*Math.sin(a)]});
  const hi=half(20,7),lo=half(56,7);
  for(let i=0;i<7;i++){
   const wall=(p,q,z,Z,c)=>k.face(o,[[...p,z],[...q,z],[...q,Z],[...p,Z]],c,3);
   wall(hi[i],hi[i+1],46,top,S2);k.face(o,[[...hi[i],top],[...hi[i+1],top],[x1,Y,ridge]],LEAD,3);
   wall(lo[i],lo[i+1],0,46,S1);k.face(o,[[...lo[i],46],[...lo[i+1],46],[...hi[i+1],62],[...hi[i],62]],'#7f878a',3);
   for(const [A,B,w,z,h] of [[hi[i],hi[i+1],5.6,62,44],[lo[i],lo[i+1],12,9,30]]){
    const l=Math.hypot(B[0]-A[0],B[1]-A[1]),at=wallAt(A[0],A[1],(B[0]-A[0])/l,(B[1]-A[1])/l);
    lancet(o,k,at,l/2,w,z,h,S3,'#22323d',w>8?2:1);wimperg(o,k,at,l/2,w*1.35,z+h-2,w>8?20:14,S3);
   }
  }
  for(let i=0;i<8;i++){
   const a=-Math.PI/2+i*Math.PI/7,p=r=>[x1+r*Math.cos(a),Y+r*Math.sin(a)],q=p(58),m=p(39),h=p(20);
   k.box(o,q[0]-3,q[1]-3,6,6,0,64,S1,3);pinnacle(o,k,...q,64,4.6,36,S2,S1);k.box(o,m[0]-1.8,m[1]-1.8,3.6,3.6,46,84,S2,3);pinnacle(o,k,...m,84,3.4,28,S3,S1);
   beam(o,k,[...q,70],[...m,86],1.7,2.6,S2);beam(o,k,[...m,86],[...h,101],1.7,2.6,S2);pinnacle(o,k,...p(21),top-4,2.6,20,S3,S1);
  }
  // West front between the towers.
  const west=wallAt(X,Y+72,0,-1);
  k.box(o,X+2,Y-17,54,34,0,top+6,S2,3);k.face(o,[[X+2,Y-17,top+6],[X+2,Y+17,top+6],[X+2,Y,ridge+14]],S2,3);wimperg(o,k,(u,d,z)=>west(u,d-2,z),72,34,top+4,52,S3);
  lancet(o,k,(u,d,z)=>west(u,d-2,z),72,20,54,56,S3,'#2b3d49',5);wimperg(o,k,(u,d,z)=>west(u,d-1,z),72,27,103,30,S3);
  for(const [u,w,h] of [[72,16,38],[36,12,28],[108,12,28]]){
   for(const [g,d,c] of [[1.55,3.2,S3],[1.35,3.5,S1],[1.2,3.8,S3]])k.face(o,arch(u,w*g,0,h+(g-1)*w).map(([a,b])=>west(a,d,b)),c,3);
   k.face(o,arch(u,w,0,h).map(([a,b])=>west(a,4.1,b)),'#3d2c20',16);k.face(o,[west(u-.4,4.3,0),west(u+.4,4.3,0),west(u+.4,4.3,h*.7),west(u-.4,4.3,h*.7)],S3,3);wimperg(o,k,(a,d,z)=>west(a,d+3.6,z),u,w*1.75,h-6,w*2.1,S3);
  }
  for(const s of [-1,1]){
   const tx=X+27,ty=Y+s*42;
   // Four storeys, each a little slimmer, with corner buttresses and blind tracery.
   for(const [z,Z,r,win] of [[0,62,26,1],[62,124,25,2],[124,186,23.5,3]]){
    k.box(o,tx-r,ty-r,r*2,r*2,z,Z,z?S2:S1,3);k.box(o,tx-r-1.6,ty-r-1.6,r*2+3.2,r*2+3.2,Z-3.4,Z-.6,S3,3);
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     for(const [u,v] of [[a*(r+1.2),b*(r-4)],[a*(r-4),b*(r+1.2)]]){k.box(o,tx+u-3.2,ty+v-3.2,6.4,6.4,z,Z-8,S1,3);pinnacle(o,k,tx+u,ty+v,Z-8,5,34,S2,S1)}
    }
    for(let f=0;f<4;f++){
     const [dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][f],at=wallAt(tx-dx*r+dy*r,ty-dy*r-dx*r,dx,dy);
     if(win===1&&(f===3||f===(s<0?2:0)))continue;
     if(win<3)for(const u of [r-8,r+8]){lancet(o,k,at,u,10.5,z+(win===1?12:9),40,S3,'#171d21',1);wimperg(o,k,at,u,14,z+(win===1?50:47),18,S3)}
     else{lancet(o,k,at,r,19,z+7,46,S3,'#14191d',3);wimperg(o,k,at,r,26,z+45,30,S3)}
     if(fine)for(const u of [r-17,r-.2,r+16.6])k.face(o,[at(u,.7,z+4),at(u+.9,.7,z+4),at(u+.9,.7,Z-6),at(u,.7,Z-6)],S3,3);
    }
   }
   // Octagon with tall openings, then the pierced stone spire with its ribs.
   drum(o,k,tx,ty,186,21,250,19.4,8,S1,3,Math.PI/8);
   for(let i=0;i<8;i++){
    const a=i*TAU/8,R=19.4*Math.cos(Math.PI/8),w=2*20*Math.sin(Math.PI/8),at=wallAt(tx+(R+.7)*Math.cos(a)+Math.sin(a)*w/2,ty+(R+.7)*Math.sin(a)-Math.cos(a)*w/2,-Math.sin(a),Math.cos(a));
    const out=(u,d,z)=>{const p=at(u,0,z);return [p[0]+Math.cos(a)*d,p[1]+Math.sin(a)*d,z]};
    lancet(o,k,out,w/2,8.6,194,48,S3,'#11161a',1);wimperg(o,k,out,w/2,12,238,24,S3);
    const b=a+Math.PI/8;pinnacle(o,k,tx+21*Math.cos(b),ty+21*Math.sin(b),236,3.2,34,S2,S1);
   }
   for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){k.box(o,tx+a*20-3.4,ty+b*20-3.4,6.8,6.8,186,222,S2,3);pinnacle(o,k,tx+a*20,ty+b*20,222,6.4,52,S2,S1)}
   const tip=root.Shore.DOM.tower-6,R=z=>18.2*(1-(z-250)/(tip-250))**1.06;
   drum(o,k,tx,ty,250,14.4,tip-4,0,8,'#3c3732',3,Math.PI/8);
   const levels=fine?13:7;
   for(let i=0;i<8;i++){
    const a=Math.PI/8+i*TAU/8,b=a+TAU/8,p=(q,z,e=0)=>[tx+(R(z)+e)*Math.cos(q),ty+(R(z)+e)*Math.sin(q),z];
    for(let j=0;j<levels;j++){
     const z=250+(tip-250)*j/levels*.97,Z=250+(tip-250)*(j+1)/levels*.97,w=Math.max(.5,1.5-(j/levels));
     beam(o,k,p(a,z),p(a,Z),w,w*1.2,S3);
     if(Z<tip-12)beam(o,k,p(a,Z),p(b,Z),w*.8,1.1,S2);
     if(fine&&Z<tip-26){beam(o,k,p(a,z),p(b,Z),.55,.8,S2);beam(o,k,p(b,z),p(a,Z),.55,.8,S2)}
     const c=p(a,(z+Z)/2,1);k.box(o,c[0]-w*.55,c[1]-w*.55,w*1.1,w*1.1,c[2]-.8,c[2]+1.2,S2,3);
    }
   }
   for(const [z,r] of [[tip-12,2.5],[tip-3,2.9],[tip+2,1.7]]){drum(o,k,tx,ty,z,r*.5,z+2,r,8,S3,3);drum(o,k,tx,ty,z+2,r,z+4,r*.4,8,S3,3)}
   k.box(o,tx-.4,ty-.4,.8,.8,tip,tip+8,S3,3);
  }
 }
 // Main station: an iron and glass barrel over the platforms, open at both ends.
 function hall(o,k){
  const {HALL:h,TRACKS}=root.Shore,cx=h.x+h.w/2,iron='#46545a',pale='#8f9ba0',glass='#35505d',n=k.coarse?12:18;
  const at=(t,y,e=0)=>{const a=Math.PI*(1-t);return [cx+(h.w/2+e)*Math.cos(a),y,h.spring+(h.rise+e)*Math.sin(a)]},normal=t=>{const a=Math.PI*(1-t),v=[Math.cos(a)/h.w*2,0,Math.sin(a)/h.rise],l=Math.hypot(...v);return v.map(q=>q/l)};
  for(const x of [h.x,h.x+h.w-8]){k.box(o,x,h.y,8,h.h,0,24,'#b9b2a2',3);for(let y=h.y;y<=h.y+h.h;y+=28)k.box(o,x-1.5,y-2,11,4,0,26,pale,3);for(let y=h.y+8;y<h.y+h.h-10;y+=28)for(const d of [-.3,8.1])k.box(o,x+d,y,.2,16,6,20,glass,4)}
  const bays=10,step=h.h/bays;
  for(let b=0;b<=bays;b++){
   const y=h.y+b*step;
   for(let i=0;i<n;i++){
    const t=i/n,T=(i+1)/n,end=b===0||b===bays,w=end?2.2:1.2;
    const P=at(t,y-w),Q=at(T,y-w),A=at(t,y+w),B=at(T,y+w),p=at(t,y-w,-5),q=at(T,y-w,-5),c=at(t,y+w,-5),d=at(T,y+w,-5);
    k.face(o,[P,Q,B,A],iron,5);k.face(o,[p,q,d,c],iron,5,.8);k.face(o,[P,Q,q,p],iron,5);k.face(o,[A,B,d,c],iron,5);
    if(b===bays)continue;
    // Glass from the walls to the lantern. The crown stays open, like clean skylights.
    const mid=(t+T)/2;if(mid>.43&&mid<.57)continue;
    const Y=y+step,g=[at(t,y+w,-1),at(T,y+w,-1),at(T,Y-w,-1),at(t,Y-w,-1)],N=[normal(t),normal(T),normal(T),normal(t)];
    k.face(o,g,i%n<2||i>n-3?'#77858b':glass,i%n<2||i>n-3?5:4,1,N);
    if(!k.coarse)for(const f of [.33,.67]){const a=at(t+(T-t)*f,y),e=at(t+(T-t)*f,Y);k.face(o,[[a[0]-.4,a[1],a[2]+.2],[a[0]+.4,a[1],a[2]+.2],[e[0]+.4,e[1],e[2]+.2],[e[0]-.4,e[1],e[2]+.2]],pale,5)}
   }
  }
  for(let i=0;i<=n;i++)beam(o,k,at(i/n,h.y,1),at(i/n,h.y+h.h,1),1,1.4,iron,5);
  // Glazed fan in both gables above the trains.
  for(const [y,d] of [[h.y+h.h,1],[h.y,-1]]){
   const zero=52,limit=t=>at(t,y,-5),inner=t=>{const p=limit(t);return [cx+(p[0]-cx)*.5,y,Math.max(zero,h.spring+(p[2]-h.spring)*.56)]};
   for(let i=0;i<n;i++){const t=i/n,T=(i+1)/n,a=limit(t),b=limit(T);if(Math.max(a[2],b[2])<zero)continue;const c=inner(T),e=inner(t);k.face(o,[a,b,c,e].map(p=>[p[0],y,Math.max(zero,p[2])]),i%2?glass:'#3e5b68',4);beam(o,k,[a[0],y+d*.5,Math.max(zero,a[2])],[e[0],y+d*.5,e[2]],1.1,1.1,pale,5)}
   k.box(o,cx-h.w/2+18,y-1,h.w-36,2,zero-3,zero,iron,5);
   for(let x=cx-84;x<=cx+84;x+=24){const a=Math.acos((x-cx)/(h.w/2)),z=h.spring+(h.rise-6)*Math.sin(a);k.box(o,x-.5,y-.5,1,1,zero,z,pale,5)}
  }
  // Ballast, sleepers, rails and platform edges, all the way north.
  k.quad(o,h.x+8,1296,h.w-16,724,'#8b8174',2,.06);
  for(const x of TRACKS){
   k.quad(o,x-11,1296,22,720,'#6f675c',2,.1);
   for(let y=1300;y<2012;y+=k.coarse?14:7)k.quad(o,x-8,y,16,2.6,'#4b4036',0,.2);
   for(const d of [-5.4,5.4])k.box(o,x+d-.45,1296,.9,720,.2,1,'#9aa4a8',5);
   k.box(o,x-7,2013,14,2.4,0,8,'#b93428',0);k.box(o,x-6,2012.4,3,.8,4,7,'#e8e4d8',0);k.box(o,x+3,2012.4,3,.8,4,7,'#e8e4d8',0);
  }
  for(const i of [0,2,4]){const x=TRACKS[i]+18;k.quad(o,x-6.5,1500,13,512,'#bdb6a6',2,.3);for(const d of [-6,5.2])k.quad(o,x+d,1500,.9,512,'#f3f0e4',0,.36);
   for(let y=1560;y<1990;y+=70){k.box(o,x-.6,y-.6,1.2,1.2,0,31,iron,5);k.box(o,x-6,y-.5,12,1,30,32,iron,5);k.box(o,x-2.4,y-9,4.8,.5,20,26,'#1f3f8a',7);k.box(o,x-1.6,y+14,3.2,12,3.6,4.6,'#8a5c38',16);for(const q of [15,24.4])k.box(o,x-1.2,y+q,2.4,.6,0,3.6,'#3b4649',5)}
  }
  // Masts with the overhead line.
  for(let y=1330;y<1730;y+=100){for(const x of [h.x+6,h.x+h.w-6])k.box(o,x-.9,y-.9,1.8,1.8,0,62,'#6d7b80',5);k.box(o,h.x+6,y-.5,h.w-12,1,58,60,'#6d7b80',5);for(const x of TRACKS)k.box(o,x-.25,y-.25,.5,.5,50,58,'#8a5a3c',0)}
  for(const x of TRACKS)k.box(o,x-.15,1300,.3,710,49.8,50.1,'#2d3336',0);
 }
 function entrance(o,k,b){
  const {HALL:h}=root.Shore,cx=h.x+h.w/2,white='#e9e6dd',y=b.y,Y=b.y+b.h;
  k.box(o,b.x,y,b.w,b.h,0,34,white,3);k.box(o,b.x-2,y-2,b.w+4,b.h+5,30,35,'#f4f2ea',3);
  const at=wallAt(b.x+b.w,Y,-1,0);
  for(let i=0;i<5;i++){const u=3+i*16.2;k.face(o,[at(u,.3,2),at(u+13.6,.3,2),at(u+13.6,.3,27),at(u,.3,27)],'#2e4653',4);k.face(o,[at(u,.5,20),at(u+13.6,.5,20),at(u+13.6,.5,20.8),at(u,.5,20.8)],'#c6ccca',5);k.face(o,[at(u+6.5,.5,2),at(u+7.1,.5,2),at(u+7.1,.5,27),at(u+6.5,.5,27)],'#c6ccca',5)}
  if(b.x<cx){
   // Canopy and name over the passage between both pavilions.
   k.box(o,cx-36,y-2,72,b.h+12,38,42,'#f4f2ea',3);for(const u of [-31,31])k.box(o,cx+u-1,Y+6,2,2,0,38,'#9aa5a8',5);
   const z=43,w=64,a=[[cx-w/2,z+9],[cx+w/2,z+9],[cx+w/2,z],[cx-w/2,z]].map(([u,v])=>[u,Y+9.6,v]);k.box(o,cx-w/2-1,Y+7,w+2,2.4,z-1,z+10,'#1f3a70',5);
   k.face(o,a,'#ffffff',10,1,[[0,13/16,0],[1,13/16,0],[1,14/16,0],[0,14/16,0]]);
   for(const u of [-24,0,24])k.box(o,cx+u-5,Y-10,10,3,37.4,38,'#fff1cf',7);
  }
 }
 function train(o,k,b){
  const c=b.color,fast=b.kind===1,x=b.x,w=b.w,cars=4,L=b.h/cars;
  for(let i=0;i<cars;i++){
   const y=b.y+i*L+1,l=L-2;k.box(o,x+2,y+3,w-4,l-6,1,7,'#23292c',5);
   k.softBox(o,x,y,w,l,6,38,2.4,c,5,2.4);k.softBox(o,x+3,y+4,w-6,l-8,37,40,1.6,fast?'#d6d8d6':'#6f7678',5,.5);
   for(const X of [x-.14,x+w-.06]){k.box(o,X,y+5,.2,l-10,20,30,'#16232b',4);if(fast)k.box(o,X-.02,y+1,.24,l-2,14,16.4,'#c9241d',0);else k.box(o,X-.02,y+1,.24,l-2,31.5,33.4,'#f0eee6',0);for(const v of [8,l-16])k.box(o,X-.06,y+v,.32,8,8,31,fast?'#dfe1de':'#d9d9d2',5)}
   for(const v of [9,l-9])for(const d of [-1,1])for(const e of [-3,3])k.box(o,x+w/2+d*5.4-.6,y+v+e-2,1.2,4,.9,5,'#596266',5);
   if(i===0||i===cars-1){const Y=i?y+l:y,s=i?1:-1;k.box(o,x+3,Math.min(Y,Y+s*.3),w-6,.3,21,32,'#16232b',4);for(const u of [4,w-6.5])k.box(o,x+u,Math.min(Y,Y+s*.5),2.5,.5,11,13,i?'#ff5140':'#fff3ce',7)}
  }
  const q=b.y+L*1.4;beam(o,k,[x+w/2,q,40],[x+w/2,q+8,46],.6,.6,'#3b4346',5);beam(o,k,[x+w/2,q+8,46],[x+w/2,q,49.8],.6,.6,'#3b4346',5);k.box(o,x+4,q-.4,w-8,.8,49.2,49.8,'#3b4346',5);
 }
 // Blue ribbed tent in steps that slide into each other, white arches on every edge.
 function musical(o,k,b){
  const cx=b.x+b.w/2,y0=b.y+4,len=b.h-8,n=k.coarse?16:26,shells=[[0,.3,46,58],[.3,.62,53,66],[.62,1,58,72]];
  k.softBox(o,b.x,b.y,b.w,b.h,0,5,8,'#cfcabd',3);
  for(const [a,e,r,h] of shells){
   const y=y0+a*len,Y=y0+e*len,at=(t,v,g=0)=>{const q=Math.PI*(1-t);return [cx+(r+g)*Math.cos(q),v,4+(h-4+g)*Math.sin(q)]},N=t=>{const q=Math.PI*(1-t),v=[Math.cos(q)/r,0,Math.sin(q)/h],l=Math.hypot(...v);return v.map(p=>p/l)};
   for(let i=0;i<n;i++){
    const t=i/n,T=(i+1)/n;
    k.face(o,[at(t,y),at(T,y),at(T,Y),at(t,Y)],i%2?'#2145b0':'#274fc4',15,1,[N(t),N(T),N(T),N(t)]);
    for(const [v,w] of [[y,2.2],[Y,2.2]])k.face(o,[at(t,v-w,1.2),at(T,v-w,1.2),at(T,v+w,1.2),at(t,v+w,1.2)],'#eef0f2',5,1,[N(t),N(T),N(T),N(t)]);
    for(const v of [y-2.2,y+2.2,Y-2.2,Y+2.2])k.face(o,[at(t,v,1.2),at(T,v,1.2),at(T,v,-1),at(t,v,-1)],'#dfe3e6',5);
    for(let j=1;j<5;j++){const v=y+(Y-y)*j/5;k.face(o,[at(t,v-.35,.5),at(T,v-.35,.5),at(T,v+.35,.5),at(t,v+.35,.5)],'#3e66d8',15)}
    for(const [v,c] of [[y,'#1b3a98'],[Y,'#31485f']]){const p=at(t,v),q=at(T,v);k.face(o,[[p[0],v,4],[q[0],v,4],q,p],v===Y&&a>.5?'#2b4253':c,v===Y&&a>.5?4:15)}
   }
  }
  const Y=y0+len+2.4;for(let u=-44;u<=44;u+=11)k.box(o,cx+u-.5,Y-2.3,1,1,4,4+68*Math.sqrt(1-(u/58)**2),'#dfe3e6',5);k.box(o,cx-50,Y-2.3,100,1,24,25.4,'#dfe3e6',5);
  const a=[[cx-26,36],[cx+26,36],[cx+26,27],[cx-26,27]].map(([u,v])=>[u,Y+.3,v]);k.box(o,cx-27,Y-1,54,1.1,26,37,'#14245a',5);k.face(o,a,'#ffffff',10,1,[[0,14/16,0],[1,14/16,0],[1,15/16,0],[0,15/16,0]]);
 }
 // Television tower: slender concrete shaft, round pod and a red and white mast.
 function tv(o,k,b){
  const x=b.x+b.w/2,y=b.y+b.h/2,n=k.coarse?16:28,c='#c9c4b7',ring=(z,r,Z,R,q,m=3)=>drum(o,k,x,y,z,r,Z,R,n,q,m,0,true);
  lid(o,k,x,y,.1,54,32,'#b6b1a5',2);ring(0,15,11,15,'#a9a497');lid(o,k,x,y,11,15,n,'#8d887c');ring(3,15.2,9,15.2,'#2f4653',4);
  let r=10.5;for(let i=0;i<9;i++){const R=5.4+5.1*(1-(i+1)/9)**1.5;ring(i*36+4,r,(i+1)*36+4,R,i%2?c:'#c4bfb2');r=R}
  for(const [z,A,Z,B,q,m] of [[320,5.4,334,20,c,3],[334,20,338,23,'#ded9cc',3],[338,23,346,24,'#2c424e',4],[346,24.6,349,24.6,'#ded9cc',3],[349,22,357,22,'#2c424e',4],[357,23.4,359,23.4,'#ded9cc',3],[359,17,366,17,c,3],[366,18.6,368,18.6,'#ded9cc',3],[368,11,378,10,c,3],[378,12.4,380,12.4,'#ded9cc',3],[380,4.6,410,3.8,c,3]])ring(z,A,Z,B,q,m);
  for(const [z,q] of [[349,24.6],[346,24.6],[359,23.4],[357,23.4],[368,18.6],[366,18.6],[380,12.4],[378,12.4]])lid(o,k,x,y,z,q,n,'#aeb0aa');
  for(const [z,q] of [[349,24.2],[359,23],[368,18.2]])for(let i=0;i<n;i++){const a=i*TAU/n,p=[x+q*Math.cos(a),y+q*Math.sin(a)];k.box(o,p[0]-.25,p[1]-.25,.5,.5,z,z+4,'#e3e6e4',5)}
  for(let i=0;i<8;i++){const a=i*TAU/8;drum(o,k,x+17*Math.cos(a),y+17*Math.sin(a),362,2.4,363,2.4,8,'#eef0ee',5);}
  for(let i=0;i<6;i++){const q=3.1-i*.42;ring(410+i*17,q,427+i*17,q,i%2?'#f1eee6':'#cf2f25',5)}
  ring(512,.5,520,.3,'#f1eee6',5);for(const z of [411,462,519])k.box(o,x-1,y-1,2,2,z,z+1.6,'#ff4a3c',7);
 }
 // Great St. Martin: crossing tower with four turrets over a clover-leaf of apses.
 function martin(o,k,b){
  const {x,y,w,h}=b,cy=y+h/2,tx=x+w-46,stone='#b9aa92',pale='#cbbda5',slate='#454c52';
  const nave=(X,Y,W,H,z,rise)=>{k.box(o,X,Y,W,H,0,z,stone,3);const m=Y+H/2;k.face(o,[[X,Y-1.5,z],[X+W,Y-1.5,z],[X+W,m,z+rise],[X,m,z+rise]],slate,3);k.face(o,[[X,Y+H+1.5,z],[X+W,Y+H+1.5,z],[X+W,m,z+rise],[X,m,z+rise]],slate,3);k.face(o,[[X,Y,z],[X,Y+H,z],[X,m,z+rise]],pale,3)};
  k.box(o,x,y+6,w-62,h-12,0,38,stone,3);for(const s of [0,1]){const Y=s?y+h-6:y+6,M=s?cy+17:cy-17;k.face(o,[[x,Y,38],[x+w-62,Y,38],[x+w-62,M,50],[x,M,50]],slate,3)}
  nave(x,cy-17,w-62,34,82,24);
  const round=(u,s,f=1)=>{const a=wallAt(u,s?y+h-6:y+6,s?-1:1,0);lancet(o,k,a,0,7,10,20,pale,'#26333a',0)};
  for(let i=0;i<5;i++){round(x+12+i*19,0);round(x+12+i*19,1);for(const s of [-1,1])lancet(o,k,s<0?wallAt(x+12+i*19,cy-17,1,0):wallAt(x+12+i*19,cy+17,-1,0),0,7,56,19,pale,'#26333a',0)}
  const front=wallAt(x,y+h-6,0,-1);k.face(o,arch((h-12)/2,15,0,27).map(([a,z])=>front(a,.5,z)),pale,3);k.face(o,arch((h-12)/2,10,0,22).map(([a,z])=>front(a,.9,z)),'#4a3425',16);lancet(o,k,front,(h-12)/2,10,44,30,pale,'#26333a',1);
  // Three apses with blind arcades.
  for(const [u,v] of [[tx+24,cy],[tx,cy-22],[tx,cy+22]]){drum(o,k,u,v,0,20,70,20,18,stone,3,0,true);drum(o,k,u,v,66,21,70,21,18,pale,3);drum(o,k,u,v,70,21.4,90,0,18,slate,3);for(let i=0;i<12;i++){const a=i*TAU/12,at=wallAt(u+20*Math.cos(a),v+20*Math.sin(a),-Math.sin(a),Math.cos(a)),out=(p,d,z)=>{const q=at(p,0,z);return [q[0]+Math.cos(a)*(d+.35),q[1]+Math.sin(a)*(d+.35),z]};for(const z of [10,42])lancet(o,k,out,0,5,z,19,pale,'#26333a',0)}}
  // Tower, gables, turrets and the steep octagonal helm.
  k.box(o,tx-21,cy-21,42,42,0,150,stone,3);for(const z of [84,116,147])k.box(o,tx-22,cy-22,44,44,z,z+2.4,pale,3);
  for(let f=0;f<4;f++){const [dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][f],at=wallAt(tx-dx*21+dy*21,cy-dy*21-dx*21,dx,dy);for(const z of [90,121])for(const u of [12,21,30])lancet(o,k,at,u,6,z,22,pale,'#1c2529',1);k.face(o,[at(6,.3,150),at(36,.3,150),at(21,.3,176)],stone,3);const c=at(21,.3,176);k.face(o,[at(6,.3,150),at(21,.3,176),[tx,cy,176]],slate,3);k.face(o,[at(36,.3,150),at(21,.3,176),[tx,cy,176]],slate,3);k.box(o,c[0]-.4,c[1]-.4,.8,.8,176,181,'#c9a24e',5)}
  drum(o,k,tx,cy,150,20,232,0,8,slate,3,Math.PI/8);k.box(o,tx-.4,cy-.4,.8,.8,230,240,'#c9a24e',5);k.box(o,tx-.4,cy-2,.8,4,235,236,'#c9a24e',5);
  for(const a of [-1,1])for(const c of [-1,1]){const u=tx+a*21,v=cy+c*21;drum(o,k,u,v,0,6.4,168,6.4,8,stone,3,Math.PI/8);for(const z of [84,116,147,166])drum(o,k,u,v,z,7.1,z+2,7.1,8,pale,3,Math.PI/8);drum(o,k,u,v,168,7.4,196,0,8,slate,3,Math.PI/8);for(let i=0;i<4;i++){const q=i*Math.PI/2;k.box(o,u+6.1*Math.cos(q)-.8,v+6.1*Math.sin(q)-.8,1.6,1.6,152,163,'#1c2529',4)}}
 }
 // One narrow old-town house: shop front below, sash windows above, slate roof with
 // dormers or a gable towards the street.
 function oldHouse(o,k,b,late=f=>f()){
  const side=b.front,along=side==='w'||side==='e',W=along?b.h:b.w,D=along?b.w:b.h,slate=['#454b51','#3d4247','#50565b'][Math.floor(noise(b.x,b.y)*3)],c=b.color,E=b.eave,light=k.rgb(c)[2]>.66;
  // u runs along the street front, d points into the street.
  const at=side==='w'?(u,d,z)=>[b.x-d,b.y+b.h-u,z]:side==='e'?(u,d,z)=>[b.x+b.w+d,b.y+u,z]:side==='n'?(u,d,z)=>[b.x+u,b.y-d,z]:(u,d,z)=>[b.x+b.w-u,b.y+b.h+d,z];
  const back=(u,d,z)=>at(W-u,-D-d,z),pane=(p,u,U,d,z,Z,q,m=0)=>k.face(o,[p(u,d,z),p(U,d,z),p(U,d,Z),p(u,d,Z)],q,m);
  const block=(p,u,U,d,e,z,Z,q,m=3)=>{const a=p(u,d,z),f=p(U,e,z);k.box(o,Math.min(a[0],f[0]),Math.min(a[1],f[1]),Math.abs(a[0]-f[0]),Math.abs(a[1]-f[1]),z,Z,q,m)};
  const trim=light?'#8d8678':'#efe8da',stone=light?'#b8ab94':'#c9bda8';
  k.box(o,b.x,b.y,b.w,b.h,0,E,c,3);
  for(const p of [at,back])block(p,0,W,0,.5,0,3.4,'#6e6a62');
  // Shop front with a stone frame, tall panes, a door in the middle and a fascia.
  const shop=root.City3D?.shopOf?.(b)??-1,mid=W/2;
  for(const p of [at,back]){
   pane(p,1.5,W-1.5,.2,3,34,stone,3);
   const cells=[[3.5,mid-8.5],[mid+8.5,W-3.5]];
   for(const [a,e] of cells){const n=Math.max(1,Math.round((e-a)/8));for(let i=0;i<n;i++){const u=a+(e-a)*i/n+.5,U=a+(e-a)*(i+1)/n-.5;pane(p,u,U,.34,5,27,'#1c2c35',4);pane(p,u,U,.42,21.4,22.2,'#39464c',5)}}
   pane(p,mid-7,mid+7,.36,0,31,'#39332c',3);pane(p,mid-5.4,mid+5.4,.5,.6,24,shop>=0?'#274150':'#4a3222',shop>=0?4:16);pane(p,mid-5.4,mid+5.4,.5,25.4,29.6,'#ffe2b0',7);
   block(p,1,W-1,0,1.5,33.4,35.6,trim);
  }
  if(shop>=0)late(()=>{
   const len=Math.min(36,W-6),z=27.4,u=(W-len)/2;block(at,u-.6,u+len+.6,.2,1.5,z-.4,z+6.6,'#2b3237',5);
   k.face(o,[at(u,1.62,z+6.2),at(u+len,1.62,z+6.2),at(u+len,1.62,z),at(u,1.62,z)],'#ffffff',10,1,[[1,shop/16,0],[0,shop/16,0],[0,(shop+1)/16,0],[1,(shop+1)/16,0]]);
   const awn=['#8c3a33','#2f5a4c','#33506e','#c2a25a'][Math.floor(noise(b.y,b.x)*4)];if(noise(b.x*3,b.y)>.45)for(const [a,e] of [[3,mid-8],[mid+8,W-3]]){k.face(o,[at(a,.5,27),at(e,.5,27),at(e,8,22.6),at(a,8,22.6)],awn,15);k.face(o,[at(a,8,22.6),at(e,8,22.6),at(e,8,21),at(a,8,21)],awn,15,1.2)}
   });
  // Upper floors. The glass leads into furnished rooms, like everywhere in the city.
  const floors=Math.round((E-39)/25),bays=Math.max(2,Math.round(W/15)),step=W/bays,windows=(p,from,to,z,n,w,h,turned)=>{
   const a=p(0,0,0),q=p(1,0,0),out=p(0,1,0),axis=Math.abs(q[0]-a[0])>.5?0:1,N=[(out[0]-a[0])*25,(out[1]-a[1])*25,0],s=(to-from)/n;
   for(let i=0;i<n;i++){
    const u=from+(i+.5)*s-w/2,U=u+w,base=Math.min(p(u,0,0)[axis],p(U,0,0)[axis]);
    pane(p,u-1.1,U+1.1,.12,z-1,z+h+1.2,trim,3);
    k.face(o,[p(u,.24,z),p(U,.24,z),p(U,.24,z+h),p(u,.24,z+h)],[w/100,(z-4)/400,((base/w)%1+1)%1],17,1,[N,N,N,N]);
    pane(p,(u+U)/2-.35,(u+U)/2+.35,.34,z,z+h,'#f2eee4');pane(p,u,U,.34,z+h*.66,z+h*.66+.6,'#f2eee4');block(p,u-1.4,U+1.4,0,1.2,z-1.6,z-.8,trim);
    if(!light&&!k.coarse&&noise(b.x+i,z)>.6)block(p,u,U,.5,1.8,z-.8,z+.6,'#4f7a3c',6);
   }
  };
  for(let f=0;f<floors;f++){const z=42+f*25;for(const p of [at,back])windows(p,1.5,W-1.5,z,bays,Math.min(8.4,step*.56),15.5)}
  const ends=[[b.first,0],[b.last,1]];
  for(const [free,e] of ends)if(free){const p=e===(along&&side==='w'||side==='s'?0:1)?(u,d,z)=>at(W+d,-u,z):(u,d,z)=>at(-d,u-D,z);for(let f=0;f<floors;f++)windows(p,5,D-5,42+f*25,3,8,15.5)}
  for(const p of [at,back])block(p,0,W,0,1.9,E-2,E,trim);
  const H=b.height+6;
  if(b.gable){
   // Steep gable to the street, sometimes in steps.
   const t=(u,d,z)=>at(u,d,z);
   for(const p of [at,back]){k.face(o,[p(0,0,E),p(W,0,E),p(W/2,0,H)],c,3);windows(p,W*.28,W*.72,E+4,2,6.4,12);if(W>44)windows(p,W*.4,W*.6,E+22,1,5,8);
    for(const s of [-1,1]){const u=q=>W/2+s*q;k.face(o,[p(u(W/2+.8),1.1,E-.4),p(u(W/2+.8),1.1,E+2),p(u(0),1.1,H+2),p(u(0),1.1,H-.6)],trim,3);k.face(o,[p(u(W/2+.8),1.1,E+2),p(u(0),1.1,H+2),p(u(0),-.4,H+2),p(u(W/2+.8),-.4,E+2)],trim,3)}}
   for(const s of [0,1]){const u=s?W+.4:-.4;k.face(o,[t(u,.3,E-.4),t(W/2,.3,H+.8),t(W/2,-D-.3,H+.8),t(u,-D-.3,E-.4)],slate,3)}
   block(at,W*.5-1,W*.5+1,-D*.55,-D*.55+6,H-8,H+9,'#8a5c4a');
  }else{
   // Mansard: steep below with dormers, flat above.
   const m=E+21,i=8.5,p=[[0,1.2,E],[W,1.2,E],[W,-i,m],[0,-i,m]].map(v=>at(...v)),q=[[0,1.2,E],[W,1.2,E],[W,-i,m],[0,-i,m]].map(v=>back(...v));
   k.face(o,p,slate,3);k.face(o,q,slate,3);
   const R=H+2;k.face(o,[at(0,-i,m),at(W,-i,m),at(W,-D/2,R),at(0,-D/2,R)],slate,3,1.1);k.face(o,[back(0,-i,m),back(W,-i,m),back(W,-D/2,R),back(0,-D/2,R)],slate,3,1.1);
   for(const u of [0,W])k.face(o,[at(u,1.2,E),at(u,-i,m),at(u,-D/2,R),at(u,-D+i,m),at(u,-D-1.2,E)],c,3);
   const n=Math.max(1,bays-1);
   for(const f of [at,back])for(let j=0;j<n;j++){
    const u=(j+.5)*W/n,w=4.6;block(f,u-w,u+w,-8,-.4,E+2,E+16,light?'#dcd6c9':c);windows((a,d,z)=>f(u-w+a,d-.4,z),0,2*w,E+4.5,1,5.6,9.5);
    const a=(s,d,z)=>f(u+s*(w+1),d,z);k.face(o,[a(-1,.6,E+15.6),a(1,.6,E+15.6),f(u,.6,E+20.5)],trim,3);for(const s of [-1,1])k.face(o,[a(s,.8,E+15.4),f(u,.8,E+20.9),f(u,-9,E+20.9),a(s,-9,E+15.4)],slate,3);
   }
   block(at,3,8,-D*.6,-D*.6+6,m,R+13,'#8a5c4a');block(at,3.6,5,-D*.6+1,-D*.6+3,R+13,R+16,'#a9583f');
  }
 }
 // Hohenzollern bridge: three green lattice arches in a row on each side, stone piers.
 function bridge(o,k,mark,y,from,to){
  const green='#4f7d6c',dark='#3f6659',stone='#b3a58d',spans=3,L=(to-from)/spans,rise=112,n=k.coarse?10:16;
  for(let s=0;s<spans;s++){
   const x0=from+s*L+7,len=L-14,low=t=>6+rise*.9*4*t*(1-t),high=t=>17+rise*4*t*(1-t)+5;
   for(const rows of [[-68,68],[-80,80]]){
    if(rows[1]>70&&k.coarse)continue;
    for(const v of rows){
     const start=o.length/10,Y=y+v;
     for(let i=0;i<n;i++){
      const t=i/n,T=(i+1)/n,x=x0+t*len,X=x0+T*len,w=3;
      beam(o,k,[x,Y,high(t)],[X,Y,high(T)],w,3,green,5);beam(o,k,[x,Y,low(t)],[X,Y,low(T)],w,2.6,green,5);
      if(i){k.box(o,x-.8,Y-.8,1.6,1.6,low(t)-1,high(t)-1,dark,5);if(low(t)>12)k.box(o,x-.55,Y-.55,1.1,1.1,3,low(t)-2,green,5)}
      const up=i<n/2;beam(o,k,[x,Y,up?high(t)-1:low(t)],[X,Y,up?low(T):high(T)-1],1.2,1.4,dark,5);
     }
     mark(start,x0+len/2,Y,L*.6);
    }
   }
   // Cross bracing above the traffic.
   const start=o.length/10;
   for(let i=2;i<=n-2;i++){const t=i/n,x=x0+t*len;if(low(t)<66)continue;k.box(o,x-1,y-68,2,136,high(t)-4,high(t)-1.4,green,5);k.box(o,x-.8,y-68,1.6,136,low(t),low(t)+1.8,dark,5);if(i<n-2){const T=(i+1)/n,X=x0+T*len;beam(o,k,[x,y-68,high(t)-2],[X,y+68,high(T)-2],1,1.2,dark,5);beam(o,k,[x,y+68,high(t)-2],[X,y-68,high(T)-2],1,1.2,dark,5)}}
   mark(start,x0+len/2,y,L*.6);
  }
  // Rails along the walkways with the famous padlocks.
  const start=o.length/10;
  for(const d of [-1,1]){
   const v=y+d*65;k.box(o,from,v-1,to-from,2,-1,2.2,stone,3);for(const z of [6,9.4])k.box(o,from,v-.3,to-from,.6,z,z+.6,green,5);
   for(let x=from;x<=to;x+=12)k.box(o,x-.35,v-.35,.7,.7,2,10,green,5);
   if(!k.coarse)for(let i=0;i<520;i++){const x=from+noise(i,d)*(to-from),z=3.4+noise(d,i)*5.6;k.box(o,x,v-.55*d-.25,.9,.5,z,z+1.05,['#c9a24e','#c0392f','#3a6fb0','#d8d8d2','#5d9a58','#b5652f','#d987a8'][i%7],5)}
   for(const u of [-.9,.9])k.box(o,from,y+d*(74+u*7),to-from,1.6,1,3,dark,5);
  }
  mark(start,(from+to)/2,y,(to-from)*.6);
  for(let i=0;i<=spans;i++){
   const x=from+i*L,s=o.length/10,end=i===0||i===spans;
   // Piers with rounded noses against the current.
   const shape=(w,l)=>[...Array.from({length:7},(_,j)=>{const a=Math.PI+j*Math.PI/6;return [x+w*Math.cos(a),y-l+w*Math.sin(a)]}),...Array.from({length:7},(_,j)=>{const a=j*Math.PI/6;return [x+w*Math.cos(a),y+l+w*Math.sin(a)]})];
   const ring=(w,l,z,W,M,Z,c)=>{const a=shape(w,l),b=shape(W,M);for(let j=0;j<a.length;j++){const q=(j+1)%a.length;if((j===6||j===13))continue;k.face(o,[[...a[j],z],[...a[q],z],[...b[q],Z],[...b[j],Z]],c,3)}};
   for(const d of [-1,1]){
    const v=y+d*78,box=(w,l,z,Z,c)=>k.box(o,x-w,v-l,w*2,l*2,z,Z,c,3);
    drum(o,k,x,v+d*12,-3,15,8,12.5,14,stone,3);lid(o,k,x,v+d*12,8,12.5,14,'#9d9079');box(12.5,11,-3,8,stone);box(7,8,8,26,'#c0b299');box(8.4,9.4,24,27,'#cfc3ab');box(5,6,27,31,stone);
    if(end){box(8,9,26,62,'#c0b299');box(9.6,10.6,60,64,'#cfc3ab');drum(o,k,x,v,64,10,80,0,4,'#5b6a66',3,Math.PI/4);k.box(o,x-.4,v-.4,.8,.8,79,87,'#c9a24e',5)}
   }
   mark(s,x,y,125);
  }
 }
 // A lime tree: forked trunk and a dense round crown of single leaves.
 function tree(o,k,far=false){
  const blobs=[[0,0,62,22],[10,4,54,16],[-10,6,55,16],[2,-11,54,16],[-4,-6,71,15],[6,6,72,14],[-2,10,50,14],[0,0,80,12]],green=['#4f8434','#5f963d','#437530','#6ea347','#578c38'];
  if(!far){k.pipe(o,[[0,0,0],[.2,0,2],[0,.2,18],[.4,-.2,40]],[2.9,2,1.6,1.1],'#6a5a48',0,7);for(const [x,y,z] of [[9,3,50],[-8,5,52],[2,-10,51],[-3,3,66]])k.pipe(o,[[.1,0,26],[x*.45,y*.45,40],[x,y,z]],[1,.75,.3],'#665645',0,5)}
  else k.box(o,-1.6,-1.6,3.2,3.2,0,46,'#6a5a48',0);
  const grown=blobs.map(([x,y,z,r])=>[x*1.08,y*1.08,z,r]);
  grown.forEach(([x,y,z,r],b)=>{
   const m=far?7:9,n=far?4:5,p=(i,j)=>{const a=i*TAU/m,e=-Math.PI/2+j*Math.PI/n,q=r*(.84+.16*noise(i%m+b*11,j));return [[x+q*Math.cos(a)*Math.cos(e),y+q*Math.sin(a)*Math.cos(e),z+q*.9*Math.sin(e)],[Math.cos(a)*Math.cos(e),Math.sin(a)*Math.cos(e),Math.sin(e)]]};
   for(let i=0;i<m;i++)for(let j=0;j<n;j++){const q=[p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1)];k.face(o,q.map(v=>v[0]),far?green[(i+b)%5]:'#4a7a34',6,.72+.34*(j+.5)/n,q.map(v=>v[1]))}
  });
  if(far)return;
  const leaves=k.coarse?480:1300;
  for(let i=0;i<leaves;i++){
   const [x,y,z,r]=grown[i%grown.length],a=i*2.399963,h=1-2*noise(i,11),s=Math.sqrt(1-h*h),n=[s*Math.cos(a),s*Math.sin(a),h];
   const c=[x+n[0]*r*(.93+.14*noise(i)),y+n[1]*r*(.93+.14*noise(i,2)),z+n[2]*r*.92];
   if(grown.some(([X,Y,Z,R],j)=>j!==i%grown.length&&(c[0]-X)**2+(c[1]-Y)**2+(c[2]-Z)**2<(R*.8)**2))continue;
   const g=2.1+1.5*noise(i,5),t=noise(i,7)*TAU,u=[-n[1]*Math.cos(t)-n[0]*n[2]*Math.sin(t),n[0]*Math.cos(t)-n[1]*n[2]*Math.sin(t),s*Math.sin(t)],v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]],tilt=.5*(noise(i,9)-.5);
   const q=(e,f,w)=>[0,1,2].map(d=>c[d]+u[d]*e*g+v[d]*f*g+n[d]*w*g);
   k.face(o,[q(-1,0,tilt),q(0,-.55,0),q(1,0,-tilt),q(0,.55,.25)],green[i%5],6,.82+.3*(c[2]-36)/60+.16*noise(i,3),[n,n,n,n]);
  }
 }
 // Square bed with an iron grille around a tree.
 function bed(o,k,x,y){k.box(o,x-7,y-7,14,14,0,1.5,'#a59d8c',3);k.quad(o,x-5.8,y-5.8,11.6,11.6,'#5b4c38',6,1.6);for(let i=0;i<9;i++)k.box(o,x-4.6+noise(i,x)*9,y-4.6+noise(y,i)*9,.9,.9,1.5,3+noise(i)*1.5,i%3?'#5c8a42':'#d8b94a',6)}
 const kinds={dom,hall,entrance,train,musical,tv,martin,part(){}};
 const api={kinds,oldHouse,bridge,tree,bed,pinnacle,beam,
  // Heights for the collision of helicopters: only what is really built counts.
  tiers(b){
   const {x,y,w,h}=b,part=(X,Y,W,H,top,z=0)=>({x:X,y:Y,w:W,h:H,z,top,chamfer:0,style:'plain'}),all=part(x,y,w,h,b.height);
   if(b.plain==='dom')return [part(x,y,w,h,66),part(x+52,y+46,w-60,44,154,66),part(x+182,y+60,16,16,274,154),part(x+1,y,52,52,b.height,66),part(x+1,y+84,52,52,b.height,66)];
   if(b.plain==='martin')return [part(x,y,w,h,106),part(x+w-74,y+14,56,56,b.height,106)];
   if(b.plain==='tv')return [part(x,y,w,h,410),part(x+12,y+12,6,6,b.height,410)];
   return [all];
  }};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.Cologne=api;
})(typeof window==='undefined'?globalThis:window);
