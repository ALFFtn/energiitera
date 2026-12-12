{
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const PF=0.9, MV_CAP=13800;

// ---- geo helpers: titik acuan ITERA (perkiraan), 1 unit denah lama = 2,2 m ----
const ORIGIN={lat:-5.3600,lng:105.3140};
const MLAT=110574, MLNG=111320*Math.cos(ORIGIN.lat*Math.PI/180);
const xy2ll=(x,y)=>[+(ORIGIN.lng+(x-500)*2.2/MLNG).toFixed(7),+(ORIGIN.lat-(y-340)*2.2/MLAT).toFixed(7)];
const PROF={class:'Gedung kuliah',office:'Perkantoran',lab:'Laboratorium',lib:'Perpustakaan',dorm:'Asrama',gor:'GOR / olahraga',pump:'Pompa'};

// ---- model default (ilustratif) ----
const DEF_N={
 PLN:{name:'Incoming PLN 1 (20 kV)',kind:'pln',x:95,y:560,short:'PLN 1'},
 PLNB:{name:'Incoming PLN 2 (20 kV)',kind:'pln',x:95,y:250,short:'PLN 2'},
 T1:{name:'Gardu T1',kind:'trafo',kva:400,x:330,y:470},
 T2:{name:'Gardu T2',kind:'trafo',kva:630,x:410,y:330},
 T3:{name:'Gardu T3',kind:'trafo',kva:630,x:560,y:440},
 T4:{name:'Gardu T4',kind:'trafo',kva:400,x:290,y:260},
 T5:{name:'Gardu T5 (PLTS)',kind:'trafo',kva:1250,x:730,y:520,short:'T5'},
 T6:{name:'Gardu T6',kind:'trafo',kva:400,x:800,y:230,planned:1,short:'T6'},
 T7:{name:'Gardu T7',kind:'trafo',kva:400,x:500,y:120,planned:1,short:'T7'},
 REK:{name:'Rektorat',kind:'load',x:250,y:500,peak:110,prof:'office',w:55,d:32,fl:3},
 PER:{name:'Perpustakaan',kind:'load',x:400,y:515,peak:80,prof:'lib',w:50,d:30,fl:3},
 GKU1:{name:'GKU 1',kind:'load',x:345,y:345,peak:150,prof:'class',w:60,d:35,fl:4},
 GKU2:{name:'GKU 2',kind:'load',x:480,y:300,peak:140,prof:'class',w:60,d:35,fl:4},
 LAB1:{name:'Labtek 1',kind:'load',x:515,y:505,peak:160,prof:'lab',w:60,d:35,fl:3},
 LAB2:{name:'Labtek 2',kind:'load',x:620,y:505,peak:120,prof:'lab',w:55,d:32,fl:3},
 PMP:{name:'Pompa embung',kind:'load',x:655,y:355,peak:45,prof:'pump',w:20,d:14,fl:1},
 APA:{name:'Asrama putra',kind:'load',x:220,y:230,peak:130,prof:'dorm',w:55,d:22,fl:5},
 API:{name:'Asrama putri',kind:'load',x:300,y:190,peak:120,prof:'dorm',w:55,d:22,fl:5},
 GOR:{name:'GOR',kind:'load',x:210,y:330,peak:60,prof:'gor',w:50,d:35,fl:1,fh:12},
 PV:{name:'PLTS 1 MWp',kind:'gen',x:835,y:580,kwp:1000,w:110,d:60,fl:1,fh:2},
 KR:{name:'Kantor Kebun Raya',kind:'load',x:880,y:200,peak:40,prof:'office',planned:1,w:40,d:25,fl:2},
 OBS:{name:'Observatorium',kind:'load',x:900,y:300,peak:30,prof:'office',planned:1,w:30,d:30,fl:2},
 GA:{name:'Gedung rencana A',kind:'load',x:590,y:95,peak:120,prof:'class',planned:1,w:60,d:35,fl:4},
 GB:{name:'Gedung rencana B',kind:'load',x:215,y:140,peak:100,prof:'class',planned:1,w:55,d:32,fl:4}
};
const DEF_C=[
 {id:'c1',a:'PLN',b:'T1',v:'MV',m:[[180,548],[300,535]]},
 {id:'c2',a:'T1',b:'T2',v:'MV',m:[[360,400]],tie:1},
 {id:'cB',a:'PLNB',b:'T4',v:'MV',m:[[150,285],[260,285]]},
 {id:'c3',a:'T4',b:'T2',v:'MV',m:[[350,290]]},
 {id:'c4',a:'T1',b:'T3',v:'MV',m:[[450,455]]},
 {id:'c5',a:'T3',b:'T5',v:'MV',m:[[650,478]]},
 {id:'p1',a:'T3',b:'T6',v:'MV',m:[[700,380],[760,300]],planned:1},
 {id:'p2',a:'T2',b:'T7',v:'MV',m:[[450,220]],planned:1},
 {id:'p3',a:'T7',b:'T6',v:'MV',m:[[650,150]],planned:1},
 {id:'p4',a:'T4',b:'T7',v:'MV',m:[[330,150]],planned:1},
 {id:'lREK',a:'T1',b:'REK',v:'LV',cap:150},{id:'lPER',a:'T1',b:'PER',v:'LV',cap:120},
 {id:'lGKU1',a:'T2',b:'GKU1',v:'LV',cap:180},{id:'lGKU2',a:'T2',b:'GKU2',v:'LV',cap:180},
 {id:'lLAB1',a:'T3',b:'LAB1',v:'LV',cap:180},{id:'lLAB2',a:'T3',b:'LAB2',v:'LV',cap:150},{id:'lPMP',a:'T3',b:'PMP',v:'LV',cap:60},
 {id:'lAPA',a:'T4',b:'APA',v:'LV',cap:150},{id:'lAPI',a:'T4',b:'API',v:'LV',cap:150},{id:'lGOR',a:'T4',b:'GOR',v:'LV',cap:90},
 {id:'lPV',a:'T5',b:'PV',v:'LV',cap:1100,gen:1},
 {id:'lKR',a:'T6',b:'KR',v:'LV',cap:80,planned:1},{id:'lOBS',a:'T6',b:'OBS',v:'LV',cap:60,planned:1},
 {id:'lGA',a:'T7',b:'GA',v:'LV',cap:150,planned:1},{id:'lGB',a:'T4',b:'GB',v:'LV',cap:150,planned:1}
];
function defaultModel(){
 const nodes={};
 for(const id in DEF_N){const o=DEF_N[id],n={...o};n.ll=xy2ll(o.x,o.y);delete n.x;delete n.y;
  if(n.kind==='load'||n.kind==='gen'){n.rot=0;n.fh=n.fh||3.6}
  nodes[id]=n}
 const cables=DEF_C.map(c=>({...c,m:(c.m||[]).map(p=>xy2ll(p[0],p[1]))}));
 return {nodes,cables};
}
const defType=c=>c.v==='MV'?'N2XSEY 3×240 mm² 20 kV':(c.gen?'Kabel DC/AC inverter (gabungan)':'NYY 4×150 mm² 0,4 kV');
function validModel(m){
 if(!m||typeof m!=='object'||!m.nodes||typeof m.nodes!=='object'||!Array.isArray(m.cables))return null;
 const nodes={};
 for(const id in m.nodes){const n=m.nodes[id];
  if(n&&['pln','trafo','load','gen'].includes(n.kind)&&Array.isArray(n.ll)&&n.ll.length===2&&n.ll.every(Number.isFinite)&&typeof n.name==='string')nodes[id]=n}
 const cables=m.cables.filter(c=>c&&typeof c.id==='string'&&nodes[c.a]&&nodes[c.b]&&['MV','LV'].includes(c.v))
  .map(c=>({...c,m:(Array.isArray(c.m)?c.m:[]).filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))}));
 return Object.keys(nodes).length?{nodes,cables}:null;
}
const dumpModel=()=>({v:1,nodes:N,cables:C.map(c=>{const o={id:c.id,a:c.a,b:c.b,v:c.v,m:c.m||[]};
 ['cap','planned','tie','gen'].forEach(k=>{if(c[k]!==undefined)o[k]=c[k]});o.type=c.type;return o})});
// ---- penyimpanan ke server (hanya admin) ----
let saveT=0,saving=false,dirty=false;
const smsg=t=>{$('saveMsg').textContent=t||''};
function save(){if(!st.admin||!st.api)return;dirty=true;st.conflict=false;clearTimeout(saveT);saveT=setTimeout(flush,500);smsg('Menyimpan…')}
async function flush(){
 if(saving||!dirty)return;saving=true;dirty=false;
 try{
  const r=await fetch('api/model',{method:'PUT',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({...dumpModel(),rev:st.rev})});
  if(r.ok){st.rev=(await r.json()).rev;smsg(dirty?'Menyimpan…':'Tersimpan di server')}
  else if(r.status===401){dirty=true;setAdmin(false);smsg('Sesi habis, masuk lagi. Perubahan terakhir belum tersimpan.')}
  else if(r.status===409){st.conflict=true;smsg('Data diubah di tempat lain. Muat ulang halaman sebelum mengedit lagi.')}
  else smsg('Gagal menyimpan (kode '+r.status+')');
 }catch(e){dirty=true;smsg('Gagal menyimpan: server tidak terjangkau')}
 saving=false;if(dirty&&st.admin&&!st.conflict)saveT=setTimeout(flush,1500);
}

// ---- model aktif ----
let N={},C=[],live=[],SRC=[];
const cpts=c=>[N[c.a].ll,...(c.m||[]),N[c.b].ll];
function calcLen(c){const p=cpts(c);let L=0;for(let i=1;i<p.length;i++)L+=Math.hypot((p[i][0]-p[i-1][0])*MLNG,(p[i][1]-p[i-1][1])*MLAT);c.len=Math.max(5,Math.round(L/5)*5)}
const st={t:new Date(2026,10,25,10,0,0),speed:60,run:true,ovr:{},walk:{},cloud:.85,hist:[],alarms:{},sel:'lGKU1',edit:false,tool:null,pend:null,admin:false,api:false,rev:0,conflict:false};
function rebuild(){
 C.forEach(c=>{if(c.open===undefined)c.open=!!c.tie;if(!c.type)c.type=defType(c);calcLen(c)});
 live=C.filter(c=>!c.planned);
 SRC=Object.keys(N).filter(k=>N[k].kind==='pln');
 Object.keys(N).forEach(k=>{if(st.walk[k]===undefined)st.walk[k]=1});
 for(const k in st.ovr)if(!N[k])delete st.ovr[k];
 $('ids').textContent=Object.keys(N).filter(k=>N[k].kind==='load'&&!N[k].planned).join(', ');
}
function setModel(m){N=m.nodes;C=m.cables;if(st.sel&&!N[st.sel]&&!C.find(c=>c.id===st.sel))st.sel=null;rebuild()}

// ---- simulation ----
const ss=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const bump=(h,a,b)=>ss(a,a+1,h)*(1-ss(b-1,b,h));
function prof(p,h,wd,min){
 switch(p){
  case 'class':return wd?.15+.85*bump(h,7,17.5):.12;
  case 'office':return wd?.2+.8*bump(h,7.5,16.5):.15;
  case 'lab':return wd?.25+.75*bump(h,8,18):.3;
  case 'lib':return wd?.2+.8*bump(h,8,20):.25+.3*bump(h,9,15);
  case 'dorm':return Math.min(1,.35+.3*bump(h,5,8)+.6*bump(h,17.5,23.5)+(wd?0:.15*bump(h,9,16)));
  case 'gor':return .1+.9*bump(h,15.5,21.5);
  case 'pump':return (h>=5&&h<22&&min%60<20)?1:.05;
 }return 0}
function step(dt){
 st.t=new Date(st.t.getTime()+dt*1000);
 const k=Math.min(1,dt/600);
 for(const id in st.walk){st.walk[id]+= (Math.random()-.5)*.12*Math.sqrt(k+.02);st.walk[id]=Math.min(1.12,Math.max(.88,st.walk[id]))}
 st.cloud+=(Math.random()-.5)*.25*Math.sqrt(k+.02);st.cloud=Math.min(1,Math.max(.3,st.cloud));
}
function solve(){
 const h=st.t.getHours()+st.t.getMinutes()/60, wd=[1,2,3,4,5].includes(st.t.getDay()), min=st.t.getHours()*60+st.t.getMinutes();
 const P={},gens=[];
 for(const id in N){const n=N[id];if(n.planned)continue;
  if(n.kind==='load')P[id]=(id in st.ovr)?st.ovr[id]:n.peak*prof(n.prof,h,wd,min)*st.walk[id];
  else if(n.kind==='gen'){const s=Math.max(0,Math.sin(Math.PI*(h-6)/12));P[id]=-(n.kwp*.8*Math.pow(s,1.2)*st.cloud);gens.push(id)}
  else P[id]=0;}
 // energised: multi-source BFS from every PLN incoming over closed live cables
 const on={},par={},src={},order=[],q=[];
 SRC.forEach(s=>{on[s]=1;src[s]=s;q.push(s)});
 while(q.length){const u=q.shift();order.push(u);live.forEach(c=>{if(c.open)return;const v=c.a===u?c.b:c.b===u?c.a:null;
  if(v&&!on[v]){on[v]=1;par[v]={c,from:u};src[v]=src[u];q.push(v)}})}
 const loops=live.filter(c=>!c.open&&on[c.a]&&on[c.b]&&!(par[c.a]&&par[c.a].c===c)&&!(par[c.b]&&par[c.b].c===c)).map(c=>c.id);
 const sub={};order.forEach(n=>sub[n]=P[n]||0);
 for(let i=order.length-1;i>=0;i--){const n=order[i];if(par[n])sub[par[n].from]+=sub[n]}
 const F={};live.forEach(c=>{F[c.id]=0;if(par[c.b]&&par[c.b].c===c)F[c.id]=sub[c.b];else if(par[c.a]&&par[c.a].c===c)F[c.id]=-sub[c.a]});
 let load=0;for(const id in N)if(N[id].kind==='load'&&!N[id].planned&&on[id])load+=P[id];
 const pv=gens.reduce((a,g)=>a+(on[g]?-P[g]:0),0), pvAvail=gens.reduce((a,g)=>a-P[g],0), inc={};SRC.forEach(s=>inc[s]=sub[s]);
 const grid=SRC.reduce((a,s)=>a+sub[s],0);
 return {P,on,F,src,load,pv,grid,inc,loops,h,wd,pvAvail,pvTrip:pvAvail-pv>5};
}

// ---- warna dan helper tampilan ----
const OK='#3cc274',WARN='#f0b429',CRIT='#ff5d52',OFF='#9aa39c',SUN='#5fb3ec',INK='#16211a';
const col=l=>l>.85?CRIT:l>.6?WARN:OK;
const fmt=(x,d=0)=>x.toLocaleString('id-ID',{maximumFractionDigits:d,minimumFractionDigits:d});
const amp=(p,v)=>Math.abs(p)*1000/(Math.sqrt(3)*v*PF);
let S=null,ready=false;
window.CESIUM_BASE_URL='https://cdn.jsdelivr.net/npm/cesium@1.124.0/Build/Cesium/';
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;

function cableInfo(c){
 const p=c.planned?0:(S.F[c.id]||0), cap=c.v==='MV'?MV_CAP:(c.cap||1), l=Math.abs(p)/cap;
 const ener=!c.planned&&!c.open&&!!S.on[c.a]&&!!S.on[c.b];
 return {p,l,ener,cap,i:amp(p,c.v==='MV'?20000:400)};
}
function trafoLoad(id){
 let s=0;live.forEach(c=>{if(c.a===id&&c.v==='LV')s+=(S.F[c.id]||0)});
 return Math.abs(s)/PF/(N[id].kva||1);
}
function nodeColor(id){
 const n=N[id];if(n.planned)return OFF;if(n.kind==='pln')return INK;if(!S.on[id])return OFF;
 if(n.kind==='trafo')return col(trafoLoad(id));if(n.kind==='gen')return SUN;
 const cb=live.find(k=>k.b===id);return cb?col(cableInfo(cb).l):OFF;
}
function foot(n){
 const [lng,lat]=n.ll,hw=n.w/2,hd=n.d/2,r=(n.rot||0)*Math.PI/180,cs=Math.cos(r),sn=Math.sin(r);
 return [[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd],[-hw,-hd]].map(([x,y])=>[lng+(x*cs+y*sn)/MLNG,lat+(-x*sn+y*cs)/MLAT]);
}
// ---- peta (CesiumJS): globe 3D seperti Google Earth, tanpa Ion/token ----
const Cs=Cesium, INF=Number.POSITIVE_INFINITY;
const CC={};const cc=h=>CC[h]||(CC[h]=Cs.Color.fromCssColorString(h));
const cart=(ll,h=0)=>Cs.Cartesian3.fromDegrees(ll[0],ll[1],h);
const carts=(pts,h)=>Cs.Cartesian3.fromDegreesArrayHeights(pts.flatMap(p=>[p[0],p[1],h]));
const isB=n=>n.kind==='load'||n.kind==='gen';
const bh=n=>Math.max(1,n.fl*n.fh);
const ringC=n=>Cs.Cartesian3.fromDegreesArray(foot(n).slice(0,4).flat());
const lblOf=id=>{const n=N[id];return n.kind==='trafo'?(n.short||id)+(n.planned?' (rencana)':''):n.kind==='pln'?(n.short||n.name):n.name};
const fmtLL=ll=>ll[1].toFixed(6)+', '+ll[0].toFixed(6); // lintang, bujur
let viewer,scene,satLayer,osmLayer,dots,selCab,selRing,selDot;
const EN={},EC={},HD=[];

function makeNode(id){
 const n=N[id],b=isB(n);
 const o={id:'n:'+id,position:cart(n.ll,b?bh(n)+4:4),
  label:{text:lblOf(id),font:'600 13px "IBM Plex Sans Condensed","IBM Plex Sans",sans-serif',fillColor:Cs.Color.WHITE,outlineColor:cc('#080e0a'),outlineWidth:3,style:Cs.LabelStyle.FILL_AND_OUTLINE,
   verticalOrigin:b?Cs.VerticalOrigin.BOTTOM:Cs.VerticalOrigin.TOP,pixelOffset:new Cs.Cartesian2(0,b?-4:14),disableDepthTestDistance:INF,
   distanceDisplayCondition:new Cs.DistanceDisplayCondition(0,b?3000:6000)}};
 if(b)o.polygon={hierarchy:new Cs.PolygonHierarchy(ringC(n)),height:0,extrudedHeight:bh(n),material:cc(OFF),outline:false};
 else o.point={pixelSize:16,color:cc('#ffffff'),outlineColor:cc(OFF),outlineWidth:4,disableDepthTestDistance:INF};
 EN[id]={ent:viewer.entities.add(o),sig:'',st:'',txt:lblOf(id)};
}
function updateNode(id){
 const n=N[id],r=EN[id],e=r.ent,b=isB(n);
 const sig=[n.ll[0],n.ll[1],n.w,n.d,n.rot,n.fl,n.fh].join();
 if(sig!==r.sig){r.sig=sig;e.position=cart(n.ll,b?bh(n)+4:4);if(b){e.polygon.hierarchy=new Cs.PolygonHierarchy(ringC(n));e.polygon.extrudedHeight=bh(n)}}
 const t=lblOf(id);if(t!==r.txt){r.txt=t;e.label.text=t}
 const color=nodeColor(id),key=color+(n.planned?'p':'');
 if(key!==r.st){r.st=key;
  if(b)e.polygon.material=n.planned?cc('#d5ddd8').withAlpha(.45):cc(color).withAlpha(.88);
  else{e.point.outlineColor=n.planned?cc(color).withAlpha(.6):cc(color);e.point.color=n.kind==='pln'?cc(INK):cc('#ffffff')}}
}
function makeCab(c){
 const ll=cpts(c);
 const kase=viewer.entities.add({id:'cc:'+c.id,polyline:{positions:carts(ll,2),width:6,arcType:Cs.ArcType.NONE,material:cc('#0b1210').withAlpha(.55)}});
 const main=viewer.entities.add({id:'c:'+c.id,polyline:{positions:carts(ll,3),width:3,arcType:Cs.ArcType.NONE,material:cc(OFF)}});
 EC[c.id]={main,kase,sig:'',st:'',L:0,path:[],cum:[0],dots:[],flow:0,dir:1,speed:10};
}
function updateCable(c){
 const r=EC[c.id],ll=cpts(c),sig=ll.join(';'),w=c.v==='MV'?5:3.2;
 if(sig!==r.sig){r.sig=sig;r.main.polyline.positions=carts(ll,3);r.kase.polyline.positions=carts(ll,2);
  r.path=carts(ll,4);r.cum=[0];for(let i=1;i<r.path.length;i++)r.cum.push(r.cum[i-1]+Cs.Cartesian3.distance(r.path[i-1],r.path[i]));r.L=r.cum[r.cum.length-1]}
 const x=cableInfo(c),color=c.planned||!x.ener?OFF:x.p<-.5?SUN:col(x.l);
 const dash=c.planned?'p':c.open?'o':'s',key=color+dash+w;
 if(key!==r.st){r.st=key;r.main.polyline.width=w;r.kase.polyline.width=w+3;
  r.main.polyline.material=dash==='s'?cc(color):new Cs.PolylineDashMaterialProperty({color:cc(color),gapColor:Cs.Color.TRANSPARENT,dashLength:dash==='p'?20:14,dashPattern:dash==='p'?0xFF00:0xF0F0})}
 r.flow=(!c.planned&&x.ener&&Math.abs(x.p)>.5)?1:0;r.dir=x.p<0?-1:1;r.speed=8+25*Math.min(1,x.l*(c.v==='MV'?12:1));
}
function ensureEntities(){
 for(const id in EN)if(!N[id]){viewer.entities.remove(EN[id].ent);delete EN[id]}
 const ids=new Set(C.map(c=>c.id));
 for(const id in EC)if(!ids.has(id)){const r=EC[id];viewer.entities.remove(r.main);viewer.entities.remove(r.kase);r.dots.forEach(d=>dots.remove(d));delete EC[id]}
 for(const id in N)if(!EN[id])makeNode(id);
 C.forEach(c=>{if(!EC[c.id])makeCab(c)});
}
function updateSel(){
 if(!ready)return;
 const id=st.sel,c=id&&C.find(k=>k.id===id),n=id&&!c&&N[id];
 selCab.show=!!c;selRing.show=!!n&&isB(n);selDot.show=!!n&&!isB(n);
 if(c){const sg=cpts(c).join(';');if(selCab._sg!==sg){selCab._sg=sg;selCab.polyline.positions=carts(cpts(c),2.5);selCab.polyline.width=(c.v==='MV'?5:3.2)+9}}
 else if(n&&isB(n)){const sg=[n.ll,n.w,n.d,n.rot,n.fl,n.fh].join();if(selRing._sg!==sg){selRing._sg=sg;selRing.polyline.positions=carts(foot(n),bh(n)+.3)}}
 else if(n){const sg=n.ll.join();if(selDot._sg!==sg){selDot._sg=sg;selDot.position=cart(n.ll,3)}}
}
const setSelFilter=updateSel;
function paint(){
 if(!ready||!S)return;
 ensureEntities();
 for(const id in N)updateNode(id);
 C.forEach(updateCable);
 updateSel();
}
// titik putih bergerak di sepanjang kabel yang dialiri daya (arah mengikuti arah aliran)
function flowFrame(){
 if(!ready||reduced)return;
 const t=performance.now()/1000,tmp=new Cs.Cartesian3();
 for(const id in EC){const r=EC[id];
  const want=(r.flow&&r.L>1)?Math.ceil(r.L/32):0;
  while(r.dots.length<want)r.dots.push(dots.add({pixelSize:4.5,color:Cs.Color.WHITE,disableDepthTestDistance:INF,position:r.path[0]}));
  while(r.dots.length>want)dots.remove(r.dots.pop());
  if(!want)continue;
  const sp=r.L/want,base=t*r.speed*r.dir;
  for(let k=0;k<want;k++){
   let d=(base+k*sp)%r.L;if(d<0)d+=r.L;
   let i=1;while(i<r.cum.length-1&&r.cum[i]<d)i++;
   const seg=(r.cum[i]-r.cum[i-1])||1,u=Math.min(1,Math.max(0,(d-r.cum[i-1])/seg));
   Cs.Cartesian3.lerp(r.path[i-1],r.path[i],u,tmp);r.dots[k].position=tmp;
  }
 }
}
function groundLL(pos){
 const p=scene.camera.pickEllipsoid(pos,scene.globe.ellipsoid);if(!p)return null;
 const g=Cs.Cartographic.fromCartesian(p);return [Cs.Math.toDegrees(g.longitude),Cs.Math.toDegrees(g.latitude)];
}
function pickAt(pos){
 const out=[];
 for(const o of scene.drillPick(pos,12,12,12)){const e=o&&o.id;if(!e||typeof e.id!=='string')continue;const p=e.id.split(':');out.push({pre:p[0],id:p[1],idx:p[2]})}
 const rank=h=>h.pre==='h'?0:h.pre==='n'?(N[h.id]&&isB(N[h.id])?2:1):3;
 return out.sort((a,b)=>rank(a)-rank(b));
}
const hitItem=pos=>{const h=pickAt(pos).find(x=>x.pre!=='h');return h?{id:h.id,type:h.pre==='n'?'n':'c'}:null};
function initMap(){
 Cs.Ion.defaultAccessToken='';
 viewer=new Cs.Viewer('map',{baseLayer:false,baseLayerPicker:false,geocoder:false,homeButton:false,sceneModePicker:false,navigationHelpButton:false,animation:false,timeline:false,
  fullscreenButton:false,infoBox:false,selectionIndicator:false,vrButton:false,scene3DOnly:true,shouldAnimate:false});
 scene=viewer.scene;
 satLayer=viewer.imageryLayers.addImageryProvider(new Cs.UrlTemplateImageryProvider({url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',maximumLevel:19,credit:new Cs.Credit('Citra © Esri, Maxar, Earthstar Geographics')}));
 osmLayer=viewer.imageryLayers.addImageryProvider(new Cs.OpenStreetMapImageryProvider({url:'https://tile.openstreetmap.org/'}));
 osmLayer.show=false;
 scene.globe.baseColor=Cs.Color.fromCssColorString('#15231a');
 scene.screenSpaceCameraController.minimumZoomDistance=15;
 dots=scene.primitives.add(new Cs.PointPrimitiveCollection());
 const W=Cs.Color.WHITE;
 selCab=viewer.entities.add({show:false,polyline:{positions:[],width:12,arcType:Cs.ArcType.NONE,material:W.withAlpha(.6)}});
 selRing=viewer.entities.add({show:false,polyline:{positions:[],width:4,arcType:Cs.ArcType.NONE,material:W}});
 selDot=viewer.entities.add({show:false,position:cart([ORIGIN.lng,ORIGIN.lat],3),point:{pixelSize:30,color:W.withAlpha(.5),disableDepthTestDistance:INF}});
 const sh=viewer.screenSpaceEventHandler;
 sh.removeInputAction(Cs.ScreenSpaceEventType.LEFT_CLICK);sh.removeInputAction(Cs.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
 scene.preRender.addEventListener(flowFrame);
 if(reduced)dots.show=false;

 const hnd=new Cs.ScreenSpaceEventHandler(viewer.canvas);
 let drag=null,just=false,lastHover=0;
 const T=Cs.ScreenSpaceEventType;
 hnd.setInputAction(e=>{
  if(!st.edit||st.tool)return;
  const h=pickAt(e.position).find(x=>x.pre==='h');if(!h)return;
  const c=C.find(k=>k.id===st.sel);
  if(h.id==='g'&&c){const i=+h.idx,ll=groundLL(e.position);if(!ll)return;c.m=c.m||[];c.m.splice(i,0,ll);showHandles();drag={kind:'v',idx:i,c}}
  else if(h.id==='v'&&c)drag={kind:'v',idx:+h.idx,c};
  else if(h.id==='n'&&N[st.sel])drag={kind:'n',idx:0};
  if(drag)scene.screenSpaceCameraController.enableInputs=false;
 },T.LEFT_DOWN);
 hnd.setInputAction(e=>{
  if(drag){
   const ll=groundLL(e.endPosition);if(!ll)return;
   if(drag.kind==='v')drag.c.m[drag.idx]=ll;else N[st.sel].ll=ll;
   const hh=HD.find(x=>x.kind===drag.kind&&x.idx===drag.idx);if(hh)hh.ent.position=cart(ll,8);
   geoChanged();return;
  }
  const now=performance.now();if(now-lastHover<70)return;lastHover=now;
  const h=st.tool?null:pickAt(e.endPosition)[0];
  viewer.canvas.style.cursor=st.tool?'crosshair':h?(h.pre==='h'?'grab':'pointer'):'';
 },T.MOUSE_MOVE);
 hnd.setInputAction(()=>{
  if(!drag)return;
  scene.screenSpaceCameraController.enableInputs=true;drag=null;just=true;setTimeout(()=>just=false,80);commit();showHandles();
 },T.LEFT_UP);
 hnd.setInputAction(e=>{if(!just)onMapClick(e.position)},T.LEFT_CLICK);
 const delV=e=>{ // hapus belokan: klik kanan atau klik dua kali pada titik putih
  if(!st.edit)return;const h=pickAt(e.position).find(x=>x.pre==='h'&&x.id==='v'),c=C.find(k=>k.id===st.sel);
  if(h&&c){c.m.splice(+h.idx,1);commit();showHandles()}
 };
 hnd.setInputAction(delV,T.RIGHT_CLICK);hnd.setInputAction(delV,T.LEFT_DOUBLE_CLICK);
 ready=true;fitAll(true);tick(0);showHandles();
}
const view={tilt:true};
function fitAll(instant){
 const pts=Object.values(N).map(n=>cart(n.ll,0));if(!pts.length)return;
 const bs=Cs.BoundingSphere.fromPoints(pts);
 viewer.camera.flyToBoundingSphere(bs,{offset:new Cs.HeadingPitchRange(Cs.Math.toRadians(view.tilt?-15:0),Cs.Math.toRadians(view.tilt?-42:-90),bs.radius*(view.tilt?1.9:1.7)),duration:instant?0:1});
}
function setTilt(on){
 view.tilt=on;const cam=viewer.camera,cv=viewer.canvas;
 const ctr=cam.pickEllipsoid(new Cs.Cartesian2(cv.clientWidth/2,cv.clientHeight/2),scene.globe.ellipsoid);if(!ctr)return;
 const range=Cs.Cartesian3.distance(cam.positionWC,ctr);
 cam.flyToBoundingSphere(new Cs.BoundingSphere(ctr,1),{offset:new Cs.HeadingPitchRange(on?cam.heading:0,Cs.Math.toRadians(on?-42:-90),range),duration:.7});
}
function onMapClick(pos){
 if(st.tool==='bld'||st.tool==='trafo'){const k=st.tool,ll=groundLL(pos);if(!ll)return;setTool(null);addNode(k,ll);return}
 const hit=hitItem(pos);
 if(st.tool==='cable'){
  if(!hit||hit.type!=='n'){msg('Klik gardu atau gedung sebagai ujung kabel.');return}
  if(!st.pend){st.pend=hit.id;msg(`Dari ${N[hit.id].name}. Klik gardu atau gedung tujuan.`);return}
  addCable(st.pend,hit.id);return;
 }
 select(hit?hit.id:null);
}

// ---- edit: tools ----
const msg=t=>{$('toolMsg').textContent=t||''};
function setTool(t){
 st.tool=(st.tool===t)?null:t;st.pend=null;
 $('tBld').setAttribute('aria-pressed',st.tool==='bld');$('tTr').setAttribute('aria-pressed',st.tool==='trafo');$('tCab').setAttribute('aria-pressed',st.tool==='cable');
 msg(st.tool==='bld'?'Klik lokasi gedung di peta. Esc untuk batal.':st.tool==='trafo'?'Klik lokasi gardu di peta. Esc untuk batal.':st.tool==='cable'?'Klik gardu atau gedung asal kabel. Esc untuk batal.':'');
 if(viewer)viewer.canvas.style.cursor=st.tool?'crosshair':'';
}
function newId(p){let i=1;while(N[p+i]||C.find(c=>c.id===p+i))i++;return p+i}
const dist=(a,b)=>Math.hypot((a[0]-b[0])*MLNG,(a[1]-b[1])*MLAT);
function nearest(ll,kinds,skip){let best=null,bd=Infinity;
 for(const id in N){if(id===skip||!kinds.includes(N[id].kind))continue;const d=dist(ll,N[id].ll)+(N[id].planned?1e6:0);if(d<bd){bd=d;best=id}}return best}
function addNode(kind,ll){
 let id;
 if(kind==='bld'){
  id=newId('B');N[id]={name:'Gedung baru',kind:'load',ll,prof:'class',w:40,d:25,rot:0,fl:3,fh:3.6,planned:0,peak:60};
  const t=nearest(ll,['trafo']);if(t)C.push({id:newId('x'),a:t,b:id,v:'LV',cap:150,m:[],planned:0});
 }else{
  id=newId('T');N[id]={name:'Gardu '+id,kind:'trafo',ll,kva:400,planned:0,short:id};
  const t=nearest(ll,['trafo','pln'],id);if(t)C.push({id:newId('x'),a:t,b:id,v:'MV',m:[],planned:0});
 }
 rebuild();commit();select(id);
 msg('Ditambahkan dan disambung ke gardu terdekat. Ubah spesifikasi di panel kanan.');
}
function addCable(a,b){
 const A=N[a],B=N[b];st.pend=null;
 if(a===b){msg('Pilih dua node yang berbeda.');return}
 const up=k=>k==='pln'||k==='trafo',dn=k=>k==='load'||k==='gen';
 let v,x,y;
 if(up(A.kind)&&up(B.kind)){v='MV';x=a;y=b}
 else if(A.kind==='trafo'&&dn(B.kind)){v='LV';x=a;y=b}
 else if(B.kind==='trafo'&&dn(A.kind)){v='LV';x=b;y=a}
 else{msg('Kombinasi tidak valid. Kabel 20 kV menyambung PLN/gardu ke PLN/gardu, kabel 0,4 kV menyambung gardu ke gedung.');return}
 if(C.find(c=>(c.a===x&&c.b===y)||(c.a===y&&c.b===x))){msg('Kabel antara dua node ini sudah ada.');return}
 const c={id:newId('x'),a:x,b:y,v,m:[],planned:0};if(v==='LV'){c.cap=150;if(N[y].kind==='gen')c.gen=1}
 C.push(c);setTool(null);rebuild();commit();select(c.id);msg('Kabel ditambahkan. Tarik titik tengahnya untuk membelokkan jalurnya.');
}
function delNode(id){
 delete N[id];C=C.filter(c=>c.a!==id&&c.b!==id);delete st.ovr[id];delete st.walk[id];
 if(st.sel===id)st.sel=null;rebuild();commit();select(null);
}
function delCable(id){C=C.filter(c=>c.id!==id);if(st.sel===id)st.sel=null;rebuild();commit();select(null)}

// ---- edit: handles (titik seret) ----
function clearHandles(){HD.forEach(h=>viewer.entities.remove(h.ent));HD.length=0}
function mkHandle(kind,idx,ll){
 const ent=viewer.entities.add({id:'h:'+kind+':'+idx,position:cart(ll,8),point:{
  pixelSize:kind==='n'?24:kind==='v'?15:11,
  color:kind==='n'?cc('#5fb3ec').withAlpha(.5):kind==='v'?cc('#ffffff'):cc('#ffffff').withAlpha(.45),
  outlineColor:kind==='n'?cc('#5fb3ec'):cc('#16211a'),outlineWidth:3,disableDepthTestDistance:INF}});
 HD.push({ent,kind,idx});
}
function showHandles(){
 if(!ready)return;
 clearHandles();if(!st.edit||!st.sel)return;
 const c=C.find(k=>k.id===st.sel);
 if(c){
  const pts=cpts(c);c.m=c.m||[];
  c.m.forEach((p,i)=>mkHandle('v',i,p));
  for(let i=0;i<pts.length-1;i++)mkHandle('g',i,[(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2]);
 }else if(N[st.sel])mkHandle('n',0,N[st.sel].ll);
}
function geoChanged(){C.forEach(calcLen);paint();coverage();outs()}
function commit(){save();tick(0)}

// ---- edit: panel ----
const txt=(k,l,v)=>`<label class="f"><span>${l}</span><input type="text" data-k="${k}" value="${esc(v)}"></label>`;
const num=(k,l,v,min,max,step)=>`<label class="f"><span>${l}</span><input type="number" data-k="${k}" value="${esc(v)}" min="${min}" max="${max}" step="${step}"></label>`;
const chk=(k,l,v)=>`<label class="f c"><input type="checkbox" data-k="${k}" ${v?'checked':''}><span>${l}</span></label>`;
const sel=(k,l,opts,v)=>`<label class="f"><span>${l}</span><select data-k="${k}">${opts.map(o=>`<option value="${esc(o[0])}" ${o[0]===v?'selected':''}>${esc(o[1])}</option>`).join('')}</select></label>`;
const llF=n=>num('lat','Lintang (lat)',n.ll[1].toFixed(6),-90,90,'0.000001')+num('lng','Bujur (lon)',n.ll[0].toFixed(6),-180,180,'0.000001');
function editor(){
 const box=$('editor');
 if(!st.edit){box.hidden=true;box.innerHTML='';return}
 box.hidden=false;
 const id=st.sel,c=id&&C.find(k=>k.id===id),n=id&&!c&&N[id];
 if(!c&&!n){box.innerHTML=`<h2>Mode edit</h2><p class="note">Klik kabel, gardu, atau gedung di peta untuk mengubahnya. Pakai tombol + Gedung, + Gardu, dan + Kabel untuk menambah. Perubahan tersimpan otomatis di server.</p>`;return}
 if(c){
  box.innerHTML=`<h2>Kabel ${esc(c.id)} · ${c.v==='MV'?'20 kV':'0,4 kV'}</h2>
  <p class="note" style="margin-bottom:6px">${esc(N[c.a].name)} → ${esc(N[c.b].name)}</p>
  ${txt('type','Jenis kabel',c.type)}
  ${c.v==='LV'?num('cap','Kapasitas (kW)',c.cap||1,1,5000,1):''}
  ${chk('planned','Jalur rencana (belum ada kabel)',c.planned)}
  ${c.v==='MV'?chk('tie','Tie normally open (NO)',c.tie):''}
  <p class="note">Panjang <b data-out="len"></b></p>
  <p class="note" style="margin-top:6px">Tarik titik putih untuk menggeser belokan. Tarik titik transparan di tengah ruas untuk menambah belokan. Klik kanan atau klik dua kali pada titik putih untuk menghapusnya. Ujung kabel mengikuti node, jadi pindahkan gardu atau gedungnya untuk menggeser ujung.</p>
  <button data-act="del" class="danger">Hapus kabel</button>`;
 }else if(n.kind==='load'||n.kind==='gen'){
  const g=n.kind==='gen',fd=C.find(k=>k.b===id&&k.v==='LV');
  const tr=Object.keys(N).filter(k=>N[k].kind==='trafo').map(k=>[k,N[k].name]);
  box.innerHTML=`<h2>${g?'Pembangkit':'Gedung'} ${esc(id)}</h2>
  ${txt('name','Nama',n.name)}${llF(n)}
  ${g?num('kwp','Kapasitas (kWp)',n.kwp,1,100000,10):sel('prof','Jenis beban',Object.entries(PROF),n.prof)+num('peak','Beban puncak (kW)',n.peak,0,10000,5)}
  ${num('w','Lebar (m)',n.w,2,1000,1)}${num('d','Panjang (m)',n.d,2,1000,1)}${num('rot','Rotasi (°)',n.rot||0,-360,360,1)}
  ${num('fl','Jumlah lantai',n.fl,1,60,1)}${num('fh','Tinggi per lantai (m)',n.fh,1,30,.1)}
  <p class="note">Luas tapak <b data-out="area"></b> · luas total lantai <b data-out="tot"></b> · tinggi <b data-out="ht"></b></p>
  ${chk('planned','Rencana (belum dibangun)',n.planned)}
  ${sel('feeder','Disuplai dari',[['','(belum tersambung)'],...tr],fd?fd.a:'')}
  <p class="note">Tarik lingkaran biru di peta untuk memindahkan ${g?'pembangkit':'gedung'}. Menandai sebagai rencana juga mengubah kabel feedernya jadi rencana.</p>
  <button data-act="del" class="danger">Hapus ${g?'pembangkit':'gedung'}</button>`;
 }else if(n.kind==='trafo'){
  box.innerHTML=`<h2>Gardu ${esc(id)}</h2>
  ${txt('name','Nama',n.name)}${llF(n)}${txt('short','Label singkat',n.short||id)}
  ${num('kva','Rating (kVA)',n.kva,10,20000,10)}
  ${chk('planned','Rencana (belum dibangun)',n.planned)}
  <p class="note">Tarik lingkaran biru di peta untuk memindahkan gardu. Pakai + Kabel untuk menyambungkan ke gardu atau PLN lain.</p>
  <button data-act="del" class="danger">Hapus gardu</button>`;
 }else{
  box.innerHTML=`<h2>Incoming PLN ${esc(id)}</h2>${txt('name','Nama',n.name)}${llF(n)}${txt('short','Label singkat',n.short||'')}
  <p class="note">Tarik lingkaran biru di peta untuk memindahkan titik incoming.</p><button data-act="del" class="danger">Hapus incoming</button>`;
 }
 outs();
}
function outs(){
 const id=st.sel,c=id&&C.find(k=>k.id===id),n=id&&N[id];
 const set=(k,v)=>{const e=document.querySelector(`#editor [data-out="${k}"]`);if(e)e.textContent=v};
 if(c)set('len',fmt(c.len)+' m (estimasi dari garis di peta)');
 else if(n&&(n.kind==='load'||n.kind==='gen')){set('area',fmt(n.w*n.d)+' m²');set('tot',fmt(n.w*n.d*n.fl)+' m²');set('ht',fmt(n.fl*n.fh,1)+' m')}
 if(!c&&n)['lat','lng'].forEach(k=>{const i=document.querySelector(`#editor [data-k=${k}]`);if(i&&document.activeElement!==i)i.value=(k==='lat'?n.ll[1]:n.ll[0]).toFixed(6)});
}
$('editor').addEventListener('input',e=>{
 const t=e.target,k=t.dataset.k;if(!k||!st.sel)return;
 const id=st.sel,c=C.find(x=>x.id===id),o=c||N[id];if(!o)return;
 let v=t.type==='checkbox'?t.checked:t.type==='number'?parseFloat(t.value):t.value;
 if(t.type==='number'){if(!isFinite(v))return;const mn=parseFloat(t.min),mx=parseFloat(t.max);v=Math.min(mx,Math.max(mn,v))}
 if(k==='feeder'){
  const fd=C.find(x=>x.b===id&&x.v==='LV');
  if(!v){if(fd)C.splice(C.indexOf(fd),1)}
  else if(fd){fd.a=v;fd.m=[]}
  else C.push({id:newId('x'),a:v,b:id,v:'LV',cap:150,m:[],planned:o.planned?1:0,...(o.kind==='gen'?{gen:1}:{})});
 }else if(k==='planned'){
  o.planned=v?1:0;
  if(!c&&(o.kind==='load'||o.kind==='gen'))C.forEach(x=>{if(x.v==='LV'&&x.b===id)x.planned=o.planned});
 }else if(k==='tie'){o.tie=v?1:0;o.open=!!o.tie}
 else if(k==='lat'&&o.ll)o.ll[1]=v;
 else if(k==='lng'&&o.ll)o.ll[0]=v;
 else o[k]=v;
 rebuild();commit();outs();
});
$('editor').addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b||b.dataset.act!=='del')return;
 const id=st.sel,c=C.find(x=>x.id===id);
 if(c){if(confirm(`Hapus kabel ${id}?`))delCable(id)}
 else if(N[id]&&confirm(`Hapus ${N[id].name} dan semua kabel yang tersambung ke sana?`))delNode(id);
});

// ---- panels ----
function kpis(){
 const h=st.hist, past=h.find(x=>st.t-x.t<=15*60*1000)||h[0];
 const d=(v,pv)=>{if(!past)return '';const x=v-pv;return (x>=0?'▲ ':'▼ ')+fmt(Math.abs(x))+' kW / 15 mnt'};
 const share=S.load>1?Math.min(100,S.pv/S.load*100):0;
 const nAl=Object.keys(st.alarms).length;
 const items=[
  ['Beban kampus',fmt(S.load)+' kW',d(S.load,past&&past.load)],
  ['PLTS',fmt(S.pv)+' kW',d(S.pv,past&&past.pv)],
  [(S.grid<0?'Ekspor ke PLN':'Dari PLN')+` (${SRC.length} incoming)`,fmt(Math.abs(S.grid))+' kW',d(S.grid,past&&past.grid)],
  ['Porsi PLTS',fmt(share)+'%','dari beban saat ini'],
  ['Alarm aktif',String(nAl),nAl?'lihat daftar di bawah':'semua normal']];
 $('kpis').innerHTML=items.map(i=>`<div class="kpi"><span>${esc(i[0])}</span><b>${esc(i[1])}</b><i>${esc(i[2])}</i></div>`).join('');
 const st2=S.pvTrip?`PLTS trip karena jalurnya ke PLN terputus, seluruh beban ${fmt(S.load)} kW ditarik dari PLN.`:S.pv<5?`Tidak ada produksi PLTS sekarang, seluruh beban ${fmt(S.load)} kW ditarik dari PLN.`
  :S.grid<0?`PLTS menghasilkan lebih dari kebutuhan kampus, kelebihan ${fmt(-S.grid)} kW mengalir balik ke jaringan PLN.`
  :`PLTS menutup ${fmt(share)}% beban kampus saat ini, sisanya ${fmt(S.grid)} kW dari PLN.`;
 $('status').textContent=st2+(nAl?` Ada ${nAl} alarm aktif.`:'');
}
function alarms(){
 const now={};const add=(k,lv,msg)=>{now[k]={lv,msg}};
 live.forEach(c=>{const x=cableInfo(c);
  if(c.tie&&!c.open)add('o'+c.id,'warn',`Tie ${c.id} (${nm(c.a)}–${nm(c.b)}) tertutup, sedang manuver`);
  else if(c.open&&!c.tie)add('o'+c.id,'warn',`Breaker ${c.id} (${nm(c.a)} → ${nm(c.b)}) terbaca terbuka/trip`);
  else if(x.ener&&c.v==='LV'&&!c.gen&&x.l>1)add('l'+c.id,'crit',`Feeder ${N[c.b].name} beban lebih ${fmt(x.l*100)}%`);
  else if(x.ener&&c.v==='LV'&&!c.gen&&x.l>.85)add('l'+c.id,'warn',`Feeder ${N[c.b].name} mendekati batas, ${fmt(x.l*100)}%`);});
 Object.keys(N).filter(t=>N[t].kind==='trafo'&&!N[t].planned).forEach(t=>{if(S.on[t]){const l=trafoLoad(t);if(l>.85)add('t'+t,l>1?'crit':'warn',`Trafo ${nm(t)} terbebani ${fmt(l*100)}% dari ${N[t].kva} kVA`)}});
 const dead=Object.keys(N).filter(id=>N[id].kind==='load'&&!N[id].planned&&!S.on[id]);
 S.loops.forEach(id=>add('par'+id,'crit',`Incoming PLN terparalel lewat ${id}, cek sinkronisasi dan proteksi`));
 SRC.forEach(s=>{if(S.inc[s]<-5)add('exp'+s,'warn',`${nm(s)}: daya mengalir balik ${fmt(-S.inc[s])} kW ke PLN`)});
 if(dead.length)add('dead','crit',`Padam: ${dead.map(i=>N[i].name).join(', ')}`);
 if(S.pvTrip)add('pv','warn',`PLTS trip (anti-islanding), ${fmt(S.pvAvail-S.pv)} kW tidak tersalurkan`);
 for(const k in st.alarms)if(!now[k])delete st.alarms[k];
 for(const k in now){if(!st.alarms[k])st.alarms[k]={t:new Date(st.t)};Object.assign(st.alarms[k],now[k])}
 const list=Object.values(st.alarms).sort((a,b)=>(a.lv==='crit'?0:1)-(b.lv==='crit'?0:1)||a.t-b.t);
 $('alarms').innerHTML=list.length?list.map(a=>`<li><i class="dot" style="background:var(--${a.lv})"></i><span>${esc(a.msg)}</span><time>sejak ${esc(hm(a.t))}</time></li>`).join('')
  :'<li><i class="dot" style="background:var(--ok)"></i><span>Tidak ada alarm. Semua feeder dan trafo di bawah 85%.</span></li>';
}
const nm=x=>N[x]?(N[x].short||(N[x].kind==='trafo'?x:N[x].name)):x;
const hm=t=>String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0');
function detailMain(){
 const id=st.sel, box=$('detail');
 const c=C.find(k=>k.id===id);
 if(c){
  const x=cableInfo(c);
  const status=c.planned?'Rencana, kabel belum terpasang':c.open?(c.tie?'Normally open (tie)':'Breaker terbuka/trip'):x.ener?'Bertegangan':'Padam (hulu terputus)';
  const dir=x.p<-0.5?`${nm(c.b)} → ${nm(c.a)}`:`${nm(c.a)} → ${nm(c.b)}`;
  box.innerHTML=`<h2>Kabel ${esc(c.id)} · ${c.v==='MV'?'20 kV':'0,4 kV'}</h2>
  <dl><dt>Status</dt><dd>${esc(status)}</dd><dt>Ruas</dt><dd>${esc(N[c.a].name)} → ${esc(N[c.b].name)}</dd>
  <dt>Jenis (asumsi)</dt><dd>${esc(c.type)}</dd><dt>Panjang (estimasi)</dt><dd>${fmt(c.len)} m</dd><dt>Titik awal</dt><dd>${fmtLL(N[c.a].ll)}</dd><dt>Titik akhir</dt><dd>${fmtLL(N[c.b].ll)}</dd>
  ${c.planned?'':`<dt>Daya</dt><dd>${fmt(Math.abs(x.p),1)} kW</dd><dt>Arus</dt><dd>${fmt(x.i,1)} A</dd><dt>Arah aliran</dt><dd>${esc(dir)}</dd><dt>Kapasitas</dt><dd>${fmt(x.cap)} kW</dd>`}</dl>
  ${c.planned?'<p class="note">Jalur ini termasuk area yang belum punya kabel. Data rute dan ukuran kabelnya bisa diisi setelah survei.</p>':`<span class="note">Pembebanan ${fmt(x.l*100)}%</span><div class="meter"><div style="width:${Math.min(100,x.l*100)}%;background:${x.ener?col(x.l):OFF}"></div></div>
  ${x.ener?`<p class="note">Disuplai dari ${esc(nm(S.src[c.a]))}</p>`:''}<p class="note">Status breaker dibaca dari kontak bantu (monitoring saja). Tombol ini hanya simulasi what-if, tidak mengirim perintah ke breaker.</p>
  <button data-brk>${c.tie?(c.open?'Simulasikan tie ditutup':'Simulasikan tie dibuka lagi'):(c.open?'Kembalikan ke normal':'Simulasikan breaker trip')}</button>`}`;
  return;}
 const n=N[id];
 if(!n){box.innerHTML='<h2>Detail</h2><p class="note">Klik kabel, gardu, atau gedung di peta untuk melihat detailnya.</p>';return}
 let rows='',meter='';
 const dim=(n.kind==='load'||n.kind==='gen')?`<dt>Dimensi</dt><dd>${fmt(n.w)}×${fmt(n.d)} m, ${fmt(n.fl)} lantai</dd>`:'';
 if(n.planned){rows=`<dt>Status</dt><dd>Rencana</dd>`+(n.kva?`<dt>Kapasitas rencana</dt><dd>${n.kva} kVA</dd>`:'')+dim+(n.kind==='load'?`<dt>Beban puncak rencana</dt><dd>${fmt(n.peak)} kW</dd>`:'');}
 else if(n.kind==='pln'){const g=S.inc[id]||0;rows=`<dt>Tegangan</dt><dd>20 kV</dd><dt>${g<0?'Ekspor':'Impor'}</dt><dd>${fmt(Math.abs(g),1)} kW</dd><dt>Arus</dt><dd>${fmt(amp(g,20000),1)} A</dd><dt>Porsi dari total PLN</dt><dd>${S.grid>1?fmt(Math.max(0,g)/S.grid*100):0}%</dd>`;}
 else if(n.kind==='trafo'){const l=trafoLoad(id);rows=`<dt>Status</dt><dd>${S.on[id]?'Bertegangan':'Padam'}</dd><dt>Rating</dt><dd>${n.kva} kVA, 20/0,4 kV</dd><dt>Beban</dt><dd>${fmt(l*n.kva,1)} kVA</dd>`;
  meter=`<span class="note">Pembebanan ${fmt(l*100)}%</span><div class="meter"><div style="width:${Math.min(100,l*100)}%;background:${col(l)}"></div></div>`;}
 else if(n.kind==='gen'){const o=S.on[id]?-S.P[id]:0;rows=`<dt>Status</dt><dd>${S.on[id]?'Terhubung':'Trip'}</dd><dt>Kapasitas</dt><dd>${fmt(n.kwp)} kWp</dd><dt>Output</dt><dd>${fmt(o,1)} kW</dd><dt>Faktor awan (simulasi)</dt><dd>${fmt(st.cloud*100)}%</dd>`+dim;}
 else{const p=S.on[id]?S.P[id]:0;rows=`<dt>Status</dt><dd>${S.on[id]?'Bertegangan':'Padam'}</dd><dt>Jenis</dt><dd>${esc(PROF[n.prof]||n.prof)}</dd><dt>Daya</dt><dd>${fmt(p,1)} kW</dd><dt>Arus</dt><dd>${fmt(amp(p,400),1)} A</dd><dt>Beban puncak (asumsi)</dt><dd>${fmt(n.peak)} kW</dd>${dim}<dt>Sumber data</dt><dd>${id in st.ovr?'Input manual':'Simulasi'}</dd>`;}
 const cs=fmtLL(n.ll),hgt=(n.kind==='load'||n.kind==='gen')?`<dt>Tinggi bangunan</dt><dd>${fmt(n.fl*n.fh,1)} m</dd>`:'';
 box.innerHTML=`<h2>${esc(n.name)}</h2><dl>${rows}${hgt}<dt>Koordinat</dt><dd>${esc(cs)}</dd></dl>
 <p class="coord"><button data-copy="${esc(cs)}">Salin koordinat</button> <a href="https://www.google.com/maps?q=${n.ll[1].toFixed(6)},${n.ll[0].toFixed(6)}" target="_blank" rel="noopener noreferrer">Buka di Google Maps</a></p>
 <p class="note" style="margin-top:4px">Lintang, bujur (WGS84). Posisi masih ilustratif sampai disurvei.</p>${meter}<p class="note">Klik kabel di peta untuk melihat status breaker-nya.</p>`;
}
// pengunjung: detail item muncul langsung di atas peta; kartu di bawah peta tetap diperbarui
function detail(){
 detailMain();
 const info=$('info');
 if(st.edit||!st.sel||(!N[st.sel]&&!C.find(c=>c.id===st.sel))){info.hidden=true;info.innerHTML='';return}
 info.hidden=false;
 info.innerHTML='<button class="x" data-close aria-label="Tutup detail">×</button>'+$('detail').innerHTML;
}
async function copyText(t){
 try{await navigator.clipboard.writeText(t);return true}catch(e){
  try{const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();const ok=document.execCommand('copy');a.remove();return ok}catch(x){return false}}
}
document.addEventListener('click',e=>{
 const cp=e.target.closest('[data-copy]');
 if(cp){copyText(cp.dataset.copy).then(ok=>msg(ok?'Koordinat tersalin: '+cp.dataset.copy:'Gagal menyalin koordinat.'));return}
 if(e.target.closest('[data-close]')){select(null);return}
 if(e.target.closest('[data-brk]')){const c=C.find(k=>k.id===st.sel);if(c){c.open=!c.open;tick(0)}}
});
function select(id){st.sel=id;setSelFilter();detail();editor();outs();showHandles()}

function trend(){
 const s=$('trend'),W=s.clientWidth,H=s.clientHeight,h=st.hist;if(!W||h.length<2){s.innerHTML='';return}
 const pad={l:W<520?6:44,r:8,t:10,b:W<520?8:22};
 const vals=h.flatMap(x=>[x.load,x.pv,x.grid]);let lo=Math.min(0,...vals),hi=Math.max(100,...vals)*1.08;
 const t0=+h[0].t,t1=+h[h.length-1].t||t0+1;
 const X=t=>pad.l+(W-pad.l-pad.r)*(t-t0)/Math.max(1,t1-t0),Y=v=>pad.t+(H-pad.t-pad.b)*(1-(v-lo)/(hi-lo));
 const line=k=>h.map((x,i)=>(i?'L':'M')+X(+x.t).toFixed(1)+' '+Y(x[k]).toFixed(1)).join('');
 let ax='';
 if(W>=520){const step=hi>800?400:200;for(let v=Math.ceil(lo/step)*step;v<=hi;v+=step)ax+=`<line x1="${pad.l}" x2="${W-pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${pad.l-6}" y="${Y(v)+4}" text-anchor="end" font-size="12" fill="var(--mute)">${v}</text>`;
  ax+=`<text x="${pad.l}" y="${H-4}" font-size="12" fill="var(--mute)">${esc(hm(h[0].t))}</text><text x="${W-pad.r}" y="${H-4}" font-size="12" fill="var(--mute)" text-anchor="end">${esc(hm(h[h.length-1].t))}</text><text x="${pad.l+4}" y="${pad.t+10}" font-size="12" fill="var(--mute)">kW</text>`}
 ax+=`<line x1="${pad.l}" x2="${W-pad.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--mute)" stroke-width=".8"/>`;
 s.innerHTML=ax+`<path d="${line('grid')}" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="5 4"/><path d="${line('pv')}" fill="none" stroke="var(--sun)" stroke-width="2.4"/><path d="${line('load')}" fill="none" stroke="var(--ink)" stroke-width="2.4"/>`;
}
const trendRO=new ResizeObserver(trend);trendRO.observe($('trend'));

function coverage(){
 const a=C.filter(c=>!c.planned).reduce((s,c)=>s+c.len,0),b=C.filter(c=>c.planned).reduce((s,c)=>s+c.len,0),p=(a+b)?a/(a+b)*100:0;
 $('covText').textContent=`${fmt(p)}% jalur sudah berkabel: ${fmt(a/1000,1)} km terpasang, ${fmt(b/1000,1)} km rencana.`;
 $('covBar').style.width=p+'%';
 $('covNote').textContent='Panjang diukur dari garis di peta. Setelah jalur asli dipetakan (misalnya dari as-built drawing atau survei GPS), angka ini akan akurat.';
}
function clock(){const days=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];$('clock').textContent=`${days[st.t.getDay()]} ${hm(st.t)}`;$('hour').value=st.t.getHours()}
function tick(dt){
 if(dt)step(dt);S=solve();
 const last=st.hist[st.hist.length-1];
 if(!last||st.t-last.t>=Math.max(60000,st.speed*1000)){st.hist.push({t:new Date(st.t),load:S.load,pv:S.pv,grid:S.grid});if(st.hist.length>360)st.hist.shift()}
 paint();alarms();kpis();detail();clock();trend();coverage();
}
function warm(){const save=st.t;st.t=new Date(save.getTime()-6*3600*1000);for(let i=0;i<72;i++){step(300);S=solve();st.hist.push({t:new Date(st.t),load:S.load,pv:S.pv,grid:S.grid})}}

// ---- controls ----
const setPressed=(g,attr,val)=>g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[attr]===String(val))));
$('speed').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;st.speed=+b.dataset.s;setPressed($('speed'),'s',st.speed)});
$('day').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const want=b.dataset.d;const wd=[1,2,3,4,5].includes(st.t.getDay());
 if((want==='kerja')!==wd){const t=new Date(st.t);t.setDate(t.getDate()+(want==='kerja'?-3:3));st.t=t;st.hist=[]}
 setPressed($('day'),'d',want);tick(0)});
$('play').addEventListener('click',()=>{st.run=!st.run;$('play').textContent=st.run?'Jeda':'Lanjut';$('play').setAttribute('aria-label',st.run?'Jeda simulasi':'Lanjutkan simulasi')});
$('hour').addEventListener('input',e=>{const t=new Date(st.t);t.setHours(+e.target.value,0,0,0);st.t=t;st.hist=[];tick(0)});
$('reset').addEventListener('click',()=>{live.forEach(c=>c.open=!!c.tie);tick(0)});
$('apply').addEventListener('click',()=>{const m=$('ovrMsg');try{const o=JSON.parse($('ovr').value);if(!o||typeof o!=='object'||Array.isArray(o))throw new Error('Harus berupa objek JSON');
 const next={},bad=[];for(const k in o){const v=Number(o[k]);if(N[k]&&N[k].kind==='load'&&!N[k].planned&&isFinite(v)&&v>=0)next[k]=v;else bad.push(k)}
 st.ovr=next;m.textContent=`${Object.keys(next).length} beban diganti`+(bad.length?`, diabaikan: ${bad.join(', ')}`:'');tick(0)}catch(err){m.textContent='JSON tidak valid: '+err.message}});
$('clear').addEventListener('click',()=>{st.ovr={};$('ovrMsg').textContent='Kembali ke simulasi';tick(0)});

function setEdit(on){
 if(on&&!st.admin)return;
 st.edit=on;$('editBtn').setAttribute('aria-pressed',on);$('tools').hidden=!on;
 if(!on){setTool(null);st.tool=null}
 msg(on?'Mode edit aktif. Pilih sesuatu di peta atau tambah dengan tombol +.':'');
 editor();outs();showHandles();
}
$('editBtn').addEventListener('click',()=>setEdit(!st.edit));

// ---- akun admin ----
function setAdmin(on){
 st.admin=on;document.body.classList.toggle('is-admin',on);
 $('loginBtn').hidden=on||!st.api;$('logoutBtn').hidden=!on;
 if(!on&&st.edit)setEdit(false);
}
const postJSON=(url,body)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(body||{})});
$('loginBtn').addEventListener('click',()=>{$('lgErr').textContent='';$('lgPass').value='';$('loginDlg').showModal();$('lgUser').focus()});
$('lgCancel').addEventListener('click',()=>$('loginDlg').close());
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();const err=$('lgErr'),go=$('lgGo');err.textContent='';go.disabled=true;
 try{
  const r=await postJSON('api/login',{username:$('lgUser').value,password:$('lgPass').value});
  const j=await r.json().catch(()=>({}));
  if(r.ok){$('lgPass').value='';$('loginDlg').close();setAdmin(true);smsg('Masuk sebagai admin.')}
  else err.textContent=j.error||'Gagal masuk.';
 }catch(x){err.textContent='Server tidak terjangkau.'}
 go.disabled=false;
});
$('logoutBtn').addEventListener('click',async()=>{try{await postJSON('api/logout')}catch(e){}setAdmin(false);smsg('')});
setInterval(async()=>{ // pengunjung dan admin yang tidak sedang mengedit ikut melihat perubahan terbaru
 if(!st.api||dirty||saving||(st.admin&&st.edit))return;
 try{const r=await fetch('api/model',{cache:'no-store'});if(!r.ok)return;const j=await r.json();
  if((j.rev|0)!==st.rev){const m=validModel(j);if(m){st.rev=j.rev|0;setModel(m);st.alarms={};select(st.sel);tick(0)}}}catch(e){}
},20000);
$('tBld').addEventListener('click',()=>setTool('bld'));
$('tTr').addEventListener('click',()=>setTool('trafo'));
$('tCab').addEventListener('click',()=>setTool('cable'));
addEventListener('keydown',e=>{if(e.key==='Escape'&&st.tool)setTool(null)});
$('base').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!ready)return;
 satLayer.show=b.dataset.b==='sat';osmLayer.show=b.dataset.b==='osm';setPressed($('base'),'b',b.dataset.b)});
$('view').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!ready)return;
 setTilt(b.dataset.p!=='0');setPressed($('view'),'p',b.dataset.p)});
$('fitBtn').addEventListener('click',()=>{if(ready)fitAll()});

// ---- data: ekspor, impor, kalibrasi ----
const dmsg=t=>{$('dataMsg').textContent=t};
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
$('expJson').addEventListener('click',()=>{download('itera-jaringan.json',JSON.stringify(dumpModel(),null,1),'application/json');dmsg('JSON diunduh.')});
$('expGeo').addEventListener('click',()=>{
 const f=[...C.map(c=>({type:'Feature',properties:{id:c.id,kind:'cable',from:c.a,to:c.b,voltage:c.v==='MV'?'20 kV':'0.4 kV',type:c.type,planned:!!c.planned,tie:!!c.tie,length_m:c.len},geometry:{type:'LineString',coordinates:cpts(c)}})),
  ...Object.keys(N).map(id=>{const n=N[id],p={id,...n};delete p.ll;return {type:'Feature',properties:p,geometry:{type:'Point',coordinates:n.ll}}})];
 download('itera-jaringan.geojson',JSON.stringify(FC(f),null,1),'application/geo+json');dmsg('GeoJSON diunduh.')});
$('impBtn').addEventListener('click',()=>{if(st.admin)$('impFile').click()});
$('impFile').addEventListener('change',e=>{
 const f=e.target.files[0];e.target.value='';if(!f||!st.admin)return;
 f.text().then(t=>{const m=validModel(JSON.parse(t));if(!m)throw new Error('format tidak dikenali');
  setModel(m);save();st.alarms={};select(st.sel);fitAll();tick(0);dmsg(`Diimpor: ${Object.keys(N).length} node, ${C.length} kabel.`)}).catch(err=>dmsg('Gagal impor: '+err.message));
});
$('rstData').addEventListener('click',()=>{
 if(!st.admin||!confirm('Kembalikan semua node dan kabel ke data bawaan? Data yang tersimpan di server akan diganti.'))return;
 st.ovr={};st.alarms={};setModel(defaultModel());st.sel='lGKU1';save();select(st.sel);fitAll();tick(0);dmsg('Data bawaan dikembalikan.')});
function xform(dE,dN,rot,sc){
 const ids=Object.keys(N);if(!ids.length)return;
 const cx=ids.reduce((a,k)=>a+N[k].ll[0],0)/ids.length,cy=ids.reduce((a,k)=>a+N[k].ll[1],0)/ids.length;
 const r=rot*Math.PI/180,cs=Math.cos(r),sn=Math.sin(r);
 const tf=p=>{const x=(p[0]-cx)*MLNG*sc,y=(p[1]-cy)*MLAT*sc;return [cx+((x*cs+y*sn)+dE)/MLNG,cy+((-x*sn+y*cs)+dN)/MLAT]};
 ids.forEach(k=>{const n=N[k];n.ll=tf(n.ll);if(n.w){n.rot=(((n.rot||0)+rot)%360);n.w*=sc;n.d*=sc}});
 C.forEach(c=>{c.m=(c.m||[]).map(tf)});
}
document.querySelector('.nudge').addEventListener('click',e=>{
 const b=e.target.closest('[data-n]');if(!b||!st.admin)return;
 const [x,y,r,s]=b.dataset.n.split(',').map(Number),m=Math.max(1,+$('stepM').value||25),a=Math.max(.1,+$('stepR').value||2);
 xform(x*m,y*m,r*a,s===0?1:s===1?1:s===2?1.05:1/1.05);
 rebuild();commit();showHandles();
});

// ---- init ----
async function boot(){
 let m=null;
 try{
  const r=await fetch('api/model',{cache:'no-store'});
  if((r.headers.get('content-type')||'').includes('json')){
   st.api=true;
   if(r.ok){const j=await r.json();m=validModel(j);st.rev=j.rev|0}
   try{const me=await (await fetch('api/me',{cache:'no-store',credentials:'same-origin'})).json();setAdmin(!!me.admin)}catch(e){}
  }
 }catch(e){}
 if(!st.api){setAdmin(false);smsg('Mode lihat saja: server tidak terdeteksi, memakai data bawaan.')}
 setModel(m||defaultModel());
 setPressed($('speed'),'s',st.speed);setPressed($('day'),'d','kerja');setPressed($('base'),'b','sat');setPressed($('view'),'p','55');
warm();coverage();S=solve();detail();
initMap();
setInterval(()=>{if(st.run)tick(st.speed)},1000);
}
boot();
}
