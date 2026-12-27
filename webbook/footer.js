(() => {
  const box = document.querySelector('.book-stats');
  const account = document.getElementById('support-account');
  document.getElementById('copy-account').addEventListener('click',async()=>{
    try {
      await navigator.clipboard.writeText(account.textContent);
      document.getElementById('copy-status').textContent='계좌번호를 복사했습니다.';
    } catch {
      const range=document.createRange();range.selectNodeContents(account);
      const s=getSelection();s.removeAllRanges();s.addRange(range);
      document.getElementById('copy-status').textContent='계좌번호를 선택했습니다. 복사해 주세요.';
    }
  });
  const endpoint=window.WEBBOOK_CONFIG?.registrationEndpoint;
  if(!endpoint)return;
  const nonnegative=n=>Number.isSafeInteger(n) && n>=0;
  let lastStats,memberTotals={life:0,teacher:0};
  async function refreshMembers(){
    try{
      const res=await fetch('https://firestore.googleapis.com/v1/projects/questionschool-note-2027/databases/(default)/documents/publicStats/webbook',{cache:'no-store',signal:AbortSignal.timeout(10000)});
      if(!res.ok)return;
      const {fields}=await res.json();
      for(const key of ['life','teacher']){
        const n=Number(fields?.[key]?.integerValue);
        if(nonnegative(n))memberTotals[key]=n;
      }
      if(lastStats)render(lastStats);
    }catch{ /* Keep the last confirmed totals. */ }
  }
  function render(data) {
    if (data?.ok!==true || data.visitors!==true || !nonnegative(data.total) || !nonnegative(data.daily)) return false;
    const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    // Keep the same displayed visitor totals as the original public webbook.
    lastStats=data;
    const counts={total:1040+data.total,daily:100+data.daily+(day==='2026-11-07'?40:0),
      life:data.byBook?.life+memberTotals.life,teacher:data.byBook?.teacher+memberTotals.teacher};
    for(const node of box.querySelectorAll('[data-stat]')){
      const value=counts[node.dataset.stat];
      if(nonnegative(value))node.textContent=value.toLocaleString('ko-KR');
    }
    return true;
  }
  async function refresh(countVisit=false) {
    try {
      const url=new URL(endpoint);
      url.searchParams.set('action','visitorStats');
      const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(20000)});
      if(!response.ok || !render(await response.json()) || !countVisit)return;
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      const sessionKey='qs-webbook-visit-day-v2';
      if(sessionStorage.getItem(sessionKey)===day)return;
      let visitorId=localStorage.getItem('qs-webbook-visitor-v1');
      if(!/^[a-zA-Z0-9-]{20,80}$/.test(visitorId||'')){
        visitorId=crypto.randomUUID();
        localStorage.setItem('qs-webbook-visitor-v1',visitorId);
      }
      const saved=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'visit',visitorId}),signal:AbortSignal.timeout(20000)});
      if(saved.ok && render(await saved.json()))sessionStorage.setItem(sessionKey,day);
    } catch { /* Retain the last confirmed counts when the endpoint is unavailable. */ }
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshMembers()});
  refreshMembers();
  refresh(true);
})();
