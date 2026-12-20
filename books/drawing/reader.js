'use strict';
const api='https://checkout.ekguru.shop',q=s=>document.querySelector(s), field=q('#page'),area=q('section'),note=q('#notice'),retry=q('#retry');
let count=0,current=1,serial=0;
const saveKey='ekguru-drawing-page';
function remembered(){try{return Number(localStorage.getItem(saveKey))||1}catch{return 1}}
function go(value){
 const n=Math.min(count,Math.max(1,Math.floor(Number(value)||1)));if(!count)return;
 const seq=++serial;current=n;field.value=n;q('#prev').disabled=n===1;q('#next').disabled=n===count;
 note.textContent='Opening page '+n+'…';retry.hidden=true;area.hidden=true;
 const pic=new Image();pic.alt='Kids’ Drawing and Colouring · Page '+n+' of '+count;pic.draggable=false;
 pic.onload=()=>{if(seq!==serial)return;area.replaceChildren(pic);area.hidden=false;area.scrollLeft=0;area.scrollTop=0;note.textContent='';
 history.replaceState(null,'','#page='+n);try{localStorage.setItem(saveKey,String(n))}catch{}};
 pic.onerror=()=>{if(seq!==serial)return;note.textContent='This page could not load. Please try again.';retry.hidden=false};
 pic.src=api+'/drawing/'+n+'.jpg';
}
async function start(){retry.hidden=true;try{
 const r=await fetch(api+'/catalog');if(!r.ok)throw Error();
 const {drawingPages}=await r.json();
 if(!Number.isInteger(drawingPages)||drawingPages<1){location.replace('../');return}
 document.title='Kids’ Drawing and Colouring · चित्र बनाओ, रंग भरो | EkGuru';
 q('h1').textContent='Kids’ Drawing & Colouring';
 q('.title p').textContent='चित्र बनाओ, रंग भरो';
 q('.title').hidden=false;
 q('header span').hidden=false;
 count=drawingPages;field.max=count;q('#total').textContent='/ '+count;q('nav').hidden=false;
 go(new URLSearchParams(location.hash.slice(1)).get('page')||remembered());
}catch{location.replace('../')}}
q('form').onsubmit=e=>{e.preventDefault();go(field.value)};q('#prev').onclick=()=>go(current-1);q('#next').onclick=()=>go(current+1);
retry.onclick=()=>count?go(current):start();
q('#zoom').onclick=e=>{const on=area.classList.toggle('zoom');e.currentTarget.setAttribute('aria-pressed',String(on));e.currentTarget.textContent=on?'Fit':'Zoom'};
document.addEventListener('keydown',e=>{if(e.target===field||e.altKey||e.ctrlKey||e.metaKey||area.classList.contains('zoom'))return;
 if(e.key==='ArrowLeft'&&current>1)go(current-1);if(e.key==='ArrowRight'&&current<count)go(current+1)});
area.addEventListener('contextmenu',e=>e.preventDefault());start();