'use strict';
(()=>{
const $=id=>document.getElementById(id);
const viewer=$('viewport'), leaves=$('leaves'), shelf=$('shelf'), pane=$('library');
const number=$('number'), seek=$('seek'), total=Number(seek.max);
const wide=matchMedia('(min-width:801px)');
const key='ekguru:colour:568:';
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(key+k))??d}catch{return d}};
const write=(k,v)=>{try{localStorage.setItem(key+k,JSON.stringify(v))}catch{}};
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
function leaf(i){
 const box=document.createElement('div');box.className='leaf loading';
 const img=new Image();img.className='page';img.alt='Page '+i+' • '+title(i);img.draggable=false;img.decoding='async';
 img.onload=()=>box.classList.remove('loading');
 img.onerror=()=>{
  box.classList.remove('loading');const btn=document.createElement('button');btn.className='retry';
  btn.textContent='Page '+i+' did not open. Retry';btn.onclick=()=>box.replaceWith(leaf(i))||layout();box.replaceChildren(btn);
 };
 img.src=pagePath(i);box.append(img);addLinks(box,i);return box;
}
function go(v,record=true){
 n=clamp(v);visible=range(n);const stamp=++seq;
 leaves.replaceChildren(...visible.map(leaf));layout();reflect();viewer.scrollTo(0,0);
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
 if($('files').open||e.metaKey||e.altKey||e.ctrlKey)return;
 if(e.key==='Escape'&&!pane.hidden){showPane(false);return}
 if(e.target.tagName==='INPUT')return;
 const keys={ArrowLeft:()=>step(-1),ArrowRight:()=>step(1),Home:()=>go(1),End:()=>go(total),'+':()=>setZoom(zoom+.25),'-':()=>setZoom(zoom-.25),'0':()=>setZoom(1)};
 if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
});
viewer.addEventListener('touchstart',e=>{drag=e.touches.length===1&&viewer.scrollWidth<=viewer.clientWidth+2&&(!window.visualViewport||window.visualViewport.scale<=1)?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
viewer.addEventListener('touchend',e=>{if(!drag||e.touches.length)return;const dx=e.changedTouches[0].clientX-drag[0],dy=e.changedTouches[0].clientY-drag[1];drag=null;if(Math.abs(dx)>52&&Math.abs(dx)>Math.abs(dy)*1.7)step(dx<0?1:-1)},{passive:true});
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