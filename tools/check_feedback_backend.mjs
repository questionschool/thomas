import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import crypto from 'node:crypto';import path from 'node:path';import{fileURLToPath}from'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
class Sheet{constructor(headers){this.rows=[headers]}getLastRow(){return this.rows.length}getLastColumn(){return this.rows[0].length}appendRow(row){this.rows.push(row.map(x=>typeof x==='string'&&x.startsWith("'")?x.slice(1):x));return this}setFrozenRows(){}setColumnWidth(){}deleteRow(n){this.rows.splice(n-1,1)}getRange(r,c,n=1,m=1){const self=this;return{getValues:()=>self.rows.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+m)),setNumberFormat(){return this},setBackground(){return this},setFontWeight(){return this},createTextFinder(id){return{matchEntireCell(){return this},findNext(){const i=self.rows.findIndex((row,j)=>j>=r-1&&j<r-1+n&&row[c-1]===id);return i<0?null:{getRow:()=>i+1}}}}}}}
const pdf=new Sheet(['ID','date','name','affiliation','email','consent','type']),feedback=new Sheet(['ID','date','nickname','message','visibility','consent']);const sheets={'PDF 신청 명단':pdf,'웹북 소감':feedback},cache=new Map(),props=new Map([['SPREADSHEET_ID','private']]);let lock=false;
const ctx={Date,console,ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k)??null,setProperty:(k,v)=>props.set(k,v),setProperties:values=>Object.entries(values).forEach(([k,v])=>props.set(k,v))})},LockService:{getScriptLock:()=>({tryLock:()=>{lock=true;return true},hasLock:()=>lock,releaseLock:()=>{lock=false}})},SpreadsheetApp:{openById:()=>({getSheetByName:name=>sheets[name],getId:()=> 'private',setSpreadsheetTimeZone(){},getUrl:()=> 'private-sheet'}),flush(){}},ScriptApp:{getProjectTriggers:()=>[{getHandlerFunction:()=> 'deleteExpiredRequests'}]},Utilities:{DigestAlgorithm:{SHA_256:1},computeDigest:(_,s)=>crypto.createHash('sha256').update(s).digest(),base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url'),formatDate:d=>d.toISOString().slice(0,19).replace('T',' ')},CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)})}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(root+'/backend/google-apps-script/Code.gs','utf8'),ctx);const post=v=>ctx.doPost({postData:{contents:JSON.stringify(v)}});const get=p=>ctx.doGet({parameter:{action:'feedback',...p}});const base={action:'feedback',nickname:'공개 독자',message:'<img src=x onerror=alert(1)> 마음에 남은 질문',visibility:'public',consent:true,website:'',requestId:crypto.randomUUID()};
assert.equal(post({...base,consent:false}).ok,false);assert.equal(feedback.rows.length,1);assert.equal(post(base).ok,true);assert.equal(post(base).ok,true);assert.equal(feedback.rows.length,2);assert.equal(post({...base,visibility:'private'}).ok,false);
const hidden={...base,nickname:'비공개 별칭',message:'비공개 본문은 외부에 나오면 안 됩니다.',visibility:'private',requestId:crypto.randomUUID()};assert.equal(post(hidden).ok,true);let feed=get({});assert.equal(feed.items.length,1);assert(!JSON.stringify(feed).includes(hidden.nickname));assert(!JSON.stringify(feed).includes(hidden.message));assert(!JSON.stringify(get({visibility:'private'})).includes(hidden.message));
const formula={...base,nickname:'=1+1',message:'=SUM(1,2)',requestId:crypto.randomUUID()};assert.equal(post(formula).ok,true);assert.equal(feedback.rows.at(-1)[2],'=1+1');assert.equal(feedback.rows.at(-1)[3],'=SUM(1,2)');
const registration={name:'설정 확인',affiliation:'개인',email:'test@example.com',consent:true,website:'',requestId:crypto.randomUUID()};assert.equal(post(registration).ok,true);assert.equal(post(registration).ok,true);assert.equal(pdf.rows.length,2);assert(!JSON.stringify(get({})).includes('test@example.com'));
ctx.setup();assert.equal(pdf.rows.length,2);assert.equal(feedback.rows.length,4);
for(let i=0;i<16;i++)feedback.rows.push(['row-'+i,new Date(),'독자'+i,'공개 소감'+i,'public','2026-11-07']);
const first=get({limit:12}),second=get({limit:12,before:first.nextBefore});assert.equal(first.items.length,12);assert.equal(second.items.length,6);assert.equal(new Set([...first.items,...second.items].map(x=>x.id)).size,18);
feedback.rows.push(['expired',new Date(Date.now()-366*86400000),'지난 독자','보관기간 지난 글','public','old']);pdf.rows.push(['expired-pdf',new Date(Date.now()-366*86400000),'old','old','old','old','old']);assert(!JSON.stringify(get({limit:20})).includes('보관기간 지난 글'));ctx.deleteExpiredRequests();assert(!feedback.rows.some(x=>x[0]==='expired'));assert(!pdf.rows.some(x=>x[0]==='expired-pdf'));

assert.equal(ctx.pdfDownloadCount_(),1);assert.equal(post(registration).ok,true);assert.equal(ctx.pdfDownloadCount_(),1);
pdf.rows.push(['b87473ac-e4c3-4ab0-b752-cfe9e7fdbb70',new Date(),'test','test','test','v','일반 신청']);assert.equal(ctx.pdfDownloadCount_(),1);pdf.rows.pop();
pdf.rows=pdf.rows.slice(0,1);assert.equal(ctx.pdfDownloadCount_(),1);
assert.equal(post({...registration,email:'next@example.com',requestId:crypto.randomUUID()}).ok,true);assert.equal(ctx.pdfDownloadCount_(),2);
console.log('PASS: PDF aggregate, verification exclusion, duplicate requests, retained aggregate after row deletion');
console.log('PASS: public/private privacy, PDF compatibility, idempotency, formula escaping, setup preservation, pagination, retention');


const teacherRequest = {...registration, action:'bookPdf', book:'teacher', requestId:crypto.randomUUID()};
const before = pdf.rows.length;
assert.equal(post(teacherRequest).ok, false);
assert.equal(pdf.rows.length, before);
const keyByBook = Object.fromEntries(['life','teacher'].map(book => [book,crypto.randomBytes(32).toString('base64')]));
sheets['웹북 도서 설정'] = {getRange(a1){
  const book = {'A2:B2':'life','A3:B3':'teacher'}[a1];
  return {getDisplayValues:()=>[[book,keyByBook[book]]]};
}};
assert.equal(post({...teacherRequest,consent:false}).ok, false);
assert.equal(post({...teacherRequest,book:'other'}).ok, false);
assert.equal(post(teacherRequest).pdfKey,keyByBook.teacher);
assert.equal(post(teacherRequest).pdfKey,keyByBook.teacher);
assert.equal(pdf.rows.length, before+1);
assert.equal(post({...teacherRequest,email:'different@example.com'}).ok,false);
assert.equal(post({...teacherRequest,book:'life'}).pdfKey,keyByBook.life);
const stats=get({action:'visitorStats'});
assert.equal(stats.byBook.life,103);
assert.equal(stats.byBook.teacher,1);
assert(!JSON.stringify(stats).includes(keyByBook.teacher));
pdf.rows=pdf.rows.slice(0,1);
assert.equal(get({action:'visitorStats'}).byBook.teacher,1);
console.log('PASS: separate books, protected editions, consent, retries, per-book lifetime counts');
