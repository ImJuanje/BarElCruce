/* Estado, constantes y utilidades (datos de ejemplo) */
const $=s=>document.querySelector(s),pad=n=>String(n).padStart(2,'0');
const D=o=>{const d=new Date();d.setDate(d.getDate()+o);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const fmt=s=>new Date(s+'T12:00').toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'});
const Z={salon:{n:'Salón',x:10,y:10,w:400,h:270},bar:{n:'Bar',x:420,y:10,w:170,h:270},terraza:{n:'Terraza',x:10,y:290,w:580,h:100}};
const HO={comida:['13:00','13:30','14:00','14:30','15:00'],cena:['20:30','21:00','21:30','22:00']};
const ES={pend:'Pendiente de pago',conf:'Confirmada',lleg:'Llegó',nosh:'No-show',canc:'Cancelada'};
const S={price:10,hours:24,aforo:60,terr:false};
const mk=(id,n,z,x,y,cap)=>({id,n,z,x,y,cap,min:Math.ceil(cap/2)});
let T=[mk(1,'S1','salon',30,40,2),mk(2,'S2','salon',130,40,2),mk(3,'S3','salon',230,40,4),mk(4,'S4','salon',30,120,4),mk(5,'S5','salon',150,120,4),mk(6,'S6','salon',270,120,6),mk(7,'S7','salon',30,200,8),mk(8,'S8','salon',170,200,10),mk(9,'S9','salon',300,200,4),mk(10,'B1','bar',440,40,2),mk(11,'B2','bar',510,40,2),mk(12,'B3','bar',440,120,2),mk(13,'B4','bar',510,120,2),mk(14,'T1','terraza',30,320,4),mk(15,'T2','terraza',150,320,4),mk(16,'T3','terraza',270,320,6)];
let nid=100;
let R=[
{id:1,d:D(0),t:'comida',h:'14:00',n:4,m:[3],nom:'García',tel:'600 111 222',obs:'',paid:40,ref:0,e:'conf'},
{id:2,d:D(0),t:'comida',h:'14:30',n:10,m:[8],nom:'Peña y amigos',tel:'600 333 444',obs:'Cumpleaños, 2 tronas',paid:100,ref:0,e:'conf'},
{id:3,d:D(0),t:'cena',h:'21:00',n:4,m:[5],nom:'Martínez',tel:'600 555 666',obs:'Alergia a frutos secos',paid:40,ref:0,e:'conf'},
{id:4,d:D(1),t:'cena',h:'21:30',n:6,m:[6],nom:'Ruiz',tel:'600 777 888',obs:'',paid:60,ref:0,e:'conf'},
{id:5,d:D(-1),t:'comida',h:'14:00',n:2,m:[1],nom:'López',tel:'600 999 000',obs:'',paid:20,ref:0,e:'nosh'},
{id:6,d:D(-1),t:'cena',h:'21:00',n:4,m:[4],nom:'Sánchez',tel:'611 222 333',obs:'',paid:40,ref:0,e:'lleg'}];
let B={d:D(0),t:'comida',h:'14:00',n:2,sel:[]};
let A={tab:'dia',d:D(0),sel:null};
const W=t=>Math.min(120,36+t.cap*8),tn=i=>(T.find(t=>t.id==i)||{n:'—'}).n;
const act=(d,t)=>R.filter(r=>r.d==d&&r.t==t&&r.e!='canc'),used=(d,t)=>act(d,t).reduce((a,r)=>a+r.n,0);
const busyset=(d,t)=>new Set(act(d,t).flatMap(r=>r.m));
const isOff=t=>t.z=='terraza'&&!S.terr;

