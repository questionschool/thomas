/* PDF 신청과 공개/비공개 소감. 기존 프로젝트에서 setup 실행 후 기존 웹 앱을 새 버전으로 배포합니다. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SPREADSHEET_ID');
  const ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create('질문수업 웹북 · PDF 신청 명단');
  props.setProperty('SPREADSHEET_ID', ss.getId());
  let pdf = ss.getSheetByName('PDF 신청 명단');
  if (!pdf) {
    const first = ss.getSheets()[0];
    pdf = first.getLastRow() === 0 ? first.setName('PDF 신청 명단') : ss.insertSheet('PDF 신청 명단');
  }
  prepareSheet_(pdf, ['신청 ID','신청 일시 (한국)','이름','소속','이메일','동의 버전','구분']);
  let feedback = ss.getSheetByName('웹북 소감');
  if (!feedback) feedback = ss.insertSheet('웹북 소감');
  prepareSheet_(feedback, ['소감 ID','작성 일시 (한국)','별칭','소감','공개 여부','동의 버전']);
  feedback.setColumnWidth(4, 480);
  ss.setSpreadsheetTimeZone('Asia/Seoul');
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'deleteExpiredRequests')) {
    ScriptApp.newTrigger('deleteExpiredRequests').timeBased().everyDays(1).atHour(3).create();
  }
  console.log('관리자 전용 명단과 소감: ' + ss.getUrl());
}
function prepareSheet_(sheet, headers) {
  if (sheet.getLastRow() === 0) sheet.appendRow(headers);
  sheet.setFrozenRows(1);
  sheet.getRange(1,1,1,headers.length).setBackground('#eeeeee').setFontWeight('bold');
  [310,170,120,240,250,110,120].slice(0,headers.length).forEach((w,i) => sheet.setColumnWidth(i+1,w));
}
function sheet_(name) {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id).getSheetByName(name) : null;
}
function reply_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.action === 'editionStatus') {
      const ready = {};
      ['life', 'teacher'].forEach(book => {
        const key = editionKey_(book);
        ready[book] = key ? rateKey_(key) : null;
      });
      return reply_({ok:true, editions:ready});
    }
    if (e && e.parameter && e.parameter.action === 'visitorStats') return visitorStats_();
    if (e && e.parameter && e.parameter.action === 'feedback') return publicFeedback_(e.parameter);
    return reply_({ok:true,service:'questionschool-pdf-registration',feedback:!!sheet_('웹북 소감'),admin:true});
  } catch (err) {
    return reply_({ok:false,error:'소감을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'});
  }
}
function valid_(s,max) {
  return typeof s === 'string' && s.trim().length > 0 && s.trim().length <= max && !/[\x00-\x1f<>]/.test(s);
}
function plain_(s) {
  s = s.trim();
  return /^[=+\-@]/.test(s) ? "'"+s : s;
}
function date_(value) {
  return value instanceof Date ? value.getTime() : Date.parse(String(value).replace(' ','T')+'+09:00');
}
function existingRow_(sheet,id) {
  const last = sheet.getLastRow();
  if (last < 2) return null;
  const match = sheet.getRange(2,1,last-1,1).createTextFinder(id).matchEntireCell(true).findNext();
  return match ? sheet.getRange(match.getRow(),1,1,sheet.getLastColumn()).getValues()[0] : null;
}
function rateKey_(text) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text));
}
function limited_(key,limit) {
  const cache = CacheService.getScriptCache();
  return Number(cache.get(key)||0) >= limit;
}
function count_(key,ttl) {
  const cache = CacheService.getScriptCache();
  cache.put(key,String(Number(cache.get(key)||0)+1),ttl);
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > 9000) return reply_({ok:false,error:'입력 내용을 확인해 주세요.'});
    const v = JSON.parse(raw);
    if (['adminLogin','adminRecords','adminLogout'].includes(v.action)) return adminAction_(v);
    if (v.action === 'visit') {
      if (!/^[-a-zA-Z0-9]{20,80}$/.test(v.visitorId || '')) return reply_({ok:false,error:'invalid-visitor'});
      if (!lock.tryLock(15000)) return reply_({ok:false,error:'busy'});
      return recordVisit_(v.visitorId);
    }
    if (v.website || v.consent !== true || !/^[-a-zA-Z0-9]{20,60}$/.test(v.requestId||'')) {
      return reply_({ok:false,error:'입력 내용과 수집 동의를 확인해 주세요.'});
    }
    if (!lock.tryLock(15000)) return reply_({ok:false,error:'요청이 많습니다. 잠시 뒤 다시 시도해 주세요.'});
    return v.action === 'feedback' ? saveFeedback_(v) : savePdf_(v);
  } catch (err) {
    return reply_({ok:false,error:'저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'});
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
function editionKey_(book) {
  if (book !== 'life' && book !== 'teacher') return '';
  const config = sheet_('웹북 도서 설정');
  if (!config) return '';
  const row = config.getRange(book === 'life' ? 'A2:B2' : 'A3:B3').getDisplayValues()[0];
  return row[0] === book && /^[A-Za-z0-9+/]{43}=$/.test(row[1]) ? row[1] : '';
}
// Records created before the second edition belong to the first lecture.
function teacherDownloadCount_() {
  const saved = PropertiesService.getScriptProperties().getProperty('TEACHER_DOWNLOAD_TOTAL');
  if (saved !== null) return Number(saved) || 0;
  const sheet = sheet_('PDF 신청 명단');
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const ids = sheet.getRange(2, 1, sheet.getLastRow()-1, 1).getValues();
  return ids.filter(row => String(row[0]).startsWith('teacher-')).length;
}
function savePdf_(v) {
  if (!valid_(v.name,60) || !valid_(v.affiliation,120) || !valid_(v.email,254) || !/^\S+@[^\s@]+\.[^\s@]+$/.test(v.email)) {
    return reply_({ok:false,error:'이름, 소속, 이메일을 확인해 주세요.'});
  }
  const sheet = sheet_('PDF 신청 명단');
  if (!sheet) return reply_({ok:false,error:'관리자 계정에서 setup을 실행해 주세요.'});
  const branded = v.action === 'bookPdf';
  const book = branded ? v.book : (/^teacher-/.test(v.requestId) ? 'teacher' : 'life');
  let result = {ok:true};
  if (branded) {
    const pdfKey = editionKey_(book);
    if (!pdfKey) return reply_({ok:false,error:'이 강연록의 PDF를 준비하고 있습니다.'});
    v.requestId = book + '-' + v.requestId;
    result = {ok:true,book:book,pdfKey:pdfKey};
  }
  const previous = existingRow_(sheet,v.requestId);
  if (previous) {
    if (branded && String(previous[4]).toLowerCase() !== plain_(v.email).toLowerCase()) {
      return reply_({ok:false,error:'신청 정보를 다시 확인해 주세요.'});
    }
    return reply_(result);
  }
  const key = 'pdf-'+rateKey_(v.email.trim().toLowerCase());
  const minute = 'pdf-minute-'+Math.floor(Date.now()/60000);
  if (limited_(key,5) || limited_(minute,40)) return reply_({ok:false,error:'신청이 많습니다. 잠시 뒤 다시 시도해 주세요.'});
  const downloads = pdfDownloadCount_();
  const teacherCount = teacherDownloadCount_();
  sheet.appendRow([v.requestId,Utilities.formatDate(new Date(),'Asia/Seoul','yyyy-MM-dd HH:mm:ss'),plain_(v.name),plain_(v.affiliation),plain_(v.email),'2026-11-07',book === 'teacher' ? '강연록 2' : branded ? '강연록 1' : '일반 신청']);
  PropertiesService.getScriptProperties().setProperties({
    PDF_DOWNLOAD_TOTAL:String(downloads+1),
    TEACHER_DOWNLOAD_TOTAL:String(teacherCount+(book === 'teacher' ? 1 : 0))
  });
  SpreadsheetApp.flush();
  count_(key,3600);count_(minute,120);
  return reply_(result);
}
function saveFeedback_(v) {
  if (!valid_(v.nickname,30) || typeof v.message !== 'string' || v.message.trim().length < 2 || v.message.trim().length > 1500 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v.message) || !['public','private'].includes(v.visibility)) {
    return reply_({ok:false,error:'별칭, 소감, 공개 여부를 확인해 주세요.'});
  }
  const sheet = sheet_('웹북 소감');
  if (!sheet) return reply_({ok:false,error:'소감 기능을 준비 중입니다. 잠시 뒤 다시 시도해 주세요.'});
  const nickname = v.nickname.trim(), message = v.message.trim();
  const previous = existingRow_(sheet,v.requestId);
  if (previous) {
    if (String(previous[2])!==nickname || String(previous[3])!==message || previous[4]!==v.visibility) return reply_({ok:false,error:'이전 요청과 내용이 다릅니다. 화면을 새로고침한 뒤 다시 남겨 주세요.'});
    return reply_({ok:true,visibility:previous[4]});
  }
  const key = 'feedback-'+rateKey_(nickname);
  const minute = 'feedback-minute-'+Math.floor(Date.now()/60000);
  if (limited_(key,5) || limited_(minute,30)) return reply_({ok:false,error:'소감이 여러 번 접수되었습니다. 잠시 뒤 다시 시도해 주세요.'});
  sheet.appendRow([v.requestId,new Date(),plain_(nickname),plain_(message),v.visibility,'2026-11-07']);
  sheet.getRange(sheet.getLastRow(),2).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  SpreadsheetApp.flush();
  count_(key,3600);count_(minute,120);
  return reply_({ok:true,visibility:v.visibility});
}
function publicFeedback_(parameters) {
  const sheet = sheet_('웹북 소감');
  if (!sheet) return reply_({ok:true,feedback:false,items:[],nextBefore:0});
  const last = sheet.getLastRow();
  const limit = Math.min(20,Math.max(1,Math.floor(Number(parameters.limit)||12)));
  let end = Math.min(last,Math.floor(Number(parameters.before)||last+1)-1);
  if (!Number.isFinite(end) || end < 2) return reply_({ok:true,feedback:true,items:[],nextBefore:0});
  const items = [], cutoff = Date.now()-365*86400000;
  let next = 0;
  while (end >= 2 && items.length < limit) {
    const start = Math.max(2,end-99);
    const rows = sheet.getRange(start,1,end-start+1,6).getValues();
    for (let i=rows.length-1;i>=0;i--) {
      const row = rows[i], time = date_(row[1]);
      // Only explicitly public records may leave the administrator spreadsheet.
      if (row[4] !== 'public' || !Number.isFinite(time) || time < cutoff) continue;
      items.push({id:String(row[0]),nickname:String(row[2]),message:String(row[3]),date:Utilities.formatDate(new Date(time),'Asia/Seoul','yyyy.MM.dd')});
      if (items.length === limit) {next = start+i > 2 ? start+i : 0;break;}
    }
    end = start-1;
  }
  return reply_({ok:true,feedback:true,items:items,nextBefore:next});
}
function deleteExpiredRequests() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return;
  try {
    PropertiesService.getScriptProperties().setProperty('PDF_DOWNLOAD_TOTAL',String(pdfDownloadCount_()));
    const cutoff = Date.now()-365*86400000;
    ['PDF 신청 명단','웹북 소감'].forEach(name => {
      const sheet = sheet_(name);
      if (!sheet || sheet.getLastRow()<2) return;
      const dates = sheet.getRange(2,2,sheet.getLastRow()-1,1).getValues();
      for(let i=dates.length-1;i>=0;i--) {
        const time = date_(dates[i][0]);
        if(Number.isFinite(time) && time < cutoff) sheet.deleteRow(i+2);
      }
    });
  } finally {lock.releaseLock();}
}

/* One browser counts once per Korean day, across all chapters.
   Store only a date-scoped salted hash, never raw IDs or IPs.
   Remove old hashes on the next day's first visit, preserving aggregate totals. */
function visitorStats_() {
  const sheet = sheet_('웹북 방문 통계');
  const today = Utilities.formatDate(new Date(),'Asia/Seoul','yyyy-MM-dd');
  const downloads = pdfDownloadCount_(), teacher = teacherDownloadCount_();
  const byBook = {life:100+Math.max(0,downloads-teacher),teacher:teacher};
  if (!sheet || sheet.getLastRow()<2) return reply_({ok:true,visitors:true,total:0,daily:0,downloads:downloads,byBook:byBook});
  const row = sheet.getRange(sheet.getLastRow(),1,1,4).getValues()[0];
  return reply_({ok:true,visitors:true,total:Number(row[2])||0,daily:visitorDay_(row[0])===today ? Number(row[3])||0 : 0,downloads:downloads,byBook:byBook});
}
function recordVisit_(visitorId) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SPREADSHEET_ID');
  if (!id) return reply_({ok:false,error:'not-configured'});
  const ss = SpreadsheetApp.openById(id);
  let sheet = ss.getSheetByName('웹북 방문 통계');
  if (!sheet) {
    sheet = ss.insertSheet('웹북 방문 통계');
    sheet.appendRow(['방문일','당일 익명 식별값','누적 방문','일일 방문']);
    sheet.setFrozenRows(1);
  }
  let salt = props.getProperty('VISITOR_SALT');
  if (!salt) {salt = Utilities.getUuid();props.setProperty('VISITOR_SALT',salt);}
  const today = Utilities.formatDate(new Date(),'Asia/Seoul','yyyy-MM-dd');
  const hash = rateKey_(salt+'|'+today+'|'+visitorId);
  const last = sheet.getLastRow();
  const previous = last>1 ? sheet.getRange(last,1,1,4).getValues()[0] : ['', '', 0, 0];
  const sameDay = visitorDay_(previous[0])===today;
  if (sameDay) {
    const match = sheet.getRange(2,2,last-1,1).createTextFinder(hash).matchEntireCell(true).findNext();
    if (match) return visitorStats_();
  }
  sheet.appendRow(["'"+today,hash,(Number(previous[2])||0)+1,sameDay ? (Number(previous[3])||0)+1 : 1]);
  SpreadsheetApp.flush();
  if (!sameDay && last>1) sheet.deleteRows(2,last-1);
  return visitorStats_();
}

/* Completed PDF requests only; verification records are excluded.
   Keep an aggregate before retention removes personal application rows. */
function pdfDownloadCount_() {
  const saved = Number(PropertiesService.getScriptProperties().getProperty('PDF_DOWNLOAD_TOTAL'))||0;
  const sheet = sheet_('PDF 신청 명단');
  if (!sheet || sheet.getLastRow()<2) return saved;
  const rows = sheet.getRange(2,1,sheet.getLastRow()-1,7).getValues();
  const current = rows.filter(row => row[0] && row[0]!=='b87473ac-e4c3-4ab0-b752-cfe9e7fdbb70' && ['일반 신청','강연록 1','강연록 2'].includes(row[6])).length;
  return Math.max(saved,current);
}

function visitorDay_(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return Utilities.formatDate(value,'Asia/Seoul','yyyy-MM-dd');
  if (typeof value === 'number' && Number.isFinite(value)) return Utilities.formatDate(new Date((value-25569)*86400000),'Asia/Seoul','yyyy-MM-dd');
  const text = String(value || '').replace(/^'/,'');
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

/* Administrator access: verifier lives only in the owner's private spreadsheet.
   Private records are read only after a server-side, expiring bearer session. */
function adminEqual_(a,b) {
  a=String(a);b=String(b);let difference=a.length^b.length;
  for(let i=0;i<Math.max(a.length,b.length);i++) difference|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);
  return difference===0;
}
function adminConfig_() {
  const sheet=sheet_('웹북 관리자 설정');
  if(!sheet || sheet.getLastRow()<3) return null;
  const values={};
  sheet.getRange(2,1,sheet.getLastRow()-1,2).getValues().forEach(row=>{values[String(row[0])]=String(row[1]);});
  if(!/^[a-f0-9]{64}$/.test(values.password_salt||'') || !/^[A-Za-z0-9_-]{43}$/.test(values.password_hash||'')) return null;
  return {salt:values.password_salt,hash:values.password_hash};
}
function adminAction_(v) {
  const lock=LockService.getScriptLock();
  try {
    if(v.action==='adminLogin') {
      if(typeof v.password!=='string' || v.password.length<8 || v.password.length>128) return reply_({ok:false,error:'비밀번호를 확인해 주세요.'});
      if(!lock.tryLock(10000)) return reply_({ok:false,error:'잠시 뒤 다시 시도해 주세요.'});
      if(limited_('admin-login-failures',10)) return reply_({ok:false,error:'로그인 시도가 많습니다. 5분 뒤 다시 시도해 주세요.'});
      const config=adminConfig_();
      if(!config) return reply_({ok:false,adminConfigured:false,error:'관리자 설정이 아직 연결되지 않았습니다.'});
      const digest=rateKey_(config.salt+'|'+v.password).replace(/=+$/,'');
      if(!adminEqual_(digest,config.hash)) {
        count_('admin-login-failures',300);
        return reply_({ok:false,error:'비밀번호를 확인해 주세요.'});
      }
      const token=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');
      CacheService.getScriptCache().put('admin-session-'+rateKey_(token),rateKey_(config.salt+'|'+config.hash),1200);
      return reply_({ok:true,admin:true,token:token,expiresAt:Date.now()+1200000});
    }
    if(!/^[a-f0-9]{64}$/.test(v.token||'')) return reply_({ok:false,unauthorized:true,error:'관리자 로그인이 필요합니다.'});
    const key='admin-session-'+rateKey_(v.token),cache=CacheService.getScriptCache(),session=cache.get(key),config=adminConfig_();
    if(!session || !config || !adminEqual_(session,rateKey_(config.salt+'|'+config.hash))) return reply_({ok:false,unauthorized:true,error:'로그인 시간이 만료되었습니다. 다시 로그인해 주세요.'});
    if(v.action==='adminLogout') {cache.remove(key);return reply_({ok:true});}
    return adminFeedback_(v);
  } catch(err) {
    return reply_({ok:false,error:'관리자 요청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'});
  } finally {if(lock.hasLock()) lock.releaseLock();}
}
function adminFeedback_(v) {
  if(!['all','public','private'].includes(v.visibility||'all')) return reply_({ok:false,error:'조회 조건을 확인해 주세요.'});
  const sheet=sheet_('웹북 소감');
  if(!sheet || sheet.getLastRow()<2) return reply_({ok:true,admin:true,items:[],nextBefore:0});
  const last=sheet.getLastRow(),limit=Math.min(25,Math.max(1,Math.floor(Number(v.limit)||25))),before=v.before===undefined?last+1:Number(v.before);
  if(!Number.isSafeInteger(before)||before<2) return reply_({ok:false,error:'조회 위치를 확인해 주세요.'});
  let end=Math.min(last,before-1),next=0;const items=[],cutoff=Date.now()-365*86400000;
  while(end>=2 && items.length<limit) {
    const start=Math.max(2,end-99),rows=sheet.getRange(start,1,end-start+1,6).getValues();
    for(let i=rows.length-1;i>=0;i--) {
      const row=rows[i],time=date_(row[1]);
      if(!['public','private'].includes(row[4]) || !Number.isFinite(time) || time<cutoff) continue;
      if(v.visibility && v.visibility!=='all' && row[4]!==v.visibility) continue;
      items.push({id:String(row[0]),nickname:String(row[2]),message:String(row[3]),visibility:row[4],date:Utilities.formatDate(new Date(time),'Asia/Seoul','yyyy.MM.dd HH:mm')});
      if(items.length===limit) {next=start+i>2?start+i:0;break;}
    }
    end=start-1;
  }
  return reply_({ok:true,admin:true,items:items,nextBefore:next});
}
