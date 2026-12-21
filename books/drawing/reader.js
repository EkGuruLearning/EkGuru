'use strict';
(()=>{
const $=id=>document.getElementById(id);
const viewer=$('viewport'), leaves=$('leaves'), shelf=$('shelf'), pane=$('library');
const number=$('number'), seek=$('seek'), total=Number(seek.max);
const wide=matchMedia('(min-width:801px)');
const key='ekguru:colour:568:';
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(key+k))??d}catch{return d}};
const write=(k,v)=>{try{localStorage.setItem(key+k,JSON.stringify(v));return true}catch{return false}};
const clamp=v=>Math.max(1,Math.min(total,Math.floor(Number(v)||1)));
const atHash=()=>new URLSearchParams(location.hash.slice(1)).get('page');
let n=clamp(atHash()||read('page',1)),zoom=1,widthMode=false,two=false,mode='sections';
const saved=new Set(Array.isArray(read('saved',[]))?read('saved',[]).filter(k=>k>=1&&k<=total):[]);
let index=[],sections=[],visible=[],drag=null,seq=0;
const pagePath=i=>'web/'+i+'.webp',thumbPath=i=>'thumb/'+i+'.webp';
const info=i=>index[i-1]||['Page '+i,''];
const say=msg=>{$('status').textContent=msg};
const normal=s=>s.normalize('NFC').toLowerCase().trim();
const inSpread=()=>wide.matches&&two;
function range(p){
 if(!inSpread()||p===1||p===total)return [p];
 const left=p-p%2;return [left,left+1]
}
function title(i){return info(i).slice(0,2).filter(Boolean).join(' • ')}
function layout(){
 const ww=viewer.clientWidth-(wide.matches?36:16),hh=viewer.clientHeight-(wide.matches?28:16),count=visible.length||1;
 const fw=Math.max(100,ww/count),base=Math.min(fw,Math.max(100,hh*210/297));
 const w=Math.round(widthMode?fw:base*zoom);
 for(const el of leaves.children){el.style.width=w+'px';el.style.height=Math.round(w*297/210)+'px'}
 $('fit').textContent=widthMode?'Width':zoom===1?'Fit':Math.round(zoom*100)+'%';
 $('minus').disabled=!widthMode&&zoom<=1;$('plus').disabled=zoom>=4&&!widthMode;
 $('pair').setAttribute('aria-pressed',String(inSpread()));
 const hide=ww-w*count<155;
 $('prevSide').hidden=$('nextSide').hidden=hide;
}
function reflect(){
 const first=visible[0],last=visible[visible.length-1];
 for(const k of ['prev','prevSide','first'])$(k).disabled=first===1;
 for(const k of ['next','nextSide','last'])$(k).disabled=last===total;
 number.value=n;seek.value=n;seek.setAttribute('aria-valuetext','Page '+n+' of '+total);
 $('save').setAttribute('aria-pressed',String(saved.has(n)));
 $('save').title=saved.has(n)?'Remove bookmark':'Bookmark this page';
 $('save').setAttribute('aria-label',$('save').title);
 if(!pane.hidden)highlight();
}
function addLinks(box,i){
 if(i<=1||i>=total||box.querySelector('.spot'))return;
 function add(page,label,x,y,w,h){
  const a=document.createElement('button');a.className='spot';a.setAttribute('aria-label',label);a.title=label;
  Object.assign(a.style,{left:x/5.9528+'%',top:y/8.4189+'%',width:w/5.9528+'%',height:h/8.4189+'%'});
  a.onclick=()=>{go(page);viewer.focus({preventScroll:true})};box.append(a)
 }
 if(i===3)sections.forEach((s,k)=>add(s.start,s.en+' • '+s.hi,34,154+41.25*k,525,40));
 else add(3,'Contents • विषय-सूची',29,20,130,37);
}
// Annotations store only page-relative strokes. No buyer credentials, page images or PDFs.
const tones=['#d42e49','#2056d8','#05805d','#8433b8','#ffce17','#1c2132'];
let tool='hand',tone=0,marker=4,concealed=false,draft=null,lastTool='pen',noticeTimer;
const records=new Map();
function notice(msg,delay=2200){
 clearTimeout(noticeTimer);$('notice').textContent=msg;$('notice').hidden=false;
 noticeTimer=setTimeout(()=>$('notice').hidden=true,delay)
}
const memory=p=>{
 if(!records.has(p)){
 const raw=read('ink:'+p,[]);
 const paths=Array.isArray(raw)?raw.filter(s=>Array.isArray(s)&&['pen','hi','erase'].includes(s[0])&&tones[s[1]]&&[2,4,7].includes(s[2])&&Array.isArray(s[3])&&s[3].length>=2&&s[3].length%2===0&&s[3].every(Number.isFinite)):[];
 records.set(p,{paths,back:[],redo:[]})
 }
 return records.get(p)
};
function paint(c,s){
 const [kind,col,weight,points]=s;
 c.save();
 c.scale(c.canvas.width/1000,c.canvas.height/1414);
 c.globalCompositeOperation=kind==='erase'?'destination-out':'source-over';
 c.strokeStyle=c.fillStyle=tones[col];c.lineWidth=weight*(kind==='pen'?1:kind==='hi'?7:10);
 c.globalAlpha=kind==='hi'?.34:1;c.lineCap=c.lineJoin='round';c.beginPath();
 if(points.length===2){c.arc(points[0],points[1],c.lineWidth/2,0,2*Math.PI);c.fill()}
 else{c.moveTo(points[0],points[1]);for(let j=2;j<points.length;j+=2)c.lineTo(points[j],points[j+1]);c.stroke()}
 c.restore();
}
function drawInk(p){
 const cn=$('ink-'+p);if(!cn)return;
 const c=cn.getContext('2d');c.clearRect(0,0,cn.width,cn.height);
 for(const s of memory(p).paths)paint(c,s);
 if(draft&&draft.p===p&&draft.stroke)paint(c,draft.stroke)
}
function syncInk(){
 const m=memory(n);$('undo').disabled=!m.back.length;$('redo').disabled=!m.redo.length;
 $('clear').disabled=!m.paths.length;
 $('eye').setAttribute('aria-pressed',String(concealed));$('eye').title=concealed?'Show notes':'Hide notes';$('eye').setAttribute('aria-label',$('eye').title);
 const show=!$('pens').hidden;
 for(const leaf of leaves.children)leaf.classList.toggle('selected',show&&visible.length>1&&+leaf.dataset.page===n);
 leaves.classList.toggle('off',concealed);leaves.classList.toggle('drawing',show&&tool!=='hand'&&!concealed);
 document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(tool===b.dataset.tool)));
 document.querySelectorAll('[data-tone]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.tone===(tool==='hi'?marker:tone))));
 $('size').disabled=tool==='laser';$('clear').title='Clear notes on page '+n
}
function commit(p,paths,action='add'){
 const m=memory(p);
 if(action==='undo'){if(!m.back.length)return;m.redo.push(m.paths);m.paths=m.back.pop()}
 else{if(action==='redo'&&!m.redo.length)return;m.back.push(m.paths);if(m.back.length>40)m.back.shift();
 if(action==='redo')m.paths=m.redo.pop();else{m.redo=[];m.paths=paths}}
 drawInk(p);syncInk();
 if(!write('ink:'+p,m.paths))notice('Notes are available in this tab only. Browser storage is full or blocked.',4000)
}
const dot=document.createElement('i');dot.id='dot';dot.setAttribute('aria-hidden','true');
function finishStroke(save=true){
 if(!draft)return;
 const {p,stroke,target,id}=draft;draft=null;dot.remove();
 if(target.hasPointerCapture(id))target.releasePointerCapture(id);
 if(stroke&&save)commit(p,[...memory(p).paths,stroke]);else drawInk(p)
}
function activate(p){
 if(n===p||!visible.includes(p))return;
 n=p;reflect();syncInk();write('page',p);try{history.replaceState(null,'','#page='+p)}catch{}
}
function bindInk(box,p){
 const cn=document.createElement('canvas');cn.className='ink';cn.id='ink-'+p;
 cn.setAttribute('aria-hidden','true');cn.width=1500;cn.height=2121;box.append(cn);
 box.addEventListener('pointerdown',()=>{if(!draft)activate(p)},true);
 const pt=e=>{const r=cn.getBoundingClientRect();return [Math.round(1000*(e.clientX-r.left)/r.width),Math.round(1414*(e.clientY-r.top)/r.height)]};
 const laser=e=>{const xy=pt(e);dot.style.left=xy[0]/10+'%';dot.style.top=xy[1]/14.14+'%';if(dot.parentNode!==box)box.append(dot)};
 cn.onpointerdown=e=>{
 if(tool==='hand'||draft||e.button!==0||!e.isPrimary||concealed)return;
 e.preventDefault();cn.setPointerCapture(e.pointerId);
 draft={p,target:cn,id:e.pointerId,stroke:tool==='laser'?null:[tool,tool==='hi'?marker:tone,+$('size').value,pt(e)]};
 if(tool==='laser')laser(e);else drawInk(p)
 };
 cn.onpointermove=e=>{
 if(tool==='laser'&&!concealed&&e.pointerType!=='touch'&&!draft){laser(e);return}
 if(!draft||draft.target!==cn||draft.id!==e.pointerId)return;
 if(!draft.stroke){laser(e);return}
 const path=draft.stroke[3];
 for(const sample of (e.getCoalescedEvents?.()||[]).concat([e])){
 const [x,y]=pt(sample);if(x!==path[path.length-2]||y!==path[path.length-1])path.push(x,y)
 }
 if(!draft.raf)draft.raf=requestAnimationFrame(()=>{if(draft&&draft.target===cn){draft.raf=0;drawInk(p)}})
 };
 cn.onpointerup=cn.onlostpointercapture=e=>{if(draft?.id===e.pointerId)finishStroke()};
 cn.onpointercancel=e=>{if(draft?.id===e.pointerId)finishStroke(false)};
 cn.onpointerleave=()=>{if(!draft)dot.remove()}
}
function choose(t){
 finishStroke();dot.remove();tool=t;concealed=false;
 if(t!=='hand')lastTool=t;syncInk()
}
function teach(open){
 $('pens').hidden=!open;$('teach').setAttribute('aria-expanded',String(open));
 choose(open?lastTool:'hand');layout();
 if(open&&!read('hint',false)){notice('Draw on the page. Use the hand to scroll. Notes stay in this browser.',3800);write('hint',true)}
}
$('teach').onclick=()=>teach($('pens').hidden);$('finish').onclick=()=>teach(false);
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>choose(b.dataset.tool));
document.querySelectorAll('[data-tone]').forEach(b=>b.onclick=()=>{if(tool==='hi')marker=+b.dataset.tone;else tone=+b.dataset.tone;choose(tool==='hi'?'hi':'pen')});
$('undo').onclick=()=>commit(n,[],'undo');$('redo').onclick=()=>commit(n,[],'redo');
$('eye').onclick=()=>{finishStroke();dot.remove();concealed=!concealed;syncInk();notice(concealed?'Notes hidden. Tap the eye to bring them back.':'Notes visible')};
$('clear').onclick=()=>{finishStroke();if(memory(n).paths.length){commit(n,[]);notice('Page '+n+' cleared. Use Undo to restore.')}};


function leaf(i){
 const box=document.createElement('div');box.className='leaf loading';
 const img=new Image();img.className='page';img.alt='Page '+i+' • '+title(i);img.draggable=false;img.decoding='async';
 img.onload=()=>{box.classList.remove('loading');if(box.isConnected)drawInk(i)};
 img.onerror=()=>{
  box.classList.remove('loading');const btn=document.createElement('button');btn.className='retry';
  btn.textContent='Page '+i+' did not open. Retry';btn.onclick=()=>box.replaceWith(leaf(i))||layout();box.replaceChildren(btn);
 };
 box.dataset.page=i;img.src=pagePath(i);box.append(img);addLinks(box,i);bindInk(box,i);return box;
}
function go(v,record=true){
 finishStroke();dot.remove();n=clamp(v);visible=range(n);const stamp=++seq;
 leaves.replaceChildren(...visible.map(leaf));layout();reflect();syncInk();visible.forEach(drawInk);viewer.scrollTo(0,0);
 if(record){try{history.replaceState(null,'','#page='+n)}catch{}write('page',n)}
 say('Page '+visible.join(' and ')+' of '+total+'. '+title(n));
 if(!navigator.connection?.saveData)setTimeout(()=>{
  if(stamp!==seq)return;
  for(const i of [visible[visible.length-1]+1,visible[0]-1])if(i>0&&i<=total){const p=new Image();p.fetchPriority='low';p.src=pagePath(i)}
 },150);
}
const step=d=>{const dest=d>0?visible[visible.length-1]+1:visible[0]-1;if(dest>0&&dest<=total)go(dest)};
function setZoom(value,full=false){
 const fraction=(viewer.scrollLeft+viewer.clientWidth/2)/viewer.scrollWidth;
 const height=(viewer.scrollTop+viewer.clientHeight/2)/viewer.scrollHeight;
 zoom=Math.min(4,Math.max(1,value));widthMode=full;layout();
 viewer.scrollLeft=fraction*viewer.scrollWidth-viewer.clientWidth/2;viewer.scrollTop=height*viewer.scrollHeight-viewer.clientHeight/2;
 if(zoom===1)viewer.scrollTo(0,0)
}
function showPane(on){
 pane.hidden=!on;$('toc').setAttribute('aria-expanded',String(on));
 if(on){renderShelf();$('close').focus()}else $('toc').focus();
 layout();
}
function highlight(){
 for(const el of shelf.querySelectorAll('button'))el.setAttribute('aria-current',String(n>=+el.dataset.start&&n<=+el.dataset.end))
}
function renderShelf(){
 const s=normal($('search').value),list=document.createDocumentFragment();
 const active=s?'pages':mode;
 document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===active)));
 function add(start,end,en,hi,picture){
  const b=document.createElement('button');b.dataset.start=start;b.dataset.end=end;
  if(picture){const i=new Image();i.loading='lazy';i.decoding='async';i.alt='';i.src=thumbPath(start);b.append(i)}
  const name=document.createElement('span'),sub=document.createElement('small'),num=document.createElement('b');
  name.textContent=en;sub.textContent=hi;sub.lang='hi';name.append(sub);num.textContent=start===end?String(start):start+'–'+end;
  b.append(name,num);b.onclick=()=>{go(start);if(!wide.matches)showPane(false)};list.append(b)
 }
 if(active==='sections'){
  add(1,1,'Cover','मुखपृष्ठ',false);add(2,3,'Welcome & contents','परिचय और सूची',false);
  for(const x of sections)add(x.start,x.end,x.en,x.hi,false);
  add(total-2,total,'My gallery & back cover','मेरी छोटी प्रदर्शनी',false)
 }else{
  for(let i=1;i<=total;i++){
   if(active==='saves'&&!saved.has(i))continue;
   const data=info(i);
   if(s&&!(String(i)===s||normal(data.join(' ')).includes(s)))continue;
   add(i,i,data[0],data[1],true);
  }
 }
 if(!list.childNodes.length){const p=document.createElement('p');p.textContent=s?'No matching pages. Try a picture name or page number.':'Tap the bookmark icon to save a page on this device.';list.append(p)}
 shelf.replaceChildren(list);highlight();shelf.scrollTop=0;
 if(!s){const here=shelf.querySelector('[aria-current=true]');if(here)shelf.scrollTop=Math.max(0,here.offsetTop-shelf.offsetTop-85)}
}
$('toc').onclick=()=>showPane(pane.hidden);$('close').onclick=()=>showPane(false);
$('search').oninput=renderShelf;
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;$('search').value='';renderShelf()});
$('save').onclick=()=>{saved.has(n)?saved.delete(n):saved.add(n);write('saved',[...saved]);reflect();if(!pane.hidden&&mode==='saves')renderShelf();say(saved.has(n)?'Page saved':'Bookmark removed')};
$('pair').onclick=()=>{two=!two;zoom=1;widthMode=false;go(n)};
$('get').onclick=()=>$('files').showModal();$('done').onclick=()=>$('files').close();
$('minus').onclick=()=>setZoom(widthMode?1:zoom-.25);
$('plus').onclick=()=>setZoom(widthMode?Math.min(4,Math.max(1,(viewer.clientWidth-(wide.matches?36:16))/(Math.max(1,viewer.clientHeight-(wide.matches?28:16))*210/297*(visible.length||1)))+.25):zoom+.25);
$('fit').onclick=()=>setZoom(1,!widthMode&&zoom===1);
$('next').onclick=$('nextSide').onclick=()=>step(1);$('prev').onclick=$('prevSide').onclick=()=>step(-1);
$('first').onclick=()=>go(1);$('last').onclick=()=>go(total);
$('jump').onsubmit=e=>{e.preventDefault();go(number.value||n);number.blur()};
number.onfocus=()=>number.select();number.onchange=()=>go(number.value||n);
seek.oninput=()=>{number.value=seek.value};seek.onchange=()=>go(seek.value);
if(!document.fullscreenEnabled)$('expand').hidden=true;
$('expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{say('Full screen is unavailable in this browser.')}};
document.addEventListener('fullscreenchange',()=>{$('expand').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen');layout()});
document.addEventListener('keydown',e=>{
 if($('files').open||e.target.tagName==='INPUT'||e.target.tagName==='SELECT')return;
 if(e.ctrlKey||e.metaKey){
 if(!$('pens').hidden&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();commit(n,[],e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo')}
 return
 }
 if(e.altKey)return;
 if(e.key==='Escape'&&pane.hidden&&!$('pens').hidden){teach(false);return}
 if(e.key==='Escape'&&!pane.hidden){showPane(false);return}
 if(e.target.tagName==='INPUT')return;
 const keys={ArrowLeft:()=>step(-1),ArrowRight:()=>step(1),Home:()=>go(1),End:()=>go(total),'+':()=>setZoom(zoom+.25),'-':()=>setZoom(zoom-.25),'0':()=>setZoom(1)};
 if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
});
viewer.addEventListener('touchstart',e=>{drag=!leaves.classList.contains('drawing')&&e.touches.length===1&&viewer.scrollWidth<=viewer.clientWidth+2&&(!window.visualViewport||window.visualViewport.scale<=1)?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
viewer.addEventListener('touchend',e=>{if(!drag||e.touches.length||leaves.classList.contains('drawing'))return;const dx=e.changedTouches[0].clientX-drag[0],dy=e.changedTouches[0].clientY-drag[1];drag=null;if(Math.abs(dx)>52&&Math.abs(dx)>Math.abs(dy)*1.7)step(dx<0?1:-1)},{passive:true});
viewer.addEventListener('touchcancel',()=>{drag=null});
window.addEventListener('hashchange',()=>go(atHash()||1));
wide.addEventListener('change',()=>go(n,false));new ResizeObserver(layout).observe(viewer);
go(n,false);
fetch('pages.json?v=568').then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
 index=data.items;sections=data.sections;Array.from(leaves.children).forEach((b,j)=>addLinks(b,visible[j]));leaves.querySelectorAll('img').forEach((pic,i)=>pic.alt=title(visible[i]));if(!pane.hidden)renderShelf()
}).catch(()=>{sections=[{start:4,end:total-3,en:'All activities',hi:'सभी अभ्यास'}];if(!pane.hidden)renderShelf()});
if(location.hostname==='ekguru.shop'||location.hostname==='www.ekguru.shop'){
 fetch('https://checkout.ekguru.shop/catalog',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{if(data&&data.drawingPages===0)location.replace('../')}).catch(()=>{})
}
})();