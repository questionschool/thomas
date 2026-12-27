(()=>{
  document.getElementById('download-dialog')?.remove();
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-download],a[href="#download"]');
    if(!button)return;
    event.preventDefault();
    const book=button.dataset.download==='teacher'?'teacher':'life';
    window.open('https://note.questionschool.net/?webbook='+book,'_blank','noopener');
  });
})();
