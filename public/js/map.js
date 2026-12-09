/* Mapa SVG de mesas (compartido cliente/admin) */
function mapSVG(mode){
 const busy=mode=='c'?busyset(B.d,B.t):new Set();
 let s='<svg id="'+(mode=='c'?'mapc':'mape')+'" viewBox="0 0 600 400" class="map">';
 for(const k in Z){const z=Z[k],off=k=='terraza'&&!S.terr;
  s+=`<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="10" class="zone${off?' off':''}"/><text x="${z.x+8}" y="${z.y+16}" class="zl">${z.n}${off?' · cerrada en invierno':''}</text>`}
 for(const t of T){const w=W(t);let c='tb';
  if(mode=='c'){if(isOff(t)||busy.has(t.id))c+=' busy';else if(B.sel.includes(t.id))c+=' sel'}
  else if(A.sel==t.id)c+=' sel';
  s+=`<g class="${c}" data-id="${t.id}" transform="translate(${t.x},${t.y})"><rect width="${w}" height="40" rx="8"/><text x="${w/2}" y="17" text-anchor="middle">${t.n}</text><text x="${w/2}" y="32" text-anchor="middle" class="cp">${t.min}-${t.cap} pax</text></g>`}
 return s+'</svg>'}

