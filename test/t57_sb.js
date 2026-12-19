// t57_sb: Akrix Job — «Сборка по модулям · Бета» (V-57 v26, Дмитрий 19.12): одна «Сборка», модуль — тому, кто собрал (1–2), старые отметки «на объекте» — как собранные; выключено — как было
//  node test/t124_grp.js  (playwright; сервер — настоящий Code.gs в браузере, база — из tjob_reg.py + заказы одного клиента)
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),GS=fs.readFileSync(ROOT+'/server/Code.gs','utf8'),SRC=fs.readFileSync(ROOT+'/test/tjob_reg.py','utf8');
let INIT=SRC.match(/INIT = r"""([\s\S]*?)""" % json\.dumps\(GS\)/)[1].replace('%s',()=>JSON.stringify(GS)).replace(/%%/g,'%');
INIT=INIT.replace("REQ.length = 0; })();",`{ const Z=BOOK.s['Заказы']; Z.d[0][12]='Готовые плиты · korpus'; const k=Z.d.findIndex(r=>String(r[0]).replace(/^'/,'')==='К 2111'); Z.d[k][3]='%'; Z.d[k][4]='Кухни, комоды'; Z.d[k][12]=9000;
  const r=new Array(27).fill(''); r[0]="'К 2112"; r[1]='Костя'; r[2]='Шкаф'; r[3]='%'; r[4]='Кухни, комоды'; r[5]=6000; r[11]='в работе'; r[12]=6000; Z.appendRow(r);
  const r2=new Array(27).fill(''); r2[0]="'Б 0912"; r2[1]='Бека'; r2[2]='Шкаф'; r2[3]='%'; r2[4]='Кухни, комоды'; r2[5]=3000; r2[11]='в работе'; r2[12]=3000; Z.appendRow(r2);
  BOOK.s['Операции'].d=[['h'],['%','korpus','Корпус (система %)','','dost','Доставка деталей',0.32,'','','','простая'],['%','korpus','Корпус (система %)','','sort','Сортировка',0.30,'','','','простая'],['%','korpus','Корпус (система %)','','pris','Присадка, разметка, фрезеровка',4.61,'','','','pris'],['%','korpus','Корпус (система %)','','mont','Монтаж',5,'','','','mont']];
  BOOK.s['Модули'].d=[['h'],["'К 2112",'korpus','М1',3,'из проекта','М1','m1'],["'К 2112",'korpus','М2',2,'из проекта','М2','m2']];
  BOOK.s['Операции'].appendRow(['%','korpus','Корпус (система %)','','sborka','Сборка транспортируемых элементов',2.27,'','','','sborka']);
  { const P=BOOK.s['Параметры']; P.d=P.d||[]; P.appendRow(['Оплата по модулям с','2026-12-01']); } }
  REQ.length = 0; })();`);
let ok=0,bad=0;const ck=(n,c,d='')=>{c?ok++:bad++;console.log((c?'OK   ':'FAIL ')+n,c?'':JSON.stringify(d))};
(async()=>{const b=await chromium.launch(),errs=[];
 const c=await b.newContext({viewport:{width:390,height:1400}});await c.addInitScript(INIT);const p=await c.newPage();p.on('pageerror',e=>errs.push(String(e)));
 await p.goto('file://'+ROOT+'/index.html?key='+'a'.repeat(48));await p.waitForTimeout(1800);
 const E=(f,a)=>p.evaluate(f,a);
 const L=()=>E(()=>{ const o=ORDERS.find(x=>x.id==='К 2112'), l=o.lines[0]; return {auto:!!l.sbAuto, ops:opsOf(o,l).map(x=>x[0]+':'+x[1]), mm:MOD_MAX('sborka')}; });
 let r=await L(); ck('исходно: сборка по модулям (sbAuto), бета выключена — две строки, 1 исполнитель', r.auto&&r.ops.some(x=>x.startsWith('sborka:'))&&r.mm===1, r);
 // старая отметка «на объекте» для М2
 await E(()=>{ const o=ORDERS.find(x=>x.id==='К 2112'), l=o.lines[0], u=l.sbUnits.find(x=>/М2/.test(x.name)); u.done.sborka_obj={who:'S2',mode:'boss',partner:'',at:'2026-12-18 10:00'}; syncProg(l); });
 await E(()=>{ P.sbBeta='руководитель'; ORDERS.forEach(o=>o.lines.forEach(syncProg)); render(); }); r=await L();
 ck('бета у руководителя: одна строка «Сборка», без «на объекте», 2 исполнителя', r.ops.filter(x=>x.startsWith('sborka')).join()==='sborka:Сборка'&&r.mm===2, r);
 const pr=await E(()=>{ const o=ORDERS.find(x=>x.id==='К 2112'), l=o.lines[0], op=opsOf(o,l).find(x=>x[0]==='sborka'); return {amt:opAmount(o,l,op), pool:sbPool(o,l), prog:l.prog.sborka, done:opDone(o,l,op)}; });
 ck('сумма строки = весь пул сборки; модуль «на объекте» учтён как собранный', Math.abs(pr.amt-pr.pool)<0.01&&pr.prog>0&&pr.done>0, pr);
 await E(()=>{ S.role='boss';S.tab='borders';S.openOrd='К 2112';S.modOpen='К 2112|korpus.sborka|b';render();document.querySelectorAll('details').forEach(d=>d.open=true); }); await p.waitForTimeout(300);
 ck('экран модулей: «Сборка», М2 — ✅ 🚚 на объекте, снять нельзя; 🧩 1/2', await E(()=>{ if(!/1\/2/.test(document.querySelector('.tmod[data-k="К 2112|korpus.sborka|b"]')?.textContent||'')) return false; const rows=[...document.querySelectorAll('.mods .mrow')]; const m2=rows.find(x=>/М2/.test(x.textContent)); return !!m2&&/на объекте/.test(m2.textContent)&&m2.querySelector('input').disabled&&/Исполнители \(1–2\)/.test(document.querySelector('.mods').textContent); }));
 await p.screenshot({path:require('os').tmpdir()+'/t57_sb.png'});
 const ws=await E(()=>WORKERS.slice(0,2)); for(const w of ws) await p.click(`.mods [data-act="modWho"][data-who="${w}"]`); await p.waitForTimeout(150);
 const n0=await E(()=>REQ.length); let n1;
 await p.click('.mods .mrow:not(.dn) input.mchk'); await p.waitForTimeout(1200);
 const mk=await E(n=>REQ.slice(n).filter(q=>q.action==='mark'||q.action==='markMany').flatMap(q=>q.items||[q]),n0);
 ck('отметка модуля на двоих — код sborka, напарник — оба', mk.some(q=>q.op==='sborka'&&q.partner===ws.join(',')), mk);
 // 🚚 везём разобранным
 n1=await E(()=>REQ.length); await p.click('.mods .mrow .sbdis'); await p.waitForTimeout(800);
 ck('🚚 у модуля: сохраняется на сервер, показан в строке', await E(n=>REQ.slice(n).some(q=>q.action==='sbFlag'&&q.on===true)&&BOOK.s['Взятые задачи'].d.some(x=>x[3]==='korpus.sborka#dis'&&/^разобранным: /.test(x[4]))&&/везём разобранным/.test(document.querySelector('.mods').textContent),n1));
 await E(()=>reload()); await p.waitForTimeout(1500); await E(()=>{ ORDERS.forEach(o=>o.lines.forEach(syncProg)); render(); });
 ck('🚚 держится после перечитки', await E(()=>Object.values(window.SBDIS||{}).some(Boolean)));
 // «Монтаж»: список модулей — несобранные и свои
 await E(()=>{ const o=ORDERS.find(x=>x.id==='К 2112'), l=o.lines[0]; l.sbUnits.forEach(u=>{ if(/М2/.test(u.name)) u.done.sborka_obj={who:'S9',mode:'boss',partner:'',at:'2026-12-18 10:00'}; }); o.tasks.push({op:'korpus.mont',self:true,who:ME}); P.sbBeta='руководитель'; syncProg(l); S.role='emp'; S.tab='mount'; S.mountOrder='К 2112'; render(); }); await p.waitForTimeout(300);
 const mt=await E(()=>document.getElementById('view').textContent), mrows=await E(()=>[...document.querySelectorAll('.mods .mrow')].map(x=>x.textContent).join('|'));
 ck('«Монтаж»: «Сборка модулей» (бета), чужой собранный модуль скрыт', /Сборка модулей/.test(mt)&&!/М2/.test(mrows)&&/М1/.test(mrows), mt.slice(0,300));
 await E(()=>{ S.role='boss'; }); 
 await E(()=>{ P.sbBeta=''; render(); }); r=await L();
 ck('бета выключена — снова две строки, как было', r.ops.some(x=>x.startsWith('sborka:'))&&r.ops.some(x=>x.startsWith('sborka_obj'))&&r.mm===1, r);
 await E(()=>{ P.sbBeta='руководитель'; IS_BOSS=false; render(); }); r=await L();
 ck('«руководитель» — сотруднику бета не видна', r.mm===1&&r.ops.some(x=>x.startsWith('sborka_obj')), r);
 await c.close(); console.log('ошибки',errs.slice(0,3),'итог',ok,'/',ok+bad);await b.close();process.exit(bad||errs.length?1:0)})();
