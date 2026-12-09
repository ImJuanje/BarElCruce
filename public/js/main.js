/* Arranque: alternar vista cliente/admin */
document.querySelectorAll('#demo [data-v]').forEach(b=>b.onclick=()=>{
 const a=b.dataset.v=='a';$('#cli').hidden=a;$('#adm').hidden=!a;
 document.querySelectorAll('#demo [data-v]').forEach(x=>x.classList.toggle('on',x==b));
 if(a)ra();else rb()});
rb();
