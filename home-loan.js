/* HUNTER home loan: EMI, total interest, monthly budget and month-by-month breakdown. Loaded after expenses.js.
   Runs entirely on the phone. Pay and expenses are never sent anywhere and are left out of the backup file.
   Bank rates: update BANKS and CHECKED together. A third value of 1 marks an estimate. */
"use strict";
(function(){
document.head.insertAdjacentHTML("beforeend", `<style>
#hl{--link:var(--brand);--x1:#B9622B;--x2:#2F7C96}
:root[data-theme="dark"] #hl{--x1:#E09A52;--x2:#6BA9BE}
#hl .card{margin-top:10px}
#hl .sub,#hl .hint{font-size:13.5px;color:var(--muted)}
#hl .hint{margin-top:8px}
#hl .two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
#hl .k{font-size:13.5px;color:var(--muted)}
#hl .v{font:700 27px/1.25 var(--head);font-variant-numeric:tabular-nums;white-space:nowrap}
#hl .neg{color:var(--bad)!important}
#hl .bar{display:flex;gap:2px;height:12px;border-radius:6px;overflow:hidden;background:var(--panel2);margin:14px 0 8px}
#hl .bar i{display:block;height:100%}
#hl .rows{margin:0}
#hl .rows div{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--line)}
#hl .rows div:first-child{border-top:0}
#hl .rows dd{margin:0;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
#hl .rows .tot{border-top:2px solid var(--text)}
#hl .rows .tot dt{font-weight:700}
#hl .sw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:7px}
#hl label{display:flex;justify-content:space-between;gap:8px;font-size:13.5px;color:var(--muted);margin:14px 0 5px}
#hl label b{color:var(--text)}
#hl input,#hl select{width:100%;min-height:46px;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 11px}
#hl input:focus,#hl select:focus{border-color:var(--sage);outline:2px solid var(--sage)}
#hl input[type=range]{accent-color:var(--brand);padding:0;border:0;background:none;min-height:44px;outline-offset:-6px}
#hl .unit{position:relative}
#hl .unit input{padding-left:28px}
#hl .unit span{position:absolute;left:12px;top:11px;color:var(--muted)}
#hl .unit.end input{padding-left:11px;padding-right:58px}
#hl .unit.end span{left:auto;right:12px}
#hl .err{color:var(--bad);font-size:13.5px}
#hl .err:empty{display:none}
#hl .seg{display:flex;background:var(--panel2);border-radius:12px;padding:3px;gap:3px}
#hl .seg button{flex:1;border:0;background:none;min-height:44px;border-radius:9px;font-size:14px;color:var(--muted);padding:4px}
#hl .seg button.on{background:var(--panel);color:var(--text);font-weight:700;box-shadow:0 1px 2px #0002}
#hl table{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px}
#hl th{font-weight:400;color:var(--muted);vertical-align:bottom}
#hl td,#hl th{padding:9px 3px;border-bottom:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
#hl td:first-child,#hl th:first-child{text-align:left}
#hl tr.cur td{background:var(--soft);font-weight:700}
#hl .yr{background:none;border:0;padding:0;min-height:44px;font-weight:700;color:var(--link);text-align:left;width:100%}
#hl td.y{padding-block:0}
#hl .mo td{color:var(--muted);font-size:13px;padding-block:6px}
#hl .btn{background:var(--panel2);border:1px solid var(--line);border-radius:12px;min-height:44px;padding:9px 15px;font-size:14px;margin-top:10px}
#hl .badge{font-size:12.5px;padding:1px 8px;border-radius:99px;background:var(--soft);color:var(--warn);font-weight:700}
#hl summary{min-height:44px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;font:600 14px var(--head)}
#hl summary::after{content:"Show";font:700 13.5px var(--head);color:var(--link)}
#hl details[open] summary::after{content:"Hide"}
#hl .rb{margin:12px 0 2px;font-weight:700}
#hl .rl{display:grid;grid-template-columns:1fr auto 84px;gap:8px;align-items:center;padding:4px 0;margin:0;color:var(--text);font-size:14px}
#hl .rl input{text-align:right}
</style>`);

const $=i=>document.getElementById('hl-'+i);
const CHECKED='31 Dec 2026';
// [score band, rate, 1 = estimate]; a fourth value of 1 is set when you change the rate on the phone
const BANKS={
  sbi:{n:'SBI',src:'From Paisabazaar’s December table',bands:[['825+',8],['780–824',8.25],['750–779',8.35]],
    note:'No SBI rates by score were found below 750. The full range goes up to 9.30%.'},
  ubi:{n:'Union Bank',src:'From the bank’s 5 December rate sheet, as reported by comparison sites',bands:[['825+',7.85],['800–824',7.95,1],['750–799',8.1,1],['700–749',8.5],['680–699',8.75,1],['650–679',9.6,1],['600–649',10.1]],
    note:'For 700 to 749, the rate is 8.45% when a woman owns or co-owns the home.'},
  hdfc:{n:'HDFC Bank',src:'HDFC’s lowest advertised rate',bands:[['Lowest rate',8.6]],
    note:'HDFC doesn’t publish rates by score. Its range is 8.60% to 14.05%.'},
  own:{n:'Other bank',bands:[['Not needed',null]]}
};
const ORIG = JSON.parse(JSON.stringify(BANKS)), edited = {};
/* Rates you changed are kept apart from your own figures: rates go into the encrypted backup, figures never do (app.js collectData). */
const FIGS = "hunter.loan", RATES = "hunter.loanRates";
let own = LS.get(RATES, {});
for (const k in own) if (BANKS[k] && own[k] && own[k].rates){
  edited[k] = esc(String(own[k].date || ""));
  for (const i in own[k].rates){ const v = Number(own[k].rates[i]), b = BANKS[k].bands[i]; if (b && v > 0 && v <= 30){ b[1] = v; b[2] = 0; b[3] = 1; } }
}
const rs=n=>(n<0?'−':'')+'₹'+Math.abs(Math.round(n)).toLocaleString('en-IN');
const big=n=>n>=1e7?'₹'+(n/1e7).toFixed(2)+' cr':n>=1e5?'₹'+(n/1e5).toFixed(1)+' L':rs(n);
const words=n=>n>=1e7?+(n/1e7).toFixed(2)+' crore':n>=1e5?+(n/1e5).toFixed(2)+' lakh':'';
const num=i=>{const s=$(i).value.replace(/[,\s₹%]/g,'');return s===''?0:Number(s)};
const emi=(P,R,Y)=>{const r=R/1200,n=Y*12;if(!r)return P/n;const g=Math.pow(1+r,n);return P*r*g/(g-1)};
let whatBy='yrs',openYr=0,typed=false;

function fillBands(){$('band').innerHTML=BANKS[$('bank').value].bands.map((b,i)=>`<option value="${i}">${b[0]}</option>`).join('');$('band').disabled=BANKS[$('bank').value].bands.length<2}
function useBand(){const b=BANKS[$('bank').value].bands[+$('band').value||0];if(b[1]!=null){$('rate').value=b[1].toFixed(2);typed=false}else typed=true}
function drawRates(){
  $('rates').innerHTML=Object.keys(BANKS).filter(k=>k!=='own').map(k=>`<div class="rb">${BANKS[k].n}</div><div class="sub" id="hl-d-${k}"></div>`+
    BANKS[k].bands.map((b,i)=>`<label class="rl" for="hl-r-${k}-${i}"><span>${b[0]}</span><span>${b[2]?'<span class="badge">Estimate</span>':''}</span><input id="hl-r-${k}-${i}" inputmode="decimal" value="${b[1].toFixed(2)}"></label>`).join('')+`<div class="sub">${BANKS[k].note}</div>`).join('');
  for(const k in BANKS)if(k!=='own')dates(k);
}
function dates(k){$('d-'+k).textContent=edited[k]?`Last changed by you ${edited[k]}`:`Last checked ${CHECKED}`}

function draw(){
  const P=num('amt'),R=num('rate'),Y=num('yrs'),pay=num('pay'),oth=num('oth'),exp=num('exp');
  let e='';
  if(!(P>=10000&&P<=1e9))e='Enter a loan amount from ₹10,000 to ₹100 crore.';
  else if(!(R>=0&&R<=30)||$('rate').value.trim()==='')e='Enter an interest rate from 0 to 30%.';
  else if(!(Number.isInteger(Y)&&Y>=1&&Y<=30))e='Enter a tenure of 1 to 30 whole years.';
  else if(![pay,oth,exp].every(x=>x>=0))e='Enter your budget figures as numbers, such as 30,000.';
  $('err').textContent=e;
  const bk=BANKS[$('bank').value],b=bk.bands[+$('band').value||0];
  $('rateNote').innerHTML=typed||b[1]==null?'Your own rate. Type the one the bank quoted you.':b[3]?`Changed by you ${edited[$('bank').value]}.`:`${b[2]?'<span class="badge">Estimate</span> Worked out from Union Bank’s October sheet. Ask the bank to confirm. ':bk.src+'. '}Last checked ${CHECKED}.`;
  $('amtW').textContent=words(P);
  if(e){for(const i of['oEmi','oLeft','oTot'])$(i).textContent='—';$('oLeft').className='v';$('oLeftB').hidden=false;$('blk').innerHTML='';$('oShare').textContent='';for(const i of['bud','tot','totBar','what','sch'])$(i).innerHTML='';return}
  const E=emi(P,R,Y),I=E*Y*12-P,left=x=>pay-x-oth-exp,L=left(E),known=pay>0;
  $('oEmi').textContent=rs(E);
  $('oLeftK').textContent=known&&L<0?'Short each month':'Left each month';
  $('oLeft').textContent=known?rs(Math.abs(L)):'—';$('oLeft').className='v'+(known&&L<0?' neg':'');
  // blocks can only show a split when the pay covers everything
  const split=known&&L>=0;$('oLeftB').hidden=split;
  $('blk').innerHTML=split?`<div class="xp-h">Where your ${rs(pay)} pay goes</div>`+HunterArt.blocks([['Home loan',E,rs(E)],['Left for you',L,rs(L)],['Expenses',exp,rs(exp)],['Other EMIs',oth,rs(oth)]],['var(--c1)','var(--c3)','var(--c2)','var(--c5)']):'';
  $('oShare').textContent=pay>0?`This EMI takes ${Math.round(E/pay*100)}% of your take-home pay.`+(oth>0?` All your EMIs together take ${Math.round((E+oth)/pay*100)}%.`:''):'Add your take-home pay to see what is left.';
  $('bud').innerHTML=!known?'':[['Take-home pay',pay],['Home loan EMI',-E],['Other EMIs',-oth],['Expenses',-exp]].map(r=>`<div><dt>${r[0]}</dt><dd>${rs(r[1])}</dd></div>`).join('')+`<div class="tot"><dt>${L<0?'Short':'Left'}</dt><dd class="${L<0?'neg':''}">${rs(Math.abs(L))}</dd></div>`;
  $('oTot').textContent=rs(P+I);
  $('totBar').innerHTML=`<i style="width:${P/(P+I)*100}%;background:var(--x2)"></i><i style="flex:1;background:var(--x1)"></i>`;
  $('tot').innerHTML=`<div><dt><span class="sw" style="background:var(--x2)"></span>Loan amount</dt><dd>${rs(P)}</dd></div><div><dt><span class="sw" style="background:var(--x1)"></span>Total interest</dt><dd>${rs(I)}</dd></div>`;
  const cell=P>=2e7?big:rs; // very large loans: short figures so the tables fit a phone
  const uniq=a=>[...new Set(a)].sort((x,y)=>x-y);
  const opt=whatBy==='yrs'?uniq([10,15,20,25,30,Y]).map(y=>[y+' years',P,R,y,y===Y])
    :whatBy==='amt'?[-.2,-.1,0,.1,.2].map(d=>[big(P*(1+d)),P*(1+d),R,Y,!d])
    :[-.5,0,.5,1,2].filter(d=>R+d>=0).map(d=>[(R+d).toFixed(2)+'%',P,R+d,Y,!d]);
  $('wH').textContent={yrs:'Tenure',amt:'Loan',rate:'Rate'}[whatBy];
  $('what').innerHTML=opt.map(o=>{const x=emi(o[1],o[2],o[3]),l=left(x);return `<tr class="${o[4]?'cur':''}"><td>${o[0]}</td><td>${cell(x)}</td><td>${big(x*o[3]*12-o[1])}</td><td class="${known&&l<0?'neg':''}">${known?(l<0?'−':'')+cell(Math.abs(l)):'—'}</td></tr>`}).join('');
  // schedule
  let bal=P,h='';const r=R/1200;
  for(let y=1;y<=Y;y++){
    let yi=0,yp=0,m='';
    for(let k=1;k<=12;k++){const it=bal*r,pr=E-it;bal=Math.max(0,bal-pr);yi+=it;yp+=pr;if(openYr===y)m+=`<tr class="mo"><td>Month ${(y-1)*12+k}</td><td>${cell(it)}</td><td>${cell(pr)}</td><td>${cell(bal)}</td></tr>`}
    h+=`<tr><td class="y"><button class="yr" data-y="${y}" aria-expanded="${openYr===y}">${openYr===y?'▾':'▸'} ${y}</button></td><td>${cell(yi)}</td><td>${cell(yp)}</td><td>${cell(bal)}</td></tr>`+m;
  }
  $('sch').innerHTML=h;
}
const comma=i=>{const n=num(i);if(n>=0&&$(i).value.trim())$(i).value=Math.round(n).toLocaleString('en-IN')};

const PAGE = `<button class="back" id="hl-back">‹ Tools</button><div class="panel" id="hl"><h2 data-scene="house">Home loan</h2>
  <div class="jx" aria-live="polite"><div>You pay each month</div><div class="jbig" id="hl-oEmi"></div></div>
  <div id="hl-blk"></div>
  <div class="card" style="margin-top:0" aria-live="polite">
    <div id="hl-oLeftB"><div class="k" id="hl-oLeftK">Left each month</div><div class="v" id="hl-oLeft"></div></div>
    <div class="sub" id="hl-oShare" style="margin-top:6px"></div>
    <div class="err" id="hl-err"></div>
  </div>

  <div class="card"><h3>Loan</h3>
    <label for="hl-amt" style="margin-top:0">Loan amount <b id="hl-amtW"></b></label>
    <div class="unit"><span>₹</span><input id="hl-amt" inputmode="numeric"></div>
    <input type="range" id="hl-amtR" min="500000" max="20000000" step="100000" aria-label="Loan amount slider">
    <div class="two">
      <div><label for="hl-bank">Bank</label><select id="hl-bank"></select></div>
      <div><label for="hl-band">CIBIL score</label><select id="hl-band"></select></div>
    </div>
    <label for="hl-rate">Interest rate, per year</label>
    <div class="unit end"><input id="hl-rate" inputmode="decimal"><span>%</span></div>
    <div class="hint" id="hl-rateNote"></div>
    <label for="hl-yrs">Tenure</label>
    <div class="unit end"><input id="hl-yrs" inputmode="numeric"><span>years</span></div>
    <input type="range" id="hl-yrsR" min="1" max="30" aria-label="Tenure slider">
  </div>

  <div class="card"><h3>Monthly budget</h3>
    <label for="hl-pay" style="margin-top:0">Take-home pay</label><div class="unit"><span>₹</span><input id="hl-pay" inputmode="numeric"></div>
    <label for="hl-oth">Other EMIs</label><div class="unit"><span>₹</span><input id="hl-oth" inputmode="numeric"></div>
    <label for="hl-exp">Monthly expenses</label><div class="unit"><span>₹</span><input id="hl-exp" inputmode="numeric"></div>
    <dl class="rows" id="hl-bud" style="margin-top:14px"></dl>
    <div class="hint">These figures stay only on this phone. They are not in HUNTER’s backup file.</div>
  </div>

  <div class="card"><h3>What you repay in total</h3>
    <div class="v" id="hl-oTot"></div>
    <div class="bar" id="hl-totBar" aria-hidden="true"></div>
    <dl class="rows" id="hl-tot"></dl>
    <div class="hint">Assumes the rate never changes. These are floating rates, so they can.</div>
  </div>

  <div class="card"><h3>What if you change it?</h3>
    <div class="seg" id="hl-seg"><button data-w="yrs" class="on" aria-pressed="true">Tenure</button><button data-w="amt" aria-pressed="false">Amount</button><button data-w="rate" aria-pressed="false">Rate</button></div>
    <table><thead><tr><th id="hl-wH"></th><th>EMI</th><th>Total interest</th><th>Left a month</th></tr></thead><tbody id="hl-what"></tbody></table>
  </div>

  <div class="card"><h3>Month by month</h3>
    <div class="sub">Tap a year to see its months.</div>
    <table><thead><tr><th>Year</th><th>Interest</th><th>Principal</th><th>Balance</th></tr></thead><tbody id="hl-sch"></tbody></table>
  </div>

  <details class="card"><summary>Bank rates</summary>
    <div class="sub">Change a rate when your bank does. These are salaried rates. Confirm with the bank before relying on them.</div>
    <div id="hl-rates"></div>
    <button class="btn" id="hl-resetR">Put back the original rates</button>
  </details>
</div>`;
function show(){
  TV.innerHTML=PAGE;openYr=0;whatBy='yrs';
  const root=document.getElementById('hl');
  $('bank').innerHTML=Object.keys(BANKS).map(k=>`<option value="${k}">${BANKS[k].n}</option>`).join('');
  const f=Object.assign({amt:'30,00,000',bank:'sbi',band:'0',rate:'',yrs:'20',pay:'',oth:'',exp:''},LS.get(FIGS,{}));
  $('bank').value=BANKS[f.bank]?f.bank:'sbi';fillBands();
  $('band').value=BANKS[$('bank').value].bands[f.band]?f.band:'0';useBand();
  if(f.typed){typed=true;$('rate').value=f.rate}
  for(const i of['amt','yrs','pay','oth','exp'])$(i).value=f[i];
  $('amtR').value=num('amt')||0;$('yrsR').value=num('yrs')||1;drawRates();
  // remember every change, on this phone only
  const keep=()=>{const o={typed};for(const i of['amt','bank','band','rate','yrs','pay','oth','exp'])o[i]=$(i).value;LS.set(FIGS,o)};
  $('bank').addEventListener('change',()=>{fillBands();useBand();draw()});
  $('band').addEventListener('change',()=>{useBand();draw()});
  $('rate').addEventListener('input',()=>{typed=true;draw()});
  $('amt').addEventListener('input',()=>{$('amtR').value=num('amt')||0;draw()});
  $('amtR').addEventListener('input',()=>{$('amt').value=(+$('amtR').value).toLocaleString('en-IN');draw()});
  $('yrs').addEventListener('input',()=>{$('yrsR').value=num('yrs')||1;draw()});
  $('yrsR').addEventListener('input',()=>{$('yrs').value=$('yrsR').value;draw()});
  for(const i of['pay','oth','exp'])$(i).addEventListener('input',draw);
  for(const i of['amt','pay','oth','exp'])$(i).addEventListener('change',()=>comma(i));
  $('rates').addEventListener('change',e=>{
    const m=e.target.id.match(/^hl-r-(\w+)-(\d+)$/);if(!m)return;
    const v=num(e.target.id.slice(3)),b=BANKS[m[1]].bands[m[2]];
    if(!(v>0&&v<=30)){e.target.value=b[1].toFixed(2);return}
    if(v===b[1])return;
    b[1]=v;b[2]=0;b[3]=1;e.target.value=v.toFixed(2);const g=e.target.closest('label').querySelector('.badge');if(g)g.remove();
    const o=own[m[1]]||(own[m[1]]={rates:{}});o.rates[m[2]]=v;
    o.date=edited[m[1]]=new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});LS.set(RATES,own);dates(m[1]);
    if(!typed&&$('bank').value===m[1]&&$('band').value===m[2])useBand();
    draw();
  });
  $('resetR').addEventListener('click',()=>{for(const k in ORIG){BANKS[k].bands=JSON.parse(JSON.stringify(ORIG[k].bands));delete edited[k]}own={};LS.set(RATES,own);drawRates();if(!typed)useBand();draw()});
  $('seg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;whatBy=b.dataset.w;for(const x of $('seg').children){x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)}draw()});
  $('sch').addEventListener('click',e=>{const b=e.target.closest('.yr');if(!b)return;const y=+b.dataset.y;openYr=openYr===y?0:y;draw();root.querySelector(`.yr[data-y="${y}"]`).focus({preventScroll:true})});
  $('back').onclick=()=>openPanel('home');
  root.addEventListener('input',keep);root.addEventListener('change',keep);
  draw();
}

const _rt = renderTools;
renderTools = function(){
  if (currentPanel === "loan") return show();
  _rt();
  if (currentPanel !== "home") return;
  const g = TV.querySelector(".tgrid");
  if (g && !g.querySelector('[data-go="loan"]')){
    g.insertAdjacentHTML("beforeend", '<button class="tile" data-go="loan"><i>🏠</i><b>Home loan</b><span>EMI and money left</span></button>');
    g.querySelector('[data-go="loan"]').onclick = () => openPanel("loan");
  }
};
if (currentPanel === "home") renderTools();
})();
