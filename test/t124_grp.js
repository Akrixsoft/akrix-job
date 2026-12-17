// t124_grp: Akrix Job — T-124 v2 (Дмитрий 16.12): группы по операции — тап: выбор изделий клиента, двойной тап: убрать, сумма группы, галка — во всей группе (общие и по модулям).
//  node test/t124_grp.js  (playwright; сервер — настоящий Code.gs в браузере, база — из tjob_reg.py + заказы одного клиента)
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),GS=fs.readFileSync(ROOT+'/server/Code.gs','utf8'),SRC=fs.readFileSync(ROOT+'/test/tjob_reg.py','utf8');
let INIT=SRC.match(/INIT = r"""([\s\S]*?)""" % json\.dumps\(GS\)/)[1].replace('%s',()=>JSON.stringify(GS)).replace(/%%/g,'%');
INIT=INIT.replace("REQ.length = 0; })();",`{ const Z=BOOK.s['Заказы']; Z.d[0][12]='Готовые плиты · korpus'; const k=Z.d.findIndex(r=>String(r[0]).replace(/^'/,'')==='К 2111'); Z.d[k][3]='%'; Z.d[k][4]='Кухни, комоды'; Z.d[k][12]=9000;
  const r=new Array(27).fill(''); r[0]="'К 2112"; r[1]='Костя'; r[2]='Шкаф'; r[3]='%'; r[4]='Кухни, комоды'; r[5]=6000; r[11]='в работе'; r[12]=6000; Z.appendRow(r);
  const r2=new Array(27).fill(''); r2[0]="'Б 0912"; r2[1]='Бека'; r2[2]='Шкаф'; r2[3]='%'; r2[4]='Кухни, комоды'; r2[5]=3000; r2[11]='в работе'; r2[12]=3000; Z.appendRow(r2);
  BOOK.s['Операции'].d=[['h'],['%','korpus','Корпус (система %)','','dost','Доставка деталей',0.32,'','','','простая'],['%','korpus','Корпус (система %)','','sort','Сортировка',0.30,'','','','простая'],['%','korpus','Корпус (система %)','','pris','Присадка, разметка, фрезеровка',4.61,'','','','pris'],['%','korpus','Корпус (система %)','','mont','Монтаж',5,'','','','mont']];
  BOOK.s['Модули'].d=[['h'],["'К 2112",'korpus','М1',3,'из проекта','М1','m1'],["'К 2112",'korpus','М2',2,'из проекта','М2','m2']];
  { const P=BOOK.s['Параметры']; P.d=P.d||[]; P.appendRow(['Оплата по модулям с','2026-12-01']); } }
  REQ.length = 0; })();`);
let ok=0,bad=0;const ck=(n,c,d='')=>{c?ok++:bad++;console.log((c?'OK   ':'FAIL ')+n,c?'':d)};
(async()=>{const b=await chromium.launch(),errs=[];
 for(const [w,h,tag] of [[390,844,'тел'],[1440,900,'ПК']]){
  const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(INIT);const p=await c.newPage();p.on('pageerror',e=>errs.push(String(e)));
  await p.goto('file://'+ROOT+'/index.html?key='+'a'.repeat(48));await p.waitForTimeout(1800);
  const E=(f,a)=>p.evaluate(f,a);
  const open=async (id,role='boss')=>{ await E(([id,role])=>{S.role=role;S.tab=role==='boss'?'borders':'orders';S.openOrd=id;S.grpPick=null;render(); document.querySelectorAll('details').forEach(d=>d.open=true);},[id,role]); await p.waitForTimeout(300); };
  const marks=async n=>(await E(n=>REQ.slice(n).filter(q=>q.action==='mark'||q.action==='markMany'),n)).flatMap(q=>q.items||[q]);
  await open('К 2111');
  ck(tag+': вместо ▶ — кнопка группы, нижней полосы нет', await E(()=>!!document.querySelector('.tgrp[data-grp="К 2111|korpus.sort"]')&&!document.querySelector('.tplay')&&!document.querySelector('.grpbar')));
  await p.click('.tgrp[data-grp="К 2111|korpus.sort"]'); await p.waitForTimeout(250);
  ck(tag+': тап — список той же операции у клиента', await E(()=>{ const L=[...document.querySelectorAll('.gsheet [data-grpsel]')].map(x=>x.dataset.grpsel); return L.includes('К 2111|korpus.sort')&&L.includes('К 2112|korpus.sort')&&!L.some(x=>x.startsWith('Б 0912')); }));
  ck(tag+': своё изделие отмечено и заблокировано', await E(()=>{ const x=document.querySelector('[data-grpsel="К 2111|korpus.sort"]'); return x.checked&&x.disabled; }));
  if(tag==='тел') await p.screenshot({path:require('os').tmpdir()+'/t124_pick.png'});
  let n0=await E(()=>REQ.length);
  await p.click('[data-grpsel="К 2112|korpus.sort"]'); await p.waitForTimeout(150); await p.click('[data-grpact=save]'); await p.waitForTimeout(800);
  ck(tag+': группа сохранена на сервер', await E(n=>REQ.slice(n).some(q=>q.action==='opGrpSet'&&q.items.length===2)&&BOOK.s['Группы операций']&&BOOK.s['Группы операций'].d.length>=2,n0));
  ck(tag+': кнопка жёлтая, строка «👥 + Шкаф К 2112»', await E(()=>document.querySelector('.tgrp[data-grp="К 2111|korpus.sort"]').classList.contains('on')&&/К 2112/.test(document.querySelector('.tgrp[data-grp="К 2111|korpus.sort"]').closest('.trow').querySelector('.gline')?.textContent||'')));
  const sums=await E(()=>{ const r=document.querySelector('.tgrp[data-grp="К 2111|korpus.sort"]').closest('.trow'); const a=ORDERS.find(o=>o.id==='К 2111'), bb=ORDERS.find(o=>o.id==='К 2112');
    const f=(o)=>{ const x=grpX(o.id+'|korpus.sort'); return grpFull(x); }; return {txt:r.querySelector('.onum').textContent, a:f(a), b:f(bb)}; });
  ck(tag+': сумма — за группу, своя мелко', sums.txt.includes(Math.round(sums.a+sums.b)+' ₾')&&sums.txt.includes('своя '+Math.round(sums.a)), JSON.stringify(sums));
  await open('К 2112'); ck(tag+': у второго изделия — та же группа', await E(()=>document.querySelector('.tgrp[data-grp="К 2112|korpus.sort"]').classList.contains('on')&&/К 2111/.test(document.querySelector('.tgrp[data-grp="К 2112|korpus.sort"]').closest('.trow').querySelector('.gline')?.textContent||'')));
  await E(()=>reload()); await p.waitForTimeout(1500); await open('К 2111');
  ck(tag+': группа держится после перечитки с сервера', await E(()=>!!grpOf('К 2111|korpus.sort')&&grpOf('К 2112|korpus.sort').items.length===2));
  if(tag==='тел') await p.screenshot({path:require('os').tmpdir()+'/t124_row.png'});
  // галка у одного — отметка у всей группы
  const who=await E(()=>WORKERS[0]); await E(w=>{ PART['К 2111|korpus.sort']=new Set([w]); render(); document.querySelectorAll('details').forEach(d=>d.open=true); },who);
  n0=await E(()=>REQ.length); await p.click('.tchk[data-op="korpus.sort"][data-boss]'); await p.waitForTimeout(1500);
  let fl=await marks(n0);
  ck(tag+': галка — сортировка в обоих заказах, метка 👥', ['К 2111','К 2112'].every(o=>fl.some(q=>q.order===o&&q.op==='sort'&&/К 2111/.test(q.gtag||'')&&/К 2112/.test(q.gtag||''))), JSON.stringify(fl).slice(0,400));
  const own=await E(()=>['К 2111','К 2112'].map(id=>Math.round(grpFull(grpX(id+'|korpus.sort'))*100)/100));
  ck(tag+': в оплату — своя сумма каждого заказа (без двойного счёта)', ['К 2111','К 2112'].every((o,i)=>Math.abs(fl.filter(q=>q.order===o&&q.op==='sort').reduce((a,q)=>a+q.amount,0)-own[i])<0.05), JSON.stringify([own,fl.map(q=>q.order+':'+q.amount)]));
  ck(tag+': участник перенесён во второй заказ', await E(w=>PART['К 2112|korpus.sort']&&PART['К 2112|korpus.sort'].has(w),who));
  ck(tag+': обе 100%', await E(()=>['К 2111','К 2112'].every(id=>ORDERS.find(o=>o.id===id).lines[0].prog.sort>=100)));
  // 17.12: выполненное изделие тоже добавляется в группу
  await E(()=>{ S.grpPick='К 2111|korpus.sort'; S.grpSel=null; grpSet(grpOf('К 2111|korpus.sort').id,['К 2111|korpus.sort']); render(); }); await p.waitForTimeout(200);
  ck(tag+': выполненное изделие в списке доступно', await E(()=>{ const x=document.querySelector('[data-grpsel="К 2112|korpus.sort"]'); return x&&!x.disabled; }));
  await p.click('[data-grpsel="К 2112|korpus.sort"]'); await p.waitForTimeout(150); await p.click('[data-grpact=save]'); await p.waitForTimeout(300);
  ck(tag+': группа из двух выполненных сохранена', await E(()=>(grpOf('К 2111|korpus.sort')||{items:[]}).items.length===2));
  // 17.12: разные люди — группу не создаём; выполнено в одном — разнести участников и отметку на остальные
  const ww=await E(()=>WORKERS.slice(0,2));
  await E(w=>{ PART['К 2111|korpus.mont']=new Set([w[0]]); PART['К 2112|korpus.mont']=new Set([w[1]]); S.grpPick='К 2111|korpus.mont'; S.grpSel=new Set(['К 2111|korpus.mont','К 2112|korpus.mont']); render(); },ww); await p.waitForTimeout(200);
  await p.click('[data-grpact=save]'); await p.waitForTimeout(300);
  ck(tag+': разные участники — группа не создана', await E(()=>!grpOf('К 2111|korpus.mont')&&!!document.querySelector('.gsheet')));
  await E(w=>{ PART['К 2112|korpus.mont']=new Set(); S.grpPick=null; render(); document.querySelectorAll('details').forEach(d=>d.open=true); return bossTick(ORDERS.findIndex(o=>o.id==='К 2111'),'korpus.mont',true); },ww); await p.waitForTimeout(300);
  n0=await E(()=>REQ.length);
  await E(()=>{ S.grpPick='К 2112|korpus.mont'; S.grpSel=new Set(['К 2111|korpus.mont','К 2112|korpus.mont']); render(); }); await p.waitForTimeout(200);
  await p.click('[data-grpact=save]'); await p.waitForTimeout(1200); fl=await marks(n0);
  ck(tag+': выполнено в К 2111 — монтаж К 2112 отмечен на тех же', fl.some(q=>q.order==='К 2112'&&q.op==='mont'&&q.gtag)&&await E(w=>PART['К 2112|korpus.mont'].has(w[0])&&ORDERS.find(o=>o.id==='К 2112').lines[0].prog.mont>=100,ww), JSON.stringify(fl).slice(0,300));
  // двойной тап — убрать из группы
  await E(()=>{ grpSet(null,['К 2111|korpus.pris','К 2112|korpus.pris']); render(); document.querySelectorAll('details').forEach(d=>d.open=true); }); await p.waitForTimeout(200);
  n0=await E(()=>REQ.length); await p.dblclick('.tgrp[data-grp="К 2111|korpus.pris"]'); await p.waitForTimeout(700);
  ck(tag+': двойной тап — изделие убрано, группа из одного снята', await E(n=>!grpOf('К 2111|korpus.pris')&&!grpOf('К 2112|korpus.pris')&&REQ.slice(n).some(q=>q.action==='opGrpSet'&&q.items.length===0)&&!document.querySelector('.gsheet'),n0));
  // сотрудник: та же кнопка и групповая галка
  await E(()=>{S.role='emp';S.tab='today';S.onShift=false;render();}); await p.waitForTimeout(200); const sb=await p.$('[data-act=shift]'); if(sb){ await sb.click(); await p.waitForTimeout(600); }
  ck(tag+': при открытии смены нет окна «Чем займёшься?»', await E(()=>!S.startPick&&!/Чем займёшься/.test(document.getElementById('view').textContent)));
  await E(()=>{ S.onShift=true; grpSet(null,['К 2111|korpus.dost','К 2112|korpus.dost']); }); await open('К 2111','emp');
  ck(tag+': сотрудник: ▶ нет, кнопка группы жёлтая', await E(()=>!document.querySelector('.tplay')&&!!document.querySelector('.tgrp.on[data-grp="К 2111|korpus.dost"]')));
  n0=await E(()=>REQ.length); await p.click('.tchk[data-op="korpus.dost"]:not([data-boss])'); await p.waitForTimeout(1500); fl=await marks(n0);
  ck(tag+': сотрудник: доставка отмечена в обоих заказах группы', ['К 2111','К 2112'].every(o=>fl.some(q=>q.order===o&&q.op==='dost'&&q.gtag)), JSON.stringify(fl).slice(0,300));
  // 17.12: сотрудник разносит свою работу и вне смены
  await E(()=>{ S.onShift=false; PART['К 2111|korpus.sort']=PART['К 2111|korpus.sort']||new Set(); });
  await E(()=>{ const a=ORDERS.find(o=>o.id==='К 2111'), b=ORDERS.find(o=>o.id==='К 2112'); [a,b].forEach(o=>{ const l=o.lines[0]; unitsOf(l,'mont').forEach(u=>delete u.done.mont); syncProg(l); }); });
  await E(()=>{ const a=ORDERS.find(o=>o.id==='К 2111'); PART['К 2111|korpus.mont']=new Set([ME]); PART['К 2112|korpus.mont']=new Set(); const l=a.lines[0]; unitsOf(l,'mont').forEach(u=>u.done.mont={who:ME,at:iso(TODAY)+' 10:00'}); syncProg(l); grpSet(grpOf('К 2111|korpus.mont')&&grpOf('К 2111|korpus.mont').id,[]); S.grpPick='К 2112|korpus.mont'; S.grpSel=new Set(['К 2111|korpus.mont','К 2112|korpus.mont']); render(); }); await p.waitForTimeout(200);
  n0=await E(()=>REQ.length); await p.click('[data-grpact=save]'); await p.waitForTimeout(1200); fl=await marks(n0);
  ck(tag+': сотрудник вне смены — своя работа разнесена', fl.some(q=>q.order==='К 2112'&&q.op==='mont'), JSON.stringify(fl).slice(0,200));
  await c.close(); }
 console.log('ошибки',errs.slice(0,3),'итог',ok,'/',ok+bad);await b.close();process.exit(bad?1:0)})();
var REQ0;
