'use strict';

const book = document.body.dataset.book;
const chapter = document.body.dataset.chapter;
const titles = {teacher: '교사의 질문 바꾸기', life: '삶의 변화를 위한 질문수업'};
const prose = document.querySelector('.prose');
const popup = document.querySelector('#panel');
const panelTitle = document.querySelector('#panel-title');
const panelBody = document.querySelector('#panel-body');
const notice = document.querySelector('#notice');
const selectionTools = document.querySelector('#selection');
const storagePrefix = 'question-class-library/1/';
const chapterTitle = document.querySelector('.chapter-head h1')?.textContent || '';
const route = (b, c, block = '') => '/webbook/' + b + '/read/' + c + '/' + (block ? '#' + encodeURIComponent(block) : '');
const getKey = (name, scope = book) => storagePrefix + scope + '/' + name;
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { say('브라우저 저장 공간을 사용할 수 없습니다.'); return false; }
}
let noticeTimer;
function say(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 2400);
}
function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function actionLink(text, url) {
  const node = el('a', text);
  node.href = url;
  return node;
}
function openPanel(title) {
  panelTitle.textContent = title;
  panelBody.replaceChildren();
  popup.setAttribute('aria-labelledby', 'panel-title');
  if (!popup.open) popup.showModal();
}
popup.addEventListener('click', e => {
  if (e.target !== popup) return;
  const r = popup.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) popup.close();
});


// The original edition stored one local key per workbook answer and a single reading position.
function importFirstEditionReading() {
  const old = read('qs-reading', null);
  const lastKey = getKey('last','life');
  if (old && !read(lastKey,null)) {
    const match = /^\/webbook\/read\/([a-z-]+)\/?$/.exec(old.path || '');
    if (match && Number.isFinite(old.y)) save(lastKey,{chapter:match[1], y:Math.max(0,old.y)});
  }
  const imported = getKey('original-workbook-imported','life');
  if (read(imported,false)) return;
  const answersKey = getKey('responses','life');
  const answers = read(answersKey,{});
  let changed = false;
  for (const [id,[block,title]] of Object.entries({"10-3":["life-workbook-cc2df8d953","내가 오래 품고 살아온 질문은 무엇인가?"],"10-4":["life-workbook-f8297e499c","그 질문 덕분에 열린 것은 무엇이고, 잘 보지 못하게 된 것은 무엇인가?"],"10-5":["life-workbook-8f829b246c","앞으로 품고 싶은 질문은 무엇인가?"],"10-8":["life-workbook-b4015a04d9","내가 자주 하는 질문:"],"10-9":["life-workbook-ae03e74037","나에서 너나 우리로 중심을 옮기면:"],"10-10":["life-workbook-48a691d032","‘어떻게’ 전에 원하는 ‘무엇’을 물으면:"],"10-11":["life-workbook-78459820bf","잘 안 되는 것 대신 이미 잘되는 것에 ‘왜’를 붙이면:"],"10-12":["life-workbook-6e3a981670","‘나에게’와 ‘지금’을 붙여 범위를 줄이면:"],"10-13":["life-workbook-538430d8d3","바꾼 질문에 내가 먼저 답해 보니 알게 된 것:"],"grid-0":["life-workbook-6b86b273ff","1"],"grid-1":["life-workbook-d4735e3a26","2"],"grid-2":["life-workbook-4e07408562","3"],"grid-3":["life-workbook-4b227777d4","4"],"grid-4":["life-workbook-ef2d127de3","5"],"grid-5":["life-workbook-e7f6c01177","6"],"grid-6":["life-workbook-7902699be4","7"],"grid-7":["life-workbook-2c624232cd","8"],"grid-8":["life-workbook-19581e27de","9"],"matrix-0":["life-workbook-e7b5dab44d","변화의 유익"],"matrix-1":["life-workbook-f70d3e2e99","유지의 유익"],"matrix-2":["life-workbook-26c4961b89","변화의 대가"],"matrix-3":["life-workbook-ff4e58df88","유지의 대가"],"10-20":["life-workbook-ebcad866b2","지금 마음이 더 머무는 쪽과 그 이유:"],"10-21":["life-workbook-0ad8396c4d","결정을 위해 더 알아보거나 도움받고 싶은 것:"],"10-24":["life-workbook-1ef7f51159","함께 오래 다뤄 보고 싶은 질문:"],"10-25":["life-workbook-3aff152ae8","시간 — 언제, 얼마나, 어떤 간격으로 만날 것인가?"],"10-26":["life-workbook-0d67a158fe","공간 — 답을 어디에 쓰고, 쌓고, 다시 볼 것인가?"],"10-27":["life-workbook-2396bf7c75","사람 — 누구와 함께하고, 서로 어떻게 들어 줄 것인가?"],"10-28":["life-workbook-b94a4f5ff0","다음 만남 전에 해 볼 작은 행동 하나:"]})) {
    const value = read('qs-note-'+id,null);
    if (typeof value==='string' && value.trim() && !(id in answers)) {
      answers[id] = {chapter:'workbook',block,title,value};
      changed = true;
    }
  }
  if (!changed || save(answersKey,answers)) save(imported,true);
}
importFirstEditionReading();

const fontKey = getKey('size','preferences');
const sizes = [1, 1.07, 1.14, 1.23, 1.34, 1.47, 1.6];
let sizeIndex = Math.max(0, Math.min(sizes.length - 1, Number(read(fontKey, 2))));
function applySize() {
  document.documentElement.style.setProperty('--read-size', sizes[sizeIndex] + 'rem');
  for (const [name, disabled] of [['smaller', sizeIndex <= 0], ['larger', sizeIndex >= sizes.length - 1]]) {
    const button = document.querySelector('[data-act="'+name+'"]');
    if (button) button.disabled = disabled;
  }
}
applySize();

const blocks = prose ? Array.from(prose.querySelectorAll('[data-block]')).filter(n => n.id) : [];
function currentBlock() {
  const top = (document.querySelector('.tools')?.getBoundingClientRect().bottom || 0) + 18;
  return blocks.find(n => n.getBoundingClientRect().bottom > top) || blocks.at(-1);
}
function bookmark() {
  const block = currentBlock();
  if (!block) return;
  const marks = read(getKey('bookmarks'), []);
  if (marks.some(m => m.chapter === chapter && m.block === block.id)) {
    say('이 문단에 이미 책갈피가 있습니다.'); return;
  }
  marks.push({chapter, block:block.id, title:chapterTitle, excerpt:block.textContent.trim().slice(0,95)});
  if (save(getKey('bookmarks'), marks)) say('책갈피를 꽂았습니다.');
}
function memo() {
  openPanel('장 메모');
  panelBody.append(el('p', chapterTitle, 'panel-help'));
  const field = el('textarea');
  field.rows = 6; field.setAttribute('aria-label', '장 메모 내용'); field.placeholder = '이 장을 읽으며 떠오른 생각을 적어 보세요.';
  field.value = read(getKey('memos'), {})[chapter]?.value || '';
  field.addEventListener('input', () => {
    const memos = read(getKey('memos'), {});
    if (field.value.trim()) memos[chapter] = {title:chapterTitle,value:field.value};
    else delete memos[chapter];
    save(getKey('memos'), memos);
  });
  const end = el('div','','panel-actions'), done = el('button','닫기','ghost');
  done.onclick = () => popup.close();end.append(done);
  panelBody.append(field,el('p','이 브라우저에 자동으로 저장됩니다.','panel-help'),end);
  field.focus();
}

for (const field of document.querySelectorAll('textarea[data-note]')) {
  const id = field.dataset.note;
  field.value = read(getKey('responses'), {})[id]?.value || '';
  field.addEventListener('input', () => {
    const responses = read(getKey('responses'), {});
    const owner = field.closest('[data-block]') || field.closest('label')?.closest('[id]');
    const label = field.closest('label');
    if (field.value.trim()) responses[id] = {value:field.value, chapter, block:owner?.id || '', title:label?.textContent.trim() || chapterTitle};
    else delete responses[id];
    save(getKey('responses'), responses);
  });
}
const resume = document.querySelector('[data-resume]');
if (resume) {
  const last = read(getKey('last'), null);
  if (last && document.querySelector('.contents a[href="'+CSS.escape(route(book,last.chapter))+'"]')) {
    resume.href = route(book,last.chapter) + '?resume';
    resume.querySelector('span').textContent = '이어서 읽기';
  }
}
let tracking = false;
let timer;
function storePosition() {
  if (!tracking || !chapter) return;
  const b = currentBlock();
  const position = {chapter, title:chapterTitle, y:Math.round(scrollY), block:b?.id, offset:b?.getBoundingClientRect().top};
  save(getKey('last'), position);
}
if (chapter) {
  const last = read(getKey('last'), null);
  window.addEventListener('pagehide', storePosition);
  window.addEventListener('scroll', () => {
    if (!tracking) return;
    clearTimeout(timer); timer = setTimeout(storePosition, 180);
  }, {passive:true});
  window.addEventListener('pageshow', async e => {
    if (e.persisted) { tracking = true; return; }
    await document.fonts.ready;
    const hash = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (hash) hash.scrollIntoView();
    else if (new URLSearchParams(location.search).has('resume') && last?.chapter === chapter) {
      const anchor = document.getElementById(last.block);
      if (anchor && Number.isFinite(last.offset)) scrollBy(0,anchor.getBoundingClientRect().top-last.offset);
      else scrollTo(0,last.y || 0);
    }
    tracking = true; storePosition();
  });
}

let searchData;
async function searchableBooks() {
  if (!searchData) searchData = Promise.all(Object.keys(titles).map(async b => {
    const res = await fetch('/webbook/data/'+b+'.json');
    if (!res.ok) throw Error('load');
    const data = await res.json();
    return data.chapters.map(ch => {
      const doc = new DOMParser().parseFromString(ch.html, 'text/html');
      const rows = [{id:'',text:ch.title}];
      for (const node of doc.querySelectorAll('[data-block]')) {
        if (node.querySelector('[data-block]')) continue;
        const text = node.textContent.replace(/\s+/g,' ').trim();
        if (text) rows.push({id:node.id,text});
      }
      return {book:b,chapter:ch.id,title:ch.title,rows};
    });
  })).then(groups=>groups.flat()).catch(err=>{searchData=undefined;throw err;});
  return searchData;
}
function searchPanel() {
  openPanel('본문 검색');
  const input = el('input');input.type = 'search';input.placeholder = '찾을 말을 입력하세요';input.setAttribute('aria-label','두 강연록에서 찾을 말');
  const message = el('p','두 강연록의 제목과 본문에서 찾습니다.','panel-help');
  message.setAttribute('aria-live','polite');
  const list = el('ul','','search-list');panelBody.append(input,message,list);input.focus();
  let version = 0;
  input.addEventListener('input',async () => {
    const current = ++version, query = input.value.trim().toLocaleLowerCase();
    list.replaceChildren();
    if (!query) {message.textContent='두 강연록의 제목과 본문에서 찾습니다.';return;}
    message.textContent='찾는 중…';
    let docs;
    try { docs=await searchableBooks(); }
    catch { if(current===version)message.textContent='본문을 불러오지 못했습니다. 다시 시도해 주세요.';return; }
    if (version!==current) return;
    let count=0;
    for (const doc of docs) for (const row of doc.rows) {
      const index=row.text.toLocaleLowerCase().indexOf(query);
      if (index<0) continue;
      count++;
      if (count>60) continue;
      const li=el('li'), a=actionLink('',route(doc.book,doc.chapter,row.id));
      a.append(el('span',titles[doc.book]+' · '+doc.title,'result-meta'));
      const start=Math.max(0,index-22),end=Math.min(row.text.length,index+query.length+38);
      const bar=el('span');bar.append((start?'…':'')+row.text.slice(start,index),el('mark',row.text.slice(index,index+query.length)),row.text.slice(index+query.length,end)+(end<row.text.length?'…':''));
      a.append(bar);li.append(a);list.append(li);
    }
    message.textContent=count ? (count>60?'검색 결과 '+count+'개 중 처음 60개':'검색 결과 '+count+'개') : '일치하는 구절이 없습니다.';
  });
}

function journal() {
  openPanel('나의 독서 기록');panelBody.append(el('p','책갈피와 메모, 기록지에 쓴 답은 이 브라우저에 저장됩니다.','panel-help'));
  for (const b of Object.keys(titles)) {
    const group=el('section','','panel-group'),list=el('ul','','journal-list'); group.append(el('h3',titles[b]));
    const add = (type,title,excerpt,dest,remove) => {
      const li=el('li'),a=actionLink('',dest);
      a.append(el('span',type,'result-meta'),el('strong',title),el('div',excerpt,'excerpt'));li.append(a);
      if (remove) {
        const del=el('button','삭제');del.setAttribute('aria-label',title+' 책갈피 삭제');
        del.onclick=()=>{remove();journal();};li.append(del);
      }
      list.append(li);
    };
    for (const m of read(getKey('bookmarks',b),[])) {
      add('책갈피',m.title,m.excerpt,route(b,m.chapter,m.block),()=>{
        const k=getKey('bookmarks',b);
        save(k,read(k,[]).filter(x=>x.chapter!==m.chapter || x.block!==m.block));
      });
    }
    for (const [c,m] of Object.entries(read(getKey('memos',b),{}))) {
      add('장 메모',m.title,m.value.slice(0,140),route(b,c)+'?memo');
    }
    for (const r of Object.values(read(getKey('responses',b),{}))) {
      add('질문 기록지',r.title,r.value.slice(0,140),route(b,r.chapter,r.block));
    }
    group.append(list.children.length?list:el('p','아직 저장한 기록이 없습니다.','empty'));panelBody.append(group);
  }
}

const annotKey = getKey('annotations/'+chapter);
let annotations = read(annotKey, {});
let selectionParts = [];
function textNodes(node) {
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
}
function paint(block) {
  block.querySelectorAll('span[data-stroke]').forEach(s=>s.replaceWith(...s.childNodes));
  block.normalize();
  const marks=annotations[block.id] || [];
  if (!marks.length) return;
  let offset=0;
  for (const n of textNodes(block)) {
    const text=n.data,low=offset,high=offset+text.length;offset=high;
    const inside=marks.filter(m=>m.end>low && m.start<high);if(!inside.length)continue;
    const bounds=[...new Set([low,high,...inside.flatMap(m=>[Math.max(low,m.start),Math.min(high,m.end)])])].sort((a,b)=>a-b);
    const frag=document.createDocumentFragment();
    for(let i=1;i<bounds.length;i++){
      const a=bounds[i-1],b=bounds[i],str=text.slice(a-low,b-low);
      const active=inside.filter(m=>m.start<b && m.end>a);
      if(!active.length){frag.append(str);continue;}
      const span=el('span',str);span.dataset.stroke='';
      span.className=[...new Set(active.map(m=>m.type==='highlight'?'hl':'ul'))].join(' ');
      frag.append(span);
    }
    n.replaceWith(frag);
  }
}
function clipSelection(range, node) {
  if (!range.intersectsNode(node) || node.matches('figure,label') || node.querySelector('[data-block],textarea')) return null;
  const whole=document.createRange();whole.selectNodeContents(node);
  if (range.compareBoundaryPoints(Range.START_TO_START,whole)>0) whole.setStart(range.startContainer,range.startOffset);
  if (range.compareBoundaryPoints(Range.END_TO_END,whole)<0) whole.setEnd(range.endContainer,range.endOffset);
  if(whole.collapsed)return null;
  const prefix=document.createRange();prefix.selectNodeContents(node);prefix.setEnd(whole.startContainer,whole.startOffset);
  const start=prefix.toString().length;
  return {node,start,end:start+whole.toString().length};
}
function showSelection() {
  if(!selectionTools)return;
  const sel=getSelection();
  if(popup.open || !sel.rangeCount || sel.isCollapsed || !prose.contains(sel.anchorNode) || !prose.contains(sel.focusNode)){
    selectionParts=[];selectionTools.hidden=true;return;
  }
  const range=sel.getRangeAt(0);
  selectionParts=blocks.map(n=>clipSelection(range,n)).filter(p=>p && p.end>p.start);
  selectionTools.hidden=!selectionParts.length;if(selectionTools.hidden)return;
  const box=range.getBoundingClientRect();
  selectionTools.style.left=Math.min(innerWidth-selectionTools.offsetWidth-8,Math.max(8,box.left))+'px';
  selectionTools.style.top=Math.min(innerHeight-selectionTools.offsetHeight-8,Math.max(6,box.top-selectionTools.offsetHeight-6))+'px';
}
function applyAnnotation(type) {
  const held=selectionParts.slice();
  for(const {node,start,end} of held){
    let marks=annotations[node.id]||[];
    if(type==='clear'){
      marks=marks.flatMap(m=>{
        if(m.end<=start || m.start>=end)return [m];
        const split=[];if(m.start<start)split.push({...m,end:start});if(m.end>end)split.push({...m,start:end});return split;
      });
    }else{
      let lo=start,hi=end;
      marks=marks.filter(m=>{
        if(m.type!==type || m.end<start || m.start>end)return true;
        lo=Math.min(lo,m.start);hi=Math.max(hi,m.end);return false;
      });marks.push({start:lo,end:hi,type});
    }
    if(marks.length)annotations[node.id]=marks;else delete annotations[node.id];
  }
  getSelection().removeAllRanges();
  held.forEach(({node})=>paint(node));selectionTools.hidden=true;
  if(save(annotKey,annotations))say(type==='clear'?'선택한 구간의 표시를 지웠습니다.':'선택한 구절에 표시했습니다.');
}
if (prose) {
  blocks.filter(b=>annotations[b.id]).forEach(paint);
  document.addEventListener('selectionchange',showSelection);
  selectionTools.addEventListener('pointerdown',e=>e.preventDefault());
  selectionTools.addEventListener('click',e=>{if(e.target.dataset.annot)applyAnnotation(e.target.dataset.annot);});
  for (const img of prose.querySelectorAll('img')) {
    if(img.closest('a'))continue;
    const caption=img.closest('figure')?.querySelector('figcaption')?.textContent || img.alt || '본문 그림';
    img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label',caption+' 확대');
    const zoom=()=>{openPanel(caption);const big=el('img','','panel-image');big.alt=caption;big.src=img.currentSrc||img.src;panelBody.append(big);};
    img.addEventListener('click',zoom);
    img.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();zoom();}});
  }
  if(new URLSearchParams(location.search).has('memo'))memo();
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-act]');
  if(!btn)return;
  switch(btn.dataset.act){
    case 'close':popup.close();break;
    case 'journal':journal();break;
    case 'search':searchPanel();break;
    case 'memo':memo();break;
    case 'mark':bookmark();break;
    case 'larger':case 'smaller':
      sizeIndex+=btn.dataset.act==='larger'?1:-1;applySize();save(fontKey,sizeIndex);break;
  }
});
panelBody.addEventListener('click', e => {
  if(e.target.closest('a[href]') && popup.open) popup.close();
});
