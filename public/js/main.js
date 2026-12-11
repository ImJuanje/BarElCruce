/* Arranque de la landing (el panel admin vive aparte, en una ruta privada) */
rb();

/* QR de la carta: apunta a <este-sitio>/carta (la redirección vive en netlify.toml) */
(function(){
 const box=document.getElementById('qr');if(!box||typeof qrcode!=='function')return;
 const url=location.origin+'/carta';
 const q=qrcode(0,'M');q.addData(url);q.make();
 const n=q.getModuleCount(),m=4,sz=n+m*2;let d='';
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))d+=`M${c+m},${r+m}h1v1h-1z`;
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sz} ${sz}" shape-rendering="crispEdges"><rect width="${sz}" height="${sz}" fill="#fff"/><path d="${d}" fill="#3a2a22"/></svg>`;
 box.innerHTML=svg;
 document.getElementById('qrdl').onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  a.download='qr-carta-el-cruce.svg';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
})();
