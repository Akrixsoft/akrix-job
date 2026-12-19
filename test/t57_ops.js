// t57_ops: Akrix Job — V-57/V-58 экран операций (макет v4, Дмитрий «Утверждаю макет» 18.12): «Оператор ЧПУ», доплата 30 ₾/ч, пул 15%, база без доплат, строки направлений, порядок, ⓘ, ставки станка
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
 const c=await b.newContext({viewport:{width:390,height:844}});await c.addInitScript(INIT);const p=await c.newPage();p.on('pageerror',e=>errs.push(String(e)));
 await p.goto('file://'+ROOT+'/index.html?key='+'a'.repeat(48));await p.waitForTimeout(1800);
 const E=(f,a)=>p.evaluate(f,a);
 const open=async id=>{ await E(id=>{S.role='boss';S.tab='borders';S.openOrd=id;render();document.querySelectorAll('details').forEach(d=>d.open=true);},id); await p.waitForTimeout(250); };
 const names=()=>E(()=>{ const o=ORDERS.find(x=>x.id==='К 2111'); return opsOf(o,o.lines[0]).map(x=>x[1]); });
 const amt=code=>E(c=>{ const o=ORDERS.find(x=>x.id==='К 2111'), l=o.lines[0], op=opsOf(o,l).find(x=>x[0]===c); return op?Math.round(payParts(opAmount(o,l,op),op,prisPct(o,l,op)).fix*100)/100:null; },code);
 // переключатель: пусто — новые правила нигде; «новые заказы» + К 2111 в списке старых — тоже нет
 await E(()=>{ window.DIRS=[['К 2111','top',300,800,'','']]; P.rulesNew=''; render(); });
 ck('переключатель пуст — новых строк нет, но «Оператор ЧПУ»', JSON.stringify(await names())===JSON.stringify(['Доставка деталей','Сортировка','Оператор ЧПУ','Монтаж']), await names());
 await E(()=>{ P.rulesNew='новые заказы'; P.rulesOld='К 2111, Б 0912'; render(); });
 ck('«новые заказы»: заказ из списка старых — по старым правилам', !(await names()).includes('Столешница'), await names());
 await E(()=>{ P.rulesOld='Б 0912'; render(); });
 ck('«новые заказы»: заказ не в списке — по новым', (await names()).includes('Столешница'), await names());
 await E(()=>{ window.DIRS=[]; P.rulesNew='все'; P.rulesOld=''; render(); });
 { const r=await E(()=>{ const o=ORDERS.find(x=>x.id==='К 2111'), l=o.lines[0], c=catL(l)[l.cat]; c.ops.push(['kompl','Комплектовка',0.45]);
   const L=opsOf(o,l), g=cd=>L.find(x=>x[0]===cd)[2], tot=L.filter(x=>x[3]!==true).reduce((s,x)=>s+x[2],0), r=[g('kompl'),g('dost'),tot]; c.ops.pop(); return r; });
   ck('V-57 v21: комплектовка 1% внутри пула, таблица как есть, присадка — остаток, пул ровно 15%', r[0]===1&&r[1]===0.32&&Math.abs(r[2]-15)<1e-9, r); }
 const base0=await E(()=>ORDERS.find(x=>x.id==='К 2111').lines[0].base);
 const pris0=await amt('pris'), mont0=await amt('mont'), dost0=await amt('dost');
 ck('без данных: «Оператор ЧПУ» вместо присадки, новых строк нет', JSON.stringify(await names())===JSON.stringify(['Доставка деталей','Сортировка','Оператор ЧПУ','Монтаж']), await names());
 await E(()=>{ window.DIRS=[['К 2111','plity',3000,8000,'',''],['К 2111','top',300,800,'',''],['К 2111','light',600,900,'',''],['К 2111','glass',100,400,'','']]; window.PROC=[['К 2111','Вырез мойки','plity',0,130,{},'',52.1]]; render(); });
 const B=8000-130,   /* V-57 v22: база = цена плит из dirs (без направлений) − доплата */ op=0, pool=130*0.15, K=1, sNp=0.32+0.30+5, PR=15-sNp;   // V-57 v21: присадка = 15% − таблица   // V-58 v7: без прямой выплаты оператору
 ck('порядок по шагам: ЧПУ → столешница → подсветка → … → стёкла → монтаж', JSON.stringify(await names())===JSON.stringify(['Доставка деталей','Сортировка','Оператор ЧПУ','Столешница','Подсветка','Стекло - зеркало','Монтаж']), await names());
 ck('столешница 10% цены, подсветка 10% цены, стёкла 10%', (await amt('top'))===80&&(await amt('light'))===90&&(await amt('glass'))===40, [await amt('top'),await amt('light'),await amt('glass')]);
 const pris1=await amt('pris'); ck('v27: Оператор ЧПУ = 4,61% от М (цена − направления − доплата) × 70%', Math.abs(pris1-B*4.61/100*0.7)<0.05, [pris1, B*4.61/100*0.7]);
 const mont1=await amt('mont'), dost1=await amt('dost');
 const Pr=8000+800+900+400-130, sW=0.32+0.44+0.30+0.61+0.5+1+2.5; ck('v27: монтаж = 5% × (цена − подсветка − доплата) + 10% подсветки', Math.abs(mont1-((Pr-900)*0.05+90))<0.05, [mont1, (Pr-900)*0.05+90]);
 ck('v27: доплата 15% — по ставкам цеха (без ЧПУ и монтажа)', Math.abs(dost1-(B*0.0032+19.5*0.32/sW))<0.05, [dost1, B*0.0032+19.5*0.32/sW]);
 ck('доплата ЧПУ не входит в пул бонусов присадки', await E(B=>{ const o=ORDERS.find(x=>x.id==='К 2111'), l=o.lines[0], op=opsOf(o,l).find(x=>x[0]==='pris'); return Math.abs(prisFree(o,l,op)-B*4.61/100*0.3)<0.05; },B), await E(()=>{ const o=ORDERS.find(x=>x.id==='К 2111'), l=o.lines[0]; return prisFree(o,l,opsOf(o,l).find(x=>x[0]==='pris')); }));
 const fund=await E(()=>orderStats(ORDERS.find(x=>x.id==='К 2111')).fund);
 const exp=B*(0.32+0.30+4.61)/100+19.5*(0.32+0.30)/sW+(Pr-900)*0.05+90+80+90+40;   // v27: строки по своим ставкам, пула нет   // фонд строки: присадка — 100% пула (с долей по выгрузке)
 ck('фонд заказа сходится (без двойного счёта)', Math.abs(fund-exp)<0.5, [fund, exp]);
 ck('без plity в dirs — база = цена заказа − направления − доплата', await E(b0=>{ const keep=window.DIRS; window.DIRS=keep.filter(d=>d[1]!=='plity'); const o=ORDERS.find(x=>x.id==='К 2111'), v=v57Base(o,o.lines[0]); window.DIRS=keep; return Math.abs(v-(b0-800-900-400-130))<0.01; },base0));
 ck('порядок по скриншоту Дмитрия 19.12 (1–14)', await E(()=>{ const o=ORDERS.find(x=>x.id==='К 2111'), l=o.lines[0], c=catL(l)[l.cat], keep=c.ops, kd=window.DIRS;
   const sp0=o.shopPct; c.ops=[['dost','',0.32],['razgr','',0.44],['sort','',0.3],['clean','',0.61],['pris','',4.61],['sborka','',2.27],['kompl','',0.45],['pogr','',1],['mont','',5]]; o.shopPct=60;
   window.DIRS=[['К 2111','top',1,800,'','',0],['К 2111','light',1,900,'','',0],['К 2111','alu',1,300,'','',2],['К 2111','glass',1,400,'','',0]];
   const r=opsOf(o,l).map(x=>x[0]).join(','); c.ops=keep; window.DIRS=kd; o.shopPct=sp0; return r; })==='dost,razgr,sort,clean,pris,top,light,alu,glass,kompl,sborka,pogr,sborka_obj,mont');
 { const r=await E(()=>{ const o=ORDERS.find(x=>x.id==='К 2111'), l=o.lines[0], c=catL(l)[l.cat], keep=c.ops, kd=window.DIRS, kp=window.PROC, sp0=o.shopPct;
   c.ops=[['dost','',0.32],['razgr','',0.44],['sort','',0.3],['clean','',0.61],['pris','',4.61],['sborka','',2.27],['kompl','',0.45],['pogr','',1],['mont','',5]]; o.shopPct=60;
   window.DIRS=[['К 2111','plity',1,5000,'','',0],['К 2111','sheet',1,1000,'','',0],['К 2111','hw',1,2000,'','',0],['К 2111','kompl',1,500,'','',0]]; window.PROC=[];
   const am=cd=>{ const op=opsOf(o,l).find(x=>x[0]===cd); return op?opAmount(o,l,op):0; };
   const r={B:v57Base(o,l), dost:am('dost'), clean:am('clean'), kompl:am('kompl'), pris:am('pris'), sb:am('sborka')+am('sborka_obj'), pogr:am('pogr'), mont:am('mont')};
   window.PROC=[['К 2111','x','plity',0,100,{},'',10]]; r.B2=v57Base(o,l); r.dost2=am('dost'); r.mont2=am('mont'); r.sum2=opsOf(o,l).reduce((s,op)=>s+opAmount(o,l,op),0);
   c.ops=keep; window.DIRS=kd; window.PROC=kp; o.shopPct=sp0; return r; });
   const near=(a,b)=>Math.abs(a-b)<0.01;
   ck('v27: ставки от М, комплектовка .5 и погрузка 1,0 — от цены без столешницы, сборка 2,5', near(r.B,8500)&&near(r.dost,27.2)&&near(r.clean,51.85)&&near(r.kompl,42.5)&&near(r.pris,391.85)&&near(r.sb,212.5)&&near(r.pogr,85)&&near(r.mont,425), r);
   const sW2=.32+.44+.30+.61+.5+1+2.5;
   ck('v27: доплата — база без доплаты, 15% по ставкам цеха', near(r.B2,8400)&&near(r.dost2,26.88+15*.32/sW2)&&near(r.mont2,420)&&near(r.sum2,1298.52), r); }
 await open('К 2111');
 ck('в строках — время и сумма, без расшифровок', await E(()=>{ const r=[...document.querySelectorAll('.trow')].find(x=>/Оператор ЧПУ/.test(x.textContent)); return !!r&&/₾/.test(r.querySelector('.ts').textContent)&&/⏱/.test(r.querySelector('.ts').textContent)&&!/сверление|фрезеровка|доплат/i.test(r.textContent); }));
 await p.click('.trow .hlpb[data-help="pris"]'); await p.waitForTimeout(200);
 ck('ⓘ у «Оператора ЧПУ» — должностная инструкция', await E(()=>/Оператор ЧПУ/.test(document.querySelector('.hlps h2')?.textContent||'')&&/Принять в работу/.test(document.querySelector('.hlps').textContent)));
 await p.screenshot({path:require('os').tmpdir()+'/t57_help.png'});
 await p.click('.hlps [data-help-close]'); await p.waitForTimeout(150); ck('справка закрывается', await E(()=>!document.querySelector('.hlps')));
 await E(()=>{ const m={1611:{normH:2.5},}; window.MST=[['К 2111','m1','',{normH:1.5}],['К 2111','m2','',{normH:2}]]; render(); document.querySelectorAll('details').forEach(d=>d.open=true); }); await p.waitForTimeout(150);
 ck('⏱ «Оператора ЧПУ» — норма из Drilling (Σ normH = 3,5 ч)', await E(()=>{ const r=[...document.querySelectorAll('.trow')].find(x=>/Оператор ЧПУ/.test(x.textContent)); return /03:30/.test(r.textContent); }));
 await p.screenshot({path:require('os').tmpdir()+'/t57_ops.png', fullPage:false});
 await E(()=>{S.role='boss';S.tab='norms';S.opEdit=false;render();}); await p.waitForTimeout(250);
 ck('Нормы: ставки станка 20 / 30 / 20', await E(()=>[...document.querySelectorAll('.v57rate')].map(x=>x.value).join('/')==='20/30/20'));
 const n0=await E(()=>REQ.length); await p.fill('.v57rate[data-k="mill"]','35'); await p.dispatchEvent('.v57rate[data-k="mill"]','change'); await p.waitForTimeout(800);
 ck('ставка сохраняется в «Параметры»', await E(n=>REQ.slice(n).some(q=>q.action==='paramSet'&&q.label==='Ставка ЧПУ: фрезеровка'&&q.value===35)&&BOOK.s['Параметры'].d.some(r=>r[0]==='Ставка ЧПУ: фрезеровка'&&r[1]===35),n0));
 await E(()=>{S.role='emp';S.tab='orders';S.onShift=true;S.openOrd='К 2111';render();document.querySelectorAll('details').forEach(d=>d.open=true);}); await p.waitForTimeout(250);
 ck('у сотрудника те же строки и ⓘ', await E(()=>[...document.querySelectorAll('.trow .tn')].some(x=>/Оператор ЧПУ/.test(x.textContent))&&!!document.querySelector('.hlpb')));
 await c.close(); console.log('ошибки',errs.slice(0,3),'итог',ok,'/',ok+bad);await b.close();process.exit(bad||errs.length?1:0)})();
