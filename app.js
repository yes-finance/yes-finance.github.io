/* YES Finance: หน้าจอหลัก */
import {firebaseConfig} from './config.js';
import {createStore,sampleDriver} from './store.js';
import {HEAD,readTrades,writeCsv} from './csv.js';

const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=v=>{if(v===''||v==null)return null;const n=Number(String(v).replace(/[,\s]/g,'').replace('−','-'));return Number.isFinite(n)?n:null};
const r6=n=>Math.round(n*1e6)/1e6;
const nf=(d,m=0)=>new Intl.NumberFormat('en-US',{maximumFractionDigits:d,minimumFractionDigits:m});
const money=n=>n==null?'–':nf(2,Number.isInteger(r6(n))?0:2).format(r6(n)).replace('-','−');
const signed=n=>(r6(n)>0?'+':'')+money(n);
const price=n=>n==null?'–':nf(4).format(n);
const cls=n=>r6(n)>0?'up':r6(n)<0?'down':'';
const MONTH=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const MS=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const monthName=(n=0)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+n);return ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][d.getMonth()]+' '+d.getFullYear()};
const thDate=k=>{if(!k)return 'ไม่ระบุวันที่';const [y,m,d]=k.split('-');return +d+' '+MS[m-1]+' '+y};
/* รับ yyyy-mm-dd และแบบในไฟล์ CSV ของชีต d/m/yyyy ซึ่งบางแถวไม่มีปี */
const parseDate=(s,year)=>{s=String(s??'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;if(/^\d{5}$/.test(s)){return new Date((+s-25569)*864e5).toISOString().slice(0,10)}
  const m=s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);if(!m)return '';let y=m[3]?+m[3]:year;if(!y)return '';if(y<100)y+=2000;if(y>2400)y-=543;return y+'-'+pad(m[2])+'-'+pad(m[1])};

/* ---------- แหล่งข้อมูล: Firestore ของผู้ใช้ที่ล็อกอิน หรือข้อมูลตัวอย่าง ---------- */
let api=null,fb=null,user=null,isDemo=false,installer=null;

/* ---------- คำนวณกำไรขาดทุน ---------- */
let G=null;
const readBook=d=>{G={vat:num(d.vat)??0,sides:num(d.sides)??2,fx:num(d.fx),cfg:{}};
  d.products.forEach(r=>{const k=String(r[0]??'').trim().toUpperCase();if(k)G.cfg[k]={name:String(r[1]??''),mult:num(r[2]),fee:num(r[3]),pct:num(r[4])}});
  return d.tabs.map(readTab)};
const readTab=s=>{const cap=num(s.cap)??0;
  const year=+(s.grid.map(r=>String(r[0]??'').match(/\/(\d{4})$/)?.[1]).find(Boolean)||new Date().getFullYear());
  const trades=[];s.grid.forEach((r,i)=>{const asset=String(r[1]??'').trim().toUpperCase();if(!asset)return;
    const x={tab:s.name,row:s.ids[i],n:i,raw:Array.from({length:11},(_,j)=>r[j]??''),date:parseDate(r[0],year),asset,series:String(r[2]??'').trim().toUpperCase(),side:String(r[3]??'').trim().toUpperCase(),qty:num(r[4]),open:num(r[5]),close:num(r[6]),tp:num(r[7]),sl:num(r[8]),exit:String(r[9]??'').trim(),note:String(r[10]??'')};
    trades.push(Object.assign(x,calc(x)))});
  return {name:s.name,cap,trades}};
function calc(x){const c=G.cfg[x.asset]||{},o={fee:null,net:null,pts:null,gross:null,rr:null,plan:null};
  const risk=x.open!=null&&x.sl!=null?Math.abs(x.open-x.sl):null;
  if(risk&&x.tp!=null)o.plan=Math.abs(x.tp-x.open)/risk;
  if(x.open!=null&&x.close!=null&&x.side&&x.qty!=null&&c.mult!=null){o.pts=r6(x.side==='LONG'?x.close-x.open:x.open-x.close);o.gross=r6(o.pts*x.qty*c.mult);o.fee=r6(G.sides*(1+G.vat)*x.qty*((c.fee||0)+(c.pct||0)*c.mult*(x.open+x.close)/2));o.net=r6(o.gross-o.fee);if(risk)o.rr=o.pts/risk}
  return o}
const sum=(a,k)=>a.reduce((s,x)=>s+(x[k]||0),0);
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;

/* ---------- สถานะ ---------- */
let tabs=[],S={view:'home',tab:null,filter:'ALL',q:'',month:null,form:null},busy=false,tt;
const scope=()=>{const list=S.tab==='*'?tabs:tabs.filter(t=>t.name===S.tab);
  const all=list.flatMap((t,i)=>t.trades.map(x=>({...x,o:i}))).sort((a,b)=>a.o-b.o||(a.date<b.date?-1:a.date>b.date?1:a.n-b.n));
  const done=all.filter(x=>x.net!=null),cap=list[0]?.cap||0;let bal=cap;done.forEach(x=>x.bal=bal=r6(bal+x.net));return {all,done,cap,bal,open:all.filter(x=>x.close==null)}};
const target=()=>tabs.find(t=>t.name===S.tab)||tabs.at(-1);

function render(){
  const setup=!G;$('v-setup').hidden=!setup;$('v-auth').hidden=true;document.querySelector('header').hidden=false;document.querySelector('main').hidden=false;document.querySelector('nav').hidden=setup;document.body.classList.toggle('in',!setup);$('tab').hidden=setup;$('reload').hidden=setup;
  if(setup){$('v-wait').hidden=true;$('hero').hidden=true;for(const v of ['home','list','set'])$('v-'+v).hidden=true;if(!$('suName').value)$('suName').value=monthName();return}
  if(!tabs.length)return;
  if(S.tab!=='*'&&!tabs.some(t=>t.name===S.tab))S.tab=tabs.at(-1).name;
  $('tab').innerHTML=tabs.map(t=>`<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('')+(tabs.length>1?'<option value="*">ทุกช่วงรวมกัน</option>':'');
  $('tab').value=S.tab;
  const listy=S.view==='open'?'list':S.view;
  for(const v of ['home','list','set'])$('v-'+v).hidden=v!==listy;
  $('v-wait').hidden=true;$('hero').hidden=S.view!=='home';
  document.querySelectorAll('nav [data-go]').forEach(b=>b.dataset.go===S.view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  const s=scope();$('openLab').textContent='ถืออยู่'+(s.open.length?' '+s.open.length:'');$('add').disabled=busy;
  if(S.view==='home')home(s);else if(S.view==='set')settings();else list(s);
}
function home(s){
  const net=r6(sum(s.done,'net')),win=s.done.filter(x=>x.net>0),lose=s.done.filter(x=>x.net<0),gw=sum(win,'net'),gl=sum(lose,'net');
  $('net').textContent=signed(net);
  $('hsub').innerHTML=`<span>ผลตอบแทน <b>${s.cap?signed(net/s.cap*100)+'%':'–'}</b></span><span>เงินคงเหลือ <b>${money(s.bal)}</b></span><span>เงินต้น <b>${money(s.cap)}</b></span>`;
  curve(s);
  const st=(l,v,c='')=>`<div><span class="small mute">${l}</span><b class="${c}">${v}</b></div>`,aw=avg(win.map(x=>x.net)),al=avg(lose.map(x=>x.net));
  $('stats').innerHTML=st('อัตราชนะ',s.done.length?nf(1).format(win.length/s.done.length*100)+'%':'–')+st('Profit Factor',gl?nf(2,2).format(gw/-gl):s.done.length?'ไม่มีไม้แพ้':'–')+st('กำไรเฉลี่ยต่อไม้ชนะ',aw==null?'–':signed(aw),aw?'up':'')+st('ขาดทุนเฉลี่ยต่อไม้แพ้',al==null?'–':signed(al),al?'down':'');
  $('wl').innerHTML=s.done.length?`<div class="wl">${win.length?`<i style="flex:${win.length}"></i>`:''}${lose.length?`<i style="flex:${lose.length};background:var(--down)"></i>`:''}</div><div class="row small"><span>ชนะ ${win.length} ไม้</span><span>แพ้ ${lose.length} ไม้</span></div>`:'';
  const ex=k=>s.done.filter(x=>x.exit.toUpperCase()===k).length,rr=v=>v==null?'–':nf(2,2).format(v),row=(l,v)=>`<div class="row"><span class="mute">${l}</span><span>${v}</span></div>`;
  $('more').innerHTML=row('กำไรก่อนค่าคอม',signed(sum(s.done,'gross')))+row('ค่าคอมมิชชั่น',money(sum(s.done,'fee')))+row('R:R ที่วางแผนเฉลี่ย',rr(avg(s.done.map(x=>x.plan).filter(x=>x!=null))))+row('R:R จริงเฉลี่ย',rr(avg(s.done.map(x=>x.rr).filter(x=>x!=null))))+row('ออกตาม TP / SL / Manual',ex('TP')+' / '+ex('SL')+' / '+ex('MANUAL'))+row('ปริมาณ Round Turn',money(sum(s.done,'qty'))+' สัญญา');
  calendar(s);
  const by={};s.done.forEach(x=>{const a=by[x.asset]??={n:0,w:0,net:0};a.n++;a.net+=x.net;if(x.net>0)a.w++});const e=Object.entries(by).sort((a,b)=>b[1].net-a[1].net),mx=Math.max(1,...e.map(x=>Math.abs(x[1].net)));
  $('assets').innerHTML=e.map(([k,a])=>`<div class="asset"><div class="row"><span><b>${esc(k)}</b> <span class="small mute">${a.n} ไม้ ชนะ ${Math.round(a.w/a.n*100)}%</span></span><span class="${cls(a.net)}">${signed(a.net)}</span></div><div class="track"><i class="${a.net<0?'neg':''}" style="width:${Math.max(1,Math.abs(a.net)/mx*100)}%"></i></div></div>`).join('')||'<p class="mute" style="margin-top:8px">ปิดไม้แรกแล้วผลจะแสดงที่นี่</p>';
}
let pts=[];
function curve(s){
  const svg=$('curve'),W=svg.clientWidth||340,H=svg.clientHeight||190,v=[s.cap,...s.done.map(x=>x.bal)];
  $('tip').textContent=s.done.length?'แตะบนกราฟเพื่อดูแต่ละไม้':'ยังไม่มีไม้ที่ปิดแล้วในช่วงนี้ กดปุ่ม + เพื่อบันทึกไม้แรก';
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);let lo=Math.min(...v),hi=Math.max(...v);if(hi===lo){hi+=100;lo-=100}
  const X=i=>6+i*(W-14)/Math.max(1,v.length-1),Y=n=>26+(hi-n)/(hi-lo)*(H-52);pts=v.map((n,i)=>({x:X(i),y:Y(n),t:s.done[i-1],n}));
  const path=pts.map((p,i)=>(i?'L':'M')+p.x.toFixed(1)+' '+p.y.toFixed(1)).join('');
  svg.innerHTML=`<path d="${path}L${pts.at(-1).x} ${H}L6 ${H}Z" fill="#1b5243"/><path d="M0 ${Y(s.cap)}H${W}" stroke="#6f9a89" stroke-dasharray="3 5"/><path d="${path}" fill="none" stroke="#a9e5c9" stroke-width="2.5" stroke-linejoin="round"/><text x="0" y="14">สูงสุด ${money(Math.max(...v))}</text><text x="${W}" y="${H-6}" text-anchor="end">เส้นประคือเงินต้น</text><g id="cur"><circle cx="${pts.at(-1).x}" cy="${pts.at(-1).y}" r="5" fill="#ff6b45" stroke="#0f3b30" stroke-width="2"/></g>`;
}
$('curve').addEventListener('pointermove',hit);$('curve').addEventListener('pointerdown',hit);
function hit(e){if(pts.length<2)return;const x=e.clientX-$('curve').getBoundingClientRect().left,p=pts.reduce((a,b)=>Math.abs(b.x-x)<Math.abs(a.x-x)?b:a);
  $('cur').innerHTML=`<path d="M${p.x} 20V400" stroke="#6f9a89"/><circle cx="${p.x}" cy="${p.y}" r="5" fill="#ff6b45" stroke="#0f3b30" stroke-width="2"/>`;
  $('tip').textContent=p.t?`${thDate(p.t.date)} ${p.t.asset} ${signed(p.t.net)} เหลือ ${money(p.n)}`:`เงินต้น ${money(p.n)}`}
const cro=new ResizeObserver(()=>{if(tabs.length&&S.view==='home')curve(scope())});cro.observe($('v-home'));
function calendar(s){
  const days={};s.done.forEach(x=>{if(x.date)days[x.date]=(days[x.date]||0)+x.net});
  const last=Object.keys(days).sort().at(-1)||today();S.month??=last.slice(0,7);
  const [y,m]=S.month.split('-').map(Number),first=new Date(y,m-1,1).getDay(),n=new Date(y,m,0).getDate();
  $('calTitle').textContent=MONTH[m-1]+' '+y;
  const short=v=>{const a=Math.abs(v);return (v>0?'+':'−')+(a>=1000?nf(1).format(a/1000)+'k':nf(0).format(a))};
  let h=['อา','จ','อ','พ','พฤ','ศ','ส'].map(d=>`<div class="mute">${d}</div>`).join('')+'<div></div>'.repeat(first);
  for(let d=1;d<=n;d++){const k=S.month+'-'+pad(d),v=days[k],now=k===today()?' now':'';h+=v==null?`<div class="d${now}">${d}</div>`:`<button class="${v>=0?'w':'l'}${now}" data-day="${k}" aria-label="${thDate(k)} ${signed(v)} บาท">${d}<span>${short(v)}</span></button>`}
  $('cal').innerHTML=h;
}
const shift=n=>{const [y,m]=S.month.split('-').map(Number),d=new Date(y,m-1+n,1);S.month=d.getFullYear()+'-'+pad(d.getMonth()+1);calendar(scope())};
$('calPrev').onclick=()=>shift(-1);$('calNext').onclick=()=>shift(1);
$('cal').onclick=e=>{const b=e.target.closest('[data-day]');if(b){S.q=$('q').value=thDate(b.dataset.day);S.filter='ALL';go('list')}};

function list(s){
  const open=S.view==='open',base=open?s.open:s.all,assets=[...new Set(s.all.map(x=>x.asset))];
  const F=[['ALL','ทั้งหมด'],['WIN','ชนะ'],['LOSE','แพ้'],...assets.map(a=>['A:'+a,a])];if(!F.some(f=>f[0]===S.filter))S.filter='ALL';
  $('filter').innerHTML=F.map(([k,l])=>`<button data-f="${esc(k)}" aria-pressed="${S.filter===k}">${esc(l)}</button>`).join('');
  $('v-list').querySelector('.tools').hidden=open;
  const q=S.q.trim().toLowerCase();
  const rows=base.filter(x=>open||((S.filter==='ALL'||S.filter==='WIN'&&x.net>0||S.filter==='LOSE'&&x.net<0||S.filter==='A:'+x.asset)&&(!q||[x.asset,x.series,x.side,x.exit,x.note,x.date,x.raw[0],thDate(x.date)+' '].join(' ').toLowerCase().includes(q)))).reverse();
  const groups=[];rows.forEach(x=>{const g=groups.at(-1);g&&g.d===x.date&&g.t===x.tab?g.r.push(x):groups.push({d:x.date,t:x.tab,r:[x]})});
  $('trades').innerHTML=groups.map(g=>{const n=sum(g.r,'net');return `<div class="day"><span>${thDate(g.d)}</span>${g.r.some(x=>x.net!=null)?`<span class="${cls(n)}">${signed(n)}</span>`:''}</div><div class="list">${g.r.map(tradeRow).join('')}</div>`}).join('')||
    `<div class="empty"><svg viewBox="0 0 120 70" fill="none" stroke="var(--mute)" stroke-width="3" stroke-linecap="round"><path d="M20 12v46M60 6v50M100 18v44"/><path d="M12 24h16v22H12zM52 16h16v26H52zM92 30h16v20H92z" fill="var(--card)"/></svg><p>${open?'ไม่มีสถานะที่ถืออยู่ เมื่อเปิดไม้ใหม่ให้เว้นราคาปิดไว้ แล้วกลับมาเติมตอนปิด':base.length?'ไม่พบไม้ที่ตรงกับที่ค้นหา':'ยังไม่มีรายการในช่วงนี้ กดปุ่ม + เพื่อบันทึกไม้แรก'}</p></div>`;
}
const tradeRow=x=>`<button class="trade" data-t="${esc(x.tab)}" data-r="${x.row}"><span class="side ${x.side==='LONG'?'up':'down'}"><svg class="i" viewBox="0 0 24 24"><path d="${x.side==='LONG'?'M7 17 17 7M9 7h8v8':'M7 7l10 10M17 9v8H9'}"/></svg></span><span><b>${esc(x.asset)}${esc(x.series)}</b> <span class="small mute">${x.side==='LONG'?'Long':'Short'} × ${esc(x.qty??'–')}</span> ${x.exit?`<span class="tag">${esc(x.exit)}</span>`:''}</span><b class="r ${cls(x.net||0)}">${x.close==null?'ถืออยู่':x.net==null?'ไม่มีตัวคูณ':signed(x.net)}</b><span class="small mute">${price(x.open)} → ${x.close==null?'…':price(x.close)}${x.note?'<br>'+esc(x.note):''}</span><span class="small mute r">${x.bal!=null?'เหลือ '+money(x.bal):''}</span></button>`;
$('trades').onclick=e=>{const b=e.target.closest('.trade');if(b&&!busy)openForm(tabs.find(t=>t.name===b.dataset.t).trades.find(x=>x.row==b.dataset.r))};
$('filter').onclick=e=>{const b=e.target.closest('[data-f]');if(b){S.filter=b.dataset.f;render()}};
$('q').oninput=e=>{S.q=e.target.value;list(scope())};

/* ---------- ฟอร์มบันทึก ---------- */
const F={open:'fOpen',close:'fClose',qty:'fQty',series:'fSeries',tp:'fTp',sl:'fSl',date:'fDate',tab:'fTab',note:'fNote'};
function openForm(x){
  const t=target(),last=t.trades.at(-1);
  S.form=x?{edit:{tab:x.tab,row:x.row,raw:x.raw},asset:x.asset,side:x.side,exit:x.exit,open:x.open??'',close:x.close??'',qty:x.qty??1,series:x.series,tp:x.tp??'',sl:x.sl??'',date:x.date,tab:x.tab,note:x.note}
    :{edit:null,asset:last?.asset||Object.keys(G.cfg)[0],side:'LONG',exit:'',open:'',close:'',qty:1,series:last?.series||'',tp:'',sl:'',date:'',tab:t.name,note:''};
  showForm();
}
function showForm(){const f=S.form;
  $('fTab').innerHTML=tabs.map(t=>`<option>${esc(t.name)}</option>`).join('');$('fTab').disabled=!!f.edit;
  const codes=Object.keys(G.cfg);if(!codes.includes(f.asset))codes.push(f.asset);
  $('fAsset').innerHTML=codes.map(k=>`<option value="${esc(k)}">${esc(k)}${G.cfg[k]?.name?' · '+esc(G.cfg[k].name):''}</option>`).join('');
  for(const k in F)$(F[k]).value=f[k];if(!f.edit&&!f.date)$('fDate').value=today();
  $('dlgTitle').textContent=f.edit?(f.close===''?'ปิดไม้ / แก้ไข':'แก้ไขรายการ'):'บันทึกไม้ใหม่';$('del').hidden=!f.edit;$('err').hidden=true;preview();if(!$('dlg').open)$('dlg').showModal();
}
const cur=()=>{const f=S.form;return {asset:f.asset,side:f.side,qty:num(f.qty),open:num(f.open),close:num(f.close),tp:num(f.tp),sl:num(f.sl)}};
function preview(){const f=S.form,x=cur(),o=calc(x),c=G.cfg[f.asset]||{};
  const names=quick();$('fAsset').value=f.asset;$('serLab').textContent=/^SSF/.test(f.asset)?'ชื่อหุ้นและซีรีส์':'ซีรีส์';$('fSeries').placeholder=/^SSF/.test(f.asset)?'PTTH27':'H27';
  $('assetSeg').innerHTML=names.map(a=>`<button type="button" data-v="${esc(a)}" aria-pressed="${a===f.asset}">${esc(a)}</button>`).join('');
  for(const [id,k] of [['sideSeg','side'],['exitSeg','exit']])$(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v.toUpperCase()===String(f[k]).toUpperCase()));
  $('pNet').textContent=o.net==null?'–':signed(o.net);
  $('pInfo').innerHTML=[o.pts==null?'':signedPts(o.pts)+' จุด',c.mult==null?(f.asset==='GD'?'กรอก USD/THB ในตั้งค่าก่อน':'ยังไม่มีตัวคูณของ '+esc(f.asset)):c.fee==null&&c.pct==null?'ยังไม่ได้ตั้งค่าคอมของ '+esc(f.asset):o.fee==null?'':'ค่าคอม '+money(o.fee),o.plan==null?'':'R:R แผน '+nf(2).format(o.plan)].filter(Boolean).join('<br>');
  const d=x.side==='LONG'?1:-1,w=[];if(x.open!=null&&x.sl!=null&&(x.open-x.sl)*d<=0)w.push('Cut Loss ควร'+(d>0?'ต่ำ':'สูง')+'กว่าราคาเปิด');if(x.open!=null&&x.tp!=null&&(x.tp-x.open)*d<=0)w.push('Take Profit ควร'+(d>0?'สูง':'ต่ำ')+'กว่าราคาเปิด');
  $('planWarn').hidden=!w.length;$('planWarn').textContent=w.length?w.join(' และ ')+' ค่า R:R จึงอาจไม่ถูกต้อง':'';
}
const signedPts=n=>(n>0?'+':'')+price(n).replace('-','−');
for(const k in F)$(F[k]).addEventListener('input',e=>{if(!S.form)return;S.form[k]=e.target.value;$('err').hidden=true;preview()});
$('assetSeg').onclick=e=>{const b=e.target.closest('button');if(b){S.form.asset=b.dataset.v;preview()}};
$('fAsset').onchange=e=>{S.form.asset=e.target.value;preview()};
/* ปุ่มลัด 5 ตัว: ตัวที่เทรดบ่อยก่อน */
const quick=()=>{const n={};tabs.forEach(t=>t.trades.forEach(x=>n[x.asset]=(n[x.asset]||0)+1));return [...new Set([...Object.keys(n).sort((a,b)=>n[b]-n[a]),'S50','GO','MGO','USD','SVF',...Object.keys(G.cfg)])].filter(k=>G.cfg[k]).slice(0,5)};
$('sideSeg').onclick=e=>{const b=e.target.closest('button');if(b){S.form.side=b.dataset.v;preview()}};
$('exitSeg').onclick=e=>{const b=e.target.closest('button');if(b){S.form.exit=S.form.exit===b.dataset.v?'':b.dataset.v;preview()}};
const bump=n=>{S.form.qty=Math.max(1,(num(S.form.qty)||0)+n);$('fQty').value=S.form.qty;preview()};
$('minus').onclick=()=>bump(-1);$('plus').onclick=()=>bump(1);
$('close').onclick=()=>$('dlg').close();$('dlg').addEventListener('close',()=>S.form=null);
$('add').onclick=()=>openForm();
const fail=m=>{$('err').textContent=m;$('err').hidden=false};
$('tf').onsubmit=async e=>{e.preventDefault();if(busy)return;const f=S.form,x=cur();
  for(const [k,l] of [['open','ราคาเปิด'],['close','ราคาปิด'],['tp','Take Profit'],['sl','Cut Loss'],['qty','จำนวนสัญญา']])if(String(f[k]).trim()!==''&&x[k]==null)return fail(l+'ต้องเป็นตัวเลข');
  if(x.open==null)return fail('ใส่ราคาเปิดก่อน');if(!(x.qty>0)||!Number.isInteger(x.qty))return fail('จำนวนสัญญาต้องเป็นจำนวนเต็มตั้งแต่ 1');if(!f.side)return fail('เลือก Long หรือ Short');
  const date=f.date||(f.edit?'':today());
  if(!date)return fail('ใส่วันที่ก่อน');
  const vals=[date,f.asset,f.series,f.side,x.qty,x.open,x.close??'',x.tp??'',x.sl??'',f.exit,f.note];
  const ed=f.edit;if(await run(()=>api.save(f.tab,ed?ed.row:null,vals),fail)){if(S.tab!=='*')S.tab=f.tab;S.month=date.slice(0,7);$('dlg').close();render();toast(isDemo?'บันทึกในโหมดตัวอย่างแล้ว':'บันทึกแล้ว')}};
$('del').onclick=async()=>{if(busy)return;const {tab,row,raw}=S.form.edit;
  if(await run(()=>api.del(tab,row),fail)){$('dlg').close();render();
    toast('ลบรายการแล้ว',async()=>{if(await run(()=>api.save(tab,row,raw),toast)){render();toast('กู้คืนรายการแล้ว')}})}};

/* ---------- ตั้งค่า ---------- */
const pc=v=>v==null?'':r6(v*100);
function settings(){const t=target();$('setFor').textContent='เงินต้นมีผลกับเดือน '+t.name+' ค่าอื่นมีผลทุกเดือน';$('cap').value=t.cap;$('sides').value=G.sides;$('vat').value=pc(G.vat);$('fx').value=G.fx??'';
  $('rates').innerHTML=['สินค้า','ตัวคูณ','บาท','%'].map(x=>'<span class="mute">'+x+'</span>').join('')+Object.entries(G.cfg).map(([k,c])=>`<b title="${esc(c.name)}">${esc(k)}</b>`+[['mult',k==='GD'?'':c.mult??'','ตัวคูณ'],['fee',c.fee??'','ค่าคอมบาท'],['pct',pc(c.pct),'ค่าคอม %']].map(([f,v,l])=>`<input class="field" data-k="${esc(k)}" data-f="${f}" inputmode="decimal" aria-label="${esc(k)} ${l}" value="${esc(v)}"${f==='mult'&&k==='GD'?' disabled placeholder="'+(c.mult==null?'รอ USD':price(r6(c.mult)))+'"':''}>`).join('')).join('');
  $('npCode').value=$('npMult').value=$('npFee').value='';
  $('monthTitle').textContent='เดือน '+t.name;$('mName').value=t.name;$('mDel').hidden=tabs.length<2;
  $('accCard').hidden=isDemo;if(user){$('accWho').textContent=[user.displayName,user.email].filter(Boolean).join(' · ');$('accMail').value=user.email||''}
  $('install').hidden=!installer;
  const l=tabs.at(-1);$('newCap').value=Math.round((l.cap+sum(l.trades,'net'))*100)/100;if(!$('newName').value)$('newName').value=monthName(1)}
$('setForm').onsubmit=async e=>{e.preventDefault();if(busy)return;const t=target(),c=num($('cap').value),s=num($('sides').value),v=num($('vat').value),fx=num($('fx').value),inp=[...$('rates').querySelectorAll('input:not(:disabled)')];
  if(c==null||!(s>0)||v==null||v<0||($('fx').value.trim()&&!(fx>0))||inp.some(i=>i.value.trim()&&!(num(i.value)>=0)))return toast('ตรวจตัวเลขที่กรอกอีกครั้ง');
  const val=(k,f)=>num(inp.find(i=>i.dataset.k===k&&i.dataset.f===f)?.value),products=Object.entries(G.cfg).map(([k,x])=>({k,name:x.name,mult:val(k,'mult'),fee:val(k,'fee'),pct:val(k,'pct')==null?null:val(k,'pct')/100}));
  const code=$('npCode').value.trim().toUpperCase(),m=num($('npMult').value),nf0=num($('npFee').value);
  if(code||$('npMult').value.trim()||$('npFee').value.trim()){
    if(!/^[A-Z0-9][A-Z0-9.-]*$/.test(code))return toast('รหัสสินค้าใช้ได้เฉพาะ A-Z ตัวเลข จุด และขีด');if(G.cfg[code])return toast('มีสินค้า '+code+' แล้ว');
    if(!(m>0)||($('npFee').value.trim()&&!(nf0>=0)))return toast('ใส่ตัวคูณและค่าคอมของสินค้าใหม่ให้ถูกต้อง');if(products.length>=100)return toast('เพิ่มสินค้าได้ไม่เกิน 100 รายการ');products.push({k:code,name:'',mult:m,fee:nf0,pct:null})}
  if(await run(()=>api.settings(t.name,c,v/100,s,fx,products),toast)){render();toast('บันทึกการตั้งค่าแล้ว')}};
$('monthForm').onsubmit=async e=>{e.preventDefault();if(busy)return;const t=target(),n=$('mName').value.trim();if(n===t.name)return toast('ชื่อยังเหมือนเดิม');
  if(await run(()=>api.renameTab(t.name,n),toast)){if(S.tab!=='*')S.tab=n;render();toast('เปลี่ยนชื่อแล้ว')}};
$('mCsv').onclick=()=>{const t=target(),url=URL.createObjectURL(new Blob([writeCsv([[...HEAD,'กำไรก่อนค่าคอม','ค่าคอมรวม VAT','กำไรสุทธิ'],...t.trades.map(x=>[...x.raw,x.gross??'',x.fee??'',x.net??''])])],{type:'text/csv'})),a=document.createElement('a');
  a.href=url;a.download='YES Finance '+t.name.replace(/[\\/:*?"<>|]/g,'-')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)};
$('mDel').onclick=async()=>{if(busy)return;const t=target();if(!confirm('ลบเดือน '+t.name+' และรายการเทรด '+t.trades.length+' ไม้ กู้คืนไม่ได้'))return;
  if(await run(()=>api.delTab(t.name),toast)){S.tab=null;S.month=null;render();toast('ลบเดือน '+t.name+' แล้ว')}};
$('setupForm').onsubmit=async e=>{e.preventDefault();if(busy)return;const bad=m=>{$('suErr').textContent=m;$('suErr').hidden=false},c=num($('suCap').value),n=$('suName').value.trim();
  if(!(c>0))return bad('ใส่เงินต้นเป็นตัวเลข');if(!n)return bad('ใส่ชื่อเดือน');$('suErr').hidden=true;$('suGo').disabled=true;$('suGo').textContent='กำลังสร้าง…';
  const ok=await run(()=>api.setup(n,c),bad);$('suGo').disabled=false;$('suGo').textContent='สร้างสมุดเทรด';if(ok){S.tab=n;go('home');toast('สร้างสมุดเทรดแล้ว')}};
$('newForm').onsubmit=async e=>{e.preventDefault();if(busy)return;const n=$('newName').value.trim(),c=num($('newCap').value),file=$('newCsv').files[0];if(!n||c==null)return toast('ใส่ชื่อเดือนและเงินต้น');
  let rows=[];if(file)try{if(file.size>5e6)throw Error('ไฟล์ใหญ่เกิน 5 MB');rows=readTrades(await file.text(),num,parseDate)}catch(x){return toast(x.message)}
  if(await run(()=>api.newTab(n,c,rows),toast)){$('newForm').reset();S.tab=n;S.month=rows.length?null:today().slice(0,7);go('home');toast(rows.length?'นำเข้า '+rows.length+' ไม้แล้ว':'สร้างเดือน '+n+' แล้ว')}};

/* ---------- ทั่วไป ---------- */
async function run(fn,onErr){const mine=api;busy=true;document.body.classList.add('busy');$('reload').classList.add('spin');for(const i of ['save','del','setSave','add'])$(i).disabled=true;$('save').textContent='กำลังบันทึก…';
  try{const d=await fn();if(mine!==api)return false;if(d?.setup){G=null;tabs=[];return true}if(!d?.tabs?.length)throw Error('ไม่พบข้อมูลเดือนในบัญชีนี้');tabs=readBook(d);return true}
  catch(e){if(mine!==api)return false;onErr(e?.message||'เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง');return false}
  finally{busy=false;$('reload').classList.remove('spin');for(const i of ['save','del','setSave'])$(i).disabled=false;$('add').disabled=!tabs.length;$('save').textContent='บันทึก'}}
function toast(m,fn){clearTimeout(tt);const b=$('toast').querySelector('button');$('toast').querySelector('span').textContent=m;b.hidden=!fn;b.onclick=()=>{$('toast').hidden=true;fn?.()};$('toast').hidden=false;tt=setTimeout(()=>$('toast').hidden=true,fn?8000:3500)}
function go(v){S.view=v;render();window.scrollTo(0,0)}
document.querySelector('nav').onclick=e=>{const b=e.target.closest('[data-go]');if(b&&tabs.length)go(b.dataset.go)};
$('tab').onchange=e=>{S.tab=e.target.value;S.month=null;render()};
async function load(){const first=!tabs.length;if(first){$('waitText').textContent='กำลังโหลดข้อมูล…';$('retry').hidden=true}
  const slow=setTimeout(()=>{if(first)$('waitText').textContent='ยังเชื่อมต่ออยู่ เน็ตอาจช้า'},8000);
  const ok=await run(()=>api.load(),m=>{if(first){$('waitText').textContent=m;$('retry').hidden=false}else toast(m)});clearTimeout(slow);if(ok)render();return ok}
$('reload').onclick=()=>!busy&&load();$('retry').onclick=()=>api?load():boot();

/* ---------- บัญชีผู้ใช้ ---------- */
let mode='in';
const setMode=m=>{mode=m;const up=m==='up';$('modeSeg').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===m));$('nameBox').hidden=$('passHint').hidden=$('ageBox').hidden=!up;$('aForgot').hidden=up;$('aPass').autocomplete=up?'new-password':'current-password';$('aGo').textContent=up?'สมัครใช้งาน':'เข้าสู่ระบบ';say()};
const say=(bad='',ok='')=>{$('aErr').textContent=bad;$('aErr').hidden=!bad;$('aOk').textContent=ok;$('aOk').hidden=!ok};
/* ล้างข้อมูลของผู้ใช้เดิมออกจากหน้าจอและหน่วยความจำ */
function reset(){api=null;G=null;tabs=[];S={view:'home',tab:null,filter:'ALL',q:'',month:null,form:null};$('q').value='';if($('dlg').open)$('dlg').close();$('toast').hidden=true;for(const i of ['trades','stats','assets','cal','more','wl','rates','accWho','tab'])$(i).textContent='';for(const f of ['setupForm','newForm','authForm','accDel'])$(f).reset()}
function showAuth(){reset();isDemo=false;user=null;document.body.classList.remove('in');for(const q of ['header','main','nav'])document.querySelector(q).hidden=true;$('note').hidden=true;$('v-auth').hidden=false;setMode('in');if(!fb)say('ระบบสมาชิกยังไม่เปิดใช้งาน ลองดูตัวอย่างได้ก่อน')}
async function enter(driver,demo){reset();isDemo=demo;$('v-auth').hidden=true;for(const q of ['header','main'])document.querySelector(q).hidden=false;for(const v of ['home','list','set','setup'])$('v-'+v).hidden=true;$('tab').hidden=$('reload').hidden=true;$('hero').hidden=true;$('v-wait').hidden=false;
  $('note').hidden=!demo;$('noteText').textContent=demo?'โหมดตัวอย่าง: ข้อมูลสมมติ สิ่งที่บันทึกจะหายเมื่อปิดหน้า':'';api=createStore(driver);await load()}
$('modeSeg').onclick=e=>{const b=e.target.closest('button');if(b)setMode(b.dataset.v)};
$('aShow').onclick=()=>{const show=$('aPass').type==='password';$('aPass').type=show?'text':'password';$('aShow').textContent=show?'ซ่อน':'แสดง';$('aShow').setAttribute('aria-label',show?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน')};
$('authForm').onsubmit=async e=>{e.preventDefault();const name=$('aName').value.trim(),mail=$('aMail').value.trim(),pass=$('aPass').value,up=mode==='up';
  if(up&&!name)return say('ใส่ชื่อที่แสดง');if(!mail.includes('@'))return say('ใส่อีเมล');if(!pass)return say('ใส่รหัสผ่าน');if(up&&pass.length<8)return say('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');if(up&&!$('aAge').checked)return say('ติ๊กยืนยันอายุและการอ่านนโยบายก่อนสมัคร');
  if(!fb)return say('ระบบสมาชิกยังไม่เปิดใช้งาน ลองดูตัวอย่างได้ก่อน');say();$('aGo').disabled=true;$('aGo').textContent='รอสักครู่…';
  try{await(up?fb.account.signUp(name,mail,pass):fb.account.signIn(mail,pass))}catch(x){say(x.message)}finally{$('aGo').disabled=false;$('aGo').textContent=mode==='up'?'สมัครใช้งาน':'เข้าสู่ระบบ'}};
$('aForgot').onclick=async()=>{const mail=$('aMail').value.trim();if(!mail.includes('@'))return say('ใส่อีเมลก่อน แล้วกดลืมรหัสผ่าน');if(!fb)return say('ระบบสมาชิกยังไม่เปิดใช้งาน');
  try{await fb.account.reset(mail);say('','ถ้าอีเมลนี้มีบัญชีอยู่ ระบบส่งลิงก์ตั้งรหัสผ่านใหม่ให้แล้ว ดูในกล่องจดหมายขยะด้วย')}catch(x){say(x.message)}};
$('aDemo').onclick=()=>enter(sampleDriver(),true);
$('leaveDemo').onclick=showAuth;
const leave=async()=>{if(isDemo)return showAuth();if(busy)return;try{await fb.account.signOut()}catch(x){toast(x.message)}};
$('accOut').onclick=$('suOut').onclick=leave;
$('accReset').onclick=async()=>{try{await fb.account.reset(user.email);toast('ส่งลิงก์เปลี่ยนรหัสผ่านไปที่อีเมลแล้ว')}catch(x){toast(x.message)}};
$('accDel').onsubmit=async e=>{e.preventDefault();if(busy)return;const p=$('accPass').value;if(!p)return toast('ใส่รหัสผ่านเพื่อยืนยัน');if(!confirm('ลบบัญชีและข้อมูลเทรดทั้งหมดถาวร'))return;
  busy=true;try{await fb.account.verify(p);await api.wipe();await fb.account.remove()}catch(x){toast(x.message)}finally{busy=false;$('accPass').value=''}};

/* ---------- เริ่มต้น ---------- */
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installer=e;$('install').hidden=false});
addEventListener('appinstalled',()=>{installer=null;$('install').hidden=true});
$('install').onclick=async()=>{await installer?.prompt();installer=null;$('install').hidden=true};
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
async function boot(){$('retry').hidden=true;$('waitText').textContent='กำลังโหลด…';document.querySelector('nav').hidden=$('tab').hidden=$('reload').hidden=true;
  if(!firebaseConfig.apiKey)return showAuth();
  try{fb=await import('./firebase.js')}catch{$('waitText').textContent='โหลดระบบสมาชิกไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';$('retry').onclick=()=>location.reload();$('retry').hidden=false;return}
  fb.account.onUser(u=>{if(u){if(user?.uid===u.uid&&api)return;user=u;enter(fb.firestoreDriver(u.uid),false)}else if(!isDemo)showAuth()})}
boot();
