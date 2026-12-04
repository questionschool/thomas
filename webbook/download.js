(() => {
  const dialog = document.getElementById('download-dialog');
  const form = dialog.querySelector('form');
  const message = document.getElementById('form-message');
  const submit = document.getElementById('submit-download');
  const formView = document.getElementById('download-form-view');
  const success = document.getElementById('download-success');
  const link = document.getElementById('download-link');
  const endpoint = window.WEBBOOK_CONFIG?.registrationEndpoint;
  let selected, current, blobUrl, bookServiceReady = false;
  async function confirmBookService(signal) {
    if (bookServiceReady) return;
    const url = new URL(endpoint);
    url.searchParams.set('action','visitorStats');
    const response=await fetch(url,{cache:'no-store',signal});
    const status=response.ok ? await response.json() : null;
    if (!status?.ok || !Number.isSafeInteger(status.byBook?.life) || !Number.isSafeInteger(status.byBook?.teacher)) {
      throw Error('PDF 신청 접수처를 준비하고 있습니다. 잠시 뒤 다시 시도해 주세요.');
    }
    bookServiceReady=true;
  }
  async function downloadEdition(book, encodedKey, signal) {
    if (!['teacher','life'].includes(book) || typeof encodedKey !== 'string') throw Error('강연록 정보를 확인하지 못했습니다.');
    const bytes=Uint8Array.from(atob(encodedKey), c=>c.charCodeAt(0));
    if (bytes.length!==32) throw Error('강연록 정보를 확인하지 못했습니다.');
    const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);
    const response=await fetch('/webbook/assets/'+book+'/edition.bin',{signal});
    if (!response.ok) throw Error('강연록 파일을 열 수 없습니다. 같은 내용으로 다시 시도해 주세요.');
    const encrypted=new Uint8Array(await response.arrayBuffer());
    const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:encrypted.subarray(0,12),tagLength:128},key,encrypted.subarray(12));
    if (new TextDecoder().decode(new Uint8Array(plaintext,0,5))!=='%PDF-') throw Error('강연록 파일을 확인하지 못했습니다.');
    return new Blob([plaintext],{type:'application/pdf'});
  }
  const pending = new Map();
  function release() {
    current?.abort(); current = null;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null; link.removeAttribute('href');
  }
  function open(button) {
    release();
    selected = button.dataset.download;
    document.getElementById('edition-name').textContent = button.dataset.title;
    link.download = button.dataset.filename;
    form.reset(); formView.hidden=false; success.hidden=true; message.textContent='';
    submit.disabled=false; submit.textContent='신청하고 PDF 내려받기';
    dialog.showModal(); form.elements.name.focus();
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-download]');
    if(button)open(button);
  });
  dialog.querySelector('[data-dismiss]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',release);
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)dialog.close();
  });
  async function requestKey(book,fields) {
    const bytes = new TextEncoder().encode(JSON.stringify(fields));
    const hash = await crypto.subtle.digest('SHA-256',bytes);
    const fingerprint = Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    const key = 'qnote:pending-download:'+book;
    let previous = pending.get(key);
    try {previous=JSON.parse(sessionStorage.getItem(key)) || previous;} catch {}
    if(previous?.fingerprint===fingerprint)return {key,id:previous.id};
    const record={id:crypto.randomUUID(),fingerprint};
    pending.set(key,record);try {sessionStorage.setItem(key,JSON.stringify(record));} catch {}
    return {key,id:record.id};
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(current || !form.reportValidity())return;
    const book=selected;
    const abort=new AbortController(); current=abort;
    const timer=setTimeout(()=>abort.abort(),35000);
    submit.disabled=true;submit.textContent='PDF를 준비하고 있습니다…';message.textContent='';
    try{
      const fields={name:form.elements.name.value.trim(),affiliation:form.elements.affiliation.value.trim(),email:form.elements.email.value.trim(),website:form.elements.website.value,consent:form.elements.consent.checked};
      const {id,key}=await requestKey(book,fields);
      if(!endpoint)throw Error('PDF 접수처를 불러오지 못했습니다.');
      await confirmBookService(abort.signal);
      const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...fields,action:'bookPdf',book,requestId:id}),signal:abort.signal});
      const result=await res.json().catch(()=>({}));
      if(!res.ok || result.ok!==true || result.book!==book || !result.pdfKey){
        throw Error(result.error || '신청을 확인하지 못했습니다. 같은 내용으로 다시 시도해 주세요.');
      }
      const file=await downloadEdition(book,result.pdfKey,abort.signal);
      if(current!==abort || !dialog.open)return;
      blobUrl=URL.createObjectURL(file);link.href=blobUrl;
      pending.delete(key);try{sessionStorage.removeItem(key);}catch{}
      window.dispatchEvent(new Event('pdf-received'));form.reset();formView.hidden=true;success.hidden=false;link.focus();link.click();
    }catch(err){
      if(current===abort && dialog.open)message.textContent=abort.signal.aborted?'접수 여부를 확인하지 못했습니다. 같은 내용으로 다시 시도해 주세요.':err.message;
    }finally{
      clearTimeout(timer);
      if(current===abort){current=null;submit.disabled=false;submit.textContent='신청하고 PDF 내려받기';}
    }
  });
})();
