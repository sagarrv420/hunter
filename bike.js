/* HUNTER drawings: the owner's bike (a black Meteor 350) and the robot built from its parts, the jungle scenes, icons and colour blocks.
   Pure functions that return SVG or HTML text. Loaded before the screens that use them; look.js does the theme and the transition. */
"use strict";
(function(){
const CR='#EFE3C4',INK='#0B1D18',ME='#A9B3A0',MD='#6F7F75';
// Every part has a bike outline (a) and a robot outline (b); draw(t) moves it from one (t = 0) to the other (t = 1).
const BK='#15191C',BL='#262D31',GL='#5D6A70',RD='#D8323C',OR='#F0913A',EDGE='#66757A';
const P=(w,r,...l)=>({w,r,l}),L=(c,a,b,e)=>({c,a,b,e});
const panel=[[126,250],[150,238],[180,242],[186,262],[170,282],[140,280]],fork=[[264,200],[279,196],[319,318],[304,322]],swing=[[86,313],[168,300],[172,314],[94,327]],muff=[[40,326],[42,312],[150,322],[186,330],[184,343],[146,344]];
// drop-shaped tank, scooped rider seat, raised pillion seat, back rest: traced from the photo and mirrored to face right
const tank=[[162,226],[168,208],[192,190],[228,184],[262,194],[272,212],[256,230],[200,236]];
const chestL=[[148,200],[134,172],[134,140],[146,122],[172,116],[198,120],[198,206],[176,212]],chestR=[[224,212],[202,206],[202,120],[228,116],[254,122],[266,140],[266,172],[252,200]];
const hex=(x,y,r)=>[0,1,2,3,4,5].map(k=>[x+r*Math.cos(k*Math.PI/3),y+r*Math.sin(k*Math.PI/3)]);
const hexL=(x,y,r)=>[4,5,0,1,2,3].map(k=>[x+r*Math.cos(k*Math.PI/3),y+r*Math.sin(k*Math.PI/3)]),disc=(x,y,r)=>Array.from({length:14},(_,k)=>[x+r*Math.cos(k*Math.PI/7),y+r*Math.sin(k*Math.PI/7)]);
const oct=(x,y,r)=>[0,1,2,3,4,5,6,7].map(k=>[x+r*Math.cos(k*Math.PI/4),y+r*Math.sin(k*Math.PI/4)]);
const thighL=[[155,290],[158,268],[176,266],[192,272],[190,318],[164,322]],thighR=[[208,290],[208,272],[224,266],[242,268],[245,316],[210,318]];
const PARTS=[
 P([.1,.6],90,L(MD,swing,[[124,166],[122,222],[98,222],[96,166]])),
 P([.1,.6],-90,L(MD,swing,[[278,222],[276,166],[304,166],[302,222]])),
 'W0','W1',
 P([.05,.5],0,L(BL,panel,thighR,EDGE)),
 // rear shock with chrome spring: becomes the left thigh piston
 P([.1,.6],0,L(ME,[[122,250],[133,247],[116,312],[104,308]],[[168,262],[182,262],[182,316],[168,316]]),...[0,1,2,3].map(k=>L(BK,[[119-k*4,262+k*12],[131-k*4,265+k*12],[130-k*4,269+k*12],[118-k*4,266+k*12]],[[167,274+k*9],[183,274+k*9],[183,278+k*9],[167,278+k*9]]))),
 P([.2,.75],90,L(ME,muff,[[86,214],[132,214],[136,250],[127,278],[93,278],[84,250]]),L(BK,[[52,322],[52,316],[80,318],[80,325]],[[94,224],[124,224],[124,234],[94,234]])),
 P([.2,.75],-90,L(ME,muff,[[307,278],[273,278],[264,250],[268,214],[314,214],[316,250]]),L(BK,[[52,322],[52,316],[80,318],[80,325]],[[276,234],[276,224],[306,224],[306,234]])),
 // round mirrors: fists
 P([.35,.8],360,L(BK,[[238,166],[243,166],[238,136],[233,136],[234,146],[236,156]],hex(110,291,9),EDGE),L(BL,disc(231,126,13),disc(110,291,16),EDGE),L('#9FB6BE',disc(231,126,8),disc(110,291,6))),
 P([.35,.8],-360,L(BK,[[256,172],[261,172],[258,144],[253,144],[254,154],[255,164]],hex(290,291,9),EDGE),L(BL,disc(255,136,12),disc(290,291,16),EDGE),L('#9FB6BE',disc(255,136,7),disc(290,291,6))),
 P([.15,.65],0,L(ME,fork,[[150,310],[195,310],[199,364],[144,364]]),L(BK,[[266,206],[281,202],[292,238],[278,243]],[[156,304],[189,304],[184,332],[161,332]],EDGE)),
 P([.15,.65],0,L(ME,fork,[[205,310],[250,310],[256,364],[201,364]]),L(BK,[[266,206],[281,202],[292,238],[278,243]],[[211,304],[244,304],[239,332],[216,332]],EDGE)),
 // long cruiser fenders: feet
 P([.25,.7],0,L(BK,[[22,298],[30,262],[56,238],[96,230],[124,240],[122,254],[72,254],[36,304]],[[130,378],[137,365],[152,358],[190,358],[198,366],[198,378],[170,378],[150,378]],EDGE),L(GL,[[42,262],[62,246],[92,238],[60,252]],[[142,368],[154,363],[180,363],[154,368]])),
 P([.25,.7],0,L(BK,[[262,282],[280,258],[308,249],[342,262],[360,288],[336,273],[308,262],[282,271]],[[202,378],[202,366],[210,358],[248,358],[263,365],[270,378],[250,378],[230,378]],EDGE),L(GL,[[284,263],[304,255],[324,258],[304,259]],[[212,367],[216,363],[244,363],[240,367]])),
 // engine: black cases, bright fins, round cover
 P([.1,.55],0,L(BL,[[180,246],[234,242],[244,262],[252,306],[232,334],[184,334],[164,312],[172,272]],[[166,204],[234,204],[240,220],[234,242],[222,256],[178,256],[166,242],[160,220]],EDGE),
   ...[0,1,2,3].map(k=>L(k%2?ME:CR,[[186,250+k*10],[238,246+k*10],[240,251+k*10],[186,255+k*10]],[[174,212+k*9],[226,212+k*9],[226,217+k*9],[174,217+k*9]])),
   L(BK,oct(226,312,17),[[212,252],[208,254],[200,255],[192,254],[188,252],[192,250],[200,249],[208,250]],EDGE),L(ME,oct(226,312,6),oct(200,252,2))),
 // teardrop side panel: left thigh armour
 P([.05,.5],0,L(BK,panel,thighL,EDGE),L(GL,[[138,254],[152,246],[172,248],[176,254],[160,254],[146,258]],[[164,288],[166,276],[172,274],[176,276],[174,290],[170,296]])),
 // seats and back rest: hips
 P([0,.45],0,L(BL,[[58,206],[92,196],[116,200],[136,224],[160,222],[166,240],[130,246],[70,222]],[[150,254],[178,250],[222,250],[250,254],[247,270],[214,286],[186,286],[153,270]],EDGE),L(GL,[[66,205],[92,200],[108,202],[88,206]],[[168,260],[180,257],[220,257],[208,262]])),
 P([0,.4],0,L(BL,[[42,166],[54,162],[64,196],[72,206],[58,208],[50,200]],[[186,258],[214,258],[218,268],[210,280],[190,280],[182,268]],EDGE)),
 // tail lamp and indicators
 P([.2,.6],0,L(BK,[[20,236],[34,230],[50,236],[48,250],[30,254],[20,250]],hexL(144,116,10),EDGE),L(RD,[[16,238],[24,234],[26,240],[26,248],[20,252],[15,246]],hexL(144,116,6))),
 P([.2,.6],0,L(OR,disc(34,272,7),disc(256,116,6))),
 P([.3,.75],0,L(BL,[[262,190],[268,180],[246,166],[214,168],[214,178],[242,178]],[[250,124],[244,110],[220,102],[180,102],[156,110],[150,124]],EDGE)),
 P([.35,.85],-12,L(BL,tank,chestL,EDGE),L(GL,[[182,206],[200,194],[230,190],[204,202]],[[142,156],[142,136],[166,128],[156,142]])),
 P([.35,.85],12,L(BK,tank,chestR,EDGE),L(GL,[[178,208],[196,196],[232,190],[202,203]],[[234,130],[238,126],[256,136],[256,152]]),L(RD,[[170,226],[172,223],[258,221],[256,225]],[[210,192],[210,186],[254,180],[252,187]])),
 'T','C','S','H'];
const cen=p=>[p.reduce((s,q)=>s+q[0],0)/p.length,p.reduce((s,q)=>s+q[1],0)/p.length];
const clamp=x=>x<0?0:x>1?1:x,io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,seg=(t,a,b)=>clamp((t-a)/(b-a)),mix=(a,b,t)=>a+(b-a)*t;
const poly=(c,p,e)=>`<path d="M${p.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join('L')}Z" fill="${c}" stroke="${e||INK}" stroke-width="${e?2:2.5}" stroke-linejoin="round"/>`;
function wheel(x,y,s,a){let sp='';for(let k=0;k<5;k++)sp+=`<path d="M-4 -8L-10 -39H10L4 -8Z" fill="${BK}" stroke="${EDGE}" stroke-width="2" transform="rotate(${k*72})"/>`;
 return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)}) rotate(${a.toFixed(1)})"><circle r="57" fill="#22292B"/><circle r="52" fill="none" stroke="#4A5457" stroke-width="4" stroke-dasharray="9 5"/><circle r="42" fill="#3E4B4F"/><circle r="40" fill="none" stroke="${EDGE}" stroke-width="4"/>${sp}<circle r="16" fill="none" stroke="${ME}" stroke-width="3"/><circle r="9" fill="${ME}"/></g>`}
function draw(t,o={}){
 const ride=o.ride||0;let h='';
 for(const p of PARTS){
  if(p==='W0'||p==='W1'){const u=io(seg(t,.2,.8)),r=p==='W1';h+=wheel(mix(r?312:88,r?298:102,u),mix(320,150,u)-Math.sin(u*Math.PI)*22,mix(1,.66,u),ride*360/351+(r?1:-1)*u*360);continue}
  if(p==='T'){const u=seg(t,.33,.42);if(u<1)h+=`<text x="221" y="215" text-anchor="middle" font-family="Anek Latin, sans-serif" font-size="17" font-weight="800" fill="${CR}" opacity="${1-u}">HUNTER</text>`;continue}
  if(p==='S'){const u=io(seg(t,.3,.7));h+=poly('#4C5B60',[[mix(288,170,u),mix(194,146,u)],[mix(284,176,u),mix(150,138,u)],[mix(290,224,u),mix(146,138,u)],[mix(306,230,u),mix(196,146,u)]],EDGE);continue}
  if(p==='C'){const u=io(seg(t,.35,.85)),x=mix(291,200,u),y=mix(207,170,u);h+=`<circle cx="${x}" cy="${y}" r="${mix(21,20,u)}" fill="${ME}" stroke="${INK}" stroke-width="3"/><circle cx="${x}" cy="${y}" r="15" fill="#F3D27E"/><circle cx="${x-4}" cy="${y-4}" r="4" fill="${CR}"/>`;continue}
  if(p==='H'){const u=io(seg(t,.72,.98));if(u<=0)continue;const s=mix(.2,1,u),e=seg(t,.94,1);
   h+=`<g transform="translate(200 ${mix(190,72,u).toFixed(1)}) scale(${s.toFixed(3)})">`+poly(BL,[[-28,-14],[-42,-46],[-12,-32]],EDGE)+poly(BL,[[28,-14],[42,-46],[12,-32]],EDGE)+poly(RD,[[-29,-22],[-36,-38],[-21,-31]])+poly(RD,[[29,-22],[36,-38],[21,-31]])+
   poly(BK,[[-34,16],[-37,-8],[-29,-28],[-12,-38],[12,-38],[29,-28],[37,-8],[34,16],[17,38],[-17,38]],EDGE)+
   // stripes from the helmet in the photo
   poly(RD,[[-4,-36],[4,-36],[0,-17]])+poly(GL,[[-22,-31],[-13,-35],[-5,-17],[-9,-16]])+poly(GL,[[22,-31],[13,-35],[5,-17],[9,-16]])+poly(RD,[[-35,-8],[-31,-18],[-20,-15],[-23,-11]])+poly(RD,[[35,-8],[31,-18],[20,-15],[23,-11]])+
   poly('#39464A',[[-28,-10],[28,-10],[24,10],[8,14],[-8,14],[-24,10]],EDGE)+`<path d="M-23-5L-5 1V6H-19ZM23-5L5 1V6H19Z" fill="${e>0?'#FFC95C':'#39464A'}"/>`+
   poly(BL,[[-20,18],[-8,20],[8,20],[20,18],[13,34],[-13,34]],EDGE)+poly(RD,[[-19,17],[-12,19],[-9,30],[-13,30]])+poly(RD,[[19,17],[12,19],[9,30],[13,30]])+`<path d="M-5 24H5M-5 29H5" stroke="${ME}" stroke-width="2.500"/></g>`;continue}
  const u=io(seg(t,...p.w)),ca=cen(p.l[0].a),cb=cen(p.l[0].b),th=p.r*Math.PI/180,c=Math.cos(-th),s=Math.sin(-th),C=Math.cos(th*u),S=Math.sin(th*u),cx=mix(ca[0],cb[0],u),cy=mix(ca[1],cb[1],u)-Math.sin(u*Math.PI)*16;
  // extra spread while folding, so that the parts visibly come apart
  const out=Math.sin(u*Math.PI)*(cx-200)*.22;
  for(const l of p.l)h+=poly(l.c,l.a.map((q,i)=>{const b=l.b[i],bx=b[0]-cb[0],by=b[1]-cb[1],X=mix(q[0]-ca[0],bx*c-by*s,u),Y=mix(q[1]-ca[1],bx*s+by*c,u);return[cx+out+X*C-Y*S,cy+X*S+Y*C]}),l.e);
 }
 return h}

/* ---------- jungle ---------- */
const tiger=(s,x,y)=>`<g transform="translate(${x} ${y}) scale(${s})"><circle cx="-52" cy="-52" r="24" fill="#BD6A2E"/><circle cx="52" cy="-52" r="24" fill="#BD6A2E"/><circle cx="-52" cy="-52" r="12" fill="#0B1D18"/><circle cx="52" cy="-52" r="12" fill="#0B1D18"/><path d="M-78 0C-78-52-44-76 0-76S78-52 78 0C78 46 44 74 0 74S-78 46-78 0Z" fill="#D98540"/><path d="M0-76C44-76 78-52 78 0C78 46 44 74 0 74C40 60 52 30 50 0C48-40 30-66 0-76Z" fill="#BD6A2E" opacity=".55"/><path d="M-9-75L0-40 9-75ZM-34-68L-20-44-17-73ZM34-68L20-44 17-73Z" fill="#0B1D18"/><path d="M-77-10L-50-4-78 6ZM-74 20L-48 18-68 34ZM77-10L50-4 78 6ZM74 20L48 18 68 34Z" fill="#0B1D18"/><ellipse cx="-30" cy="-10" rx="17" ry="18" fill="#EFE3C4"/><ellipse cx="30" cy="-10" rx="17" ry="18" fill="#EFE3C4"/><circle cx="-27" cy="-8" r="9" fill="#0B1D18"/><circle cx="27" cy="-8" r="9" fill="#0B1D18"/><circle cx="-24" cy="-12" r="3" fill="#EFE3C4"/><circle cx="30" cy="-12" r="3" fill="#EFE3C4"/><ellipse cx="0" cy="38" rx="37" ry="27" fill="#EFE3C4"/><path d="M-13 18Q0 12 13 18Q9 32 0 33Q-9 32-13 18Z" fill="#0B1D18"/><path d="M0 32v9M0 41Q-10 52-19 44M0 41Q10 52 19 44" stroke="#0B1D18" stroke-width="4" fill="none" stroke-linecap="round"/></g>`;
const leaf=(x,y,r,s,c,d)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0C-34-30-34-88 0-130C34-88 34-30 0 0Z" fill="${c}"/><path d="M0 0C34-30 34-88 0-130Z" fill="${d}"/><path d="M0 0V-112" stroke="#0E2620" stroke-width="3" opacity=".45"/></g>`;
const wrap=(h,x)=>`<svg class="jbg" height="${h}" viewBox="0 0 390 ${h}" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${x}</svg>`;
function jungle(h,o={}){
  const x=o.x||290,z=o.s||.7,g=o.bike?1:z*1.15,L1='#4F8A66',L2='#3C7354',L3='#79A884';
  return wrap(h,`<rect width="390" height="${h}" fill="#16414C"/><circle cx="318" cy="50" r="34" fill="${CR}"/><circle cx="304" cy="42" r="7" fill="#D3C49B"/><circle cx="328" cy="62" r="5" fill="#D3C49B"/><circle cx="220" cy="20" r="2.5" fill="${CR}"/><circle cx="374" cy="24" r="2" fill="${CR}"/>
    <path d="M0 ${h-90}Q60 ${h-150} 130 ${h-104}T270 ${h-120}T390 ${h-130}V${h}H0Z" fill="#1B4F43"/><path d="M0 ${h-50}Q90 ${h-100} 200 ${h-58}T390 ${h-72}V${h}H0Z" fill="#234E3E"/>
    ${leaf(x-84*g,h+6,-26,.95*g,L1,L2)}${leaf(x+86*g,h+8,24,1.05*g,L1,L2)}${tiger(z,x,o.y||h-60)}${o.bike?'':leaf(x-60*g,h+20,-52,.75*g,L3,L1)+leaf(x+64*g,h+20,48,.75*g,L3,L1)}`);
}
const house=h=>wrap(h,`<rect width="390" height="${h}" fill="#16414C"/><g transform="translate(78 ${h-240}) scale(.8)"><path d="M-100 232Q60 180 190 220T390 200V300H-100Z" fill="#1B4F43"/><path d="M262 300C268 250 262 230 250 206H306C294 232 292 252 300 300Z" fill="#7A4A26"/><path d="M282 300C286 250 288 230 306 206C294 232 292 252 300 300Z" fill="#5C361A"/><g fill="#3C7354"><circle cx="226" cy="152" r="36"/><circle cx="352" cy="146" r="48"/><circle cx="280" cy="96" r="56"/></g><rect x="206" y="200" width="150" height="12" rx="6" fill="#8F5A30"/><rect x="226" y="134" width="108" height="66" fill="#EFE3C4"/><rect x="286" y="134" width="48" height="66" fill="#D3C49B"/><path d="M212 140L280 86L348 140Z" fill="#D98540"/><path d="M280 86L348 140H290Z" fill="#BD6A2E"/><rect x="242" y="150" width="28" height="26" rx="4" fill="#E3BC68"/><path d="M256 150v26M242 163h28" stroke="#0B1D18" stroke-width="3"/><path d="M296 200v-34a11 11 0 0 1 22 0v34z" fill="#234E3E"/><path d="M222 212V300M238 212V300M222 232h16M222 252h16M222 272h16" stroke="#8F5A30" stroke-width="5"/><g fill="#4F8A66"><circle cx="200" cy="184" r="22"/><circle cx="366" cy="186" r="26"/></g><path d="M-100 276Q80 250 230 278T390 270V300H-100Z" fill="#0E2620"/></g>`);

/* ---------- icons ---------- */
const I={
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2M17 14.5h.5"/>',home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',photo:'<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>',
  brush:'<path d="M20 3L10 13M9 13a3.5 3.5 0 0 0-4 3c0 2-1 3-2 3 3 2 8 1 8-3 0-1-1-3-2-3z"/>',work:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18"/>',
  check:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12l3 3 5-6"/>',note:'<path d="M4 4h12l4 4v12H4zM8 12h8M8 16h5"/>',flow:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>',back:'<path d="M15 5l-7 7 7 7"/>'};
const icon=(n,z)=>`<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]||''}</svg>`;

/* ---------- colour blocks: up to five amounts, each block sized by its share ---------- */
const BLOCK=['var(--c4)','var(--c2)','var(--c5)','var(--c3)','var(--c6)'];
function blocks(items,colors){   // items: [name, amount, text shown]
  const v=items.map((x,i)=>({n:x[0],v:x[1],t:x[2],c:(colors||BLOCK)[i]})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
  if(!v.length)return '';
  const flex=(a,min)=>{const s=a.reduce((x,y)=>x+y,0);return a.map(x=>Math.max(min,x/s*100).toFixed(1))};
  const cell=(x,f,sm)=>`<div class="blk${sm?' sm':''}" style="flex:${f};background:${x.c}"><span>${esc(x.n)}</span><b>${esc(x.t)}</b></div>`;
  const col=(a,f)=>{const q=flex(a.map(x=>x.v),32);return `<div style="flex:${f}">${a.map((x,i)=>cell(x,q[i])).join('')}</div>`};
  const label=v.map(x=>x.n+' '+x.t).join(', ');
  let h;
  if(v.length<3){const f=flex(v.map(x=>x.v),30);h=v.map((x,i)=>col([x],f[i])).join('')}
  else{const l=v.slice(0,2),r=v.slice(2),sum=a=>a.reduce((s,x)=>s+x.v,0),f=flex([sum(l),sum(r)],42);
    const rest=r.slice(1),q=flex([r[0].v,sum(rest)||0],36),w=flex(rest.map(x=>x.v),42);
    h=col(l,f[0])+`<div style="flex:${f[1]}">${cell(r[0],q[0])}${rest.length?`<div class="brow" style="flex:${q[1]}">${rest.map((x,i)=>cell(x,w[i],1)).join('')}</div>`:''}</div>`}
  return `<div class="blocks" role="img" aria-label="${esc(label)}">${h}</div>`;
}
const bikeSvg=()=>`<svg class="jbike" viewBox="0 105 380 280" role="img" aria-label="Your black Meteor 350">${draw(0)}</svg>`;
window.HunterArt={draw,seg,io,mix,jungle,house,icon,blocks,bikeSvg};
})();
