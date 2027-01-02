// Rooms use the same scale as the street: one metre is about 12.3 units. Every
// kind of room has its own size. The entrance is always at (150, 215).
const fullRoom={x:10,y:10,w:280,h:240,height:85};let roomBox=fullRoom;
const roomWalls=[];
function setRoomSize(box){
 roomBox=box;const {x,y,w,h,height}=box;
 roomWalls.splice(0,roomWalls.length,{x:x-10,y:y-10,w:w+20,h:10,color:'#a6bcb9',height},{x:x-10,y:y+h,w:w+20,h:10,color:'#8aa2a6',height,exit:true},{x:x-10,y:y-10,w:10,h:h+20,color:'#a6bcb9',height},{x:x+w,y:y-10,w:10,h:h+20,color:'#8aa2a6',height});
}
setRoomSize(fullRoom);
const roomFurniture=[],roomGuests=[];
// Rooms: 0 living room, 1 café, 2 flat, 3 market, 4 office, 5 gym, 6 doctor, 7 garage,
// 8 restaurant, 9 hotel, 10 club, 11 books and records, 12 optician, 13 ice cream.
const roomCount=14;
function furnishRoom(index,luxury=false){
 roomFurniture.splice(0);roomGuests.splice(0);const type=luxury?0:index%roomCount;
 const sizes=[[80,130,140,120,40],[60,110,180,140,42],[75,110,150,140,38],[50,90,200,160,44],[60,110,180,140,40],[50,90,200,160,48],[65,110,170,140,40],[50,80,200,170,52],[50,90,200,160,44],[50,80,200,170,52],[50,80,200,170,50],[55,90,190,160,44],[65,110,170,140,40],[60,110,180,140,42]][type],grand=luxury?[40,80,220,170,54]:sizes;
 const [X,Y,RW,RH,height]=grand,R=X+RW,B=Y+RH;setRoomSize({x:X,y:Y,w:RW,h:RH,height});
 const wood='#9c7048',oak='#c39a68',pale='#e6ddca',steel='#98a5aa',dark='#2b3438';
 // Materials: 0 plain, 4 glass, 5 metal, 7 light, 15 cloth, 16 wood.
 const put=(x,y,w,h,z0,height,color,mat=0,extra={})=>roomFurniture.push({x,y,w,h,z0,height,color,mat,furniture:true,...extra});
 const soft=(x,y,w,h,z0,top,color,mat=15,r=1)=>put(x,y,w,h,z0,top,color,mat,{shape:'soft',r});
 const tube=(x,y,r,z0,top,color,mat=0,air=false)=>put(x-r,y-r,r*2,r*2,z0,top,color,mat,{shape:'tube',air});
 const ball=(x,y,r,z,color,mat=0,air=false)=>put(x-r,y-r,r*2,r*2,z-r,z+r,color,mat,{shape:'ball',air});
 const cone=(x,y,r,z0,top,color,mat=0,air=false)=>put(x-r,y-r,r*2,r*2,z0,top,color,mat,{shape:'cone',air});
 function table(x,y,w=17,h=10,color=oak,z=9.2){soft(x,y,w,h,z-.7,z,color,16,.3);for(const a of [1,w-1.9])for(const b of [1,h-1.9])put(x+a,y+b,.9,.9,0,z-.7,wood,16)}
 function round(x,y,r=5,color=oak,z=9.2){tube(x,y,r,z-.6,z,color,16);tube(x,y,.5,.5,z-.6,steel,5);tube(x,y,2.6,0,.5,steel,5)}
 // Chair: dir is the direction in which a guest looks.
 function chair(x,y,dir=0,color='#5d7f86',mat=15){
  const c=Math.round(Math.cos(dir)),s=Math.round(Math.sin(dir));soft(x-2.8,y-2.8,5.6,5.6,4.7,5.4,color,mat,.5);
  for(const a of [-2.3,1.8])for(const b of [-2.3,1.8])put(x+a,y+b,.5,.5,0,4.7,wood,16);
  if(c)soft(x-c*2.8-.35,y-2.6,.7,5.2,5.4,11.2,color,mat,.3);else soft(x-2.6,y-s*2.8-.35,5.2,.7,5.4,11.2,color,mat,.3);
 }
 function stool(x,y,color='#a4493f',z=8.6){tube(x,y,2,z-.9,z,color,15);tube(x,y,.35,.4,z-.9,steel,5);tube(x,y,1.9,0,.4,steel,5)}
 function sofa(x,y,w,dir,color){
  // dir 1 looks down the page, -1 up, 2 to the right, -2 to the left.
  const d=11,flat=Math.abs(dir)===1,W=flat?w:d,D=flat?d:w,tone=color;soft(x,y,W,D,1,3.2,tone,15,.5);
  const n=Math.max(1,Math.round(w/8.5)),arm=1.9,seat=(w-2*arm)/n;
  for(let i=0;i<n;i++){const a=arm+i*seat;if(flat)soft(x+a+.1,y+(dir>0?2.4:.4),seat-.2,8.2,3.2,5.5,tone,15,1);else soft(x+(dir>0?2.4:.4),y+a+.1,8.2,seat-.2,3.2,5.5,tone,15,1)}
  if(flat){soft(x,y+(dir>0?0:d-2.6),W,2.6,2,10.4,tone,15,1);soft(x,y,arm,D,1.5,7.3,tone,15,.8);soft(x+W-arm,y,arm,D,1.5,7.3,tone,15,.8)}
  else{soft(x+(dir>0?0:d-2.6),y,2.6,D,2,10.4,tone,15,1);soft(x,y,W,arm,1.5,7.3,tone,15,.8);soft(x,y+D-arm,W,arm,1.5,7.3,tone,15,.8)}
 }
 function shelf(x,y,w,d=4.2,top=24,goods=false){
  for(const a of [0,w-.6])put(x+a,y,.6,d,0,top,wood,16);put(x,y,w,.3,0,top,'#7d5a3a',16);
  const rows=Math.floor((top-2)/5.2);
  for(let k=0;k<=rows;k++){const z=.8+k*(top-1.4)/rows;put(x,y,w,d,z,z+.5,oak,16);if(k===rows)continue;
   for(let u=1,n=0;u<w-2;n++){const s=Math.abs(Math.sin((x+u)*12.9+(y+k)*7.7)),t=goods?1.5+s*.7:.55+s*.7,tall=goods?2.2+((n*7+k)%4)*.5:3+s*1.2;
    if(!goods&&s>.9){u+=2.4;continue}
    const c=goods?['#d9534a','#f0c24b','#3c8f8a','#e8e2d2','#4d78a8','#7fa04f','#c9743c'][(n*3+k*2)%7]:['#7d3b38','#2f5868','#c5a25a','#4b6a4c','#d8cfba','#5a4a6b'][(n*5+k)%6];
    if(goods&&(n+k)%3===0)tube(x+u+t/2,y+d*.55,t/2,z+.5,z+.5+tall,c);else put(x+u,y+.6,t,goods?d-1.4:2.6,z+.5,z+.5+tall,c);u+=t+(goods?.35:.06)}}
 }
 function plant(x,y,size=1){cone(x,y,2.1*size,0,4.2*size,'#b9805c');tube(x,y,1.7*size,3.9*size,4.3*size,'#3f3226');tube(x,y,.25,4*size,8*size,'#6b5a3c',16);
  for(let i=0;i<6;i++){const a=i*2.4,r=1.7*size*(i%2?1:.6);ball(x+Math.cos(a)*r,y+Math.sin(a)*r,(1.9-(i%3)*.25)*size,(8.5+i*1.25)*size,i%2?'#4f8245':'#3f6f3d',6,true)}}
 function pendant(x,y,z=26,color='#d9a441'){tube(x,y,.12,z+2.6,height,dark,0,true);cone(x,y,3,z,z+2.8,color,0,true);ball(x,y,1,z+.4,'#fff0c4',7,true)}
 function floorLamp(x,y){tube(x,y,1.8,0,.4,dark);tube(x,y,.22,.4,17.5,steel,5);cone(x,y,2.5,16.6,20.4,'#f6e3b6',7)}
 function screen(x,y,dir=1,w=7.5,z=9.2){put(x-w/2,y,w,.4,z+1.4,z+5.8,dark);put(x-w/2+.25,y+(dir>0?.4:-.05),w-.5,.05,z+1.7,z+5.5,'#8fd0dc',7);put(x-.3,y,.6,.4,z,z+1.5,steel,5);put(x-1.6,y-.7,3.2,1.8,z,z+.2,steel,5)}
 const cup=(x,y,z=9.2,c='#f3efe4')=>{tube(x,y,.42,z+.1,z+1,c);tube(x,y,.85,z,z+.12,c)};
 const sit=(x,y,a,look,more={})=>roomGuests.push({x,y,a,look,sitting:true,walking:false,...more}),stand=(x,y,a,look,more={})=>roomGuests.push({x,y,a,look,walking:false,...more});
 function kitchen(x,y,w){
  put(x,y,w,7.4,0,1.2,dark);put(x,y,w,7.2,1.2,10.6,pale,0);soft(x-.2,y,w+.4,7.8,10.6,11.1,'#5a5f5e',0,.2);
  for(let u=0;u<w-1;u+=7.3){put(x+u+7.1,y+7.2,.18,.08,1.4,10.4,'#9b927f');put(x+u+2.6,y+7.2,2,.3,8.9,9.2,steel,5)}
  for(let i=0;i<4;i++)tube(x+10+(i%2)*3.1,y+2.3+(i>>1)*3,1.15,11.1,11.2,dark);put(x+w-13,y+1.6,6,4.2,11.05,11.2,steel,5);tube(x+w-10,y+1.2,.2,11.1,14.2,steel,5);put(x+w-10.2,y+1.2,.4,2.2,13.9,14.2,steel,5);
  put(x,y,w-8,4,18,27,pale);for(let u=7.3;u<w-9;u+=7.3)put(x+u,y+4,.18,.08,18.2,26.8,'#9b927f');soft(x+w,y,7.4,7.6,0,22.5,'#cfd6d6',5,.4);put(x+w+.8,y+7.6,.35,.5,9,18,steel,5);
 }
 if(type===0){
  const c=luxury?'#e6dccb':'#55758a';
  kitchen(X+3,Y+.3,luxury?66:42);
  sofa(R-44,B-46,34,1,c);if(luxury)sofa(R-58,B-33,24,2,c);
  soft(R-36,B-25,18,8,3.4,4.3,oak,16,.4);for(const a of [-35,-19.5])for(const b of [-24,-18.6])put(R+a,B+b,.8,.8,0,3.4,wood,16);
  put(R-32,B-22.5,3.4,2.4,4.3,4.6,'#c85a4b');cup(R-23,B-21,4.3);
  put(R-39,B-5,24,4,0,5,wood,16);put(R-37.5,B-3.3,21,.5,6.2,18,dark);put(R-37,B-3.4,20,.1,6.7,17.5,'#3f6f8a',7);put(R-29,B-4,4,2,5,6.3,dark);
  round(X+28,Y+42,7);for(let i=0;i<4;i++){const a=i*Math.PI/2;chair(X+28+10*Math.cos(a),Y+42+10*Math.sin(a),a+Math.PI,'#b8774f',16)}cup(X+26,Y+40);tube(X+29,Y+43,1,9.2,11.6,'#3f7d86');ball(X+29,Y+43,1.3,12.9,'#d8605a',6);pendant(X+28,Y+42,24);
  shelf(R-26,Y+.3,22);floorLamp(R-6,B-42);plant(X+6,B-8,1.1);plant(R-30,Y+5,.9);soft(R-43.5,B-42.8,4,3,5.4,8.6,'#d9a441',15,.9);soft(R-15.5,B-42.8,4,3,5.4,8.6,'#c8594f',15,.9);
  if(luxury){put(X+40,B-30,26,15,0,.01+6,'#1d2024',5);soft(X+40,B-30,26,15,6,9,'#16191c',5,.6);put(X+41,B-15.6,22,2.6,7,7.5,'#f6f2e6');for(let i=0;i<15;i++)if(i%7!==2&&i%7!==6)put(X+42.3+i*1.35,B-15.6,.7,1.6,7.5,7.9,'#14171a');stool(X+52,B-8,'#2b2624',5.6);plant(R-6,Y+40,1.3)}
  sit(R-29,B-38.5,Math.PI/2,7,{phone:'look'});
 }else if(type===1){
  // Counter with glass case, machine and menu board, round tables and a bench.
  put(X+6,Y+17,64,8,0,12.2,'#5b4331',16);for(let u=0;u<60;u+=4)put(X+7.5+u,Y+25,2.6,.2,1,11,'#6d523c',16);soft(X+5,Y+16,66,10,12.2,13,'#e9e2d3',0,.3);
  put(X+44,Y+17.5,22,6.5,13,18.6,'#386b80',4);put(X+44,Y+17.5,22,6.5,18.6,19,steel,5);for(let i=0;i<8;i++){const x=X+46+i*2.5;if(i%2)ball(x,Y+22.6,.85,14,'#b9733c');else soft(x-.9,Y+21.8,1.8,1.6,13,14.6,['#f0b9b2','#6b3f2a'][i%4/2],0,.4)}
  soft(X+12,Y+18.5,9,5.5,13,18.6,'#b23b34',5,.7);put(X+13,Y+23.9,7,.3,14.4,16,steel,5);for(const a of [14.5,18.5])tube(X+a,Y+24.4,.35,14.5,15.6,dark);cup(X+14.5,Y+24.5,13);cup(X+18.5,Y+24.5,13);put(X+28,Y+20,5,3.6,13,16.4,dark);
  shelf(X+6,Y+.3,30,4,26,true);put(X+42,Y+.4,34,.5,20,34,'#26312f');for(let i=0;i<5;i++)put(X+45,Y+.95,i%2?16:22,.06,31-i*2.4,31.6-i*2.4,'#e8e2cf');for(let i=0;i<5;i++)put(X+70,Y+.95,3.4,.06,31-i*2.4,31.6-i*2.4,'#f1c66b');
  for(const a of [14,26,38])stool(X+a,Y+31);for(const a of [16,36,56])pendant(X+a,Y+22,25,'#2f5f5a');
  soft(R-10,Y+36,9,70,2,5.4,'#7a3f35',15,.8);soft(R-3,Y+36,2.4,70,5.4,14,'#7a3f35',15,.8);
  for(const [x,y] of [[R-20,Y+46],[R-20,Y+70],[R-20,Y+94],[X+24,Y+62],[X+50,Y+54],[X+26,Y+96]]){round(x,y,4.8,'#d8b98c');chair(x-9.2,y,0,'#3f6f6a');if(x<R-30)chair(x+9.2,y,Math.PI,'#3f6f6a');cup(x+1.6,y-1);pendant(x,y,25,'#d9a441')}
  plant(X+6,B-7,1.2);plant(R-7,Y+28,1.1);
  sit(R-7,Y+46,Math.PI,3,{phone:'look'});sit(X+14.8,Y+62,0,8,{chat:true});sit(X+33.2,Y+62,Math.PI,11,{chat:true});sit(R-29.2,Y+94,0,14);stand(X+34,Y+11,Math.PI/2,7,{color:'#2f5f5a'});stand(X+56,Y+32,-Math.PI/2,5,{bag:true});
 }else if(type===2){
  kitchen(X+3,Y+.3,38);
  // Double bed with pillows and blanket, side tables, wardrobe.
  put(R-34,Y+2,26,25,0,3,wood,16);soft(R-34.5,Y+.4,27,1.4,0,12,wood,16,.4);soft(R-33.4,Y+2,24.8,24.4,3,6,'#f2ede1',15,1);soft(R-33.8,Y+10,25.6,17,3.2,6.8,'#5f8f8b',15,1.2);for(const a of [-32,-20])soft(R+a,Y+3,10.5,6,6,8.2,'#fbf8ef',15,1.1);
  for(const a of [-42,-6.4]){put(R+a,Y+1,5.8,5.4,0,6.4,oak,16);tube(R+a+2.9,Y+3.5,.25,6.4,8.6,steel,5);cone(R+a+2.9,Y+3.5,1.6,8.4,10.8,'#f6e3b6',7)}
  put(R-7.6,Y+40,7.4,26,0,26,'#e9e3d3');put(R-7.8,Y+52.9,.2,.2,.5,25.5,'#9b927f');for(const b of [51.5,54])put(R-8.2,Y+b,.4,.5,11,15,steel,5);
  sofa(X+1,B-52,30,2,'#8a9a72');soft(X+20,B-44,8,14,3.4,4.3,oak,16,.4);for(const b of [-43,-31.6])for(const a of [21,26.4])put(X+a,B+b,.7,.7,0,3.4,wood,16);cup(X+24,B-38,4.3);
  round(X+56,Y+44,5.2);chair(X+46.5,Y+44,0,'#c98f6b');chair(X+65.5,Y+44,Math.PI,'#c98f6b');pendant(X+56,Y+44,23,'#c8594f');
  shelf(X+52,Y+.3,18,4,22);floorLamp(X+5,B-58);plant(R-7,B-8,1.1);sit(X+6.5,B-37,0,2,{phone:'call'});
 }else if(type===4){
  for(const x of [X+16,X+50,X+84])for(const k of [0,1]){const y=Y+22+k*26;table(x,y,20,10,'#d8cbb2');screen(x+10,y+2.2,1);put(x+6.5,y+6.2,7,2.2,9.2,9.5,dark);put(x+15.6,y+6.6,1,1.6,9.2,9.6,dark);put(x+1.2,y+2,3.2,4.4,9.2,9.4+k*.6,'#f6f3ea');
   tube(x+10,y+15,2.9,4.8,5.6,'#39464d',15);tube(x+10,y+15,.4,1,4.8,steel,5);for(let i=0;i<5;i++)tube(x+10+2.2*Math.cos(i*1.257),y+15+2.2*Math.sin(i*1.257),.45,0,.9,dark);soft(x+7.4,y+17.3,5.2,.8,6.4,12.6,'#39464d',15,.4);put(x+21.5,y+1,4.6,7,0,8,'#8b979b',5);for(let n=0;n<3;n++)put(x+22.6,y+8,2.4,.25,2+n*2.4,2.3+n*2.4,dark)}
  // Glass meeting corner.
  put(R-58,Y+64,58,.5,0,24,'#386b80',4);table(R-48,Y+82,34,13,'#a47c56');for(let i=0;i<4;i++){chair(R-44+i*8.5,Y+77.5,Math.PI/2,'#a8553c');chair(R-44+i*8.5,Y+99.5,-Math.PI/2,'#a8553c')}put(R-.6,Y+78,.5,22,12,24,dark);put(R-.7,Y+79,.1,20,12.8,23.2,'#8fd0dc',7);
  shelf(X+2,Y+.3,24);shelf(X+28,Y+.3,24);put(X+62,Y+.4,40,.4,13,27,'#f4f3ec');for(let i=0;i<4;i++)put(X+66,Y+.85,20-i*3,.05,24-i*2.6,24.4-i*2.6,['#c8594f','#2f6f8f'][i%2]);
  tube(R-8,Y+8,2.4,0,9,'#e5e9e8');tube(R-8,Y+8,1.9,9,14,'#386b80',4);plant(X+6,B-7,1.3);plant(R-8,Y+56,1.2);for(const x of [X+26,X+60,X+124])pendant(x,Y+40,28,'#e8e4d8');
  sit(X+26,Y+36.4,-Math.PI/2,4);sit(X+94,Y+62.4,-Math.PI/2,9,{phone:'call'});sit(R-35.5,Y+77.5,Math.PI/2,13,{chat:true});sit(R-27,Y+99.5,-Math.PI/2,6,{chat:true});
 }else if(type===5){
  for(let i=0;i<4;i++){const x=X+14+i*18;soft(x,Y+12,10,22,0,2.2,dark,0,.5);put(x+1.4,Y+15,7.2,18,2.2,2.5,'#15191b');for(const a of [.3,8.9]){tube(x+a+.4,Y+14,.45,2,15.5,steel,5);put(x+a,Y+14,.8,9,11.4,12,steel,5)}soft(x+.6,Y+12.6,8.8,1.6,14.6,18.6,'#23424e',0,.5);put(x+1.6,Y+14.25,6.8,.06,15.3,18,'#7fe0c8',7)}
  for(const y of [Y+52,Y+84]){soft(X+12,y,5.4,20,4,5.6,'#a4373b',15,.6);for(const b of [3,16])put(X+13,y+b,3.4,1,0,4,dark,5);for(const a of [-4,20.6])tube(X+a+6.2,y+3,.45,0,15,steel,5);put(X+1,y+2.8,27,.5,13.4,13.9,steel,5);for(const a of [2.5,4,24,25.5])put(X+a,y+.2,1,5.8,10.8,16.5,dark)}
  put(R-9,Y+46,7,56,0,1,dark);for(const z of [3.4,8.4])put(R-9,Y+46,6,56,z,z+.6,steel,5);for(let i=0;i<9;i++)for(const z of [4,9]){const y=Y+48+i*6,r=.9+(i%4)*.12;tube(R-7.6,y+1.6,r,z,z+r*2,dark);tube(R-4.4,y+1.6,r,z,z+r*2,dark);put(R-7.6,y+1.3,3.2,.6,z+r-.3,z+r+.3,steel,5)}
  for(let i=0;i<3;i++)soft(X+48+i*26,Y+108,10,30,0,.5,['#3f7d86','#7a5f8c','#c98f4b'][i],15,.2);ball(X+54,Y+98,4,4,'#d9574c');ball(X+66,Y+97,3.4,3.4,'#3f7fa0');
  tube(R-38,Y+70,2.8,9,25,'#7a2f2a',15);tube(R-38,Y+70,.15,25,height,steel,5,true);put(R-46,Y+.3,42,.3,4,28,'#386b80',4);soft(X+36,Y+66,12,12,4.4,5.8,dark,15,.6);put(X+40,Y+70,4,4,0,4.4,steel,5);plant(X+6,B-8,1.2);
  stand(X+19,Y+26,-Math.PI/2,7,{jog:true,z:2.5});stand(X+55,Y+26,-Math.PI/2,12,{jog:true,z:2.5});stand(R-16,Y+66,0,9);stand(R-46,Y+84,-1,4,{phone:'look'});
 }else if(type===6){
  put(X+6,Y+22,38,9,0,13,'#f2f4f1');soft(X+5,Y+21,40,11,13,13.7,'#8fbfc0',0,.3);screen(X+20,Y+26,-1,7,13.7);put(X+30,Y+25,4,5,13.7,14.2,'#f6f3ea');shelf(X+4,Y+.3,34,4,23);
  // Treatment area behind a curtain.
  put(R-50,Y+4,.4,44,1,26,'#9fd0cc',15);for(let i=0;i<11;i++)put(R-50.5,Y+5+i*4,1.4,1.8,1,26,i%2?'#8fc4c0':'#aedad6',15);tube(R-50,Y+26,.2,26,26.3,steel,5,true);
  put(R-28,Y+8,10,25,2,6.6,steel,5);soft(R-28.5,Y+7.5,11,26,6.6,8.4,'#4f8f95',15,.7);soft(R-27.5,Y+8,9,6,8.4,9.8,'#f6f7f2',15,.8);put(R-28,Y+14,10,19,8.4,8.5,'#fbfbf7');
  table(R-15,Y+2,13,8,'#f2f4f1');screen(R-8.5,Y+4,1,6);put(R-6,Y+40,5.6,20,0,24,'#eef1ef');put(R-6.2,Y+41,.2,18,12,23,'#386b80',4);for(let i=0;i<6;i++)put(R-5.4,Y+42+i*2.8,2,1.6,13,15+i%3,['#d9534a','#3c8f8a','#f0c24b'][i%3]);
  tube(R-36,Y+30,.25,0,21,steel,5);soft(R-37,Y+29.4,2,1.2,17,20.4,'#d7ecec',0,.4);tube(R-42,Y+12,1.9,4.8,5.6,'#39464d',15);tube(R-42,Y+12,.3,0,4.8,steel,5);put(X+96,Y+.4,14,.4,12,28,'#f8f8f2');for(let i=0;i<5;i++)put(X+98+i*.9,Y+.85,10-i*1.8,.05,25-i*2.6,26.4-i*2.6,'#242a2e');
  for(let i=0;i<5;i++)chair(X+5,Y+62+i*9,0,'#4f8f95');soft(X+4,Y+112,10,10,3.4,4.2,oak,16,.3);put(X+7,Y+115,3,4,4.2,4.6,'#d9a441');plant(X+6,Y+52,1.1);plant(R-7,B-8,1.3);
  sit(X+5,Y+62,0,5,{phone:'look'});sit(X+5,Y+80,0,10);stand(X+24,Y+16,Math.PI/2,10,{color:'#f2f6f5'});stand(R-38,Y+18,.2,22,{color:'#f2f6f5'});
 }else if(type===7){
  // Car on a lift, benches with tools, tyre racks and oil drums.
  put(X+22,Y+2,70,9,9.6,10.8,'#8a6a48',16);for(const a of [23,56,89])put(X+a,Y+3,2,7,0,9.6,'#4d5960',5);put(X+24,Y+.3,66,.4,13,28,'#59666b');for(let i=0;i<15;i++){const x=X+27+i*4.2;put(x,Y+.75,.7,.25,16+(i%3),22+(i%4),steel,5);if(i%2)put(x-.5,Y+.75,1.7,.25,22+(i%4),23+(i%4),steel,5)}
  soft(X+30,Y+4,9,5,10.8,14.6,'#c24b35',5,.3);put(X+48,Y+4,5,4,10.8,12,dark);tube(X+66,Y+6,1.4,10.8,14.4,'#3f6f82');soft(X+76,Y+3.4,7,4.6,10.8,13.2,'#55646b',5,.4);
  for(const a of [-62,-22])for(const b of [34,74])tube(R+a+8,Y+b,1.1,0,1,'#d1a54a',5);for(const a of [-60,-18]){put(R+a,Y+50,3.4,3.4,0,34,'#d1a54a',5);put(R+a+(a<-30?3.4:-9),Y+46,9,1.6,9.4,10.6,'#4d5960',5);put(R+a+(a<-30?3.4:-9),Y+57,9,1.6,9.4,10.6,'#4d5960',5)}put(R-60,Y+50.8,45.4,1.8,34,36,'#d1a54a',5,{air:true});
  put(R-50,Y+30,23,46,10.6,10.7,'#333b3f',0,{shape:'car',air:false});
  for(const [x,y] of [[X+7,Y+50],[X+7,Y+62],[X+7,Y+74]])for(let n=0;n<4;n++)put(x-4.3,y-4.3,8.6,8.6,n*2.7,n*2.7+2.6,n%2?'#22282b':'#2a3135',0,{shape:'tyre'});
  for(let i=0;i<3;i++){tube(X+6+i*7,B-8,3.2,0,10.6,['#2f6f8f','#b4493c','#2f6f8f'][i],5);tube(X+6+i*7,B-8,3.35,3.4,3.9,steel,5);tube(X+6+i*7,B-8,3.35,7,7.5,steel,5)}
  for(let i=0;i<4;i++){put(R-5.6,Y+96+i*7,5.4,6.6,0,23,['#3f6f82','#476f5f'][i%2],5);for(let n=0;n<3;n++)put(R-5.8,Y+98+i*7,.2,2.6,18+n*1.1,18.4+n*1.1,dark)}
  soft(X+54,Y+78,7,11,1.2,10.5,'#c24b35',5,.5);for(let n=0;n<4;n++)put(X+54.6,Y+89,5.8,.3,2.6+n*2,2.9+n*2,steel,5);for(const x of [X+40,X+80])for(const b of [30,100]){put(x-8,Y+b,16,1.6,height-4,height-3.2,'#fff4d6',7,{air:true})}
  stand(X+46,Y+17,-Math.PI/2,3,{color:'#3f5f7a'});stand(R-64,Y+64,0,18,{color:'#3f5f7a'});
 }else if(type===8){
  // Restaurant by the sea: open kitchen behind a pass, laid tables and an aquarium.
  kitchen(X+6,Y+.3,78);put(X+4,Y+22,92,6.5,0,11.6,'#1f5560');soft(X+3,Y+21,94,8.5,11.6,12.4,'#efe9dc',0,.3);for(let i=0;i<6;i++){const x=X+12+i*15;tube(x,Y+25.5,2,12.4,12.6,'#fbf9f3');ball(x-.4,Y+25.4,.8,13,['#d8753f','#5f8f4a','#e3b54d'][i%3]);ball(x+.6,Y+25.9,.6,12.9,['#f2e3c4','#c8503f'][i%2])}
  for(const a of [18,46,74])pendant(X+a,Y+25,25,'#c9843c');shelf(R-72,Y+.3,44,4,26,true);
  const dine=(x,y)=>{tube(x,y,2.4,0,.5,dark,5);tube(x,y,.5,.5,8.6,dark,5);soft(x-6.6,y-5.4,13.2,10.8,6.4,9.2,'#f8f4ea',15,.5);soft(x-6.7,y-2,13.4,4,9.15,9.3,'#2f7480',15,.2);
   for(const k of [-1,1]){chair(x+k*10.2,y,k<0?0:Math.PI,'#2f6f78');tube(x+k*4,y,1.7,9.3,9.5,'#fffdf7');put(x+k*4-.3,y-2.9,.25,1.6,9.3,9.42,steel,5);tube(x+k*2.2,y+3,.12,9.3,10.3,'#cfe2e4',4);ball(x+k*2.2,y+3,.55,10.8,'#8c2b3a',4)}
   tube(x,y-.6,.4,9.3,11,'#f4ead2');ball(x,y-.6,.28,11.4,'#ffdf93',7)};
  for(const x of [X+21,X+61,R-61,R-23])for(const y of [Y+50,Y+84,Y+118])dine(x,y);
  put(R-7,Y+60,6.6,14,0,9,wood,16);put(R-6.6,Y+60.4,5.8,13.2,9,18.4,'#2f8fb4',7);put(R-6.9,Y+60,6.3,14,18.4,19.2,dark);put(R-6.8,Y+60.4,.1,13.2,9,10,'#d9c08a');for(let i=0;i<7;i++)ball(R-6.8,Y+62+i*1.7,.42,11+(i*5%7),['#f29a3b','#f5e04a','#e8604f'][i%3]);
  plant(X+6,B-7,1.3);plant(R-7,B-7,1.3);plant(R-8,Y+8,1.2);
  stand(X+36,Y+15,Math.PI/2,16,{color:'#f2f2ee'});stand(X+66,Y+15,Math.PI/2,21,{color:'#f2f2ee'});stand(X+100,Y+62,Math.PI,6,{color:'#22313a'});
  sit(X+10.8,Y+50,0,8,{chat:true});sit(X+31.2,Y+50,Math.PI,19,{chat:true});sit(R-71.2,Y+84,0,12,{chat:true});sit(R-50.8,Y+84,Math.PI,5,{chat:true});sit(R-12.8,Y+118,Math.PI,14,{phone:'look'});sit(X+50.8,Y+118,0,3);
 }else if(type===9){
  // Hotel lobby: reception with key rack, lifts, two lounges and a luggage cart.
  put(X+46,Y+24,86,8,0,12.4,'#6d3c33',16);for(let u=0;u<84;u+=7)put(X+47+u,Y+32,5.4,.25,1.4,11,'#7f4a3e',16);soft(X+45,Y+23,88,10.4,12.4,13.3,'#ece5d8',0,.3);put(X+46,Y+32.3,86,.2,.2,1,'#ffd890',7);
  screen(X+62,Y+27,-1,6.5,13.3);screen(X+108,Y+27,-1,6.5,13.3);tube(X+86,Y+29.5,.9,13.3,13.5,'#c9a24a',5);ball(X+86,Y+29.5,.7,13.8,'#e0b957',5);for(const x of [X+50,X+127]){tube(x,Y+28,.3,13.3,17,'#c9a24a',5);cone(x,Y+28,2,16.6,19.6,'#f6e3b6',7)}
  put(X+58,Y+.4,62,1.4,15,33,'#5a3228',16);for(let i=0;i<12;i++)for(let j=0;j<3;j++){put(X+60+i*4.9,Y+1.8,4,.2,16.4+j*5.4,20.6+j*5.4,'#3b201a');put(X+61.7+i*4.9,Y+2,.5,.3,18+j*5.4,20+j*5.4,'#dcb45a',5)}
  for(const x of [R-46,R-26]){put(x-1,Y+.4,16,.6,0,29,'#b08a49',5);put(x,Y+1,6.9,.3,0,27,'#b9c0c2',5);put(x+7.1,Y+1,6.9,.3,0,27,'#aeb6b9',5);put(x+4,Y+1,6,.3,29.6,31.6,'#ffb35c',7)}
  put(R-29.4,Y+1,1.6,.3,11,14,'#e8d9ae',5);
  for(const [x,c] of [[X+2,'#8a3440'],[R-36,'#2f5f6a']]){soft(x-1,Y+60,36,58,0,.25,c==='#8a3440'?'#c9a877':'#a9b9b0',15,.1);sofa(x,Y+62,34,1,c);sofa(x,Y+106,34,-1,c);soft(x+8,Y+84,18,9,3.6,4.6,'#e9e2d3',0,.4);tube(x+17,Y+88.5,1.4,.2,3.6,'#b08a49',5);put(x+11,Y+86.5,3.2,4,4.6,5,'#3f7d86');ball(x+21,Y+88.5,1.3,7.2,'#d8605a',6);tube(x+21,Y+88.5,.8,4.6,6.2,'#f6f3ea')}
  for(const x of [X+58,R-58]){tube(x,Y+52,3,0,height,'#efe7d6');tube(x,Y+52,3.8,0,2.4,'#b08a49',5);tube(x,Y+52,3.8,height-2.4,height,'#b08a49',5)}
  const cx=X+100,cy=Y+122;tube(cx,cy,.25,36,height,'#c9a24a',5,true);for(let i=0;i<10;i++){const a=i*Math.PI/5;ball(cx+7*Math.cos(a),cy+7*Math.sin(a),.9,34.6,'#fff0c4',7,true);tube(cx+7*Math.cos(a),cy+7*Math.sin(a),.35,32.6,34,'#c9a24a',5,true)}tube(cx,cy,7.2,33.2,33.7,'#c9a24a',5,true);ball(cx,cy,1.8,35.4,'#c9a24a',5,true);
  put(R-20,Y+38,15,9,1.6,2.4,'#7c2530',15);for(const a of [-19.4,-5.8])for(const b of [38.6,46])tube(R+a,Y+b,.35,0,20,'#d9b25f',5);put(R-19.6,Y+42,14,.6,19.6,20.2,'#d9b25f',5);soft(R-18,Y+39,6,7,2.4,11,'#3f5f72',0,.5);soft(R-11,Y+39.4,5,6,2.4,8.6,'#a5683b',0,.5);
  plant(X+7,Y+8,1.5);plant(X+30,Y+8,1.2);plant(X+7,B-8,1.4);plant(R-8,B-8,1.4);
  stand(X+72,Y+16,Math.PI/2,13,{color:'#5f2630'});stand(X+102,Y+16,Math.PI/2,6,{color:'#5f2630'});stand(X+92,Y+42,-Math.PI/2,10,{bag:true});sit(X+20,Y+69.5,Math.PI/2,5,{phone:'look'});sit(R-20,Y+69.5,Math.PI/2,8,{chat:true});sit(R-30,Y+109.5,-Math.PI/2,17,{chat:true});stand(R-26,Y+54,-Math.PI/2,22);
 }else if(type===10){
  // Night club: lit bar, DJ desk between loudspeakers, glowing dance floor and lounges.
  shelf(X+6,Y+.3,86,4.2,29,true);put(X+6,Y+.35,86,.3,.5,28,'#6a4bd0',7);put(X+6,Y+21,88,8,0,12.2,'#1c1a28');put(X+6,Y+29,88,.25,1,2,'#3fd0e0',7);put(X+6,Y+29,88,.25,10.4,11.2,'#e0489a',7);soft(X+5,Y+20,90,10.4,12.2,13,'#30283f',5,.3);for(let i=0;i<7;i++)stool(X+13+i*12.4,Y+36,'#8c3a72',8.8);
  for(let i=0;i<5;i++){tube(X+18+i*16,Y+27,.5,13,15.4,['#e0489a','#3fd0e0','#f2b33d'][i%3],7);tube(X+21+i*16,Y+26,.45,13,14.6,'#cfe2e4',4)}
  put(R-64,Y+22,42,9,0,12,'#15151d');for(let i=0;i<10;i++)put(R-63+i*4.1,Y+31,3,.25,2,3+(i*7%5)*1.6,['#e0489a','#8a5be8','#3fd0e0'][i%3],7);soft(R-65,Y+21,44,10.6,12,12.8,'#2a2b36',5,.3);for(const a of [-57,-33]){tube(R+a,Y+26,3.4,12.8,13.4,'#0e0f14');tube(R+a,Y+26,1.1,13.4,13.5,'#e0489a',7)}put(R-48,Y+23.4,6,5.6,12.8,13.6,'#3a3d49',5);for(let i=0;i<4;i++)put(R-47.4+i*1.4,Y+24.4,.6,3.4,13.6,13.8,'#7fe0c8',7);
  for(const a of [-79,-13]){put(R+a,Y+12,11,10,0,30,'#101116');for(const [z,r] of [[7,3.6],[17,3.6],[25,2]])for(let q=0;q<2;q++)put(R+a+5.5-r*(q?.55:1),Y+22,r*(q?1.1:2),.15+q*.1,z-r*(q?.55:1),z+r*(q?.55:1),q?'#50535f':'#272932')}
  for(let i=0;i<6;i++)for(let j=0;j<5;j++)put(X+68+i*10.7,Y+54+j*10.7,10.2,10.2,0,.35,['#d23f8f','#6a4bd0','#2fa9c4','#2a2b3a','#e28a2f'][(i*2+j*3)%5],(i*2+j*3)%5===3?0:7);
  tube(X+100,Y+80,.15,height-5,height,steel,5,true);ball(X+100,Y+80,3.6,height-8,'#e4edf2',5,true);for(const [a,b,c] of [[70,58,'#e0489a'],[130,58,'#3fd0e0'],[70,102,'#8a5be8'],[130,102,'#f2b33d']]){tube(X+a,Y+b,1.6,height-5,height-2,dark,5,true);tube(X+a,Y+b,1.3,height-5.3,height-5,c,7,true)}
  for(const y of [Y+56,Y+106]){sofa(X+1,y,36,2,'#5b2b58');sofa(R-12,y,36,-2,'#2f3f6f');for(const x of [X+20,R-20]){round(x,y+18,4.2,'#25232e',8);tube(x-1,y+17,.45,8,10.4,'#e0489a',7);tube(x+1.4,y+19,.45,8,10,'#3fd0e0',7)}}
  stand(X+40,Y+13,Math.PI/2,15,{color:'#22222c'});stand(R-43,Y+14,Math.PI/2,18,{dance:true,color:'#8a5be8'});
  for(const [x,y,a,l] of [[82,66,1,5],[98,72,3,12],[116,64,2,8],[90,92,5,20],[112,94,4,3]])stand(X+x,Y+y,a,l,{dance:true});sit(X+7.5,Y+74,0,9,{chat:true});sit(R-7,Y+118,Math.PI,2,{phone:'look'});stand(X+56,Y+38,-Math.PI/2,11);
 }else if(type===11){
  // Books along the wall, records in bins, a listening desk and a reading corner.
  shelf(X+4,Y+.3,58,4.4,30);shelf(X+66,Y+.3,58,4.4,30);shelf(X+128,Y+.3,58,4.4,30);
  const bin=(x,y)=>{for(const a of [.4,25])for(const b of [.4,10.6])put(x+a,y+b,1,1,0,6,wood,16);put(x,y,26.4,12,6,6.8,wood,16);for(const b of [0,11.4])put(x,y+b,26.4,.6,6.8,10.8,oak,16);for(const a of [0,8.6,17.2,25.8])put(x+a,y,.6,12,6.8,10.8,oak,16);
   for(let i=0;i<24;i++)put(x+.9+i*1.05+Math.floor(i/8)*.2,y+1,.7,10,6.8,12.6+(i*5%4)*.35,['#c8503f','#e6b45e','#2f6f78','#37242a','#efe6d2','#7a5f8c','#5f8a4f'][(i*3+Math.round(x))%7])};
  for(const y of [Y+34,Y+62])for(const x of [X+12,X+48,R-50])bin(x,y);
  table(X+12,Y+92,26,11,'#8a5f3e');for(const a of [18.5,31.5]){soft(X+a-4,Y+94,8,7,9.2,10.4,'#23282c',0,.3);tube(X+a,Y+97.5,2.9,10.4,10.6,'#111417');tube(X+a,Y+97.5,.9,10.6,10.7,'#c8503f');put(X+a+2.6,Y+95,.4,4,10.7,11,steel,5)}stool(X+19,Y+109,'#a5683b',6);stool(X+32,Y+109,'#a5683b',6);
  soft(X+3,B-42,34,34,0,.25,'#7b3f44',15,.1);sofa(X+4,B-38,26,2,'#5f7a5a');soft(X+22,B-31,8,11,3.4,4.3,oak,16,.4);for(let i=0;i<3;i++)put(X+24,B-28+i*.3,4,5,4.3+i*.7,4.95+i*.7,['#2f6f78','#c8503f','#e6b45e'][i]);floorLamp(X+6,B-6);
  put(R-32,B-54,9,36,0,11,'#6b4429',16);soft(R-33,B-55,11,38,11,11.8,oak,16,.3);screen(R-27,B-26,1,6,11.8);for(let i=0;i<4;i++)put(R-31,B-50+i*.2,5,5.6,11.8+i*.5,12.25+i*.5,['#c8503f','#efe6d2','#2f6f78','#e6b45e'][i]);
  for(let i=0;i<6;i++)for(let j=0;j<2;j++){const c=['#c8503f','#e6b45e','#2f6f78','#7a5f8c','#5f8a4f','#d88a9a'][(i+j*2)%6],y=B-64+i*8;put(R-.7,y,.5,6.6,16+j*8,22.6+j*8,c);put(R-.85,y+1.6,.2,3.4,17.6+j*8,21+j*8,'#16191c')}
  for(const x of [X+30,X+65,X+135,X+170])pendant(x,Y+66,27,'#2f6f78');plant(R-8,Y+34,1.1);plant(X+6,Y+80,1.1);
  stand(R-13,B-38,Math.PI,9,{color:'#5f7a5a'});stand(X+24,Y+55,-Math.PI/2,4);stand(R-38,Y+83,-Math.PI/2,16,{bag:true});stand(X+92,Y+14,-Math.PI/2,7,{path:[[X+60,Y+14],[X+150,Y+14]]});sit(X+10,B-25,0,19,{phone:'look'});
 }else if(type===12){
  // Optician: lit walls of glasses, glass counters, a fitting desk and the eye test.
  const specs=(x,y,z,c)=>{for(const a of [0,1.75]){put(x+a,y,1.5,.14,z,z+1.15,c);put(x+a+.2,y+.14,1.1,.05,z+.2,z+.95,'#bfe0e6')}put(x+1.45,y,.4,.14,z+.65,z+.9,c)};
  for(let i=0;i<4;i++){const x=X+6+i*25;put(x,Y+.4,22,.8,7,31,'#fbfbf7');put(x,Y+.4,22,1.4,31,32,'#fff4d6',7);put(x-.6,Y+.4,.6,1.6,6,32,'#1b3544');for(let j=0;j<5;j++){put(x+.6,Y+1.2,20.8,1.6,9.2+j*4.3,9.5+j*4.3,'#dfe5e4');for(let n=0;n<4;n++)specs(x+1.6+n*5.1,Y+1.9,9.6+j*4.3,['#20262a','#8c4f2b','#b23b44','#2f6f8f','#c9a24a'][(i+j*2+n)%5])}}
  for(const x of [X+22,X+62]){put(x,Y+34,24,10,0,8,'#f2f2ec');put(x,Y+34,24,10,8,8.3,'#dcd3bf');for(let n=0;n<4;n++)for(const b of [36,40.6])specs(x+2+n*5.4,Y+b,8.35,['#20262a','#8c4f2b','#c9a24a','#b23b44'][(n+b|0)%4]);for(const b of [34,43.7])put(x,Y+b,24,.3,8.3,8.9,steel,5)}
  table(X+10,Y+78,24,11,'#e9dfc9');chair(X+16,Y+97,-Math.PI/2,'#7fa3a8');chair(X+27,Y+97,-Math.PI/2,'#7fa3a8');screen(X+29,Y+80,1,6.5);tube(X+15,Y+83,1.5,9.2,9.5,steel,5);tube(X+15,Y+83,.25,9.5,11,steel,5);soft(X+12.6,Y+82.7,4.8,.6,11,17,'#bfdfe4',5,.3);specs(X+21,Y+86,9.25,'#20262a');
  // Test corner: letters on the wall, the chair and the lens apparatus in front of it.
  put(R-46,Y+50,46,.6,0,25,'#386b80',4);put(R-30,Y+50.6,15,.5,11,28,'#fffdf4',7);for(let i=0;i<5;i++)for(let n=0;n<=i;n++){const q=2.6-i*.42;put(R-22.5-(i+1)*q*.75+n*q*1.5,Y+51.1,q,.1,24.6-i*2.9,24.6-i*2.9+q,'#15191c')}
  soft(R-27,Y+92,9,9,4,6.4,'#1b3544',15,.8);soft(R-27,Y+100,9,2,6.4,17,'#1b3544',15,.8);tube(R-22.5,Y+96,.9,.5,4,steel,5);tube(R-22.5,Y+96,3.6,0,.5,dark,5);tube(R-11,Y+90,1,0,21,'#e8ecea',5);put(R-22,Y+89.5,11.5,.9,19.6,20.5,'#e8ecea',5);for(const a of [-24.6,-21])put(R+a,Y+88.9,3.2,1.6,15.6,19.6,'#23282c');
  for(const x of [X+34,X+74])pendant(x,Y+39,27,'#1b3544');plant(X+6,B-8,1.2);plant(R-7,B-8,1.2);soft(X+6,Y+120-8,0.1+16,7,3.6,4.8,'#7fa3a8',15,.6);put(X+8,Y+113,12,5,0,3.6,wood,16);
  stand(X+22,Y+72,Math.PI/2,5,{color:'#2f6f8f'});sit(X+27,Y+97,-Math.PI/2,10,{chat:true});sit(R-22.5,Y+96.5,-Math.PI/2,3);stand(R-38,Y+76,.6,22,{color:'#f2f6f5'});stand(X+50,Y+16,-Math.PI/2,9,{path:[[X+16,Y+16],[X+92,Y+16]]});
 }else if(type===13){
  // Gelateria: a long glass case full of ice cream, cones, menu and pastel tables.
  put(X+8,Y+22,98,12,0,8.6,'#f3b7c1');for(let u=0;u<96;u+=6)put(X+9+u,Y+34,3,.25,.6,8,'#fbe7e4');put(X+8,Y+22,98,12,8.6,9.2,'#e9eeee',5);
  const taste=['#f6efd8','#6b3f2a','#e88fa0','#a8d08a','#f2c14b','#8fc7d8','#c9a0d0','#d8623f','#f7f4ee','#b98a5a','#d23f5a','#7fbfa0'];
  for(let i=0;i<12;i++){const x=X+9.6+i*8;soft(x,Y+24,7,8.6,9.2,10.4,'#cfd6d6',5,.3);for(const [a,b,r] of [[2.2,2.6,2],[4.7,3.4,2.1],[2.6,5.8,2.1],[4.8,6.2,1.9]])ball(x+a,Y+24+b,r,10.8,taste[i])}
  put(X+8,Y+33.6,98,.4,9.2,10.2,'#386b80',4);put(X+8,Y+33.5,98,.5,15.4,15.8,steel,5);for(const a of [8,40.5,73,105.5])put(X+a,Y+33.5,.5,.5,9.2,15.4,steel,5);
  put(X+108,Y+22,18,12,0,12,'#9bd3c8');soft(X+107.4,Y+21.4,19.2,13,12,12.8,'#fbf6ec',0,.3);screen(X+121,Y+26,-1,5,12.8);for(let i=0;i<3;i++)for(let n=0;n<4;n++)cone(X+111+i*2.9,Y+30,1.15,12.8+n*1.3,15+n*1.3,n%2?'#d9a25a':'#cf9650');
  put(X+20,Y+.4,58,.5,18,33,'#226373');put(X+21,Y+.9,56,.05,31,31.5,'#fff6d8');for(let i=0;i<10;i++){const x=X+23+(i%2)*28,z=28.2-(i>>1)*2.3;ball(x+1,Y+1.1,.75,z+.4,taste[i],7);put(x+3,Y+.95,13+i%3*2,.06,z,z+.7,'#fff6d8');put(x+22,Y+.95,2.6,.06,z,z+.7,'#f2c14b')}
  shelf(X+84,Y+.3,30,4,26,true);soft(R-36,Y+1,14,9,0,27,'#f4f6f4',5,.4);put(R-35,Y+10,12,.2,4,24,'#386b80',4);for(let i=0;i<9;i++)soft(R-34+(i%3)*3.7,Y+10.2,3,.15,6+Math.floor(i/3)*6,9.6+Math.floor(i/3)*6,taste[i+2],0,.2);
  // The big ice cream everybody takes a picture of.
  tube(R-14,Y+50,5,0,1,'#226373');for(let i=0;i<9;i++)tube(R-14,Y+50,1.3+i*.42,1+i*1.6,2.65+i*1.6,i%2?'#d9a25a':'#c98f48');ball(R-14,Y+50,5.4,18.6,'#f6efd8');ball(R-14,Y+50,4.6,24.8,'#e88fa0');ball(R-14,Y+50,3.6,30,'#a8d08a');ball(R-14,Y+50,1.2,34,'#d23f5a');
  for(const [x,y,c] of [[X+22,Y+62,'#f0a9b6'],[X+56,Y+62,'#9bd3c8'],[X+22,Y+104,'#9bd3c8'],[X+56,Y+104,'#f2c98a'],[R-34,Y+84,'#f0a9b6'],[R-34,Y+116,'#9bd3c8']]){round(x,y,4.8,'#fffaf2');chair(x-9.2,y,0,c);chair(x+9.2,y,Math.PI,c);tube(x+1.2,y-1,.9,9.2,10.6,'#eaf3f3',4);ball(x+1.2,y-1,.95,11.2,taste[Math.round(x+y)%12]);pendant(x,y,26,c)}
  plant(X+6,B-7,1.1);plant(R-7,B-7,1.1);
  stand(X+34,Y+14,Math.PI/2,7,{color:'#f6c6cf'});stand(X+84,Y+14,Math.PI/2,16,{color:'#f6c6cf'});stand(X+50,Y+44,-Math.PI/2,8);stand(X+66,Y+44,-Math.PI/2,13,{bag:true});sit(X+12.8,Y+62,0,5,{chat:true});sit(X+31.2,Y+62,Math.PI,19,{chat:true});sit(R-43.2,Y+84,0,10,{phone:'look'});
 }else{
  // Small supermarket: aisles, fridge wall, fruit crates and a checkout.
  shelf(X+4,Y+.3,70,4.4,24,true);for(const b of [30,62]){shelf(X+28,Y+b,66,4.4,18,true);shelf(X+28,Y+b+5,66,4.4,18,true);soft(X+94.5,Y+b-.4,4,10.2,0,17,'#c8594f',0,.5)}
  put(R-9,Y+6,8.6,76,0,26,'#dfe5e4');put(R-9.4,Y+7,.3,74,3,24.5,'#386b80',4);for(let k=0;k<4;k++){put(R-9,Y+7,7,74,3.4+k*5.2,3.7+k*5.2,steel,5);for(let i=0;i<22;i++)tube(R-7.4,Y+9+i*3.25,.85,3.7+k*5.2,7+k*5.2+(i%3)*.3,['#d9534a','#f6f3ea','#3c8f8a','#f0c24b','#7fa04f'][(i+k*2)%5])}put(R-9,Y+6,8.6,76,26,27.4,'#fff4d6',7);
  for(let i=0;i<4;i++){const y=Y+34+i*13;put(X+2,y,9,11,0,5,oak,16);put(X+2.6,y+.6,7.8,9.8,5,5.3,wood,16);for(let n=0;n<16;n++)ball(X+3.9+(n%4)*1.75,y+2+(n>>2)*2.3,.95,6+((n*3)%4)*.14,['#d8453c','#f2a33a','#7fb04a','#f0d04e'][i])}
  put(X+124,Y+108,12,30,0,10.6,'#e9e3d3');put(X+124.4,Y+110,7,20,10.6,10.9,dark);put(X+123,Y+107,14,32,9.6,10.4,'#c8594f');screen(X+132,Y+134,1,5,10.6);for(let i=0;i<4;i++)soft(X+126,Y+112+i*4.2,2.6,2.4,10.9,12.6+i%2,['#f0c24b','#3c8f8a','#d9534a','#f6f3ea'][i],0,.3);
  for(let i=0;i<5;i++)put(X+152+i*1.2,Y+146,7,9,1+i*.8,4.6+i*.8,i%2?'#c8594f':'#b24a41');plant(R-8,B-8,1.1);
  stand(X+142,Y+122,Math.PI,2,{color:'#c8594f'});stand(X+60,Y+46,-Math.PI/2,11,{bag:true,path:[[X+34,Y+50],[X+88,Y+50]]});stand(X+18,Y+56,Math.PI,8,{bag:true});stand(R-18,Y+40,0,13,{phone:'look'});stand(X+50,Y+18,-Math.PI/2,5,{bag:true,path:[[X+20,Y+17],[X+90,Y+17]]});
 }
 return type;
}
function furnishings(){return roomFurniture}
furnishRoom(0);setRoomSize(fullRoom);

function roomBlocked(x,y,r){const q=interior&&!interior.heist?roomBox:fullRoom;if(x<q.x+2+r||x>q.x+q.w-2-r||y<q.y+2+r||y>q.y+q.h-2-r)return true;return furnishings().some(b=>!b.air&&(b.z0||0)<22&&!(b.furniture&&b.height<1.2)&&x>b.x-r&&x<b.x+b.w+r&&y>b.y-r&&y<b.y+b.h+r)}
function moveFirstPerson(dt){
 const turn=((keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0));player.a+=turn*2.1*dt*lookSensitivity;
 let strafe=(keys.d?1:0)-(keys.a?1:0)+touch.x,forward=(keys.w||keys.ArrowUp?1:0)-(keys.s||keys.ArrowDown?1:0)-touch.y,n=Math.max(1,Math.hypot(strafe,forward));strafe/=n;forward/=n;
 const pace=interior?84:footSpeed(84);const dx=(Math.cos(player.a)*forward-Math.sin(player.a)*strafe)*pace*dt,dy=(Math.sin(player.a)*forward+Math.cos(player.a)*strafe)*pace*dt;
 if(!footBarrier(player.x+dx,player.y,7))player.x+=dx;if(!footBarrier(player.x,player.y+dy,7))player.y+=dy;
}
function nearestDoor(){if(player.roof)return null;if(player.x>3400)return Town.door(player);let nearest=null;for(let i=0;i<buildings.length;i++){const b=buildings[i];if(b.plain||Math.abs(b.x+b.w/2-player.x)>b.w/2+90||Math.abs(b.y+b.h/2-player.y)>b.h/2+90)continue;for(const d of b.bank?[bankSite.entry]:[{x:b.x+b.w/2,y:b.y-12},{x:b.x+b.w/2,y:b.y+b.h+12},{x:b.x-12,y:b.y+b.h/2},{x:b.x+b.w+12,y:b.y+b.h/2}]){const dist=distance(player,d);if(dist<72&&(!nearest||dist<nearest.distance)&&!blocked(d.x,d.y,7))nearest={...d,distance:dist,index:i,name:b.bank?bankSite.name:propertyForBuilding(b)?.name||City3D.insideOf(b).name}}}return nearest}
function useDoor(){if(!started||paused||swimming())return;if(player.roof&&!driving&&typeof Life!=='undefined'){Life.stairs();updateHUD();return}if(interior?.heist){heistAction();return}if(heistOutside()&&!driving&&distance(player,mission.target)<30){enterHeist();return}if(interior){leaveRoom();return}if(!driving&&tryWalkInBank())return;if(driving){toast('Bitte anhalten und aussteigen.');return}const door=nearestDoor();if(!door){toast('Geh zu einer grün markierten Gebäudetür.');return}const building=door.town?Town.model(door.town):buildings[door.index],estate=door.town?null:propertyForBuilding(building);if(estate&&!ownedProperties.includes(estate.id)){toast('Diese Immobilie ist zu verkaufen. Öffne Immobilien zum Kaufen.');return}if(policeDuel)finishPoliceFight('escape');thirdPerson=false;chaseYaw=null;interior={name:door.name,estate:estate?.id,index:door.index,returnX:door.x,returnY:door.y,returnAngle:player.a};interior.shop=City3D.shopOf(building);const fix=(interior.shop===11||interior.shop===26)&&typeof CarRig!=='undefined'&&(car.dents||car.hp<100)&&distance(car,door)<260;if(fix)CarRig.repair(car);const old=visited.get(roomKey(door));interior.type=furnishRoom((door.town?Town.inside(door.town):City3D.insideOf(building)).room,!!estate?.pool);interior.guests=old&&clock-old.at<180?old.guests:seatGuests(roomKey(door));player.x=150;player.y=215;player.a=-Math.PI/2;lookOffset=0;lookPitch=0;keysClear();toast('Drinnen: '+interior.name+'. Über „Gebäude verlassen“ kommst du zurück.'+(fix?' Dein Auto ist repariert.':''));updateHUD()}
function leaveRoom(){if(!interior)return;const saved=interior;if(!saved.heist&&saved.guests?.some(g=>g.down)){visited.delete(roomKey({x:saved.returnX,y:saved.returnY}));visited.set(roomKey({x:saved.returnX,y:saved.returnY}),{at:clock,guests:saved.guests});if(visited.size>8)visited.delete(visited.keys().next().value)}interior=null;player.x=saved.returnX;player.y=saved.returnY;player.a=saved.returnAngle;lookOffset=0;lookPitch=0;keysClear();cam.x=player.x;cam.y=player.y;toast('Zurück auf der Straße.');updateHUD()}
function updateRoom(dt){if(clock>toastUntil)$('toast').classList.remove('show');const px=player.x,py=player.y;if(firstPerson)moveFirstPerson(dt);else{let dx=(keys.d||keys.ArrowRight?1:0)-(keys.a||keys.ArrowLeft?1:0)+touch.x,dy=(keys.s||keys.ArrowDown?1:0)-(keys.w||keys.ArrowUp?1:0)+touch.y,n=Math.max(1,Math.hypot(dx,dy));if(!blocked(player.x+dx/n*84*dt,player.y,7))player.x+=dx/n*84*dt;if(!blocked(player.x,player.y+dy/n*84*dt,7))player.y+=dy/n*84*dt}player.paddling=Math.hypot(player.x-px,player.y-py)>.0001;stepPose(player,px,py,true);tickGuests(dt);if(interior.heist){if(mission&&!mission.paid)mission.timer-=dt;tickHeist(dt);return}if(mission){mission.timer-=dt;if(mission.timer<=0){mission=null;toast('Auftragszeit abgelaufen.')}}}
// Rooms where somebody was hit stay as they are for three minutes.
const visited=new Map(),roomKey=d=>Math.round(d.x)*20011+Math.round(d.y);
// Every building has other guests, and nobody in a room looks like somebody else there.
function seatGuests(key=0){const taken=new Set(),shift=Math.abs(key)%9973;return roomGuests.map((g,i)=>{const white=g.color==='#f2f6f5',look=CityPeople.lookFor(g.look+shift,white?new Set():taken);if(!white)taken.add(CityPeople.kindOf({look}));return {...g,look,hp:100,downUntil:0,hitUntil:0,kind:'person',color:g.color||['#c8595a','#5f9ea8','#e6b46f','#7a5f8c','#f2efe6'][(look+i)%5],altitude:g.z||0,jumping:false,speechUntil:0}})}
// Stands up on the nearest free spot, off the chair or the treadmill.
function leaveSeat(g){
 if(!g.sitting&&!g.jog)return;
 g.sitting=g.jog=false;g.altitude=0;
 for(let d=0;d<44;d+=3)for(let i=0;i<12;i++){const x=g.x+Math.cos(g.a+i*Math.PI/6)*d,y=g.y+Math.sin(g.a+i*Math.PI/6)*d;if(!roomBlocked(x,y,5)){g.x=x;g.y=y;return}}
}
function hitGuest(g,damage){
 g.hp-=damage;g.hitUntil=clock+.2;
 if(g.hp>0)return;
 leaveSeat(g);g.phone=null;g.path=g.chat=g.dance=null;
 // The body drops backwards, so it turns to where the floor behind it is free.
 let best=-1,turn=g.a;for(let i=0;i<12;i++){const a=g.a+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/6;let free=0;while(free<7&&!roomBlocked(g.x-Math.cos(a)*(free+1)*3.3,g.y-Math.sin(a)*(free+1)*3.3,3))free++;if(free>best){best=free;turn=a}}
 g.a=turn;g.down=true;fallDead(g);
}
// A shot or a blow in the room: everybody else gets up and runs.
function scareGuests(){for(const g of interior?.guests||[])if(!g.down){if(!(g.fleeUntil>clock)){leaveSeat(g);g.phone=null;g.path=g.chat=g.dance=null;g.turn=0}g.fleeUntil=clock+7;g.speechUntil=clock+1.5}}
function fleeInside(g,dt){
 const away=Math.atan2(g.y-player.y,g.x-player.x),x=g.x,y=g.y,d=distance(g,player);
 const free=a=>{const u=x+Math.cos(a)*5,v=y+Math.sin(a)*5;return !roomBlocked(u,v,5)&&!interior.guests.some(q=>{if(q===g)return false;const k=q.down?9:0,m={x:q.x-Math.cos(q.a)*k,y:q.y-Math.sin(q.a)*k},e=distance(m,{x:u,y:v});return e<(q.down?15:11)&&e<distance(m,g)})};
 if(clock>(g.turnAt||0)||!free(g.way)){g.turnAt=clock+.5;g.way=null;for(const o of [0,.5,-.5,1,-1,1.5,-1.5])if(free(away+o)){g.way=away+o;break}}
 g.walking=g.way!==null&&d<170;
 if(!g.walking){g.a+=clamp(angle(away+Math.PI-g.a),-5*dt,5*dt);return}
 g.a+=clamp(angle(g.way-g.a),-9*dt,9*dt);g.x+=Math.cos(g.way)*46*dt;g.y+=Math.sin(g.way)*46*dt;stepPose(g,x,y,false);
}
// Guests chat, run on the treadmill or stroll along the shelves.
function tickGuests(dt){
 for(const g of interior?.guests||[]){
  if(g.down)continue;
  if(g.fleeUntil){if(g.fleeUntil>clock){fleeInside(g,dt);continue}g.fleeUntil=0;g.walking=false}
  if(g.chat&&clock>(g.talkAt||0)){g.talkAt=clock+4+rand()*5;g.speechUntil=clock+1.6}
  if(g.dance){g.turn0??=g.a;g.a=g.turn0+.55*Math.sin(clock*2.3+g.look);g.speechUntil=clock+1;continue}
  if(g.jog){g.walking=true;g.stepPhase=clock*9+g.look}
  if(!g.path)continue;
  if(clock<(g.waitUntil||0)){g.walking=false;g.a=-Math.PI/2;continue}
  const to=g.path[g.leg||0],d=Math.hypot(to[0]-g.x,to[1]-g.y);
  if(d<2){g.leg=1-(g.leg||0);g.waitUntil=clock+2+rand()*3;continue}
  if(distance(g,player)<12){g.walking=false;continue}
  const x=g.x,y=g.y;g.a=Math.atan2(to[1]-g.y,to[0]-g.x);g.x+=Math.cos(g.a)*13*dt;g.y+=Math.sin(g.a)*13*dt;g.walking=true;stepPose(g,x,y,false);
 }
}
let thirdPerson=false;
function toggleView(){chaseYaw=null;
 if(driving||interior){firstPerson=!firstPerson;thirdPerson=false}
 else if(firstPerson&&!thirdPerson){thirdPerson=true}
 else if(firstPerson){firstPerson=false;thirdPerson=false}
 else{firstPerson=true;thirdPerson=false}
 stopLooking();lookPitch=0;updateHUD();
 toast(!firstPerson?'Draufsicht: zum Umsehen Maus bewegen oder aufs Spielfeld tippen/wischen.':driving?'Verfolgerkamera.':thirdPerson?'Kamera hinter deiner Figur.':'Ich-Perspektive: wischen zum Umsehen.')
}
function updateExperienceHUD(){updateMobilityHUD();document.body.classList.toggle('first-person',firstPerson);document.body.classList.toggle('chase-view',firstPerson&&(driving||thirdPerson));document.body.classList.toggle('indoors',!!interior);$('fight').textContent=weapons[weaponIndex].melee?'SCHLAGEN':'FEUER';$('weapon').disabled=driving;$('weapon').textContent='Waffe: '+weapons[weaponIndex].name+' ↻';$('view').textContent=firstPerson?(driving||thirdPerson||interior?'Ansicht von oben':'Figur-Kamera'):driving?'Verfolgerkamera':'Ich-Perspektive';const door=!driving&&!interior?nearestDoor():null;$('building').disabled=driving||(!interior&&!door);$('building').textContent=interior?'Gebäude verlassen':door?(!door.town&&propertyForBuilding(buildings[door.index])&&!ownedProperties.includes(buildings[door.index].property)?'Zum Verkauf': 'Betreten: '+door.name):'Tür suchen';if(interior){$('missionLabel').textContent='INNENRAUM';$('missionTitle').textContent=interior.name;$('missionDetail').textContent='Erkunde den Raum. R oder „Gebäude verlassen“ führt zurück.';$('map').style.opacity='.2'}else $('map').style.opacity='1';updatePoliceHUD();updateCombatHUD()}
const weapons=[
 {name:'Kanone',damage:55,vehicle:30,delay:.55,range:800,spread:0,color:'#5e737a',size:1},
 {name:'Pistole',damage:35,vehicle:18,delay:.32,range:480,spread:0,color:'#a0a9b5',size:.72},
 {name:'Schnellfeuer',damage:22,vehicle:14,delay:.14,range:650,spread:.025,color:'#73ada9',size:1.04},
 {name:'Streublaster',damage:32,vehicle:18,delay:.85,range:260,spread:.15,pellets:3,color:'#bb9670',size:1.12},
 {name:'Präzisionsblaster',damage:85,vehicle:52,delay:1.05,range:1200,spread:0,color:'#9e8bc9',size:1.2},
 {name:'Fäuste',damage:25,vehicle:5,delay:.45,range:58,spread:0,color:'#98785f',size:.1,melee:true}
];let weaponIndex=0;
function cycleWeapon(){if(swimming()||driving||!started||paused)return;weaponIndex=(weaponIndex+1)%weapons.length;updateExperienceHUD();toast('Ausgerüstet: '+weapons[weaponIndex].name)}
$('weapon').onclick=cycleWeapon;
function fireCannon(){
 if(onlineKnocked||swimming())return;if(driving||clock<nextShot)return;const weapon=weapons[weaponIndex];nextShot=clock+weapon.delay;shotUntil=clock+.12;if(weapon.melee){punchUntil=clock+.22;punchSide=-punchSide}const boxes=interior?[...roomWalls,...furnishings()]:buildings;
 const aimView=firstPerson&&thirdPerson&&!weapon.melee?chaseCamera(player,W,H):null;
 const pellets=weapon.pellets||1;for(let i=0;i<pellets;i++){const yaw=player.a+lookOffset+(pellets>1?(i/(pellets-1)-.5)*weapon.spread:weapon.spread? (rand()-.5)*weapon.spread:0),dx=Math.cos(yaw),dy=Math.sin(yaw);let wallDistance=weapon.range;
 if(!interior&&player.x>3200){wallDistance=Math.min(wallDistance,Lippe.ray(player.x,player.y,dx,dy,weapon.range));if(aimView)wallDistance=Math.min(wallDistance,Math.max(0,Lippe.ray(aimView.x,aimView.y,dx,dy,weapon.range+aimView.back)-aimView.back))}
 for(const b of boxes){if(interior&&((b.height||95)<22||(b.z0||0)>22))continue;const h=City3D.rayBox(player.x,player.y,dx,dy,b);if(h)wallDistance=Math.min(wallDistance,h.d);
 if(aimView){const edge=City3D.rayBox(aimView.x,aimView.y,dx,dy,b);if(edge)wallDistance=Math.min(wallDistance,Math.max(0,edge.d-aimView.back))}}
 let hit=null;const targets=interior?[...(interior.guards||[]).filter(g=>!g.down).map(p=>({p,kind:'guard',radius:10})),...(interior.guests||[]).filter(g=>!g.down).map(p=>({p,kind:'guest',radius:10}))]:[...remotePlayers.filter(p=>pvpEnabled&&p.pvp&&!p.driving&&p.health>0&&!p.protected).map(p=>({p,kind:'remote',radius:weapon.melee?26:18})),...people.filter(p=>p.downUntil<=clock).map(p=>({p,kind:'person',radius:13})),...cars.filter(p=>p!==ride?.c).map(p=>({p,kind:'car',radius:25})),...cops.map(p=>({p,kind:'car',radius:25}))];
 for(const t of targets){const rx=t.p.x-player.x,ry=t.p.y-player.y,along=rx*dx+ry*dy,across=Math.abs(-rx*dy+ry*dx-(aimView?.shoulder||0));
 const aimHeight=aimView?aimView.eye+aimView.pitch*H*(aimView.back+along)/cameraProjection(W)-(t.p.altitude||0):22+(firstPerson?lookPitch*H/(cameraProjection(W))*along:0);if(along>3&&along<wallDistance&&across<t.radius&&aimHeight>=0&&aimHeight<=(t.kind==='person'||t.kind==='remote'?27:32)&&(!hit||along<hit.distance))hit={...t,distance:along}}
 if(hit){if(hit.kind==='guard'){hitGuard(hit.p,weapon.damage)}else if(hit.kind==='guest'){hitGuest(hit.p,weapon.damage);heat=clamp(heat+.65,0,5)}else if(hit.kind==='remote'){onlineAttack(hit.p,weaponIndex);burst(hit.p.x,hit.p.y,'#ffe0a6',7)}else if(hit.kind==='person'){const p=hit.p;p.hp-=weapon.damage;p.hitUntil=clock+.2;p.angryUntil=clock+12;upset(p);p.nextHit=Math.max(p.nextHit,clock+.7);if(p.hp<=0)fallDead(p);if(policeDuel?.officer===p&&p.hp<=0)finishPoliceFight('win');heat=clamp(heat+.65,0,5)}else{hit.p.hp-=weapon.vehicle;hit.p.hitUntil=clock+.3;hit.p.speed*=.3;if(hit.p.hp<=0){hit.p.ai=false;hit.p.speed=0}heat=clamp(heat+.45,0,5)}burst(hit.p.x,hit.p.y,'#ffe0a6',14);if(hit.kind==='car'&&typeof Effects!=='undefined'){const x=player.x+dx*(hit.distance-9),y=player.y+dy*(hit.distance-9);Effects.sparks(x,y,11,12,-dx*50,-dy*50);if(!weapon.melee&&typeof CarRig!=='undefined')CarRig.hit(hit.p,x,y,18+weapon.vehicle*.6)}}else if(interior){if(!weapon.melee)burst(player.x+dx*(wallDistance-2),player.y+dy*(wallDistance-2),'#c7c7b1',5)}else{burst(player.x+dx*wallDistance-dy*(aimView?.shoulder||0),player.y+dy*wallDistance+dx*(aimView?.shoulder||0),'#c7c7b1',5);heat=clamp(heat+.06,0,5)}if(interior&&(!weapon.melee||hit?.kind==='guest'))scareGuests()}beep(70+weaponIndex*25);
}
let chaseYaw=null,chaseAt=0,lookKept=0,lookSince=0;
// While driving, the view swings back behind the car once nobody looks around.
function settleLook(dt){
 if(lookOffset!==lookKept){lookKept=lookOffset;lookSince=clock}
 if(!driving||!firstPerson||Math.abs(car.speed)<10||clock-lookSince<.7||lookId!==null)return;
 const ease=Math.exp(-4.5*dt);lookOffset*=ease;lookPitch*=ease;
 if(Math.abs(lookOffset)<.004)lookOffset=0;
 lookKept=lookOffset;
}
function chaseCamera(p,width,height){
 const targetYaw=p.a+lookOffset;if(chaseYaw===null)chaseYaw=targetYaw;
 if(!driving)chaseYaw=targetYaw;
 else{
  // Straight behind the car: a trace of lag takes the edge off, never more than three degrees.
  const off=angle(chaseYaw-targetYaw)*Math.exp(-16*clamp(clock-chaseAt,0,.1));
  chaseYaw=targetYaw+(Math.abs(off)<.0005?0:clamp(off,-.05,.05));
 }
 chaseAt=clock;
 const yaw=chaseYaw,proj=cameraProjection(width),big=driving&&p.vehicleType==='helicopter',eye=big?74:driving?44:42,desired=clamp(eye*proj/(height*.42),big?118:driving?72:62,big?215:driving?150:120);
 const co=Math.cos(yaw),si=Math.sin(yaw);
 // Sweep a small camera probe, not another full-size car, behind the subject.
 let dist=desired;
 for(let d=3;d<=desired;d+=3){
  const x=p.x-co*d,y=p.y-si*d;
  if(driving?vehiclePointBlocked(p,x,y):footBarrier(x,y,3)){dist=Math.max(2,d-3);break}
 }
 let shoulder=0;
 if(!driving){
  const maxOffset=16*(1-Math.min(1,waterLevel(p)/.8));
  for(let offset=1;offset<=maxOffset;offset++){
   if(footBarrier(p.x-co*dist-si*offset,p.y-si*dist+co*offset,3))break;
   shoulder=offset;
  }
 }
 let cameraEye=driving?Math.max(36,Math.min(eye,dist*height*.42/proj)):Math.min(36,24+dist*.12);
 // Beside a shop front the camera stays below awnings and signs.
 if(!driving&&!interior&&(p.altitude||0)<2){const cx=p.x-co*dist-si*shoulder,cy=p.y-si*dist+co*shoulder;for(const [r,top] of [[17,33],[14,30],[11,27.5]])if(insideBuilding(cx,cy,r))cameraEye=Math.min(cameraEye,top)}
 const pitch=driving?clamp(-.10+lookPitch*.55,-.26,.15):clamp((17-cameraEye)*proj/((dist+125)*height)+lookPitch,-.38,.35);
 return {x:p.x-co*dist-si*shoulder,y:p.y-si*dist+co*shoulder,yaw,eye:cameraEye+(p.altitude||0),pitch,chase:true,back:dist,shoulder}

}
// Lamps and palms never move. Build their render list once instead of every frame.
let fixedList=null,fixedKey='';
function fixedScenery(){
 const key=lamps.length+':'+trees.length;
 if(key!==fixedKey||!fixedList){fixedKey=key;City3D.streetPosts?.([...lamps,...trees]);fixedList=[...lamps.map(n=>({...n,kind:'lamp'})),...[...trees,...greens].map((t,i)=>({...t,kind:t.leaf?'tree':'palm',...(t.leaf?{leanX:0,leanY:0,a:t.a??i*1.7}:{})}))]}
 return fixedList;
}
let renderBuildingCache=null,renderBuildingSources=[];
function sceneryBuildings(){if(!renderBuildingCache||renderBuildingSources.length!==buildings.length||renderBuildingSources.some((b,i)=>b!==buildings[i])){renderBuildingSources=buildings.slice();renderBuildingCache=buildings.map(b=>({...b,height:b.height||70+Math.round(b.z/12)*18}))}return renderBuildingCache}
function renderFirstPerson(lighting={}){
 const watching=typeof Spectator!=='undefined'&&Spectator.active;
 const p=driving?car:player,follow=watching||driving||thirdPerson,view=watching?Spectator.view():follow?chaseCamera(p,W,H):{x:p.x,y:p.y,yaw:p.a+lookOffset,eye:20.5+(p.altitude||0)+(interior?0:City3D.kerbHeight?.(p.x,p.y)||0),pitch:lookPitch};
 const level=watching?0:waterLevel(player),deep=level>=.8;
 if(!follow)chaseYaw=null;
 if(level>0){
  if(follow){
   view.eye=Math.max(9,view.eye-10*level);
   view.pitch=clamp((3-view.eye)*cameraProjection(W)/(H*Math.max(view.back,30))+lookPitch,-.35,.2);
  }else{
   view.eye=20.5-16.7*Math.min(1,level/.8)+(deep?.42*Math.sin(clock*(player.paddling?5.2:2.5)):0);
   if(deep)view.pitch=clamp(lookPitch-.045,-.38,.35);
  }
 }
 // A crash shakes the camera for a moment.
 if(driving&&!watching&&clock<shakeUntil){const k=Math.min(1,(shakeUntil-clock)*2.2);view.eye+=Math.sin(clock*71)*1.1*k;view.yaw+=Math.sin(clock*57)*.007*k}
 // Nothing further away than this is ever drawn.
 const inView=q=>Math.abs(q.x-view.x)<1150&&Math.abs(q.y-view.y)<1150;
 const sprites=interior?[...(interior.guests||[]),...(interior.guards||[])].map(g=>({...g,fall:fallAmount(g),hit:g.hitUntil>clock,punching:g.punchUntil>clock,firing:!!g.heldWeapon&&g.punchUntil>clock})):[...cars.filter(inView).map(c=>({...c,kind:'car',own:driving&&c===car,appearance:driving&&c===car?playerSkin:null,hit:c.hitUntil>clock})),...cops.filter(inView).map(c=>({...c,kind:'car',police:true,hit:c.hitUntil>clock})),...people.filter(inView).map(n=>({...n,kind:'person',firing:n.firingUntil>clock,down:n.downUntil>clock-.7&&n.downUntil>0,fall:fallAmount(n),hit:n.hitUntil>clock,angry:n.angryUntil>clock,punching:n.punchUntil>clock,punchT:1-(n.punchUntil-clock)/.18,punchSide:Math.floor((n.nextHit||0)*3)%2?1:-1})),...fixedScenery(),...Lippe.sprites(view.x,view.y),...remotePlayers,...((thirdPerson||watching)&&!driving?[{...player,jumping:!ride&&player.altitude>1,a:deep&&player.paddling?player.strokeYaw:watching?player.a:view.yaw,kind:"person",own:true,heldWeapon:weapons[weaponIndex],firing:clock<shotUntil,color:playerSkin.shirt,appearance:playerSkin,punching:punchUntil>clock,punchT:1-(punchUntil-clock)/.22,punchSide,walking:Math.abs(touch.x)+Math.abs(touch.y)>.12||!!(keys.w||keys.a||keys.s||keys.d||keys.ArrowUp||keys.ArrowDown||keys.ArrowLeft||keys.ArrowRight)}]:[]),...properties.map(p=>({x:p.x+p.w/2,y:p.y+p.h+15,kind:'estate',name:p.name,owned:ownedProperties.includes(p.id)}))];
 const swimmers=interior?sprites:sprites.filter(p=>p.kind!=='estate'||!level||Math.hypot(p.x-view.x,p.y-view.y)>65).map(p=>p.kind==='person'?personInWater(p):p);
 City3D.render(ctx,W,H,DPR,{...view,...lighting,swimming:deep,water:level?{x:p.x,y:p.y,dir:p.strokeYaw??p.a,moving:p.paddling,level}:null,fov:cameraFov,appearance:playerSkin,weapon:weapons[weaponIndex],boxes:interior?[...roomWalls,...furnishings()]:sceneryBuildings(),detail:typeof graphicsDetail==='number'?graphicsDetail:1,gardens,pools:[...properties.filter(p=>p.pool).map(p=>p.pool),...gardens.filter(g=>g.pool).map(g=>g.pool)],routePoints:navigation?.points||[],fighting:!driving&&weapons[weaponIndex].melee,punchSide,stepPhase:player.stepPhase,walking:!driving&&!interior&&player.paddling||!!(keys.w||keys.a||keys.s||keys.d)||Math.abs(touch.x)+Math.abs(touch.y)>.12,punching:clock<punchUntil,punchProgress:1-Math.max(0,punchUntil-clock)/.22,sprites:swimmers,inside:!!interior,shop:interior?.shop??-1,room:interior?.heist&&mission&&activities[mission.type]?.vault?'bank':interior&&!interior.heist?'r'+interior.type:'',rain:typeof Life!=='undefined'?Life.rain:0,wet:typeof Life!=='undefined'?Life.wet:0,driving:driving&&!watching,speed:watching?0:car.speed,time:clock,flash:clock<shotUntil});if(interior?.heist)drawRaidHint(view);if(!interior){if(typeof Life!=='undefined')Life.drawRain(view);drawMap();if(!watching){drawPropertyRoute(view);drawJobMarker(view)}drawSpeech(view)}
}
function renderRoomMap(){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#192e39';ctx.fillRect(0,0,W,H);const s=Math.min(W/370,H/320);ctx.save();ctx.translate(W/2-150*s,H/2-130*s);ctx.scale(s,s);ctx.fillStyle='#64726f';ctx.fillRect(0,0,300,260);for(const b of [...roomWalls,...furnishings()]){ctx.fillStyle=b.color;ctx.fillRect(b.x,b.y,b.w,b.h)}for(const g of interior.guests||[])drawPerson(g);if(interior.heist){for(const g of interior.guards)drawPerson(g);ctx.fillStyle='#ffeaac';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText(mission.type==='bank'?'TRESOR':'KASSE',150,69);ctx.fillText('AUSGANG',150,240)}drawPerson(player,true);drawLookArrow(player,s);ctx.restore()}
let lookId=null,lookX=0,lookY=0;
// Convert a screen point to a bearing from the avatar as actually rendered,
// including the scroll lag of the outdoors camera and the separate room map.
function aimTopDown(x,y){
 if(!started||paused||firstPerson||onlineKnocked)return false;
 const p=driving?car:player,zoom=interior?Math.min(W/370,H/320):scale;
 const px=interior?W/2+(p.x-150)*zoom:W/2+(p.x-cam.x)*zoom;
 const py=interior?H/2+(p.y-130)*zoom:H/2+(p.y-cam.y)*zoom;
 const dx=x-px,dy=y-py;if(Math.hypot(dx,dy)<8)return false;
 const yaw=Math.atan2(dy,dx);if(driving)lookOffset=angle(yaw-p.a);else{player.a=yaw;lookOffset=0}
 return true;
}
canvas.addEventListener('pointerdown',e=>{
 if(!started||paused||lookId!==null||document.pointerLockElement)return;
 lookId=e.pointerId;lookX=e.clientX;lookY=e.clientY;canvas.setPointerCapture(e.pointerId);
 if(!firstPerson&&!Spectator.active)aimTopDown(e.clientX,e.clientY)
});
canvas.addEventListener('pointermove',e=>{
 if(paused||!started)return;
 if(!firstPerson&&!Spectator.active){
  // Free mouse aim on desktop, one captured aiming finger on touch.
  if((e.pointerType==='mouse'&&lookId===null)||e.pointerId===lookId)aimTopDown(e.clientX,e.clientY);
  return
 }
 if(e.pointerId!==lookId)return;
 const delta=(e.clientX-lookX)*.006*lookSensitivity,vertical=(lookY-e.clientY)/Math.max(H,1)*.52*lookSensitivity;lookX=e.clientX;lookY=e.clientY;turnView(delta,vertical)
});
function turnView(delta,vertical){
 if(Spectator.active){Spectator.look(delta,vertical);return}
 lookPitch=clamp(lookPitch+vertical,-.34,.42);
 if(driving)lookOffset=clamp(lookOffset+delta,-Math.PI,Math.PI);else player.a+=delta;
}
function stopLooking(){lookId=null}
function releaseLook(e){if(e.pointerId===lookId)lookId=null}
canvas.addEventListener('pointerup',releaseLook);canvas.addEventListener('pointercancel',releaseLook);canvas.addEventListener('lostpointercapture',releaseLook);
$('view').onclick=toggleView;$('building').onclick=useDoor;
