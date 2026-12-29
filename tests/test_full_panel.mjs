import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const root=resolve('custom_components/zigbee_control_center/frontend');
const output=resolve('dashboard-screenshots');mkdirSync(output,{recursive:true});
const version=JSON.parse(readFileSync(resolve(root,'../manifest.json'),'utf8')).version;
const tag='zcc-panel-v'+version.replace(/\D/g,'');
const server=createServer((req,res)=>{try{
 if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px Arial;--primary-color:#039bc0;--divider-color:#ccc;--card-background-color:#fff;--primary-background-color:#f5f5f5;--primary-text-color:#222;--secondary-text-color:#555;--secondary-background-color:#eee;background:var(--primary-background-color);color:var(--primary-text-color)}</style><script type="module" src="/panel.js"></script>');return;}
 const p=resolve(root,new URL(req.url,'http://localhost').pathname.slice(1));if(!p.startsWith(root+'/'))throw Error('path');res.setHeader('Content-Type','text/javascript');res.end(readFileSync(p));
 }catch(e){res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true});
const translationErrors=[];
const captureSections=new Set(["overview","devices","configuration","diagnostics"]);
try{
 for(const [w,h] of [[390,844],[1440,1000]])for(const dark of [false,true]){
 const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,locale:'en-GB'});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(async ({tag,dark,n})=>{
 await customElements.whenDefined(tag);
 if(dark){for(const [k,v] of Object.entries({'--card-background-color':'#252525','--primary-background-color':'#111','--primary-text-color':'#eee','--secondary-text-color':'#bbb','--divider-color':'#444','--secondary-background-color':'#333'}))document.body.style.setProperty(k,v);}
 const panel=document.createElement(tag),now=Date.now()/1000;
 const anomalies={enabled:true,notify:false,active:{battery_low:2,scan_failed:1},records:[{time:now-600,code:'configuration_unconfirmed',state:'opened',count:1}],last_check:now,error:false};
 const journal=[];
 const names=['Entrance light','Study plug','Kitchen sensor','Terrace light','Living room device','Workshop plug','Bedroom sensor','Hallway light'];
 const devices=names.map((name,i)=>({name,mac:'0200000000'+String(i).padStart(2,'0'),ip:'192.0.2.'+(i+10),brand:'Demo',model:i%2?'Shelly 1':'Sonoff Basic',area:i%2?'First floor':'Second floor',firmware:'16.0.0',online:i<6,dbm:-52-i*5,wifi_ssid:'Demo',wifi_bssid:'02:00:00:00:00:01',last_seen:now-120}));
 const zdevices=names.map((name,i)=>({ieee:'02:00:00:00:00:00:00:'+String(i).padStart(2,'0'),name,manufacturer:'Demo',model:i%2?'Motion sensor':'Smart plug',area_id:i%2?'first':'second',available:i<6,device_type:i%2?'EndDevice':'Router',power_source:i%2?'Battery':'Mains',lqi:i===6?null:210-i*21,rssi:-45-i*6,last_seen:now-120,neighbors:[],routes:[],entities:[{entity_id:'sensor.demo_'+i+'_battery'}]}));
 const states=Object.fromEntries(zdevices.map((d,i)=>['sensor.demo_'+i+'_battery',{state:String(95-i*11),attributes:{device_class:'battery',unit_of_measurement:'%'}}]));
 const backups={records:devices.slice(0,5).map((d,i)=>({id:'demo'+i,mac:d.mac,name:d.name,firmware:d.firmware,size:4096,created:now-3600,verified_at:now-60})),report:[],jobs:{},critical:[devices[0].mac],threshold:-75,retention:5,schedule:60};
 const scan={status:'completed',records:[{origin:'manual',status:'completed',elapsed:120,saved:true,started:now-120,finished:now}],auto_enabled:true,interval_minutes:60};
 const responses={'tasmota_control_center/inventory':{devices,discovery:{full_minutes:60,known_minutes:2},mqtt:{active:true,total:42},scanning:false},'tasmota_control_center/backup':backups,'tasmota_control_center/ota':{rows:[]},'zha/devices':zdevices,'config/area_registry/list':[{area_id:'first',name:'First floor'},{area_id:'second',name:'Second floor'}],'config/entity_registry/list':[],'zigbee_control_center/history/get':{history:[],meta:{legacy_import:{status:'completed'}}},'zigbee_control_center/scan/status':scan};
 let z2mNetworks=[{network_id:'demo',base_topic:'zigbee2mqtt'}];
 const z2mCalls=[];
 const scanCalls=[];panel._testScanCalls=scanCalls;
 panel._testZ2mCalls=z2mCalls;
 const z2mResponse=()=>({networks:z2mNetworks.map(n=>({...n})),status:z2mNetworks.map(n=>({network_id:n.network_id,bridge_reported_state:'online',devices:[{name:'MQTT demo sensor',device_id:'0x0011223344556677',battery:0,link_quality:182,availability:'online',telemetry_freshness:{battery:{status:'recent'},link_quality:{status:'stale'},availability:{status:'retained'}}}]}))});
 panel.hass={language:'en',user:{is_admin:true},config:{version:'2026.12.2'},states,areas:{},devices:{},entities:{},callWS:async msg=>msg.type==='zigbee_control_center/scan/configure'?(scanCalls.push(msg),{...scan,auto_enabled:msg.enabled,interval_minutes:msg.minutes}):['zigbee_control_center/z2m/networks/get','zigbee_control_center/z2m/networks/status'].includes(msg.type)?z2mResponse():msg.type==='zigbee_control_center/z2m/networks/save'?(z2mCalls.push(msg),z2mNetworks=msg.networks.map(n=>({...n})),z2mResponse()):msg.type==='zigbee_control_center/z2m/topology'?{networks:[{network_id:'demo',busy:false,map:{received_at:100,nodes:[{device_id:'0x0011223344556677',role:'Coordinator'},{device_id:'0x0011223344556688',role:'Router'},{device_id:'0x0011223344556699',role:'EndDevice'}],links:[{source:'0x0011223344556677',target:'0x0011223344556688',link_quality:62}]}},{network_id:'garage',busy:false,map:null}]}:msg.type==='zigbee_control_center/multiprovider/anomalies'?{active:{[JSON.stringify(['zigbee2mqtt','demo','0x0011223344556677','low_battery'])]:{opened_at:100}},history:[{key:JSON.stringify(['zha','default','sensor.battery','low_battery']),time:90,state:'resolved'}],pending:{}}:msg.type.endsWith('/anomalies')?anomalies:msg.type.endsWith('/configuration_history')?journal:responses[msg.type]??{},callService:async()=>{}};
 document.body.append(panel);
 if(n==='tasmota'){panel.data=devices;panel.backups=backups;panel.ota={rows:[]};panel.mqtt={active:true,total:42};}
 else{panel._zhaDevices=zdevices;panel._areas={first:'First floor',second:'Second floor'};panel._scanState=scan;}
 panel._anomalies=anomalies;panel.requestUpdate();await panel.updateComplete;
 },{tag,dark,n:'zigbee'});
 for(const section of ["overview","devices","mesh","battery","history","configuration","settings","diagnostics"]){
 await page.evaluate(async ({tag,section})=>{const panel=document.querySelector(tag);panel.section=section;panel.requestUpdate();await panel.updateComplete;},{tag,section});
 await page.waitForTimeout(150);
 const result=await page.evaluate(tag=>{const p=document.querySelector(tag),s=p.shadowRoot;return {heading:s.querySelector('h1')?.textContent,section:s.querySelector('main')?.dataset.section,overflow:document.documentElement.scrollWidth>innerWidth+2,body:s.querySelector('main')?.innerText||''};},tag);
 assert.ok(result.heading, 'panel heading missing');assert.equal(result.section,section);assert.equal(result.overflow,false,section+' horizontal overflow');
 if(section==='diagnostics')assert.ok(result.body.includes('Anomaly monitoring'),'maintenance panel missing');
 if(section==='diagnostics'){
   const disclosure=await page.evaluate(tag=>Array.from(document.querySelector(tag).shadowRoot.querySelectorAll('details')).filter(d=>['Scan log','Technical information'].includes(d.querySelector('summary')?.textContent.trim())).map(d=>({label:d.querySelector('summary').textContent.trim(),open:d.open})),tag);
   assert.deepEqual(disclosure,[{label:'Scan log',open:false},{label:'Technical information',open:false}]);
   await page.getByText('Technical information',{exact:true}).click();
   assert.ok(await page.evaluate(tag=>Array.from(document.querySelector(tag).shadowRoot.querySelectorAll('details')).some(d=>d.open&&d.querySelector('summary')?.textContent.trim()==='Technical information'),tag));
   await page.getByText('Technical information',{exact:true}).click();
 }
 // Inspect visible text, including nested open shadow roots. Do not alter rendered content.
 const visibleText=await page.evaluate(()=>{const out=[];function visit(el){if(el.nodeType===3){if(el.parentElement&&el.textContent.trim())out.push(el.textContent.trim());return;}if(el.nodeType!==1&&el.nodeType!==11)return;if(el.nodeType===1){const style=getComputedStyle(el);if(el.hidden||style.display==='none'||style.visibility==='hidden'||['SCRIPT','STYLE','TEMPLATE'].includes(el.tagName))return;}if(el.shadowRoot)visit(el.shadowRoot);for(const child of el.childNodes)visit(child);}visit(document.body);return out.join(' ');});
 try{assert.doesNotMatch(visibleText,/\b(?:Dispositivi|Dispositivo|Panoramica|Impostazioni|Diagnostica|Configurazioni|Configurazione|Storico|Aggiorna|Aggiornamento|Protetti|Protetto|Protezione|Segnale debole|Segnale non rilevato|Gestione dispositivi|Tutti gli stati|Esporta|Sezione|Anomalie rilevate|Stato delle sorgenti|Nessun|Nessuna|Scansione|Batterie basse|Batteria bassa|In corso|In coda|Da verificare|Completato|Fallito|Annullato|Ultimo backup|Piano [12]|Rete elettrica|ore|giorni|campioni|nodi|collegamenti|debole|salvato|Telemetria|Riconnessione|Pausa|Salvataggio|Antirimbalzo|relè|Modalità|sottoscritti|senza BSSID|in errore|continuo|completa|interrogati|Rilevati|Archivio persistente)\b/i,section+' contains untranslated labels: '+visibleText);}catch(e){translationErrors.push(section+' '+w+' '+(dark?'dark':'light')+': '+e.message);continue;}
 if(w===1440&&!dark) console.log('English UI '+section+': '+visibleText);
 if(captureSections.has(section)) await page.screenshot({path:resolve(output,section+'-'+w+(dark?'-dark':'-light')+'.png'),fullPage:true});
 }
 await page.evaluate(async tag=>{const p=document.querySelector(tag);p.section='settings';p.requestUpdate();await p.updateComplete;},tag);
 await page.locator('#scan-auto-config').click();
 await page.getByLabel('Minuti',{exact:true}).fill('60');
 await page.locator('#ccPrompt cc-ha-action').last().click();
 await page.waitForFunction(tag=>document.querySelector(tag)._testScanCalls.length===1,tag);
 assert.deepEqual(await page.evaluate(tag=>document.querySelector(tag)._testScanCalls[0],tag),{type:'zigbee_control_center/scan/configure',enabled:true,minutes:60});
 await page.locator('#scan-auto-config').click();
 await page.getByLabel('Minuti',{exact:true}).fill('0');
 await page.locator('#ccPrompt cc-ha-action').last().click();
 await page.waitForFunction(tag=>document.querySelector(tag)._testScanCalls.length===2,tag);
 assert.equal(await page.evaluate(tag=>document.querySelector(tag)._testScanCalls[1].enabled,tag),false);
 await page.evaluate(async tag=>{const p=document.querySelector(tag);p.navigate('battery');await p.updateComplete;},tag);
 assert.equal(await page.evaluate(tag=>document.querySelector(tag).shadowRoot.querySelector('#litInventory').sort,tag),'battery');
 await page.evaluate(async tag=>{const p=document.querySelector(tag);p.navigate('settings');await p.updateComplete;},tag);
 await page.getByText('Load configuration',{exact:true}).click();
 await page.waitForFunction(tag=>document.querySelector(tag)._z2mDraft?.length===1,tag);
 await page.getByText('Add network',{exact:true}).click();
 await page.getByLabel('Network ID',{exact:true}).last().fill('garage');
 await page.getByLabel('MQTT base topic',{exact:true}).last().fill('garage/z2m');
 await page.getByText('Save networks',{exact:true}).click();
 await page.waitForFunction(tag=>document.querySelector(tag)._testZ2mCalls.length===1&&!document.querySelector(tag)._z2mBusy,tag);
 assert.deepEqual(await page.evaluate(tag=>document.querySelector(tag)._testZ2mCalls[0].networks,tag),[{network_id:'demo',base_topic:'zigbee2mqtt'},{network_id:'garage',base_topic:'garage/z2m'}]);
 await page.getByText('Remove',{exact:true}).last().click();
 await page.getByText('Save networks',{exact:true}).click();
 await page.waitForFunction(tag=>document.querySelector(tag)._testZ2mCalls.length===2&&!document.querySelector(tag)._z2mBusy,tag);
 assert.equal(await page.evaluate(tag=>document.querySelector(tag)._testZ2mCalls[1].networks.length,tag),1);
 await page.evaluate(async tag=>{const p=document.querySelector(tag);p.section='z2m';p.requestUpdate();await p.updateComplete;},tag);
 await page.getByText('Read MQTT inventory',{exact:true}).click();
 await page.getByText('MQTT demo sensor',{exact:true}).waitFor();
 for(const label of ['0%','182 / 255','Recent','Stale','MQTT retained','Live connectivity not verified']){
   assert.ok(await page.getByText(label,{exact:true}).count(), 'Missing Z2M label: '+label);
 }
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Z2M horizontal overflow');
 if(w===390){const tables=await page.evaluate(tag=>Array.from(document.querySelector(tag).shadowRoot.querySelectorAll('.z-responsive-table')).map(el=>({overflow:el.scrollWidth>el.clientWidth+2,card:getComputedStyle(el.querySelector('tbody tr')||el).display==='grid'})),tag);assert.ok(tables.length>0,'Z2M responsive table missing');assert.ok(tables.every(t=>!t.overflow&&t.card),'Z2M mobile cards must fit without internal horizontal scrolling');}
 // Verify filters with a second network and distinct device identity.
 await page.evaluate(async tag=>{
   const p=document.querySelector(tag);
   p._z2mInventory=[...p._z2mInventory,{network_id:'garage',devices:[
     {name:'Garage contact',device_id:'0x0011223344556688',manufacturer:'Acme',model:'Door sensor',role:'EndDevice'}
   ]}];
   p.requestUpdate();await p.updateComplete;
 },tag);
 await page.getByLabel('MQTT network',{exact:true}).selectOption('garage');
 await page.getByText('Garage contact',{exact:true}).waitFor();
 assert.equal(await page.getByText('MQTT demo sensor',{exact:true}).count(),0);
 await page.getByLabel('MQTT network',{exact:true}).selectOption('');
 for(const query of ['ACME','Door sensor','0x0011223344556688','EndDevice']){
   await page.getByLabel('Search MQTT devices',{exact:true}).fill(query);
   await page.getByText('Garage contact',{exact:true}).waitFor();
   assert.equal(await page.getByText('MQTT demo sensor',{exact:true}).count(),0);
 }
 await page.getByLabel('Search MQTT devices',{exact:true}).fill('not-found');
 assert.equal(await page.getByText('Garage contact',{exact:true}).count(),0);
 assert.ok(await page.getByText('No matching devices',{exact:true}).count());
 await page.getByLabel('Search MQTT devices',{exact:true}).fill('');
 await page.getByText('MQTT demo sensor',{exact:true}).waitFor();
 // Sorting must preserve zero and place unknown values last in both directions.
 await page.evaluate(async tag=>{
   const p=document.querySelector(tag);
   p._z2mInventory=[{network_id:'sorting',devices:[
     {name:'Unknown battery',device_id:'0x0011223344556601',battery:null},
     {name:'Full battery',device_id:'0x0011223344556602',battery:100},
     {name:'Empty battery',device_id:'0x0011223344556603',battery:0}
   ]}];
   p.requestUpdate();await p.updateComplete;
 },tag);
 await page.getByText('Empty battery',{exact:true}).waitFor();
 assert.equal(await page.evaluate(tag=>document.querySelector(tag).shadowRoot.querySelectorAll('.z-table tbody tr').length,tag),3,'MQTT inventory must use one row per device');
 await page.getByLabel('Sort by',{exact:true}).selectOption('battery');
 const sortedNames=async()=>page.evaluate(async tag=>{
   const p=document.querySelector(tag);
   await p.updateComplete;
   return Array.from(p.shadowRoot.querySelectorAll('strong'),el=>el.textContent.trim()).filter(name=>['Empty battery','Full battery','Unknown battery'].includes(name));
 },tag);
 assert.deepEqual(await sortedNames(),['Empty battery','Full battery','Unknown battery']);
 await page.getByLabel('Descending',{exact:true}).check();
 assert.deepEqual(await sortedNames(),['Full battery','Empty battery','Unknown battery']);
 await page.getByLabel('Descending',{exact:true}).uncheck();
 await page.getByLabel('Sort by',{exact:true}).selectOption('name');
 assert.deepEqual(await sortedNames(),['Empty battery','Full battery','Unknown battery']);
 // Exercise the real polling callback without waiting for a 30-second timer.
 await page.evaluate(async tag=>{
   const p=document.querySelector(tag);
   const original=p.z2mRefreshInventory;
   let reads=0;
   p.z2mRefreshInventory=async()=>{reads++;};
   try{
     p.section='overview';
     await p._z2mLoop.run();
     if(reads!==0)throw Error('Z2M poll ran outside inventory');
     p.section='z2m';
     await p._z2mLoop.run();
     if(reads!==1)throw Error('Z2M poll did not refresh inventory');
     const hidden=Object.getOwnPropertyDescriptor(document,'hidden');
     Object.defineProperty(document,'hidden',{configurable:true,value:true});
     try{
       p._z2mLoop.onVisibility();
       await p._z2mLoop.tick();
       if(reads!==1)throw Error('Z2M poll ran while hidden');
     }finally{
       if(hidden)Object.defineProperty(document,'hidden',hidden);
       else delete document.hidden;
     }
   }finally{p.z2mRefreshInventory=original;}
 },tag);
 // Verify the unified view renders both providers without merging their identities.
 await page.evaluate(async tag=>{
   const p=document.querySelector(tag);
   p.navigate('unified');
   await p.updateComplete;
 },tag);
 await page.getByText('MQTT demo sensor',{exact:true}).waitFor();
 await page.getByText('Entrance light',{exact:true}).waitFor();
 assert.ok(await page.getByText('ZHA · default',{exact:true}).count());
 assert.ok(await page.getByText('Zigbee2MQTT · demo',{exact:true}).count());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Unified inventory horizontal overflow');
 if(w===390){const tables=await page.evaluate(tag=>Array.from(document.querySelector(tag).shadowRoot.querySelectorAll('.z-responsive-table')).map(el=>({overflow:el.scrollWidth>el.clientWidth+2,card:getComputedStyle(el.querySelector('tbody tr')||el).display==='grid'})),tag);assert.ok(tables.length>0,'Unified inventory responsive table missing');assert.ok(tables.every(t=>!t.overflow&&t.card),'Unified inventory mobile cards must fit without internal horizontal scrolling');}
 // Global filters must combine across providers, not collapse network identities.
 const providerFilter=page.getByLabel('Inventory provider',{exact:true});
 const networkFilter=page.getByLabel('Inventory network',{exact:true});
 const searchInventory=page.getByLabel('Search inventory',{exact:true});
 await providerFilter.selectOption('zigbee2mqtt');
 await page.getByText('MQTT demo sensor',{exact:true}).waitFor();
 assert.equal(await page.getByText('Entrance light',{exact:true}).count(),0);
 await networkFilter.selectOption(JSON.stringify(['zigbee2mqtt','demo']));
 await searchInventory.fill('0x0011223344556677');
 assert.equal(await page.getByText('MQTT demo sensor',{exact:true}).count(),1);
 await searchInventory.fill('no-such-device');
 await page.getByText('No matching inventory devices',{exact:true}).waitFor();
 await searchInventory.fill('');
 await providerFilter.selectOption('zha');
 await page.getByText('Entrance light',{exact:true}).waitFor();
 assert.equal(await networkFilter.inputValue(),'');
 await page.getByLabel('Role',{exact:true}).selectOption('Router');
 assert.equal(await page.getByText('Study plug',{exact:true}).count(),0);
 await page.getByLabel('Role',{exact:true}).selectOption('');
 await page.getByLabel('Reported availability',{exact:true}).selectOption('offline');
 await page.getByText('Bedroom sensor',{exact:true}).waitFor();
 assert.equal(await page.getByText('Entrance light',{exact:true}).count(),0);
 await page.getByLabel('Reported availability',{exact:true}).selectOption('');
 await providerFilter.selectOption('');
 const order=async()=>page.evaluate(async tag=>{
   const p=document.querySelector(tag);await p.updateComplete;
   return Array.from(p.shadowRoot.querySelectorAll('.z-table tbody tr td:first-child > button, .z-table tbody tr td:first-child > strong'),el=>el.textContent.trim()).filter(n=>['MQTT demo sensor','Entrance light','Hallway light'].includes(n));
 },tag);
 await page.getByLabel('Sort inventory',{exact:true}).selectOption('battery');
 assert.deepEqual(await order(),['MQTT demo sensor','Hallway light','Entrance light']);
 await page.getByLabel('Inventory descending',{exact:true}).check();
 assert.deepEqual(await order(),['Entrance light','Hallway light','MQTT demo sensor']);
 await page.getByLabel('Inventory descending',{exact:true}).uncheck();
 await page.getByLabel('Sort inventory',{exact:true}).selectOption('name');
 // Dashboard drill-down uses the same provider/network identities as inventory.
 const openSummary=async()=>{await page.evaluate(async tag=>{
   const p=document.querySelector(tag);p.navigate('multiprovider');await p.updateComplete;
 },tag);await page.getByRole('heading',{name:'Multiprovider summary',exact:true}).waitFor();};
 await openSummary();
 await page.getByText('Zigbee2MQTT · demo',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Multiprovider dashboard horizontal overflow');
 assert.ok(await page.getByRole('img').filter({hasText:''}).count());
 await page.screenshot({path:resolve(output,'multiprovider-'+w+(dark?'-dark':'-light')+'.png'),fullPage:true});
 await page.getByText('Open network devices',{exact:true}).last().click();
 await page.getByText('MQTT demo sensor',{exact:true}).waitFor();
 assert.equal(await providerFilter.inputValue(),'zigbee2mqtt');
 assert.equal(await networkFilter.inputValue(),JSON.stringify(['zigbee2mqtt','demo']));
 assert.equal(await page.getByText('Entrance light',{exact:true}).count(),0);
 await openSummary();
 await page.getByText('Open provider devices',{exact:true}).first().click();
 await page.getByText('Entrance light',{exact:true}).waitFor();
 assert.equal(await providerFilter.inputValue(),'zha');
 assert.equal(await networkFilter.inputValue(),'');
 await openSummary();
 await page.getByRole('button',{name:/^Reported offline: [1-9]\d*$/}).first().click();
 await page.getByText('Bedroom sensor',{exact:true}).waitFor();
 assert.equal(await page.getByLabel('Reported availability',{exact:true}).inputValue(),'offline');
 await openSummary();
 await page.getByText('Open full inventory',{exact:true}).click();
 await page.getByText('MQTT demo sensor',{exact:true}).waitFor();
 assert.equal(await providerFilter.inputValue(),'');
 assert.equal(await page.getByLabel('Reported availability',{exact:true}).inputValue(),'');
 await page.evaluate(async tag=>{
   const p=document.querySelector(tag);p.navigate('multi-battery');await p.updateComplete;
 },tag);
 await page.getByRole('heading',{name:'Multiprovider batteries',exact:true}).waitFor();
 const batteryProvider=page.getByLabel('Battery provider',{exact:true});
 await batteryProvider.selectOption('zigbee2mqtt');
 await page.getByLabel('Battery network',{exact:true}).selectOption(JSON.stringify(['zigbee2mqtt','demo']));
 await page.getByLabel('Battery level',{exact:true}).selectOption('low');
 await page.getByText('MQTT demo sensor',{exact:true}).waitFor();
 assert.ok(await page.getByText('0%',{exact:true}).count());
 assert.ok(await page.getByText('0%',{exact:true}).count());
 assert.equal(await page.getByText('Entrance light',{exact:true}).count(),0);
 await page.getByLabel('Battery level',{exact:true}).selectOption('unknown');
 await page.getByText('No matching inventory devices',{exact:true}).waitFor();
 await page.getByLabel('Battery level',{exact:true}).selectOption('known');
 await batteryProvider.selectOption('');
 assert.equal(await page.getByLabel('Battery network',{exact:true}).inputValue(),'');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Multiprovider batteries horizontal overflow');
 if(w===390){const tables=await page.evaluate(tag=>Array.from(document.querySelector(tag).shadowRoot.querySelectorAll('.z-responsive-table')).map(el=>({overflow:el.scrollWidth>el.clientWidth+2,card:getComputedStyle(el.querySelector('tbody tr')||el).display==='grid'})),tag);assert.ok(tables.length>0,'Multiprovider batteries responsive table missing');assert.ok(tables.every(t=>!t.overflow&&t.card),'Multiprovider batteries mobile cards must fit without internal horizontal scrolling');}
 await page.screenshot({path:resolve(output,'multi-battery-'+w+(dark?'-dark':'-light')+'.png'),fullPage:true});
 await page.evaluate(async tag=>{const p=document.querySelector(tag);p.navigate('multi-anomalies');await p.updateComplete;},tag);
 await page.getByRole('heading',{name:'Multiprovider anomaly history',exact:true}).waitFor();
 await page.getByText('sensor.battery',{exact:true}).waitFor();
 await page.getByLabel('Anomaly provider',{exact:true}).selectOption('zigbee2mqtt');
 await page.getByText('0x0011223344556677',{exact:true}).waitFor();
 assert.equal(await page.getByText('sensor.battery',{exact:true}).count(),0);
 await page.getByLabel('Anomaly state',{exact:true}).selectOption('resolved');
 await page.getByText('No matching anomalies',{exact:true}).waitFor();
 await page.getByLabel('Anomaly state',{exact:true}).selectOption('');
 await page.getByLabel('Search network or device',{exact:true}).fill('not-found');
 await page.getByText('No matching anomalies',{exact:true}).waitFor();
 await page.getByLabel('Search network or device',{exact:true}).fill('');
 await page.getByLabel('Anomaly provider',{exact:true}).selectOption('');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Anomaly history horizontal overflow');
 await page.screenshot({path:resolve(output,'multi-anomalies-'+w+(dark?'-dark':'-light')+'.png'),fullPage:true});
 await page.evaluate(async tag=>{const p=document.querySelector(tag);p.navigate('z2m-mesh');await p.updateComplete;},tag);
 await page.getByRole('heading',{name:'Zigbee2MQTT topology',exact:true}).waitFor();
 await page.getByRole('img',{name:'Reported mesh map',exact:true}).waitFor();
 await page.getByText('Weak links: 1',{exact:true}).waitFor();
 await page.getByText('Nodes without reported links: 1',{exact:true}).waitFor();
 await page.getByLabel('Mesh node',{exact:true}).selectOption('0x0011223344556688');
 await page.getByText('0x0011223344556677 → 0x0011223344556688 · LQI 62',{exact:true}).last().waitFor();
 await page.getByLabel('MQTT mesh network',{exact:true}).selectOption('garage');
 await page.getByText('Map not acquired',{exact:true}).waitFor();
 await page.getByLabel('MQTT mesh network',{exact:true}).selectOption('demo');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Mesh horizontal overflow');
 await page.screenshot({path:resolve(output,'z2m-mesh-'+w+(dark?'-dark':'-light')+'.png'),fullPage:true});


 await page.evaluate(async tag=>{
   const p=document.querySelector(tag);p.navigate('unified');await p.updateComplete;
 },tag);
 await page.getByText('MQTT demo sensor',{exact:true}).waitFor();
 await page.screenshot({path:resolve(output,'unified-'+w+(dark?'-dark':'-light')+'.png'),fullPage:true});
 await page.evaluate(async tag=>{
   const p=document.querySelector(tag);
   p._zhaAbsent=true;p.requestUpdate();await p.updateComplete;
 },tag);
 assert.equal(await page.getByText('Entrance light',{exact:true}).count(),0);
 assert.ok(await page.getByText('MQTT demo sensor',{exact:true}).count());
 await page.evaluate(async tag=>{
   const p=document.querySelector(tag);
   p._zhaAbsent=false;p.navigate('z2m');await p.updateComplete;
 },tag);
 await page.screenshot({path:resolve(output,'z2m-'+w+(dark?'-dark':'-light')+'.png'),fullPage:true});
 await page.evaluate(async tag=>{const panel=document.querySelector(tag);panel.section='overview';panel.hass={...panel.hass,language:'it'};panel.requestUpdate();await panel.updateComplete;},tag);
 assert.match(await page.evaluate(tag=>document.querySelector(tag).shadowRoot.querySelector('main').innerText,tag),/Gestione e diagnostica Zigbee/,'Italian locale was not preserved');
 const navigation=await page.evaluate(tag=>Array.from(document.querySelector(tag).shadowRoot.querySelector('.cc-mobile-nav select').options,o=>o.textContent.trim()),tag);
 assert.deepEqual(navigation,['Panoramica','Dispositivi','Rete Zigbee','Batterie','Storico','Configurazioni','Diagnostica','Impostazioni']);
 assert.deepEqual(errors,[]);await page.close();
 }
 assert.deepEqual(translationErrors,[],'English localization failures');
 console.log('PASS all dashboard sections in English; Italian locale preserved; 40 screenshots');
}finally{await browser.close();server.close();}
