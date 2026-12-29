import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../custom_components/zigbee_control_center/frontend/cc-lit-runtime.js',import.meta.url),'utf8');
const registry=new Set();
const context=vm.createContext({customElements:{get:name=>registry.has(name)?class{}:undefined},b2:(strings,...values)=>({strings,values})});
vm.runInContext(src.slice(src.indexOf('const nativeTemplateCache =')).replace('export const nativeUiStatus','const nativeUiStatus')+ '\nthis.render=(value)=>nativeHtml`<cc-ha-card class="cc-card"><cc-ha-action id="go" ?disabled=${false}>${value}</cc-ha-action></cc-ha-card><cc-ha-article data-row=${value}>Test</cc-ha-article>`;',context);
let a=context.render('one'), b=context.render('two');
assert.match(a.strings.join(''),/<section data-cc-fallback="ha-card" class="cc-card"><button data-cc-fallback="ha-button" id="go"/);
assert.match(a.strings.join(''),/<article data-cc-fallback="ha-card" data-row=/);
assert.equal(a.strings,b.strings);assert.equal(a.values[1],'one');assert.equal(b.values[1],'two');
registry.add('ha-card');let c=context.render('three');assert.match(c.strings.join(''),/<ha-card class="cc-card"><button data-cc-fallback="ha-button"/);assert.notEqual(c.strings,a.strings);
registry.add('ha-button');let d=context.render('four');assert.match(d.strings.join(''),/<ha-button appearance="plain" variant="neutral" id="go"/);assert.match(d.strings.join(''),/<\/ha-button><\/ha-card>/);assert.equal(d.values[0],false);assert.equal(d.values[1],'four');assert.equal(d.strings.raw.length,d.strings.length);
registry.clear();assert.equal(context.render('five').strings,a.strings);
console.log('PASS: native/fallback tag selection, partial availability, preserved bindings, stable template cache');
vm.runInContext('this.dialog=()=>nativeHtml`<cc-ha-dialog id="detail">Test</cc-ha-dialog>`',context);
assert.match(context.dialog().strings.join(''),/<dialog data-cc-fallback="ha-dialog" id="detail">/);
registry.add('ha-dialog');assert.match(context.dialog().strings.join(''),/<ha-dialog id="detail">/);
console.log('PASS: native detail dialog and fallback');

const frontendDir=new URL('../custom_components/zigbee_control_center/frontend/',import.meta.url);
for(const name of readdirSync(frontendDir)){
 if(!name.endsWith('.js'))continue;
 const code=readFileSync(new URL(name,frontendDir),'utf8');
 assert.doesNotMatch(code,/(?<![\w$.])(?:window\.)?(?:alert|confirm|prompt)\s*\(/,`Native browser popup API found in ${name}`);
}
console.log('PASS: no native alert/confirm/prompt APIs in frontend');

const panel=readFileSync(new URL('../custom_components/zigbee_control_center/frontend/panel.js',import.meta.url),'utf8');
assert.match(panel,/class="zcl-cluster"/);
assert.match(panel,/Apri dettagli/);
assert.match(panel,/Chiudi dettagli/);
assert.match(panel,/class="zcl-reporting"/);
assert.match(panel,/Reporting personalizzato non disponibile/);
assert.doesNotMatch(panel,/Attributi<\/button>/);
console.log('PASS: ZCL clusters use explicit expandable details and separated reporting controls');


const inventorySource=readFileSync(new URL('zcc-inventory.js',frontendDir),'utf8');
const {unifiedInventory,summarizeUnifiedInventory,unifiedAnomalies}=await import('data:text/javascript;base64,'+Buffer.from(inventorySource).toString('base64'));
const ieee='0x0011223344556677';
const zha=[{id:ieee,name:'ZHA sensor',battery:0,lqi:255,status:'partial'}];
const mqtt=[{network_id:'home',devices:[{device_id:ieee,name:'MQTT sensor',battery:100,link_quality:0,availability:'online',telemetry_freshness:{battery:{status:'retained'}}}]},{network_id:'garage',devices:[{device_id:ieee,name:'Garage sensor',battery:101,link_quality:-1,availability:'invalid'}]}];
const original=JSON.stringify([zha,mqtt]);
const rows=unifiedInventory(zha,mqtt);
assert.equal(rows.length,3);
assert.equal(new Set(rows.map(d=>d.key)).size,3);
assert.deepEqual(rows.map(d=>d.battery),[0,100,null]);
assert.deepEqual(rows.map(d=>d.link_quality),[255,0,null]);
assert.deepEqual(rows.map(d=>d.availability),['partial','online',null]);
assert.equal(rows[1].telemetry_freshness.battery.status,'retained');
assert.ok(rows.every(d=>d.live_verified===false));
assert.equal(JSON.stringify([zha,mqtt]),original);
assert.equal(unifiedInventory([...zha,...zha],mqtt).length,3);
assert.deepEqual(unifiedInventory(null,null),[]);
assert.deepEqual(unifiedInventory([], [{network_id:'',devices:mqtt[0].devices}]),[]);
console.log('PASS: unified inventory identity, zero values, missing data and provider separation');

const summary=summarizeUnifiedInventory(rows);
assert.equal(summary.total.total,3);
assert.equal(summary.total.partial,1);
assert.equal(summary.total.online,1);
assert.equal(summary.total.unknown,1);
assert.equal(summary.total.offline,0);
assert.equal(summary.total.battery_known,2);
assert.equal(summary.total.battery_low,1);
assert.equal(summary.total.lqi_known,2);
assert.equal(summary.total.lqi_low,1);
assert.equal(summary.total.mqtt_retained_devices,1);
assert.equal(summary.total.mqtt_unknown_devices,2);
assert.equal(summary.providers.zha.total,1);
assert.equal(summary.providers.zigbee2mqtt.total,2);
assert.equal(summary.networks.length,3);
const boundary=[
 {provider:'zha',network_id:'home',role:'Coordinator',battery:20,link_quality:80,availability:'online'},
 {provider:'zigbee2mqtt',network_id:'home',role:'Router',battery:21,link_quality:79,availability:'offline',telemetry_freshness:{battery:{status:'stale'},link_quality:{status:'retained'},availability:{status:'recent'}}},
 {provider:'zigbee2mqtt',network_id:'home',role:'EndDevice',battery:null,link_quality:null}
];
const before=JSON.stringify(boundary);
const bsum=summarizeUnifiedInventory(boundary);
assert.equal(bsum.networks.length,2);
assert.equal(bsum.total.battery_low,1);
assert.equal(bsum.total.lqi_low,1);
assert.equal(bsum.total.coordinator,1);
assert.equal(bsum.total.router,1);
assert.equal(bsum.total.end_device,1);
assert.equal(bsum.total.mqtt_stale_devices,1);
assert.equal(bsum.total.mqtt_retained_devices,1);
assert.equal(bsum.total.mqtt_unknown_devices,1);
assert.equal(JSON.stringify(boundary),before);
assert.equal(summarizeUnifiedInventory(null).total.total,0);
assert.deepEqual(summarizeUnifiedInventory([]).networks,[]);
console.log('PASS: multiprovider summary, thresholds, unknown values and network isolation');

const observations=unifiedAnomalies(rows);
assert.deepEqual(observations.map(a=>a.kind),['low_battery','low_lqi']);
assert.equal(observations[0].value,0);
assert.equal(observations[1].value,0);
const anomalyRows=boundary.map((d,i)=>({...d,key:String(i)}));
const anomalyBefore=JSON.stringify(anomalyRows);
const detected=unifiedAnomalies(anomalyRows);
assert.deepEqual(detected.map(a=>a.kind),['low_battery','low_lqi','reported_offline','stale_battery']);
assert.equal(detected[1].freshness,'retained');
assert.equal(detected[2].freshness,'recent');
assert.equal(new Set(detected.map(a=>a.key)).size,detected.length);
assert.equal(JSON.stringify(anomalyRows),anomalyBefore);
assert.deepEqual(unifiedAnomalies(null),[]);
console.log('PASS: anomaly thresholds, zero values, freshness and unknown values');
