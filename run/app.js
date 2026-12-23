{
const V='48',$=i=>document.getElementById(i),B=document.body.classList;
// Allt sparas bara på telefonen
const db=new Promise(ok=>{try{const q=indexedDB.open('run',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)}catch{ok(null)}});
const las_=async k=>{const d=await db;if(!d)return;return new Promise(ok=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>ok()})},skriv_=async(k,v)=>{const d=await db;if(!d)return false;return new Promise(ok=>{try{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>ok(true);t.onerror=t.onabort=()=>ok(false)}catch{ok(false)}})};
// Allt krypteras med AES-256. Nyckeln skapas på telefonen och kan aldrig läsas ut ur den.
// Den används först när den gått att läsa tillbaka efter en omstart, så att inget kan låsas in av misstag.
const nyckel=(async()=>{try{if(!self.crypto||!crypto.subtle)return null;const n=await las_('nyckel');if(n)return n;await skriv_('nyckel',await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']))}catch{}return null})();
let ko=Promise.resolve();
const kv={async get(k){const v=await las_(k),n=await nyckel;if(v&&v.iv&&v.c){if(!n)return;try{return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv,additionalData:new TextEncoder().encode(k)},n,v.c)))}catch{return}}if(n&&v!==undefined)kv.set(k,v);return v},
 set(k,v){const t=v===undefined?'null':JSON.stringify(v),p=ko.then(async()=>{const n=await nyckel;if(!n)return skriv_(k,JSON.parse(t));const iv=crypto.getRandomValues(new Uint8Array(12));return skriv_(k,{iv,c:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(k)},n,new TextEncoder().encode(t))})}).catch(()=>false);ko=p;return p}};
// Visas appen inuti någon annans sida ska den inte göra något alls
if(top!==self)throw document.body.textContent='';
const W={feel:[['land','i naturen'],['vatten','längs vattnet'],['grus','på grus'],['asfalt','på asfalt'],['backigt','med backar'],['upplyst','där det är upplyst'],['skog','i skogen'],['tyst','där det är tyst'],['led','längs leder']]};
// Sex val som gör skillnad. Ritade på samma rutnät som övriga ikoner.
const TYPER=[['grus','Grus','<g fill="currentColor" stroke="none"><circle cx="12" cy="6.200" r="1.900"/><circle cx="7" cy="11.800" r="1.900"/><circle cx="16.800" cy="11.400" r="1.900"/><circle cx="12" cy="16.800" r="1.900"/><circle cx="4.600" cy="18.200" r="1.500"/><circle cx="19.300" cy="17.800" r="1.500"/></g>'],['land','Natur','<path d="M12 3.200L6.700 10h2.800l-4.300 6h13.600l-4.300-6h2.800zM12 16v4.800"/>'],['vatten','Vatten','<path d="M3.200 7.500c2.200-2 4.400-2 6.600 0s4.400 2 6.600 0c1.500-1.400 3-1.700 4.400-1.100M3.200 13c2.200-2 4.400-2 6.600 0s4.400 2 6.600 0c1.500-1.400 3-1.700 4.400-1.100M3.200 18.500c2.200-2 4.400-2 6.600 0s4.400 2 6.600 0c1.500-1.400 3-1.700 4.400-1.100"/>'],['asfalt','Asfalt','<path d="M8.300 3.800L4 20.200M15.700 3.800L20 20.200M12 4.200v2.600M12 10.600v3M12 17.400v2.800"/>'],['backigt','Backigt','<path d="M2.800 18.800L9.300 7.400l4.100 7.100 2.700-4.400 5.100 8.700z"/>'],['upplyst','Upplyst','<path d="M8.900 15.600a6.200 6.200 0 1 1 6.200 0v2H8.900zM9.800 20.600h4.400"/>']];
const DROPPE='<svg viewBox="0 0 24 24"><path d="M12 3.400c2.600 3.700 5 6.500 5 9.700a5 5 0 0 1-10 0c0-3.200 2.400-6 5-9.700z" fill="#fff"/></svg>';
const word=(k,v)=>(W[k].find(x=>x[0]==v)||W[k][0])[1],num=k=>k.toFixed(1).replace('.',',')+' km';
let sel={pass:'lugnt',km:10,feel:'grus',streets:'nya'},keys=[],saved=[],logg=[];
let start=null,manual=false,me=null,routes=[],cur=0,editing=false,running=0,job=0,marks=[],eds=[],ready=false,busy=false,touched=0,lock=null,guess=false,fixAt=0,denied=false,fresh=true,angra=0;
// Appen på hemskärmen: ligger kartan under statusraden ska den fylla hela skärmen, annars exakt den yta som finns
const hemma=()=>navigator.standalone===true||matchMedia('(display-mode:standalone)').matches;
// iPhone uppger ibland en för kort höjd här, och marginalen upptill kan dyka upp först en stund efter start. Därför mäts det om.
const hojden=()=>{const b=document.body,h=document.documentElement,full=hemma()&&$('matt').offsetHeight>20&&window.innerWidth<window.innerHeight,v=full?Math.max(window.innerHeight,screen.height)+'px':'',nytt=b.style.height!==v;b.style.height=h.style.height=v;b.style.bottom=full?'auto':'';b.style.position=full?'absolute':'';if(full)scrollTo(0,0);return nytt};
const HH=()=>document.body.offsetHeight||window.innerHeight;hojden();
// Panelen: 0 = bara en rad, 1 = halva, 2 = hela. Dra, eller tryck på handtaget.
const S=$('sheet');let step=1,vis=0;
const luft=()=>parseFloat(getComputedStyle($('body')).paddingBottom)-24>4?20:14;
const topp_=()=>$('matt').offsetHeight;
const stops=()=>{const H=HH(),rad=$('info').textContent&&!running?22:0,g0=running?72:64+rad,g=running?70:90+rad-(valjer?12:0),b=$('body'),mid=$(running?'ask':valjer?'ny':'plan').offsetHeight,safe=parseFloat(getComputedStyle(b).paddingBottom)-24;return[g0+luft(),Math.min(H*.72,g+8+mid+safe*.6),H*.9]};
const put=(v,snap)=>{vis=v;S.classList.toggle('snap',!!snap);B.toggle('snapv',!!snap);{const p=Math.max(0,Math.min(1,(v-stops()[0])/90)),g=14*(1-p);S.style.setProperty('--rad',($('info').textContent&&!running?22:0)+'px');S.style.setProperty('--p',running?1:p);{const a=stops(),k=(x,y)=>Math.max(0,Math.min(1,(v-x)/Math.max(1,y-x)));S.style.setProperty('--q',k(a[0],a[1]).toFixed(3));S.style.setProperty('--r',(running?k(a[0],a[1]):k(a[1],a[2])).toFixed(3))}S.style.left=S.style.right=g+'px';S.style.height=(p<1?v-luft()*(1-p):HH()*.9+2)+'px';S.style.borderRadius=p<1?(running?'36px':'32px'):'32px 32px 0 0'}S.style.transform=`translateY(${HH()-v}px)`;$('body').style.opacity=step===0||snap===undefined?Math.max(0,Math.min(1,(v-stops()[0])/110)):1;$('rest').style.opacity=Math.max(0,Math.min(1,(v-stops()[1])/70));document.documentElement.style.setProperty('--v',Math.min(v,HH()*.68)+'px')};
// Allt i panelen fylls i förväg, så att inget dyker upp medan man drar
$('body').addEventListener('scroll',()=>$('body').classList.toggle('rullad',$('body').scrollTop>2),{passive:true});
let fyT=0;const fyll=()=>{clearTimeout(fyT);fyT=setTimeout(()=>{if(running)return;fakta()},60)};
const to=(n,refit)=>{if(running)n=Math.min(n,1);step=n;B.toggle('full',n===2);B.toggle('half',n===1);if(n<2)$('body').scrollTop=0,$('body').classList.remove('rullad');put(stops()[n],true);if(refit&&routes[cur]&&n<2&&!running)fit(routes[cur])};
{let d=null;const down=(y,t,x=0)=>{const inBody=$('body').contains(t);if(step===2&&inBody&&$('body').scrollTop>0)return;d={x,cards:$('cards').contains(t)||$('linjal').contains(t),y,v:vis,t0:performance.now(),t:performance.now(),ly:y,s:0,on:false,inBody}},
 move=(y,e,x=0)=>{if(!d)return;if(d.cards&&!d.on&&Math.abs(x-d.x)>6&&Math.abs(x-d.x)>Math.abs(y-d.y)){d=null;return}const k=d.y-y;if(!d.on){if(Math.abs(k)<8)return;if(step===2&&d.inBody&&k>0){d=null;return}d.on=true}if(e.cancelable)e.preventDefault();const n=performance.now();d.s=.6*d.s+.4*(d.ly-y)/Math.max(1,n-d.t);d.t=n;d.ly=y;const a=stops();put(Math.max(a[0]-10,Math.min((running||valjer?a[1]:a[2])+10,d.v+k)))},
 up=()=>{if(!d)return;const g=d;d=null;if(!g.on)return;const a=stops(),T=performance.now()-g.t0;if(T<300)g.s=(g.y-g.ly)/T;let n=a.reduce((b,x,i)=>Math.abs(x-vis)<Math.abs(a[b]-vis)?i:b,0);if(Math.abs(g.s)>.35){const over=a.filter(x=>x>vis+4).length,under=a.filter(x=>x<vis-4).length;n=g.s>0?(over?3-over:2):(under?under-1:0)}S.dataset.drag=Date.now();if(running||valjer)n=Math.min(n,1);if(valjer&&n!==1)nyRunda(false,n);else to(n,n!==step)};
 S.addEventListener('touchstart',e=>e.touches.length===1&&down(e.touches[0].clientY,e.target,e.touches[0].clientX),{passive:true});S.addEventListener('touchmove',e=>move(e.touches[0].clientY,e,e.touches[0].clientX),{passive:false});S.addEventListener('touchend',up);S.addEventListener('touchcancel',up);
 S.addEventListener('mousedown',e=>down(e.clientY,e.target));addEventListener('mousemove',e=>move(e.clientY,e));addEventListener('mouseup',up);
 S.addEventListener('click',e=>{if(Date.now()-(S.dataset.drag||0)<80){e.stopPropagation();e.preventDefault()}},true);
 $('grip').onclick=()=>running?to(step?0:1):valjer?nyRunda(false):to(step===2?0:step+1,true);const matom=()=>{if(hojden()){map.resize();to(step);if(routes[cur]&&!running&&step<2)fit(routes[cur])}};addEventListener('resize',()=>{hojden();map.resize();to(step)});for(const t of [0,60,250,700,1500,3000])setTimeout(matom,t);for(const n of ['pageshow','focus','orientationchange'])addEventListener(n,()=>{matom();setTimeout(matom,400)});document.addEventListener('visibilitychange',()=>setTimeout(matom,200))}
// Dra i linjalen eller tryck på en ruta. Rundorna räknas om direkt.
const KMIN=3,KMAX=20,STEG=24;let sokT=0,drarL=false;
// Strecket tonas bort bara när det ligger under nålen
const under=()=>{const x=$('linjal').scrollLeft,n=Math.round(x/STEG),K=$('skala').children;for(let i=0;i<K.length;i++)K[i].classList.toggle('und',i===n&&Math.abs(x-n*STEG)<5)};
const showSel=()=>{for(const b of $('typer').children)b.setAttribute('aria-pressed',b.dataset.k===sel.feel);{const K=$('skala').children;for(let i=0;i<K.length;i++)K[i].classList.toggle('nu',i===sel.km-KMIN)}$('linjal').setAttribute('aria-valuenow',sel.km);$('linjal').setAttribute('aria-valuetext',sel.km+' km')},
 rulla=mjuk=>$('linjal').scrollTo({left:(sel.km-KMIN)*STEG,behavior:mjuk?'smooth':'auto'}),sok=ms=>{clearTimeout(sokT);sokT=setTimeout(()=>{if(me&&!manual)start=me;ask()},ms)};
{const K=$('skala');for(let k=KMIN;k<=KMAX;k++){const t=document.createElement('i');t.className=k%5?'':'fem';if(k%5===0||k===KMIN)t.dataset.t=k;K.append(t)}
 for(const [k,n,p] of TYPER){const b=document.createElement('button');b.dataset.k=k;b.style.setProperty('--i',$('typer').children.length);b.innerHTML=`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg><span>${n}</span>`;b.onclick=()=>{if(sel.feel===k)return;sel={...sel,feel:k};showSel();sok(0)};$('typer').append(b)}
 const L=$('linjal');let sokt=0;L.addEventListener('scroll',()=>{under();if(!valjer)return;const k=Math.max(KMIN,Math.min(KMAX,Math.round(L.scrollLeft/STEG)+KMIN));if(k!==sel.km){sel={...sel,km:k};showSel();visaKm();sokt=1}if(sokt){clearTimeout(sokT);sokT=setTimeout(()=>{sokt=0;sok(0)},320)}},{passive:true});
 L.onkeydown=e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(d){e.preventDefault();L.scrollBy({left:d*STEG})}}}
const visaKm=()=>say(sel.km+' km','',true);
// Tryck på sträckan för att välja längd och typ, bocken när du är klar
let valjer=false;
const textRuta=()=>{const g=document.createRange();g.selectNodeContents($('len'));return g.getBoundingClientRect()};
function nyRunda(pa,steg=1){const f0=textRuta();valjer=pa;B.toggle('valjer',pa);$('ny').hidden=!pa;$('plan').hidden=$('rest').hidden=pa;near();if(pa){visaKm();showSel();rulla();under()}else if(busy)letar();else if(routes[cur])draw();to(steg);const f1=textRuta(),dx=f0.left+f0.width/2-f1.left-f1.width/2;if(f0.width&&f1.width&&Math.abs(dx)>2)rors($('len'),[{transform:`translateX(${dx}px)`},{transform:'none'}],{duration:500})}
document.querySelector('#peek .t').onclick=()=>{if(running||busy||valjer||editing||vald>=0||!routes.length||!$('len').className)return;legend(false);nyRunda(true)};
$('klarv').onclick=()=>nyRunda(false);
const keep=()=>kv.set('state',{v:V,stoppad,sel,start,manual,routes,cur,running,at:Date.now()});
const worker=new Worker('worker.js?v='+V);
const map=new maplibregl.Map({container:'map',style:KARTA,center:[16.3665,56.664],zoom:12.5,attributionControl:false,dragRotate:true,pitchWithRotate:false,maxPitch:0});
window._map=map;
const empty={type:'FeatureCollection',features:[]};
map.on('style.load',()=>{
 const under=map.getLayer('gatunamn')?'gatunamn':undefined,L={'line-join':'round','line-cap':'round'};
 map.addSource('grus',{type:'geojson',data:empty,tolerance:.6});map.addSource('leder',{type:'geojson',data:empty,tolerance:.5});
 map.addLayer({id:'grus',type:'line',source:'grus',minzoom:11,maxzoom:14,layout:L,paint:{'line-color':'#94602f','line-width':['interpolate',['linear'],['zoom'],11,.6,14,1.5]}},under);
 map.addLayer({id:'grus2',type:'line',source:'grus',minzoom:14,filter:['==',['get','bred'],1],layout:L,paint:{'line-color':'#c79a6b','line-width':['interpolate',['linear'],['zoom'],14,1.6,17,8]}},under);
 const lw=(a,b,c)=>['interpolate',['linear'],['zoom'],10,a,13,b,16,c],col=['match',['get','t'],...Object.entries(LEDER).flat(),'#17724a'];
 map.addLayer({id:'led0',type:'line',source:'leder',layout:L,paint:{'line-color':'#fff','line-opacity':.9,'line-width':lw(3,5,8.5)}},under);
 map.addLayer({id:'led1',type:'line',source:'leder',layout:L,paint:{'line-color':col,'line-width':lw(1.6,2.8,5)}},under);
 map.addLayer({id:'ledV',type:'line',source:'leder',filter:['==',['get','i'],-1],layout:L,paint:{'line-color':col,'line-width':lw(4,7,11)}},under);
 map.addSource('gamla',{type:'geojson',data:empty});map.addLayer({id:'gamla',type:'line',source:'gamla',layout:{...L,visibility:'none'},paint:{'line-color':'#cbc7c0','line-width':['interpolate',['linear'],['zoom'],11,2.5,15,6]}},'led0');
 map.addSource('rt',{type:'geojson',data:empty,lineMetrics:true});
 map.addLayer({id:'rt0',type:'line',source:'rt',layout:L,paint:{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],11,8.5,15,12]}},under);
 map.addLayer({id:'rt1',type:'line',source:'rt',layout:L,paint:{'line-color':ACC,'line-width':['interpolate',['linear'],['zoom'],11,5,15,8]}},under);
 const c=document.createElement('canvas');c.width=c.height=48;const x=c.getContext('2d');x.lineCap=x.lineJoin='round';x.lineWidth=6;x.strokeStyle='#fff';x.beginPath();x.moveTo(19,14.5);x.lineTo(28.5,24);x.lineTo(19,33.5);x.stroke();
 map.addImage('pil',x.getImageData(0,0,48,48),{pixelRatio:2});
 map.addSource('ledp',{type:'geojson',data:empty});map.addLayer({id:'ledp',type:'symbol',source:'ledp',minzoom:11,maxzoom:13.6,layout:{'text-field':['get','n'],'text-font':['Noto Sans Bold'],'text-size':13,'text-anchor':'center','text-justify':'center','text-max-width':9,'text-padding':8},paint:{'text-color':col,'text-halo-color':'#fff','text-halo-width':2}});
 map.addLayer({id:'lednamn',type:'symbol',source:'leder',minzoom:13.6,filter:['!=',['get','n'],''],layout:{'symbol-placement':'line','symbol-spacing':260,'text-field':['get','n'],'text-font':['Noto Sans Bold'],'text-size':13,'text-rotation-alignment':'viewport','text-pitch-alignment':'viewport','text-max-width':9},paint:{'text-color':col,'text-halo-color':'#fff','text-halo-width':2}});
 map.addSource('rtg',{type:'geojson',data:empty});map.addLayer({id:'rtg',type:'line',source:'rtg',layout:L,paint:{'line-color':'#ffc2b1','line-width':['interpolate',['linear'],['zoom'],11,5,15,8]}},under);
 map.addLayer({id:'pil',type:'symbol',source:'rt',layout:{'symbol-placement':'line','symbol-spacing':['interpolate',['linear'],['zoom'],11,64,15,44],'icon-size':['interpolate',['linear'],['zoom'],11,.55,13,.7,15,1],'icon-image':'pil','icon-allow-overlap':true,'icon-ignore-placement':true,'icon-rotation-alignment':'map'}});
 map.once('idle',()=>{const a=document.querySelector('.maplibregl-ctrl-attrib');a&&(a.classList.remove('maplibregl-compact-show'),a.removeAttribute('open'))});
 map.addImage('vat',RANDER,{pixelRatio:2});try{hojdkurvor(map)}catch(e){console.log('höjd',''+e)}
 ready=true;gamla();ritaLeder();ritaPlatser();grus();draw(!running);if(running)follow(true)});map.on('styleimagemissing',()=>{});
const lugnt=matchMedia('(prefers-reduced-motion:reduce)');
const el=(c,t='')=>{const d=document.createElement('div');d.className=c;d.textContent=t;return d};
const startM=new maplibregl.Marker({subpixelPositioning:true,element:el('st','Start'),draggable:true,anchor:'bottom',offset:[0,-15]});
startM.on('dragend',()=>{const p=startM.getLngLat();start=[p.lng,p.lat];manual=true;ask()});
const meM=new maplibregl.Marker({subpixelPositioning:true,element:el('me')});meM.getElement().style.zIndex=4;
const MJUK='cubic-bezier(.32,.72,0,1)',rors=(e,k,o)=>{if(!lugnt.matches&&e.animate)e.animate(k,{easing:MJUK,...o})};
const satt=m=>{if(!m._map)m.addTo(map)};let letarNu=false;const letar=()=>{const v=valjer;if(!v)say(sel.km+' km');letarNu=true;B.add('letar');$('len').setAttribute('aria-label','Letar rundor')};
const say=(a,b='',val=false)=>{if(!val&&letarNu){letarNu=false;B.remove('letar');$('len').removeAttribute('aria-label')}if(valjer&&!val)return;const L=$('len'),fore_=L.textContent,m=/^(\d+(?:,\d+)?)( .*km)$/.exec(a);L.className=m?'tal':'';L.textContent='';if(m){const s=document.createElement('b');s.textContent=m[1];L.append(s,m[2])}else L.textContent=a;$('info').textContent=b;if(!val&&!running&&fore_&&fore_!==a)rors(L,[{opacity:.2,filter:'blur(4px)'},{opacity:1,filter:'blur(0)'}],{duration:380})};
const skelett=()=>{const C=$('cards');C.hidden=false;if(C.querySelector('.sken')){if(step===1)put(stops()[1],true);return}kortN=null;C.innerHTML='<button class="sken" tabindex="-1" aria-hidden="true"></button>'.repeat(4);if(step===1)put(stops()[1],true)};
const pct=v=>Math.round(v*100)+' % ';
// Första sökningen väntar in listan med slingor, högst sex sekunder
let vantar=true,vill=false,reserv=null;const slingorKlara=()=>{if(!vantar)return;vantar=false;if(vill)ask()};setTimeout(slingorKlara,6000);
function ask(){if(!start)return;busy=true;skelett();letar();if(vantar){vill=true;return}setEdit(false);startM.setLngLat(start);satt(startM);vader(start);worker.postMessage({t:'find',job:++job,lon:start[0],lat:start[1],...sel,run:keys})}
function restore(){busy=true;worker.postMessage({t:'restore',job:++job,lon:routes[0].line[0][0],lat:routes[0].line[0][1],...sel,km:Math.max(sel.km,...routes.map(r=>r.km)),run:keys,routes:routes.map(r=>({line:r.line,wp:r.wp}))})}
function dist(a,b){const k=Math.cos(a[1]*Math.PI/180);return Math.hypot((a[0]-b[0])*111.585*k,(a[1]-b[1])*111.335)}
// Google Maps tar högst nio punkter mellan start och mål, så rundan delas i tio lika långa bitar
const same=(a,b)=>a.km.toFixed(3)===b.km.toFixed(3)&&a.line.length===b.line.length&&(''+a.line[0])===(''+b.line[0]);
const isSaved=R=>saved.findIndex(s=>same(s.route,R));
const fit=R=>{if(kompass&&!editing)return;const b=new maplibregl.LngLatBounds();R.line.forEach(p=>b.extend(p));map.fitBounds(b,{padding:{top:84+topp_(),left:52,right:84,bottom:Math.min(vis,HH()*.66)+30},duration:passat?650:0,easing:t=>1-(1-t)**3});passat=true};let passat=false;
let ritar=0,sistRitad=null;
const strack=p=>{for(const [l,c] of [['rt0','#fff'],['rt1',ACC]])map.setPaintProperty(l,'line-gradient',p>=1?undefined:p<=0?['step',['line-progress'],'rgba(0,0,0,0)',1,'rgba(0,0,0,0)']:['step',['line-progress'],c,p,'rgba(0,0,0,0)']);map.setPaintProperty('pil','icon-opacity',p>=1?1:0)};
function rita(R,anim){const me_=++ritar,S=map.getSource('rt');if(!R){sistRitad=null;S.setData(empty);return}
 const ny=anim&&!lugnt.matches&&sistRitad!==R.line&&!document.hidden;sistRitad=R.line;strack(ny?0:1);S.setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:R.line}});if(!ny)return;
 const D=1000;let t0=0;const steg=t=>{if(me_!==ritar)return;t0=t0||t+90;const x=Math.max(0,Math.min(1,(t-t0)/D)),e=x<.5?4*x**3:1-(2-2*x)**3/2;strack(x>=1?1:Math.max(.0001,Math.min(.9999,e)));if(x<1)requestAnimationFrame(steg)};requestAnimationFrame(steg)}
function draw(f){
 const R=routes[cur];for(const i of ['save','go','gpx'])$(i).style.visibility=R?'':'hidden';for(const i of ['flip'])$(i).style.display=R?'':'none';
 if(!ready)return;marks.forEach(m=>m.remove());marks=[];rita(R,f&&!running);if(!R)return;
 let d=0,n=1;for(let i=1;i<R.line.length;i++){const a=R.line[i-1],b=R.line[i],l=dist(a,b);while(d+l>=n&&n<R.km-.3){const f=(n-d)/l;const E=el('km');{const s=el('kmi',n);E.className='';E.append(s);s.className='km';s.style.animationDelay=f&&!running?(60+1000*(e=>e<.5?Math.cbrt(e/4):1-Math.cbrt(2*(1-e))/2)(n/R.km)|0)+'ms':'0s'}marks.push(new maplibregl.Marker({subpixelPositioning:true,element:E}).setLngLat([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]).addTo(map));n++}d+=l}
 startM.setLngLat(R.line[0]);satt(startM);startM.getElement().style.zIndex=2;markera();krock();grepp();
  if(running)framme();else say(num(R.km),'');cards();hall();hojder(R);visaHojd();if(step<2)put(stops()[step],true);
 const s=isSaved(R)>=0;$('save').className=s?'i on':'i';$('save').setAttribute('aria-label',s?'Ta bort från sparade':'Spara rundan');$('save').querySelector('path').setAttribute('fill',s?'currentColor':'none');
 near();fyll();if(f)fit(R)}
const info=R=>{if(R.soft===undefined)return'';const p=Math.round(R.soft*100);return p+' % grus, '+(100-p)+' % asfalt'},fakt=R=>{if(R.delar)return utanKm(R.slinga)+(R.varv>1?`, ${R.varv} varv på ${ett(R.delar[1])} km`:`, ${ett(R.delar[1])} km slinga`);const a={vatten:pct(R.water)+'vatten',tyst:pct(R.quiet)+'lugnt',upplyst:pct(R.lit)+'upplyst',land:pct(R.natur||0)+'natur',skog:pct(R.skog||0)+'skog',led:pct(R.led||0)+'led'}[sel.feel];return a||pct(R.soft)+'grus'};
const LG=new WeakMap(),langs=R=>{const o=LG.get(R.line);if(o)return o;const c=[0];for(let i=1;i<R.line.length;i++)c.push(c[i-1]+dist(R.line[i-1],R.line[i]));LG.set(R.line,c);return c};
// Förslagen som kort med rundans form
let kortN=null,nyT=0;
const mittI=(C,b,mjuk)=>C.scrollTo({left:b.offsetLeft-(C.clientWidth-b.offsetWidth)/2,behavior:mjuk&&!lugnt.matches?'smooth':'auto'});
function cards(){const C=$('cards'),L=routes.map(R=>R.line);C.hidden=!routes.length;
 if(kortN&&kortN.length===L.length&&L.every((l,i)=>l===kortN[i])){routes.forEach((R,i)=>{const b=C.children[i],t=b.querySelectorAll('span');b.classList.toggle('c',i===cur);b.setAttribute('aria-pressed',i===cur);t[0].textContent=num(R.km);t[1].textContent=namnet(R)});return}
 const ny=!kortN,sl=C.scrollLeft;kortN=L;C.textContent='';C.classList.toggle('nya',ny);clearTimeout(nyT);if(ny)nyT=setTimeout(()=>C.classList.remove('nya'),1600);
 routes.forEach((R,i)=>{const k=Math.cos(R.line[0][1]*Math.PI/180),X=R.line.map(p=>p[0]*k),Y=R.line.map(p=>-p[1]),x0=Math.min(...X),y0=Math.min(...Y),w=Math.max(...X)-x0,h=Math.max(...Y)-y0,s=Math.min(86/w,52/h),n=Math.max(1,R.line.length/90|0);
 const Q=X.map((x,j)=>[(x-x0)*s+(98-w*s)/2,(Y[j]-y0)*s+(62-h*s)/2]),bana=(a,z)=>'M'+Q.slice(a,z+1).filter((_,j,r)=>j%n===0||j===r.length-1).map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L');
 let v=bana(0,Q.length-1),u='';if(R.delar&&R.delar[0]+R.delar[2]>.15){const c=langs(R),a=c.findIndex(x=>x>=R.delar[0]),z=c.findIndex(x=>x>=R.km-R.delar[2]);u=bana(0,a)+bana(z<0?Q.length-1:z,Q.length-1);v=bana(a,z<0?Q.length-1:z)}
 const b=document.createElement('button');b.className=i===cur?'c':'';b.style.setProperty('--i',i);b.setAttribute('aria-pressed',i===cur);b.innerHTML=`<svg viewBox="0 0 98 62" aria-hidden="true"><path class="vag" pathLength="1" d="${u}"/><path pathLength="1" d="${v}"/><circle cx="${Q[0][0].toFixed(1)}" cy="${Q[0][1].toFixed(1)}" r="3.4"/></svg><span></span><span class="g"></span>`;const t=b.querySelectorAll('span');t[0].textContent=num(R.km);t[1].textContent=namnet(R);if(R.delar)b.classList.add('via');b.setAttribute('aria-label',num(R.km)+' '+info(R));
 b.onclick=()=>{if(busy||i===cur)return;setEdit(false);cur=i;draw(true);keep();mittI(C,b,true)};C.append(b)});if(ny&&cur&&C.children[cur])mittI(C,C.children[cur]);else C.scrollLeft=ny?0:sl}
// Redigera: håll på rundan för att gå in, bocken för att bli klar
let fore=1;
function setEdit(pa){if(pa&&!editing){fore=step;editing=true;stallKompass(false);worker.postMessage({t:'klar'});B.add('editing');to(0);grepp()}else if(!pa&&editing){editing=false;B.remove('editing')}angra=0;near()}
// Dagens runda: vind, ljus, längd och det du valt avgör vilken som ligger först
let VD=null,VT=0,VP='';
async function vader(p){if(!p)return;const k=p[1].toFixed(1)+','+p[0].toFixed(1);if(VD&&k===VP&&Date.now()-VT<18e5)return;try{const c=new AbortController();setTimeout(()=>c.abort(),6000);const [la,lo]=k.split(','),j=await(await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=wind_speed_10m,wind_direction_10m&daily=sunrise,sunset&forecast_days=2&timezone=auto&timeformat=unixtime&wind_speed_unit=ms`,{signal:c.signal})).json();VD={v:j.current.wind_speed_10m,fran:j.current.wind_direction_10m,upp:j.daily.sunrise.map(x=>x*1e3),ner:j.daily.sunset.map(x=>x*1e3)};VT=Date.now();VP=k}catch{if(k!==VP)VD=null}}
const natt=t=>!!VD&&!VD.upp.some((u,i)=>t>=u&&t<=VD.ner[i]),morkt=R=>natt(Date.now())||natt(Date.now()+R.km*36e4);
// 1 = motvind ut och medvind hem, -1 = tvärtom
const medvind=R=>{const c=langs(R),T=c[c.length-1];let a=0;for(let i=1;i<c.length;i++){const p=R.line[i-1],q=R.line[i],h=Math.atan2((q[0]-p[0])*Math.cos(p[1]*Math.PI/180),q[1]-p[1]);a+=(c[i]-c[i-1])*Math.cos(h-VD.fran*Math.PI/180)*(c[i]<T/2?1:-1)}return a/T};
const VAL={vatten:['water','mest vatten'],tyst:['quiet','lugnast'],upplyst:['lit','mest upplyst'],land:['natur','mest natur'],skog:['skog','mest skog'],led:['led','mest led'],grus:['soft','mest grus'],asfalt:['hart','mest asfalt'],backigt:['kup','mest backar']};
function basta(L){const [f,ord]=VAL[sel.feel]||VAL.land,blast=VD&&VD.v>=3.4,topp=k=>Math.max(...L.map(R=>R[k]||0));for(const R of L){R.hart=1-R.soft;R.kup=R.h?Math.min(1.5,R.h.upp/R.km/8):0}
 L.forEach((R,i)=>{let a=0;if(blast){a=medvind(R);if(a<-.05){vand(R);worker.postMessage({t:'flip',r:i});a=-a}}const m=morkt(R),S=[];if(R.delar)S.push(utanKm(R.slinga));if(R[f]>.25&&R[f]===topp(f))S.push(ord);if(m&&R.lit>.4&&R.lit===topp('lit')&&!S.includes('mest upplyst'))S.push('mest upplyst');if(a>.2)S.push('medvind hem');if(keys.length&&sel.streets==='nya'&&R.fresh>.7)0;R.skal=S.slice(0,2);
  R.po=(R[f]||0)+(blast?a*.4*Math.min(1,VD.v/8):0)+(m?(R.lit||0)*.5:0)+(keys.length?(R.fresh||0)*(sel.streets==='nya'?.3:-.3):0)-Math.abs(R.km-sel.km)/sel.km*1.2+(R.delar?.1:0)-(R.varv>1?1:0)});
 const o=L.map((_,i)=>i).sort((a,b)=>L[b].po-L[a].po).slice(0,8);worker.postMessage({t:'ordna',o});return o.map(i=>L[i])}
// Prickar längs rundan visar var man kan ta tag
function grepp(){const R=routes[cur];if(!R||!editing)return;const c=langs(R),T=c[c.length-1],n=Math.max(5,Math.min(9,Math.round(T/1.2)));for(let i=1;i<n;i++){const j=c.findIndex(x=>x>=T*i/n),f=(T*i/n-c[j-1])/((c[j]-c[j-1])||1),a=R.line[j-1],b=R.line[j];marks.push(new maplibregl.Marker({subpixelPositioning:true,element:el('grepp')}).setLngLat([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]).addTo(map))}}
$('klar').onclick=()=>{if(busy)return;setEdit(false);to(fore);draw(true);keep()};
worker.onmessage=({data:m})=>{if(m.job!==job)return;
 if(m.t==='fel'){busy=false;console.log(m.detail);if(reserv){routes=reserv;reserv=null;cur=0;draw(true);return}if(!routes.length||letarNu){routes=[];draw();say(m.text)}return}
 if(m.t==='nej'){busy=false;sistRitad=null;draw();return}
 if(m.t==='restored'){busy=false;m.routes.forEach((r,i)=>{if(r&&routes[i])Object.assign(routes[i],{...r,line:routes[i].line,wp:routes[i].wp,delar:routes[i].delar,varv:routes[i].varv,slinga:routes[i].slinga,h:routes[i].h})});draw();keep();arrive();return}
 if(m.t==='routes'){const J=job;Promise.race([Promise.all([vader(start),...(sel.feel==='backigt'?m.routes.map(hojder):[])]),new Promise(o=>setTimeout(o,sel.feel==='backigt'?5000:1500))]).then(()=>{if(J!==job)return;busy=false;reserv=null;routes=basta(m.routes);cur=0;draw(true);keep()});return}
 if(m.t==='edit'){routes[m.r]=m.route;m.route.ed=true;namnge();if(m.r===cur){angra=m.left;busy=false;sistRitad=m.route.line;draw()}keep()}};
const vand=R=>{R.line.reverse();R.wp.reverse();if(R.delar)R.delar.reverse();if(R.ytor)R.ytor=R.ytor.slice().reverse();if(R.h)R.h={...R.h,p:R.h.p.slice().reverse()};if(R.skal)R.skal=R.skal.filter(x=>x!=='medvind hem');LG.delete(R.line)};
$('flip').onclick=()=>{const R=routes[cur];if(busy||!R)return;const i=isSaved(R);vand(R);if(i>=0&&saved[i].route!==R){saved[i].route=JSON.parse(JSON.stringify(R));kv.set('saved',saved)}worker.postMessage({t:'flip',r:cur});draw();keep()};
$('loc').onclick=()=>{touched=0;locate();if(me)map.easeTo({center:me,zoom:Math.max(map.getZoom(),15),offset:[0,-vis/2],duration:600});};
// Leder och slingor
let leder=[],vald=-1;
const L0=l=>l.g.reduce((a,p)=>a.concat(p),[]);
function ritaLeder(){if(!ready||!leder.length)return;map.getSource('leder').setData({type:'FeatureCollection',features:leder.map((l,i)=>({type:'Feature',properties:{i,n:l.n,t:l.t},geometry:{type:'MultiLineString',coordinates:l.g}}))});
 const F=[];leder.forEach((l,i)=>{if(!l.n||l.t==='mtb')return;let d=0,n=l.km?l.km/3:1;for(const g of l.g)for(let j=1;j<g.length;j++){d+=dist(g[j-1],g[j]);if(d>=n){F.push({type:'Feature',properties:{n:l.n,t:l.t,i},geometry:{type:'Point',coordinates:g[j]}});n=l.km?1e9:d+2.5}}});map.getSource('ledp').setData({type:'FeatureCollection',features:F})}
// meter till närmaste punkt på linjen, och var den ligger
function narmast(l,p){let m=1e9,at=null;const k=111.585*Math.cos(p[1]*Math.PI/180);for(const g of l.g)for(let i=1;i<g.length;i++){const ax=(g[i-1][0]-p[0])*k,ay=(g[i-1][1]-p[1])*111.335,bx=(g[i][0]-p[0])*k,by=(g[i][1]-p[1])*111.335,L=(bx-ax)**2+(by-ay)**2,t=L?Math.max(0,Math.min(1,-(ax*(bx-ax)+ay*(by-ay))/L)):0,x=ax+t*(bx-ax),y=ay+t*(by-ay),d=Math.hypot(x,y);if(d<m){m=d;at=[p[0]+x/k,p[1]+y/111.335]}}return[m,at]}
const snygg=n=>n.replace(/,?\s*(\d+(?:[.,]\d+)?)\s*km\b/i,' $1 km').replace(/(\d)\.(\d)/,'$1,$2').trim(),utanKm=n=>n.replace(/[,\s(]*\d+(?:[.,]\d+)?\s*km\b\)?/i,'').trim()||n;
const ledText=l=>l.n?snygg(l.n):{vandring:'Vandringsled',motion:'Motionsspår',mtb:'Mtb-spår'}[l.t];
function valj(i,visa){vald=i;if(ready)map.setFilter('ledV',['==',['get','i'],i]);if(i<0){near();return}const l=leder[i];if(visa){const b=new maplibregl.LngLatBounds();L0(l).forEach(p=>b.extend(p));const p=me||start;if(!l.km&&p){const a=narmast(l,p)[1];map.easeTo({center:a,zoom:12.5,offset:[0,-vis/2]})}else map.fitBounds(b,{padding:{top:60,left:40,right:78,bottom:vis+70},duration:500})}touched=Date.now();near()}
// Slingan blir en runda från där du är: dit, runt och hem
function springSlinga(){const i=vald;if(!leder[i])return;if(me)start=me;manual=guess=false;busy=true;setEdit(false);skelett();letar();valj(-1);to(1);worker.postMessage({t:'slinga',job:++job,i,lon:start[0],lat:start[1],...sel,run:keys})}
// Grusvägar och stigar syns även när man är utzoomad. Kartrutorna är samma som rundorna räknas på.
const gr=new Map();let gi=null;
async function grus(){if(!ready||map.getZoom()<11||map.getZoom()>16)return;try{gi=gi||new Set(await(await fetch('d/index.json?v='+V)).json());const b=map.getBounds(),new_=[];for(let y=Math.floor(b.getSouth()/.05);y<=Math.floor(b.getNorth()/.05);y++)for(let x=Math.floor(b.getWest()/.1);x<=Math.floor(b.getEast()/.1);x++){const k=y+'_'+x;if(gi.has(k)&&!gr.has(k)){gr.set(k,null);new_.push(k)}}
 if(!new_.length||new_.length>40){if(new_.length>40)new_.forEach(k=>gr.delete(k));return}
 await Promise.all(new_.map(async k=>{try{const a=await(await fetch(`d/${k}.json?v=${V}`)).json(),G=[],H=[];for(const w of a){if(!(w[1]&1)||w[0]>12)continue;let x=w[2],y=w[3];const l=[[x/1e6,y/1e6]];for(let i=4;i<w.length;i+=2){x+=w[i];y+=w[i+1];l.push([x/1e6,y/1e6])}(w[0]>5?H:G).push(l)}gr.set(k,[G,H])}catch{gr.delete(k)}}));
 map.getSource('grus').setData({type:'FeatureCollection',features:[...gr.values()].filter(Boolean).flatMap(x=>x.map((g,i)=>({type:'Feature',properties:{bred:i},geometry:{type:'MultiLineString',coordinates:g}})))})}catch(e){console.log('grus',''+e)}}
let gt=0;map.on('moveend',()=>{clearTimeout(gt);gt=setTimeout(grus,350)});
// Enkelt tryck väljer en led, men väntar så att dubbeltryck kan zooma
let tryck=0,tyst=0;map.on('click',e=>{clearTimeout(tryck);if(Date.now()-tyst<600)return;if(editing||!map.getLayer('led1'))return;const p=e.point;tryck=setTimeout(()=>{if(map.isZooming())return;const a=map.queryRenderedFeatures([[p.x-12,p.y-12],[p.x+12,p.y+12]],{layers:['led1']});if(a.length)valj(a[0].properties.i);else if(vald>=0&&ledNu<0)valj(-1)},320)});map.on('dblclick',()=>clearTimeout(tryck));map.on('zoomstart',()=>clearTimeout(tryck));
fetch('d/leder.json?v='+V).then(r=>r.ok?r.json():[]).then(l=>{leder=l;worker.postMessage({t:'slingor',l:l.map((x,i)=>({...x,i})).filter(x=>x.rund&&x.t!=='mtb'&&x.km>=.6)});slingorKlara();ritaLeder();fyll();paLed()})
.catch(()=>slingorKlara());
// Står du på en led när du springer visas namnet, och leden lyser upp
let ledNu=-1;
function paLed(){let b=-1,bd=.035;if(me&&running)leder.forEach((l,i)=>{if(l.t==='mtb')return;const d=narmast(l,me)[0];if(d<bd){bd=d;b=i}});if(b===ledNu)return;const f=ledNu;ledNu=b;if(b>=0){if(ready)map.setFilter('ledV',['==',['get','i'],b]);vald=b;framme()}else if(routes[cur]){if(running)framme();if(vald===f)valj(-1)}}
// Sparade rundor
$('save').onclick=async()=>{const R=routes[cur];if(!R)return;const i=isSaved(R);if(i>=0)saved.splice(i,1);else saved.unshift({at:Date.now(),sel:{...sel},route:JSON.parse(JSON.stringify(R))});const ok=await kv.set('saved',saved);draw();if(!ok)say('Kunde inte spara på telefonen')};
// Historik: månaden, åtta veckor och varje runda. Tryck på en stapel för veckan, på en runda för att kunna ta bort den.
let vecka=-1,stangHistorik=()=>{};
function historik(){const H=$('hin');H.textContent='';if(!logg.length){const p=document.createElement('p');p.textContent='Rundor du springer hamnar här.';H.append(p);return}
 const D=new Date(),man=new Date(D.getFullYear(),D.getMonth(),D.getDate()-(D.getDay()+6)%7),fran=i=>{const x=new Date(man);x.setDate(x.getDate()-7*(7-i));return+x},V=Array.from({length:8},(_,i)=>logg.filter(s=>s.at>=fran(i)&&s.at<fran(i+1))),km=L=>L.reduce((a,s)=>a+s.km,0),mx=Math.max(1,...V.map(km)),manad=logg.filter(s=>{const d=new Date(s.at);return d.getMonth()===D.getMonth()&&d.getFullYear()===D.getFullYear()}),L=vecka<0?manad:V[vecka],kort=t=>new Date(t).toLocaleDateString('sv-SE',{day:'numeric',month:'short'}).replace('.',''),T=L.reduce((a,s)=>a+s.s,0);
 const h=el('hsum'),b=document.createElement('b'),e=document.createElement('span'),u=el('hsub');tal(b,num(km(L)));e.textContent=(vecka<0?D.toLocaleDateString('sv-SE',{month:'long'}):vecka===7?'den här veckan':kort(fran(vecka))+' till '+kort(fran(vecka+1)-864e5));e.textContent=e.textContent[0].toUpperCase()+e.textContent.slice(1);h.append(e,b);u.textContent=L.length?`${L.length} ${L.length===1?'runda':'rundor'}, ${klocka(T)}, ${tempo(T,km(L))}`:'';
 const S=el('veckor');V.forEach((x,i)=>{const c=document.createElement('button'),n=document.createElement('i');n.style.height=Math.max(5,km(x)/mx*84)+'px';c.className=i===vecka||vecka<0&&i===7?'c':'';c.setAttribute('aria-label',`Veckan från ${kort(fran(i))}, ${num(km(x))}`);c.append(n);c.onclick=()=>{vecka=vecka===i?-1:i;historik()};S.append(c)});H.append(h,u,S);
 for(const s of vecka<0?logg:L){const r=document.createElement('button');r.className='hrad';let d='';if(s.l&&s.l.length>1){const k=Math.cos(s.l[0][1]*Math.PI/180),X=s.l.map(p=>p[0]*k),Y=s.l.map(p=>-p[1]),x0=Math.min(...X),y0=Math.min(...Y),w=Math.max(...X)-x0,hh=Math.max(...Y)-y0,z=38/Math.max(w,hh,1e-6);d='M'+X.map((x,i)=>(4+(38-w*z)/2+(x-x0)*z).toFixed(1)+' '+(4+(38-hh*z)/2+(Y[i]-y0)*z).toFixed(1)).join('L')}
  r.innerHTML=`<svg viewBox="0 0 46 46" aria-hidden="true"><path d="${d}"/></svg><div><span></span><span class="g"></span></div><span class="g dat"></span>`;const q=r.querySelectorAll('span');const t=document.createElement('b');t.textContent=num(s.km);q[0].append(t,s.n?' '+s.n:'');q[1].textContent=klocka(s.s)+', '+tempo(s.s,s.km);q[2].textContent=kort(s.at);
  r.onclick=()=>{if(r.dataset.o){delete r.dataset.o;q[2].textContent=kort(s.at);q[2].className='g dat';return}r.dataset.o=1;q[2].textContent='Ta bort';q[2].className='bort';q[2].style.cssText='display:flex;align-items:center';q[2].onclick=e=>{if(!r.dataset.o)return;e.stopPropagation();logg.splice(logg.indexOf(s),1);if(s.g){const b=new Set(s.g);keys=keys.filter(k=>!b.has(k));kv.set('keys',keys);gamla()}kv.set('logg',logg);historik()}};H.append(r)}}
{const H=$('hist'),K=$('hskroll');let d=null;const oppna=pa=>{H.style.transform='';H.classList.remove('snap');H.hidden=!pa;B.toggle('historia',pa)},ner=()=>{if(H.hidden)return;tyst=Date.now();H.classList.add('snap');H.style.transform='translateY(105%)';B.remove('historia');setTimeout(()=>oppna(false),430)};
$('his').onclick=()=>{vecka=-1;legend(false);historik();list();{let i=0;for(const e of [K.children[0],...$('hin').children,K.children[2],...$('list').children])e.style.setProperty('--i',Math.min(i++,12));document.querySelectorAll('.veckor button i').forEach((e,i)=>e.style.setProperty('--i',i))}H.classList.add('ny');setTimeout(()=>H.classList.remove('ny'),1300);oppna(true);K.scrollTop=0};$('hgrip').onclick=ner;map.getCanvasContainer().addEventListener('pointerdown',ner);stangHistorik=()=>oppna(false);
// Dras ner på samma sätt som menyn
H.addEventListener('touchstart',e=>{const y=e.touches[0].clientY;d=K.contains(e.target)&&K.scrollTop>0?null:{y,x:e.touches[0].clientX,t:performance.now(),k:0,on:false}},{passive:true});
H.addEventListener('touchmove',e=>{if(!d)return;const k=e.touches[0].clientY-d.y;if(!d.on){if(Math.abs(k)<8)return;if(k<0||Math.abs(e.touches[0].clientX-d.x)>k){d=null;return}d.on=true;H.classList.remove('snap');H.style.animation='none'}e.preventDefault();d.k=Math.max(0,k);H.style.transform=`translateY(${d.k}px)`},{passive:false});
H.addEventListener('touchend',()=>{if(!d||!d.on){d=null;return}const v=d.k/(performance.now()-d.t),k=d.k;d=null;H.classList.add('snap');if(k>140||v>.5&&k>30)ner();else H.style.transform='';setTimeout(()=>{H.style.animation=''},600)})}
function list(){const L=$('list');L.textContent='';if(!saved.length){const p=document.createElement('p');p.textContent='Tryck på bokmärket så hamnar rundan här.';L.append(p);return}
 for(const s of saved){const r=el('r'),o=document.createElement('button'),x=document.createElement('button');o.textContent=`${num(s.route.km)} ${namnet(s.route)||word('feel',s.sel.feel)}, ${new Date(s.at).toLocaleDateString('sv-SE',{day:'numeric',month:'short'})}`;x.textContent='Ta bort';x.className='g';
  o.onclick=()=>{stangHistorik();sel={...sel,km:Math.max(KMIN,Math.min(KMAX,Math.round(s.sel.km))),feel:TYPER.some(t=>t[0]===s.sel.feel)?s.sel.feel:'land'};showSel();routes=[JSON.parse(JSON.stringify(s.route))];cur=0;start=routes[0].line[0];manual=true;setEdit(false);to(1);draw(true);keep();restore()};
  x.onclick=()=>{if(x.textContent==='Ta bort'){x.textContent='Säkert?';x.className='on';setTimeout(()=>{x.textContent='Ta bort';x.className='g'},3000);return}saved.splice(saved.indexOf(s),1);kv.set('saved',saved);list();draw()};r.append(o,x);L.append(r)}}
const fromMe=()=>{if(!me)return;setEdit(false);start=me;manual=guess=false;stallKompass(false);to(1);ask()};
$('near').onclick=()=>larm?(touched=0,follow(true)):vald>=0?springSlinga():angra?busy||(busy=true,worker.postMessage({t:'angra',job})):denied&&!me?locate():fromMe();
const legend=pa=>{if(pa)$('tips').hidden=true;{const l=$('legend');if(pa){l.hidden=false;delete l.dataset.ut}else if(!l.hidden&&!l.dataset.ut){l.dataset.ut=1;rors(l,[{opacity:1,transform:'none'},{opacity:0,transform:'scale(.9)'}],{duration:180,fill:'forwards'});setTimeout(()=>{if(l.dataset.ut){l.hidden=true;delete l.dataset.ut}l.getAnimations&&l.getAnimations().forEach(a=>a.cancel())},lugnt.matches?0:170)}}$('om').className=pa?'on':'';$('om').setAttribute('aria-expanded',pa)};$('om').onclick=()=>{const pa=$('legend').hidden||!!$('legend').dataset.ut;if(pa&&step)to(0);legend(pa)};map.on('movestart',e=>{if(e.originalEvent)legend(false)});map.getCanvasContainer().addEventListener('pointerdown',()=>legend(false));
for(const [t,c,smal] of [...MILJO.slice(0,3),['Dricksvatten','v'],['Toalett','t'],...MILJO.slice(3)]){const k=el('key'),i=document.createElement('i');i.style.background={vat:'repeating-linear-gradient(#f8f6f0 0 4px,#8cc3da 4px 5.5px)',stig:'repeating-linear-gradient(90deg,#94602f 0 6px,transparent 6px 9px) 0 50%/100% 2.5px no-repeat #f8f6f0',hojd:'linear-gradient(#b98a5e,#b98a5e) 0 50%/100% 1.5px no-repeat #f8f6f0'}[c]||c;if(smal)i.style.cssText=`background:linear-gradient(${c},${c}) 0 50%/100% 5px no-repeat #f8f6f0`;k.append(i,t);if(c==='v'||c==='t'){i.style.cssText='border-radius:50%;box-shadow:none;color:#fff;display:grid;place-items:center;font:600 13px -apple-system,Inter,sans-serif;background:'+(c==='v'?'#2b7fa3':'#141413');i.innerHTML=c==='t'?'WC':DROPPE.replace('<svg','<svg width="20" height="20"')}$('keys').append(k)}
// GPX är hela linjen, punkt för punkt, så löparappar följer exakt samma väg
const gpx=R=>`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Run" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Run ${R.km.toFixed(1)} km</name><trkseg>${R.line.map(p=>`<trkpt lat="${p[1]}" lon="${p[0]}"></trkpt>`).join('')}</trkseg></trk></gpx>`;
$('gpx').onclick=async()=>{const R=routes[cur];if(!R)return;const f=new File([gpx(R)],`Run ${R.km.toFixed(1).replace('.','-')} km.gpx`,{type:'application/gpx+xml'});
 if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
 const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
// Springa: bara kartan. Den följer dig, och väntar åtta sekunder om du själv flyttar den.
// Hur långt du kommit längs rundan. Söker bara framåt, så varv och vägen hem räknas rätt.
// Har telefonen varit låst letar den runt där du borde vara nu, så sträckan kommer ikapp.
let gjort=0,fixT=0,stoppad=0;
const klocka=x=>{x=Math.max(0,Math.round(x));const h=x/3600|0,m=(x%3600)/60|0,q=String(x%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+q:m+':'+q},tempo=(x,k)=>klocka(x/k)+' per km';
const sek=()=>((stoppad||Date.now())-running)/1000,tidrad=()=>klocka(sek())+(gjort>.2?', '+tempo(sek(),gjort):'');
function framme(){const R=routes[cur];if(!R||!running)return;if(me&&!stoppad){const nu=Date.now(),gap=fixT?(nu-fixT)/1000:0,lucka=gap>20,v=gjort>.3?Math.min(.006,gjort/Math.max(60,(fixT-running)/1000)):.003,mal=gjort+v*gap,max=gjort+(lucka?.8+gap*.006:gjort?.8:.4);fixT=nu;
  const c=langs(R),k=111.585*Math.cos(me[1]*Math.PI/180);let b=lucka?1e9:.045,x=-1;for(let i=1;i<c.length;i++){if(c[i]<gjort-.05)continue;if(c[i-1]>max)break;const a=R.line[i-1],z=R.line[i],ax=(a[0]-me[0])*k,ay=(a[1]-me[1])*111.335,bx=(z[0]-me[0])*k,by=(z[1]-me[1])*111.335,L=(bx-ax)**2+(by-ay)**2,t=L?Math.max(0,Math.min(1,-(ax*(bx-ax)+ay*(by-ay))/L)):0,d=Math.hypot(ax+t*(bx-ax),ay+t*(by-ay)),p=c[i-1]+(c[i]-c[i-1])*t;
   if(lucka){if(d<.03&&Math.abs(p-mal)<b){b=Math.abs(p-mal);x=p}}else if(d<b-.004){b=d;x=p}}if(x>gjort){gjort=x;kv.set('gjort',gjort);kv.set('fixT',nu)}
  if(ready&&gjort>.02){const j=c.findIndex(v=>v>=gjort),l=R.line.slice(0,j<0?c.length:j);if(l.length>1)map.getSource('rtg').setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:l}})}}
 say(gjort.toFixed(1).replace('.',',')+' av '+num(R.km),tidrad());lopa();if(R.h)visaHojd()}
// Uppdraget läge när du springer: var du är på rundan och vad som är kvar
let statK='';
function statistik(){const R=routes[cur],A=$('ask');if(!R||!running)return;const K=[gjort.toFixed(2),Date.now()/15000|0,!!R.h,!!R.ytor,platser.length,stoppad].join();if(K===statK&&A.firstChild)return;statK=K;A.textContent='';
 const T=R.km,f=Math.min(1,gjort/T),kvar=Math.max(0,T-gjort),fart=gjort>.3?sek()/gjort:logg.length?logg.slice(0,5).reduce((a,x)=>a+x.s,0)/logg.slice(0,5).reduce((a,x)=>a+x.km,0):0,framfor=k=>langsMed(R,k).find(x=>x>gjort+.03);
 const V=el('lvy');let h='';
 if(R.h){const p=R.h.p,n=p.length-1,H=84,sp=Math.max(20,R.h.max-R.h.min),lo=R.h.min-(sp-(R.h.max-R.h.min))/2,y=z=>H-4-(z-lo)/sp*(H-10),d='M'+p.map((z,i)=>(i/n*300).toFixed(1)+' '+y(z).toFixed(1)).join('L'),i=f*n,a=Math.floor(i),z=p[a]+((p[a+1]??p[a])-p[a])*(i-a);
  h+=`<svg viewBox="0 0 300 ${H}" preserveAspectRatio="none" aria-hidden="true"><clipPath id="kl"><rect width="${300*f}" height="${H}"/></clipPath><path d="${d}L300 ${H}L0 ${H}Z" fill="rgba(255,255,255,.13)"/><path d="${d}" class="lk"/><g clip-path="url(#kl)"><path d="${d}L300 ${H}L0 ${H}Z" fill="#ff4a1c"/></g></svg><i class="har" style="left:${f*100}%;top:${y(z)}px"></i>`;
  let fri=-1;h+=['v','t'].flatMap(t=>langsMed(R,t).map(k=>[k,t])).filter(q=>q[0]>gjort).sort((a,b)=>a[0]-b[0]).filter(([k])=>k/T-fri>.08&&(fri=k/T,true)).map(([k,t])=>`<div class="mrk ${t}" style="left:${Math.min(100,k/T*100)}%">${t==='t'?'WC':DROPPE}</div>`).join('')}
 if(R.ytor)h+=`<div class="band">${R.ytor.map(([l,m])=>`<b class="${m?'m':''}" style="flex-grow:${l}"></b>`).join('')}<u style="width:${f*100}%"></u></div>`;
 V.innerHTML=h;A.append(V);
 const g=el('rut'),cell=(t,v,c)=>{const e=el('cell'),s=document.createElement('span'),b=document.createElement('b');if(c){const q=document.createElement('i');q.className='pr '+c;s.append(q)}s.append(t);tal(b,v);e.append(s,b);e.style.setProperty('--i',1+(g.childNodes.length>>1));g.append(e)};
 cell('Kvar',num(kvar));if(fart)cell('Klar runt',new Date(Date.now()+kvar*fart*1e3).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'}));
 if(R.ytor){let d=0,m=0;for(const [l,s] of R.ytor){const e=d+l;if(s)m+=Math.max(0,e-Math.max(d,gjort));d=e}cell('Grus kvar',num(m),'m');cell('Asfalt kvar',num(Math.max(0,kvar-m)),'a')}
 if(R.h){const q=R.h.p.slice(Math.floor(f*(R.h.p.length-1)));cell('Stigning kvar',(q.length>4?backar(q).upp:0)+' m')}
 const v=framfor('v'),t=framfor('t');if(v)cell('Vatten om',num(v-gjort));if(t)cell('Toalett om',num(t-gjort));A.append(g)}
function lopa(){const R=routes[cur],D=$('lopa').children;if(!R||!running)return;D[0].firstChild.textContent=gjort.toFixed(1).replace('.',',');D[0].lastChild.textContent=' km';D[1].textContent=klocka(sek());D[2].textContent=gjort>.2?klocka(sek()/gjort):'–:––';statistik();$('ring').setAttribute('stroke-dasharray',(gjort>.02?Math.min(1,gjort/R.km)*160.2:0).toFixed(1)+' 200');B.toggle('paus',!!stoppad);$('stop').setAttribute('aria-label',stoppad?'Fortsätt':'Pausa')}
setInterval(()=>{if(running&&!document.hidden){$('info').textContent=tidrad();lopa()}},1000);
// Håll fingret på rundan och dra. Biten närmast fingret följer med, och räknas om när du släpper.
{const box=map.getCanvasContainer();let g=null;
const punkt=e=>{const t=e.touches?e.touches[0]||e.changedTouches[0]:e,b=box.getBoundingClientRect();return[t.clientX-b.left,t.clientY-b.top]};
const fria=()=>{map.dragPan.enable();map.touchZoomRotate.enable()};
const slapp=()=>{if(!g)return;clearTimeout(g.t);if(g.m){g.m.remove();fria()}g=null};
const ner=e=>{const h=g&&g.q;slapp();if(h){sistRitad=null;draw()}if(e.touches&&e.touches.length>1||e.button||busy||running||!routes[cur]||vald>=0)return;g={p:punkt(e)};if(editing)tag();else g.t=setTimeout(tag,360)};
function tag(){const R=routes[cur];if(!g||!R)return;const c=langs(R);let b=26,k=-1,at=null;for(let i=1;i<R.line.length;i++){const a=map.project(R.line[i-1]),z=map.project(R.line[i]),vx=z.x-a.x,vy=z.y-a.y,L=vx*vx+vy*vy,t=L?Math.max(0,Math.min(1,((g.p[0]-a.x)*vx+(g.p[1]-a.y)*vy)/L)):0,d=Math.hypot(a.x+t*vx-g.p[0],a.y+t*vy-g.p[1]);if(d<b){b=d;k=c[i-1]+(c[i]-c[i-1])*t;at=[a.x+t*vx,a.y+t*vy]}}
 if(k<0){g=null;return}clearTimeout(tryck);if(!editing)setEdit(true);map.stop();map.dragPan.disable();map.touchZoomRotate.disable();touched=Date.now();$('tips').hidden=true;kv.set('tips',9);g.k=k;g.R=R;g.at=map.unproject(at);g.m=new maplibregl.Marker({subpixelPositioning:true,element:el('tag')}).setLngLat(g.at).addTo(map);g.m.getElement().style.zIndex=5}
const bredd=()=>Math.min(Math.max(.25,dist([g.at.lng,g.at.lat],g.q)*1.3),2,g.R.km*.2);
const dra=e=>{if(!g)return;const p=punkt(e);if(!g.m){if(e.touches&&e.touches.length>1||Math.hypot(p[0]-g.p[0],p[1]-g.p[1])>9)slapp();return}if(e.cancelable)e.preventDefault();e.stopPropagation();touched=Date.now();const x=map.unproject(p);g.q=[x.lng,x.lat];g.m.setLngLat(x);const c=langs(g.R),w=bredd(),L=g.R.line;let i=c.findIndex(x=>x>=g.k-w),j=c.findIndex(x=>x>=g.k+w);if(j<0)j=L.length-1;ritar++;strack(1);map.getSource('rt').setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:L.slice(0,i+1).concat([g.q],L.slice(j))}})};
const upp=e=>{if(!g)return;clearTimeout(g.t);if(!g.m){g=null;return}e.stopPropagation();if(!g.q||dist([g.at.lng,g.at.lat],g.q)<.02){slapp();sistRitad=null;draw();return}const w=bredd(),x=g;g=null;x.m.remove();fria();busy=true;clearTimeout(tryck);worker.postMessage({t:'dra',job,r:cur,k:x.k,w,lon:x.q[0],lat:x.q[1]})};
box.addEventListener('touchstart',ner,{passive:true});box.addEventListener('touchmove',dra,{passive:false,capture:true});box.addEventListener('touchend',upp,{capture:true});box.addEventListener('touchcancel',()=>{const m=g&&g.m;slapp();if(m){sistRitad=null;draw()}});
box.addEventListener('mousedown',ner);addEventListener('mousemove',dra,{capture:true});addEventListener('mouseup',upp,{capture:true});box.addEventListener('contextmenu',e=>e.preventDefault());
// tipset visas högst två gånger
kv.get('tips').then(n=>{n=n||0;if(n<2)setTimeout(()=>{if(running||!routes[cur]||!$('near').hidden)return;kv.set('tips',n+1);$('tips').hidden=false;setTimeout(()=>{$('tips').hidden=true},6000)},3500)})}
// Höjder längs rundan, ur samma höjddata som höjdkurvorna. Utjämnas så att brus inte räknas som backar.
const HT=new Map();
async function hruta(x,y){const k=x+'/'+y;if(!HT.has(k))HT.set(k,(async()=>{const r=await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/${k}.png`);if(!r.ok)throw 0;const b=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'}),c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(b,0,0);const d=g.getImageData(0,0,256,256).data,f=new Float32Array(65536);for(let i=0;i<65536;i++)f[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;return f})().catch(e=>{HT.delete(k);throw e}));return HT.get(k)}
async function hojd(lon,lat){const n=4096,X=(lon+180)/360*n*256-.5,r=lat*Math.PI/180,Y=(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n*256-.5,x=Math.floor(X),y=Math.floor(Y),P=async(a,b)=>(await hruta(a>>8,b>>8))[(b&255)*256+(a&255)],[a,b,c,d]=await Promise.all([P(x,y),P(x+1,y),P(x,y+1),P(x+1,y+1)]),u=X-x,v=Y-y;return Math.max(0,(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v)}
function backar(p){const m=p.map((_,i)=>{const w=p.slice(Math.max(0,i-1),i+2).sort((a,b)=>a-b);return w[w.length>>1]}),j=m.map((_,i)=>{const w=m.slice(Math.max(0,i-2),i+3);return w.reduce((a,b)=>a+b)/w.length});let upp=0,ref=j[0],topp=j[0];for(const z of j){if(z>topp)topp=z;if(topp-z>3||z===j[j.length-1]){if(topp-ref>3)upp+=topp-ref;ref=topp=z}else if(z<ref){ref=topp=z}}return{p:j.map(z=>Math.round(z*10)/10),upp:Math.round(upp),max:Math.round(Math.max(...j)),min:Math.round(Math.min(...j))}}
async function hojder(R){if(R.h||R.hv)return;R.hv=true;try{const c=langs(R),T=c[c.length-1],n=Math.max(20,Math.round(T/.05)),pts=[];let j=1;for(let i=0;i<=n;i++){const t=T*i/n;while(j<c.length-1&&c[j]<t)j++;const f=(t-c[j-1])/((c[j]-c[j-1])||1),a=R.line[j-1],b=R.line[j];pts.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f])}R.h=backar(await Promise.all(pts.map(p=>hojd(p[0],p[1]))));if(routes[cur]===R){visaHojd();keep()}}catch(e){console.log('höjd',''+e)}finally{delete R.hv}}
// Kurvan. Skalan är minst 25 meter hög, så att platt ser platt ut.
function kurva(R,W,H,till){const p=R.h.p,lo=R.h.min,sp=Math.max(25,R.h.max-lo),P=p.map((z,i)=>[i/(p.length-1)*W,H-2-(z-lo)/sp*(H-4)]),d=a=>'M'+a.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join('L');let s=`<path class="yta" d="${d(P)}L${W} ${H}L0 ${H}Z"/><path class="kant" d="${d(P)}"/>`;if(till>0){const k=Math.max(2,Math.round(till/R.km*(P.length-1))+1);s+=`<path class="gjord" d="${d(P.slice(0,k))}"/>`}return s}
function visaHojd(){const R=routes[cur],b=$('hp');b.hidden=!(R&&R.h);if(b.hidden)return;if(!running&&vald<0)b.firstElementChild.innerHTML=kurva(R,92,24,running?gjort:0);b.lastElementChild.textContent=R.h.upp+' m upp';fyll()}
// Höjdkurva med skala. Håll fingret på den och dra för att läsa av.
function graf(R){const p=R.h.p,n=p.length-1,H=132,mitt=(R.h.min+R.h.max)/2,sp=Math.max(20,R.h.max-R.h.min),st=sp<=25?10:sp<=60?20:sp<=130?50:100,lo=Math.max(R.h.min>=0?0:-1e4,Math.floor((mitt-sp/2)/st)*st),hi=Math.max(lo+2*st,Math.ceil((mitt+sp/2)/st)*st),y=z=>H-(z-lo)/(hi-lo)*H,d='M'+p.map((z,i)=>(i/n*300).toFixed(1)+' '+y(z).toFixed(1)).join('L'),N=[];for(let z=lo;z<=hi;z+=st)N.push(z);
 const G=el('graf'),V=el('varde'),kmst=R.km<=6?1:R.km<=14?2:4,X=[];for(let k=0;k<=R.km-kmst*.35;k+=kmst)X.push(k);let fri=-1;const mark=['v','t'].flatMap(t=>langsMed(R,t).map(k=>[k,t])).sort((a,b)=>a[0]-b[0]).filter(([k])=>k/R.km-fri>.075&&(fri=k/R.km,true)).map(([k,t])=>`<div class="mrk ${t}" style="left:${Math.min(100,k/R.km*100)}%">${t==='t'?'WC':DROPPE}</div>`).join('');
 G.innerHTML=`<div class="plan_"><svg viewBox="0 0 300 ${H}" preserveAspectRatio="none" role="img" aria-label="Höjdkurva, ${R.h.min} till ${R.h.max} meter över havet">${N.map(z=>`<line class="lin" x1="0" x2="300" y1="${y(z)}" y2="${y(z)}"/>`).join('')}<path class="yta" d="${d}L300 ${H}L0 ${H}Z"/><path class="kant" d="${d}"/></svg><div class="nal" hidden><i></i></div><div class="x">${X.map((k,i)=>`<span style="left:${k/R.km*100}%">${k}${i===X.length-1?' km':''}</span>`).join('')}<i class="slutl"></i></div>${mark}</div>${N.map(z=>`<span class="y" style="top:${y(z)}px">${z}${z===N[N.length-1]?' m':''}</span>`).join('')}`;
 const vila=()=>{V.innerHTML='<span></span><b></b>';tal(V.lastChild,R.h.upp+' m');V.firstChild.textContent='Stigning';nal.hidden=true},plan=G.firstChild,nal=plan.querySelector('.nal');let drar=false,x0=0;
 const las=e=>{const b=plan.getBoundingClientRect(),f=Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),i=f*n,a=Math.floor(i),z=p[a]+((p[a+1]??p[a])-p[a])*(i-a);nal.hidden=false;nal.style.left=f*100+'%';nal.firstChild.style.top=y(z)+'px';tal(V.lastChild,Math.round(z)+' m');V.firstChild.textContent='Höjd vid '+num(f*R.km)};
 G.onpointerdown=e=>{x0=e.clientX;drar=false;G.dataset.pa=1;try{G.setPointerCapture(e.pointerId)}catch{}las(e)};G.onpointermove=e=>{if(!G.dataset.pa)return;if(Math.abs(e.clientX-x0)>5)drar=true;las(e)};G.onpointerup=G.onpointercancel=()=>{delete G.dataset.pa;drar=false;vila()};G.addEventListener('touchmove',e=>{if(drar)e.stopPropagation()},{passive:true});G.oncontextmenu=e=>e.preventDefault();
 vila();return[V,G]}
// Rundan får namn av slingan den går runt, annars av platsen den når längst bort. Två rundor får aldrig samma namn.
const OD=new Map(),namnet=R=>R.delar?utanKm(R.slinga):R.namn||'';
function namnge(){if(!ready||!routes.length)return;for(const f of map.querySourceFeatures('openmaptiles',{sourceLayer:'place'})){const p=f.properties,n=p['name:sv']||p.name;if(!n||f.geometry.type!=='Point'||!/^(suburb|neighbourhood|quarter|hamlet|village|island|isolated_dwelling|town|city)$/.test(p.class))continue;OD.set(n,[f.geometry.coordinates,/town|city/.test(p.class)?.5:1])}
 if(!OD.size)return;const tagna=new Set(routes.filter(R=>R.delar||R.namn).map(namnet));let nytt=false;
 for(const R of routes){if(R.delar||R.namn)continue;const s=R.line[0],K=[];for(const [n,[p,vikt]] of OD){let b=9,at=null;for(let i=0;i<R.line.length;i+=3){const d=dist(R.line[i],p);if(d<b){b=d;at=R.line[i]}}if(b<.75)K.push([n,dist(at,s)*vikt-b*1.2])}
  K.sort((a,b)=>b[1]-a[1]);let n=K.map(x=>x[0]).find(x=>!tagna.has(x));if(!n&&K.length>1){for(let a=0;a<K.length&&!n;a++)for(let b=a+1;b<K.length&&!n;b++){const x=K[a][0]+' och '+K[b][0];if(!tagna.has(x))n=x}}if(!n&&K.length)n=K[0][0];if(n){R.namn=n;tagna.add(n);nytt=true}}
 if(nytt){const B_=$('cards').children;routes.forEach((R,i)=>{const g=B_[i]&&B_[i].querySelector('.g');if(g)g.textContent=namnet(R)});fyll();keep()}}
map.on('idle',()=>{if(routes.some(R=>!R.delar&&!R.namn))namnge()});
let faktaN='';
function fakta(){const R=routes[cur],M=$('fakta');if(M.querySelector('[data-pa]'))return;if(!R){M.textContent=faktaN='';return}const F=document.createElement('div');let g=null;const rut=()=>{g=el('rut')},slut=()=>{if(g.childNodes.length)F.append(g)},cell=(t,v,a)=>{const c=el('cell'),s=document.createElement('span'),b=document.createElement('b');s.textContent=t;tal(b,v);c.append(s,b);if(a!==undefined){const u=document.createElement('u'),i=document.createElement('i');i.style.width=Math.round(a*100)+'%';u.append(i);c.append(u)}g.append(c)},P=(t,v)=>v===undefined||cell(t,Math.round(v*100)+' %',v);
 if(R.soft!==undefined){const p=Math.round(R.soft*100);const m=el('mark'),L=document.createElement('div'),b=document.createElement('div'),u=el('delad');for(const [t,v] of [['Grus och stig',p],['Asfalt',100-p]]){const x=document.createElement('span'),y=document.createElement('b');x.textContent=t;tal(y,v+' %');L.append(x);b.append(y)}[p,100-p].forEach((v,k)=>{const i=document.createElement('i');i.style.flexGrow=v;i.hidden=!v;i.className=(k===0)===(p>=50)?'mest':'';u.append(i)});m.append(L,b,u);F.append(m)}
 if(R.h)F.append(...graf(R));else F.append(el('vanta'));
 rut();if(R.delar&&R.delar[0]+R.delar[2]>=.15){cell(utanKm(R.slinga),(R.varv>1?R.varv+' × ':'')+num(R.delar[1]));cell('Dit och hem',ett(R.delar[0])+' + '+ett(R.delar[2])+' km')}
 slut();
 rut();P('Natur',R.natur);P('Vid vatten',R.water);
 // Alltid fyra: vind sist, och när solen går ner inom tre timmar visas det i stället för bebyggelse
 const nu=Date.now(),sol=VD&&VD.ner.find(x=>x>nu&&x<nu+108e5);if(sol&&!natt(nu))cell('Solen går ner',new Date(sol).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'}));else P('Bebyggelse',R.stad);
 if(VD){const a=medvind(R),e=document.createElement('em');cell(VD.v<2?'Vind':a>.2?'Medvind hem':a<-.2?'Motvind hem':'Växlande vind',Math.round(VD.v)+' m/s');e.textContent=VD.v<1.5?'Lugnt':VD.v<3.4?'Svag':VD.v<8?'Måttlig':VD.v<13.9?'Frisk':VD.v<24.5?'Hård':'Storm';g.lastChild.lastChild.append(e)}slut();
 [...F.children].forEach((x,i)=>x.style.setProperty('--i',i));if(F.innerHTML===faktaN)return;const forst=!faktaN;faktaN=F.innerHTML;M.replaceChildren(...F.childNodes);if(!forst&&step===2)rors(M,[{opacity:.35},{opacity:1}],{duration:320})}
// Siffran stor, enheten mindre
function tal(b,v){const m=/^(.*\d)\s?(km|m\/s|m|%)$/.exec(v);b.textContent=m?m[1]:v;if(m){const u=document.createElement('small');u.textContent=' '+m[2];b.append(u)}}
let platser=[];
function langsMed(R,k){const c=langs(R),U=[];for(const [x,y,t] of platser){if(t!==k)continue;let b=.12,at=-1;for(let i=0;i<c.length;i++){if(Math.abs(R.line[i][1]-y)>.0012)continue;const d=dist(R.line[i],[x,y]);if(d<b){b=d;at=c[i]}}if(at>=0)U.push(at)}return U.sort((a,b)=>a-b).filter((x,i,A)=>!i||x-A[i-1]>.4)}
// Märkena längs rundan syns alltid, övriga först när du zoomar in
let langsP=[];
function markera(){const R=routes[cur];if(!map.getSource('vatwc'))return;const L=R?R.line:[],nara=(x,y)=>L.some(p=>Math.abs(p[1]-y)<.0012&&Math.abs(p[0]-x)<.0025&&dist(p,[x,y])<.12);langsP=[];map.getSource('vatwc').setData({type:'FeatureCollection',features:platser.map(([x,y,t])=>{const n=nara(x,y);if(n)langsP.push([x,y]);return{type:'Feature',properties:{k:'m'+t,n:n?1:0},geometry:{type:'Point',coordinates:[x,y]}}})})}
// Droppe och WC som små märken på kartan
function ritaPlatser(){if(!ready||!platser.length||map.getSource('vatwc'))return;for(const k of ['v','t']){const c=document.createElement('canvas');c.width=c.height=66;const x=c.getContext('2d');x.scale(3,3);x.beginPath();x.arc(11,11,10.200,0,7);x.fillStyle=k==='v'?'#2b7fa3':'#141413';x.fill();x.lineWidth=1.600;x.strokeStyle='#fff';x.stroke();if(k==='v'){x.beginPath();x.moveTo(11,4.8);x.bezierCurveTo(13.2,8,15,10.2,15,12.7);x.arc(11,12.7,4,0,Math.PI);x.bezierCurveTo(7,10.2,8.8,8,11,4.8);x.fillStyle='#fff';x.fill()}else{x.fillStyle='#fff';x.font='600 8.5px -apple-system,Inter,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('WC',11,11.4)}map.addImage('m'+k,x.getImageData(0,0,66,66),{pixelRatio:3})}
 map.addSource('vatwc',{type:'geojson',attribution:'Väder: <a href="https://open-meteo.com/">Open-Meteo</a>',data:{type:'FeatureCollection',features:platser.map(([x,y,t])=>({type:'Feature',properties:{k:'m'+t},geometry:{type:'Point',coordinates:[x,y]}}))}});map.addLayer({id:'vatwc2',type:'symbol',source:'vatwc',minzoom:14.5,filter:['==',['get','n'],0],layout:{'icon-image':['get','k'],'icon-padding':6},paint:{'icon-opacity':.75}});map.addLayer({id:'vatwc',type:'symbol',source:'vatwc',minzoom:11,filter:['==',['get','n'],1],layout:{'icon-image':['get','k'],'icon-padding':3,'icon-size':1.05}});markera();krock()}
fetch('d/platser.json?v='+V).then(r=>r.ok?r.json():[]).then(l=>{platser=l;ritaPlatser();fyll()}).catch(()=>{});
// Säger till när du lämnat rundan, först när du faktiskt varit på den
let ute=0,larm=0,larmText='';
const tala=(t,v=1)=>{try{const u=new SpeechSynthesisUtterance(t);u.lang='sv-SE';u.volume=v;speechSynthesis.speak(u)}catch{}};
function vilse(){if(!running||stoppad||!me||gjort<.05||!routes[cur]){if(larm){larm=ute=0;near()}return}const L=routes[cur].line,k=111.585*Math.cos(me[1]*Math.PI/180);let b=1e9,P=null;for(let i=1;i<L.length;i++){const ax=(L[i-1][0]-me[0])*k,ay=(L[i-1][1]-me[1])*111.335,bx=(L[i][0]-me[0])*k,by=(L[i][1]-me[1])*111.335,l=(bx-ax)**2+(by-ay)**2,t=l?Math.max(0,Math.min(1,-(ax*(bx-ax)+ay*(by-ay))/l)):0,x=ax+t*(bx-ax),y=ay+t*(by-ay),d=Math.hypot(x,y);if(d<b){b=d;P=[x,y]}}
 if(b<.035){ute=0;if(larm){larm=0;near();tala('Tillbaka på rundan')}return}if(b<.06&&!larm)return;ute++;if(ute<3)return;const h=kurs!==null&&Date.now()-kursTid<8000?kurs:riktning;let at='';if(h!==null){const d=vinkel(h,Math.atan2(P[0],P[1])*180/Math.PI);at=Math.abs(d)<40?' rakt fram':Math.abs(d)>140?' bakom dig':d>0?' till höger':' till vänster'}
 const m=Math.round(b*100)*10;larmText=`Rundan ligger${at||' åt sidan'}, ${m} m`;if(!larm||Date.now()-larm>6e4){larm=Date.now();tala(`Du har lämnat rundan. Den ligger${at||' åt sidan'}, ${m} meter bort.`)}near()}
// Gator du sprungit, från rundor du markerat med Jag sprang den
function gamla(){for(const e of document.querySelectorAll('.hist'))e.hidden=true;if(!ready)return;map.getSource('gamla').setData({type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:keys.map(k=>k.split(' ').map(p=>p.split(',').map(x=>x/1e5)))}})}
// Kompass. Tryck: kartan vrids åt mitt håll. Tryck igen: norr uppåt. Vrider man själv med två fingrar släpper den.
let kompass=false,riktning=null,fingrar=0,lyssnar=false,senast=0;
const kil=(()=>{const d=el('dir');d.hidden=true;meM.getElement().append(d);return d})(),vinkel=(a,b)=>((b-a+540)%360)-180;
const nal=()=>{$('nal').style.transform=`rotate(${-map.getBearing()}deg)`;kil.hidden=riktning===null;if(riktning!==null)kil.style.transform=`rotate(${riktning-map.getBearing()}deg)`};
map.on('rotate',nal);
function krock(){if(!marks.length)return;const S=map.project(startM.getLngLat()),K=[[S.x,S.y],[S.x,S.y-38]];for(const q of langsP){const p=map.project(q);K.push([p.x,p.y])}for(const m of marks){const p=map.project(m.getLngLat()),fri=K.every(q=>Math.hypot(p.x-q[0],p.y-q[1])>27);m.getElement().style.visibility=fri?'':'hidden';if(fri)K.push([p.x,p.y])}}map.on('zoom',krock);map.on('moveend',()=>{if(!kompass)krock()});
const langt=()=>$('map').classList.toggle('langt',map.getZoom()<11.2);map.on('zoom',langt);
// Dubbeltryck zoomar in. Dubbeltryck, håll kvar och dra: ner zoomar in, upp zoomar ut. Trycken får vara lite långsamma och lite isär.
{const box=map.getCanvasContainer(),ett_=e=>e.touches[0]||e.changedTouches[0];let tr=null,forst=null,z=null,raf=0;
const slut=()=>{cancelAnimationFrame(raf);z=null};
document.addEventListener('touchstart',e=>{if(!box.contains(e.target)){tr=forst=null;return}const t=ett_(e);if(e.touches.length>1){tr=forst=null;if(z){slut();e.stopPropagation()}return}
 if(tr&&Date.now()-tr.t<480&&Math.hypot(t.clientX-tr.x,t.clientY-tr.y)<70){e.preventDefault();e.stopPropagation();clearTimeout(tryck);map.stop();const b=box.getBoundingClientRect();z={y:t.clientY,z0:map.getZoom(),mal:map.getZoom(),at:map.unproject([t.clientX-b.left,t.clientY-b.top]),drar:false,x:t.clientX};tr=forst=null;touched=Date.now();return}
 tr=null;forst={t:Date.now(),x:t.clientX,y:t.clientY}},{capture:true,passive:false});
const steg_=()=>{if(!z)return;const nu=map.getZoom(),d=z.mal-nu;if(Math.abs(d)>.002)map.easeTo({zoom:nu+d*.38,around:z.at,duration:0});raf=requestAnimationFrame(steg_)};
document.addEventListener('touchmove',e=>{if(!z){if(forst){const t=ett_(e);if(Math.hypot(t.clientX-forst.x,t.clientY-forst.y)>14)forst=null}return}e.preventDefault();e.stopPropagation();const d=ett_(e).clientY-z.y;if(!z.drar){if(Math.abs(d)<5)return;z.drar=true;z.y+=Math.sign(d)*5;raf=requestAnimationFrame(steg_)}z.mal=Math.max(8,Math.min(19,z.z0+(ett_(e).clientY-z.y)/105));touched=Date.now()},{capture:true,passive:false});
document.addEventListener('touchend',e=>{if(z){e.preventDefault();e.stopPropagation();const o=z;slut();if(o.drar)map.easeTo({zoom:o.mal,around:o.at,duration:120});else{map.easeTo({zoom:Math.min(19,o.z0+1),around:o.at,duration:300});tr={t:Date.now(),x:o.x,y:o.y}}return}
 if(forst&&!e.touches.length&&Date.now()-forst.t<320)tr={t:Date.now(),x:forst.x,y:forst.y};forst=null},{capture:true,passive:false});
document.addEventListener('touchcancel',()=>{slut();tr=forst=null},true)}
// Safari ska inte zooma själva sidan, bara kartan
for(const n of ['gesturestart','gesturechange'])document.addEventListener(n,e=>e.preventDefault(),{passive:false});
for(const n of ['dragend','zoomend'])map.on(n,e=>{if(e.originalEvent)touched=Date.now()});
const stallKompass=v=>{kompass=v;$('komp').className=v?'on':'';$('komp').setAttribute('aria-label',v?'Norr uppåt':'Vrid kartan åt mitt håll')};
// Gyrot ger snabba, jämna rörelser. Kompassen är ryckig men vet var norr är, så den får bara rätta långsamt.
let gyro=null,kurs=null,kursTid=0;
function vrid(e){let k=null;if(typeof e.webkitCompassHeading==='number'&&e.webkitCompassHeading>=0)k=e.webkitCompassHeading;else if(e.absolute&&e.alpha!==null)k=360-e.alpha;if(k===null||Number.isNaN(k))return;k=(k+(screen.orientation&&screen.orientation.angle||0))%360;
 const a=typeof e.alpha==='number'?e.alpha:null,d=a===null||gyro===null?null:vinkel(a,gyro);gyro=a;
 if(riktning===null)riktning=k;else{const p=d!==null&&Math.abs(d)<25?riktning+d:riktning,f=vinkel(p,k);riktning=(p+f*(Math.abs(f)>35?.25:d===null?.12:.05)+720)%360}senast=Date.now();kil.hidden||nal()}
async function lyssna(){if(lyssnar)return true;const D=self.DeviceOrientationEvent;if(!D)return false;if(D.requestPermission){try{if(await D.requestPermission()!=='granted')return false}catch{return false}}addEventListener('deviceorientation',vrid);addEventListener('deviceorientationabsolute',vrid);return lyssnar=true}
$('komp').onclick=async()=>{if(kompass||Math.abs(map.getBearing())>1){stallKompass(false);map.easeTo({bearing:0,duration:400});return}
 const ok=await lyssna();stallKompass(true);touched=0;requestAnimationFrame(steg);setTimeout(()=>{if(kompass&&riktning===null){stallKompass(false);$('info').textContent=ok?'Hittar ingen kompass':'Kompassen är inte tillåten';setTimeout(()=>{if(!busy)draw()},3000)}},ok?2500:300)};
map.getCanvasContainer().addEventListener('touchstart',e=>{fingrar=e.touches.length},{passive:true});for(const n of ['touchend','touchcancel'])addEventListener(n,e=>{fingrar=e.touches.length},{passive:true});
map.on('rotatestart',e=>{if(e.originalEvent)stallKompass(false)});
// Kartan följer mjukt efter, som en dämpad fjäder, och ligger still tills du verkligen vänt dig.
let ram=0,fart=0,vaken=false;
function steg(t){if(!kompass)return;requestAnimationFrame(steg);const dt=Math.min(.05,(t-ram)/1000);ram=t;if(dt<=0||fingrar||riktning===null||document.hidden||map.isZooming()||Date.now()-touched<600){fart=0;return}
 const mal=kurs!==null&&Date.now()-kursTid<4000?kurs:riktning,b=map.getBearing(),d=vinkel(b,mal),o={};
 if(!vaken&&Math.abs(d)>5)vaken=true;if(vaken){const w=2/.42,x=w*dt,e=1/(1+x+.48*x*x+.235*x*x*x),tmp=(fart-w*d)*dt;fart=(fart-w*tmp)*e;o.bearing=b+d+(-d+tmp)*e;if(Math.abs(d)<.4&&Math.abs(fart)<1.5){vaken=false;fart=0}}
 const f=me&&Date.now()-touched>8000,y=running?50:0;if(f){const c=map.unproject([innerWidth/2,(HH()-vis)/2+y]),m=dist([c.lng,c.lat],me);if(m>.0008||o.bearing!==undefined){const s=1-Math.exp(-dt/.55);o.center=[c.lng+(me[0]-c.lng)*s,c.lat+(me[1]-c.lat)*s];o.offset=[0,-vis/2+y]}}
 if(o.bearing!==undefined||o.center)map.easeTo({...o,duration:0})}
const awake=async()=>{try{if(running&&!document.hidden&&navigator.wakeLock)lock=await navigator.wakeLock.request('screen')}catch{}};
document.addEventListener('visibilitychange',awake);
function follow(first){const R=routes[cur];if(kompass&&!first)return;if(!running||!R||editing||Date.now()-touched<8000&&!first)return;if(me&&(!first||R.line.some(p=>dist(p,me)<1.5)))map.easeTo({center:me,offset:[0,-vis/2],...(first&&{zoom:15.6}),duration:first?700:900});else if(first)fit(R)}
for(const e of ['dragstart','zoomstart','rotatestart'])map.on(e,x=>{if(x.originalEvent)touched=Date.now()});
function mode(t){running=t;B.toggle('running',!!t);if(!t)B.remove('paus');$('ask').hidden=!t;$('plan').hidden=$('rest').hidden=!!t;$('go').hidden=!!t;$('stop').hidden=!t;$('flip').hidden=!!t}
function setRun(t){gjort=0;fixT=stoppad=ute=larm=0;document.querySelector('#peek .t').setAttribute('aria-live',t?'off':'polite');kv.set('gjort',0);if(ready)map.getSource('rtg').setData(empty);{const b=$('body');b.style.transition='none';b.style.opacity=0;b.offsetHeight;b.style.transition=''}mode(t);setEdit(false);keep();touched=0;to(0);draw(!t);paLed();if(t){awake();follow(true)}else{lock&&lock.release().catch(()=>{});lock=null;stallKompass(false)}}
$('go').onclick=()=>{tala(' ',0);if(routes.length)setRun(Date.now())};
// Stopp pausar klockan. Fortsätt, spara eller släng.
let kort=false,slang=0;
const matt=()=>gjort>.3,pausa=t=>{stoppad=t||Date.now();const R=routes[cur],k=!matt()||gjort>R.km-.3?R.km:gjort;$('ran').textContent=`Spara ${num(k)}, ${klocka(sek())}`;kort=!matt()&&sek()<R.km*150;slang=0;$('quit').hidden=kort;if(kort)$('ran').textContent='Avsluta';$('info').textContent=tidrad();lopa();keep();to(step)},vidare=()=>{if(stoppad){running+=Date.now()-stoppad;stoppad=0;fixT=Date.now();keep()}lopa();to(step)};
$('stop').onclick=()=>stoppad?vidare():pausa(0);$('quit').onclick=()=>{if(slang){pausa(stoppad);return}slang=1;$('ran').textContent='Släng rundan'};
$('ran').onclick=()=>{if(kort||slang){setRun(0);return}const R=routes[cur],hel=!matt()||gjort>R.km-.3,km=hel?R.km:gjort,x=sek(),c=langs(R),f=p=>Math.round(p[0]*1e5)+','+Math.round(p[1]*1e5),L=R.line,g=new Set(keys),nya=[],in_=k=>{if(!g.has(k)){g.add(k);nya.push(k)}};for(let i=1;i<L.length&&(hel||c[i]<=gjort);i++){const a=f(L[i-1]),b=f(L[i]);in_(a<b?a+' '+b:b+' '+a)}keys=[...g];kv.set('keys',keys);logg.unshift({at:Date.now(),km,s:Math.round(x),g:nya,n:R.slinga?utanKm(R.slinga):'',upp:hel&&R.h?R.h.upp:undefined,l:L.slice(0,hel?L.length:Math.max(2,c.findIndex(v=>v>gjort))).filter((_,i,a)=>i%Math.max(1,a.length/80|0)===0||i===a.length-1).map(p=>[+p[0].toFixed(4),+p[1].toFixed(4)])});kv.set('logg',logg);gamla();setRun(0);say(num(km),klocka(x)+', '+tempo(x,km));setTimeout(()=>{if(!busy&&!running)draw()},6000)};
// Platsen. iPhone kan sluta skicka den när skärmen släckts eller appen legat i bakgrunden, så den startas om.
const NEAR=.15;let watch=null;
function place(p){const n=!me;me=[p.coords.longitude,p.coords.latitude];{const v=p.coords.heading,s=p.coords.speed;if(typeof v==='number'&&!Number.isNaN(v)&&s>1.8){kurs=kurs===null||Date.now()-kursTid>6000?v:(kurs+vinkel(kurs,v)*.5+360)%360;kursTid=Date.now();if(Date.now()-senast>5000){riktning=v;nal()}}}fixAt=Date.now();denied=false;meM.setLngLat(me);satt(meM);
 if(!start||guess){guess=fresh=false;from(me)}else{arrive();follow(n)}
 near();paLed();framme();vilse()}
// Öppnas appen på en ny plats räknas nya rundor därifrån. Sparade rundor och en start du själv satt ligger kvar.
function arrive(){if(!fresh||busy||!me||!start)return;fresh=false;if(!running&&!manual&&!editing&&dist(me,start)>NEAR&&routes[cur]&&isSaved(routes[cur])<0)from(me)}
const ett=k=>k.toFixed(1).replace('.',',').replace(/,0$/,'');
// Pilen på ringen visar åt vilket håll rundan går, med- eller moturs
function hall(){const R=routes[cur];if(!R)return;let a=0;for(let i=1;i<R.line.length;i++)a+=(R.line[i][0]-R.line[0][0])*(R.line[i-1][1]-R.line[0][1])-(R.line[i-1][0]-R.line[0][0])*(R.line[i][1]-R.line[0][1]);$('hall').style.transform=a>0?'none':'scaleX(-1)'}
const ledKm=l=>l.km||(l.L??=l.g.reduce((s,g)=>{for(let i=1;i<g.length;i++)s+=dist(g[i-1],g[i]);return s},0));
let visarLed=false;
function ledPanel(){const l=vald>=0&&!running&&!editing?leder[vald]:null;$('stang').hidden=!l;$('klarv').hidden=!valjer;$('go').hidden=!!l||!!running||valjer;if(valjer)return;B.toggle('led',!!l);if(l){const k=ledKm(l);visarLed=true;$('hp').hidden=true;say(k>20?Math.round(k)+' km':num(k),l.km?utanKm(ledText(l)):ledText(l)+', delen på kartan')}else if(visarLed){visarLed=false;if(!busy)draw()}}
$('stang').onclick=()=>valj(-1);
function near(){ledPanel();const b=$('near'),v=vald>=0&&!editing&&!running?leder[vald]:null,l=v&&v.rund&&v.t!=='mtb'?v:null,far=me&&start&&!running&&!editing&&dist(me,start)>NEAR;if(larm){b.hidden=false;b.textContent=larmText;return}b.hidden=!(l||angra||far||denied&&!me);b.textContent=l?'Spring dit':angra?'Ångra':far?'Starta där jag är':'Tillåt din plats';if(v&&!l)b.hidden=true}
function locate(){const g=navigator.geolocation;if(!g)return;if(watch!==null)g.clearWatch(watch);const o={enableHighAccuracy:true,maximumAge:0,timeout:20000},bad=e=>{denied=e.code===1;near()};watch=g.watchPosition(place,bad,o);g.getCurrentPosition(place,bad,{...o,maximumAge:5000})}
const back=()=>{if(!document.hidden&&Date.now()-fixAt>4000)locate()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(Date.now()-fixAt>6e5)fresh=true;back()});addEventListener('pageshow',back);addEventListener('focus',back);
setInterval(()=>{if(!document.hidden&&!denied&&Date.now()-fixAt>(running?12000:30000))locate()},6000);
const from=p=>{start=p;map.jumpTo({center:p});ask();near()};
const visaKarta=()=>B.remove('start');map.once('load',visaKarta);setTimeout(visaKarta,1800);
(async()=>{
 const st=await kv.get('state');saved=await kv.get('saved')||[];logg=await kv.get('logg')||[];keys=await kv.get('keys');
 if(!keys){try{keys=JSON.parse(localStorage.getItem('run.keys'))||[];sel=Object.assign(sel,JSON.parse(localStorage.getItem('run.sel')))}catch{keys=keys||[]}if(keys.length)kv.set('keys',keys)}try{localStorage.removeItem('run.keys');localStorage.removeItem('run.sel')}catch{}
 if(st&&st.sel)sel=Object.assign(sel,st.sel,{streets:'nya',pass:'lugnt'});if(!TYPER.some(t=>t[0]===sel.feel)||st&&+st.v<45)sel.feel='grus';sel.km=Math.max(KMIN,Math.min(KMAX,Math.round(+sel.km||10)));showSel();step=st&&st.running&&Date.now()-st.running<6*36e5?0:1;
 keys=keys||[];gamla();if(st&&st.routes&&st.routes.length){routes=st.routes;cur=Math.min(st.cur||0,routes.length-1);start=st.start;manual=st.manual;if(st.running&&Date.now()-st.running<6*36e5){mode(st.running);gjort=await kv.get('gjort')||0;fixT=Math.max(running,await kv.get('fixT')||0);stoppad=st.stoppad||0;awake()}if(stoppad)pausa(stoppad);if((st.v!==V||Date.now()-(st.at||0)>72e5)&&!running&&start&&routes[cur]&&!routes[cur].ed&&isSaved(routes[cur])<0){reserv=routes;routes=[];ask();to(1)}else{to(running?0:1);draw(!running);if(running)follow(true);restore()}}else{draw();skelett();letar();to(1);setTimeout(()=>{if(!start&&!busy)say('Hämtar din plats')},4000)}
 if(!running)fetch('v.txt?'+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.text():V).then(v=>{v=v.trim();if(+v>+V&&!running&&!new URLSearchParams(location.search).get('v')?.startsWith(v+'.'))location.replace('?v='+v+'.'+Date.now())}).catch(()=>{});
 locate();setTimeout(()=>{if(!start){guess=true;from([16.3665,56.664])}},12000);
 try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch{}
})();
}
