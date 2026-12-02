// Run: python3 -m http.server 8123 & node e2e.js  -- headless Chromium with a fake navigator.serial; checks frames, tabs, wizard, no console errors
const {chromium}=require('playwright'),a=require('assert');
const P=(...v)=>'P '+v.concat(Array(16-v.length).fill(0)).join(' ')+'\n';   // a frame: value per channel, rest released
(async()=>{
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:1280,height:900}}),errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
await p.addInitScript(()=>{window.__tx=[];const rs=new ReadableStream({start(c){window.__rx=t=>c.enqueue(new TextEncoder().encode(t))}});
 Object.defineProperty(navigator,'serial',{value:{requestPort:async()=>({open:async()=>{setTimeout(()=>__rx('bridge ready\r\n'),300)},readable:rs,writable:new WritableStream({write(c){__tx.push(new TextDecoder().decode(c))}}),close:async()=>{}})}})});
await p.goto('http://localhost:8123/index.html');await p.waitForSelector('body[data-gl=ok]',{timeout:20000});
await p.click('#btnConn');await p.waitForSelector('#st.ok',{timeout:5000});a.strictEqual(await p.textContent('#st'),'Nano ready');
const last=()=>p.evaluate(()=>__tx.filter(t=>t.startsWith('P')).pop());
const tick=ms=>p.waitForTimeout(ms);const pg=n=>p.click('#nav [data-p='+n+']');
const until=async(f,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(await last()===f)return;await tick(100)}a.strictEqual(await last(),f)};   // slew is slow under software GL
const get=id=>p.evaluate(id=>JSON.parse(localStorage.getItem('wb4.joints')).find(j=>j.id===id),id);
const rows=sel=>p.locator(sel).count();
// ---- control: modes, squat, release. Left leg ports 0-3 (hip, knee, ankle pitch, ankle roll); no hip yaw
await pg('ctl');
await p.click('[data-m=horn]');await tick(150);a.strictEqual(await last(),P(1500,1500,1500,1500));
await p.click('[data-m=straight]');await tick(150);a.strictEqual(await last(),P(1500,1500,1500,1500));
await p.click('[data-m=run]');await tick(150);a.strictEqual(await last(),P(1500,1500,1500,1500));
await p.fill('#dz','8');await p.dispatchEvent('#dz','input');
await until(P(1792,2001,1291,1500));
await p.click('[data-kn=back]').catch(async()=>{await p.click('summary:has-text("More options")');await p.click('[data-kn=back]')});
await until(P(1178,946,1732,1500));
await p.click('[data-kn=fwd]');await until(P(1792,2001,1291,1500));
await p.click('#btnStop');await tick(100);a.strictEqual(await last(),P());
// ---- ports: knee to port 6 and back; a clash warns
await pg('cal');a.strictEqual(await rows('#pt tbody tr'),8);                                                // 4 per leg, no yaw rows
await p.selectOption('#pt tr[data-j=knee] select','6');await pg('ctl');await p.click('[data-m=horn]');await tick(150);
a.strictEqual(await last(),P(1500,0,1500,1500,0,0,1500));
await pg('cal');await p.selectOption('#pt tr[data-j=ankle] select','0');a.ok(/Port 0/.test(await p.textContent('#ptwarn')));
await p.selectOption('#pt tr[data-j=ankle] select','2');await p.selectOption('#pt tr[data-j=knee] select','1');a.strictEqual(await p.textContent('#ptwarn'),'');
// ---- guided calibration of the four built joints
await pg('ctl');await p.click('[data-m=rel]');await pg('cal');await p.click('#bGuide');await p.waitForSelector('#wiz [data-act=start]');await p.click('[data-act=start]');
for(const [id,flip] of [['hip'],['knee'],['ankle',1],['roll']]){
  await p.waitForSelector('#wiz h2:has-text("set the centre")');await p.click('[data-act=next]');                 // centre as is
  await p.waitForSelector('#wiz h2:has-text("direction")');
  if(id==='hip')await until(P(1335));                                                                          // hip sign -1: +15 deg = 1500-165
  if(flip)await p.click('[data-act=flip]');await p.click('[data-act=next]');
  await p.waitForSelector('#wzS');a.ok(await p.isDisabled('#wzNext'));
  await p.fill('#wzS','3');await p.click('[data-act=smin]');a.ok(!(await p.locator('#alert').isHidden()));      // min must be <= 0
  await p.fill('#wzS','-5');await p.click('[data-act=smin]');await p.fill('#wzS','5');await p.click('[data-act=smax]');
  a.ok(await p.isEnabled('#wzNext'));await p.click('#wzNext');
  await p.waitForSelector('#wiz h2:has-text("watch the range")');await tick(300);await p.click('[data-act=next]');
  const j=await get(id);a.deepStrictEqual([j.lo,j.hi],[1445,1555],id);
}
a.deepStrictEqual([(await get('hip')).sign,(await get('knee')).sign,(await get('ankle')).sign],[-1,1,-1]);
await p.waitForSelector('#wiz h2:has-text("Done")');await p.click('[data-act=finish]');                           // finish -> Run, Control tab
await until(P(1500,1500,1500,1500));a.ok(await p.isVisible('#dz'));
a.ok(/no squat/.test(await p.textContent('#dzmax')));                                                           // +-5 deg limits allow no squat
// ---- redo one joint straight from the results table
await pg('cal');await p.click('[data-redo=knee]');await p.waitForSelector('#wiz h2:has-text("set the centre")');await p.click('[data-act=cancel]');
a.strictEqual(await last(),P());
// ---- dashboard
await pg('dash');await tick(500);a.strictEqual(await rows('#live tbody tr,#live tr'),4);a.ok(/Nano ready/.test(await p.textContent('#dstat')));
// ---- right leg only: left leg stays at its centre
await pg('cal');await p.check('#pt tr[data-j=r_hip] input');await pg('ctl');await p.click('[data-m=run]');await p.click('[data-leg=R]');
await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true));await p.fill('#spd','2');await p.dispatchEvent('#spd','input');
await p.click('#bLoop');await tick(2500);
const fr=(await last()).split(' ');a.strictEqual(+fr[1],1500);a.ok(+fr[6]!==1500&&+fr[6]>0,'right hip moves: '+fr.join(' '));
await p.click('#bLoop');await p.click('#bWalk');await tick(1500);a.ok((await p.getAttribute('#bWalk','class')).includes('btn-pri'));await p.click('#bWalk');
await p.fill('#dpsr','200');await p.dispatchEvent('#dpsr','input');a.strictEqual(await p.evaluate(()=>localStorage.getItem('wb4.maxDps')),'200');
await p.screenshot({path:'ctl.png'});
// ---- old saves: a built hip yaw and arm joints are dropped
await p.evaluate(()=>{const j=JSON.parse(localStorage.getItem('wb4.joints'));j.find(x=>x.id==='yaw').on=true;j.push({id:'x1',name:'Arm',ch:12,sign:1,trim:0,lo:730,hi:2270,extra:true,side:'X',on:true});localStorage.setItem('wb4.joints',JSON.stringify(j))});
await p.reload();await p.waitForSelector('body[data-gl=ok]',{timeout:20000});await p.click('#btnConn');await p.waitForSelector('#st.ok');
await pg('ctl');await p.click('[data-m=horn]');await tick(200);a.strictEqual((await last()).split(' ')[5],'0');a.ok(!(await last()).includes(' 1500 0 0 0 0 0 0 0 0 0 0 0 1500')); // ch4 and ch12 stay released
await pg('cal');a.strictEqual(await rows('#pt tbody tr'),8);
await pg('dash');await p.screenshot({path:'desk.png'});
await p.setViewportSize({width:390,height:844});await p.screenshot({path:'mobile.png',fullPage:true});
const bad=errs.filter(e=>!/ERR_TUNNEL/.test(e));if(bad.length)console.log(bad);a.strictEqual(bad.length,0);
console.log('E2E PASS');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
