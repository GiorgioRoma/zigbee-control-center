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



 // Smart configuration regression: execute actual class methods with a minimal host.
 const startSmart=panel.indexOf(' smartConfigurationLabel(item) {');
 const endSmart=panel.indexOf(' configurationOverview(data)',startSmart);
 assert.ok(startSmart>=0&&endSmart>startSmart);
 const smartContext=vm.createContext({
   html:(strings,...values)=>({strings,values}),nothing:null,
   confirmPrompt:async()=>{smartContext.confirmCalls=(smartContext.confirmCalls||0)+1;return smartContext.confirmSequence?.length?smartContext.confirmSequence.shift():smartContext.confirmWrite;},
   downloadReport:(value,name)=>{smartContext.preventiveBackup=value;smartContext.preventiveName=name;},
   readClusterAttribute:async(...args)=>{smartContext.lastRead=args.slice(1);return smartContext.radioValue;},
   fetchDeviceClusters:async()=>[
     {id:0xE001,type:'in',endpoint_id:1},
     {id:0xE001,type:'in',endpoint_id:2},
     {id:0xE001,type:'out',endpoint_id:3},
     {id:6,type:'in',endpoint_id:1}
   ],
   fetchClusterAttributes:async(_hass,_id,endpoint)=>endpoint===1?
     [{id:0xD030,name:'external_switch_type'}]:[{id:0xD030,name:'unrelated'}]
 });
 vm.runInContext('this.SmartHost=class { tr(it,en){return en;} requestUpdate(){} '+panel.slice(startSmart,endSmart)+' };',smartContext);
 const smart=new smartContext.SmartHost();
 smart.admin=true;smart._configBusy=false;
 const known={id:'select.test',state:{state:'off',attributes:{options:['off','on']}},registry:{translation_key:'power_on_behavior'}};
 const unknown={id:'select.other',state:{state:'off',attributes:{options:['off','on']}},registry:{translation_key:'unknown_key'}};
 const spoof={...unknown,registry:{translation_key:'constructor'}};
 assert.equal(smart.smartConfigurationLabel(known),'Power-on behavior');
 assert.equal(smart.smartConfigurationLabel(unknown),null);
 assert.equal(smart.smartConfigurationLabel(spoof),null);
 const device={id:'test',manufacturer:'_TZ3000_m8f3z8ju',model:'TS000F',status:'online'};
 smart.configurationEntities=()=>[known,unknown];
 const shown=[];
 smart.configurationRow=(_d,item)=>{shown.push(item.id);return item.id;};
 smart.smartConfigurationView(device);assert.deepEqual(shown,['select.test']);
 shown.length=0;smart.configurationView(device);assert.deepEqual(shown,['select.other']);
 await smart.detectSmartZcl(device);
 assert.equal(smart._smartZcl.loading,false);
 assert.equal(JSON.stringify(smart._smartZcl.rows),JSON.stringify([{endpoint:1}]));
 const oldDetection=smart._smartZcl;
 await smart.detectSmartZcl({...device,model:'TS011F'});
 assert.equal(smart._smartZcl,oldDetection);
 console.log('PASS: smart translation-key allowlist, native deduplication, Tuya exact metadata filtering');

 smartContext.radioValue='ExternalSwitchType.Toggle';
 await smart.readSmartZcl(device,1);
 assert.equal(smart._smartZcl.rows[0].value,'Toggle');
 assert.equal(JSON.stringify(smartContext.lastRead),JSON.stringify(['test',1,0xE001,'in',0xD030]));
 smartContext.radioValue='None';
 await smart.readSmartZcl(device,1);
 assert.equal(smart._smartZcl.rows[0].value,null);
 assert.ok(smart._smartZcl.rows[0].error);
 smartContext.radioValue=2;
 await smart.readSmartZcl(device,1);
 assert.equal(smart._smartZcl.rows[0].value,'Momentary');
 await smart.readSmartZcl(device,2);
 assert.equal(smartContext.lastRead[1],1);
 await smart.readSmartZcl({...device,status:'offline'},1);
 assert.equal(smart._smartZcl.rows[0].value,'Momentary');
 console.log('PASS: explicit Tuya reads, enum normalization and endpoint guard');

 smart._hass={callWS:async payload=>{smartContext.lastWrite=payload;return smartContext.writeReply;}};
 smartContext.confirmWrite=false;
 await smart.writeSmartZcl(device,1,'Toggle');
 assert.equal(smartContext.lastWrite,undefined);
 smartContext.confirmWrite=true;
 await smart.writeSmartZcl(device,2,'Toggle');
 await smart.writeSmartZcl(device,1,'invalid');
 await smart.writeSmartZcl({...device,status:'offline'},1,'Toggle');
 assert.equal(smartContext.lastWrite,undefined);
 smartContext.writeReply={status:'radio_verified',after:0};
 await smart.writeSmartZcl(device,1,'Toggle');
 assert.equal(smartContext.lastWrite.expected_before,2);
 assert.equal(smartContext.lastWrite.smart_switch,true);
 assert.equal(smartContext.lastWrite.value,0);
 assert.equal(smart._smartZcl.rows[0].value,'Toggle');
 smartContext.writeReply={status:'unconfirmed',after:0};
 await smart.writeSmartZcl(device,1,'State');
 assert.equal(smart._smartZcl.rows[0].value,null);
 assert.ok(smart._smartZcl.rows[0].error);
 assert.equal(smart._configBusy,false);
 console.log('PASS: smart writes require confirmation, known endpoint and valid mode; readback failure invalidates state');

 assert.equal(smart.smartConfigurationLabel({...known,registry:{translation_key:'power_on_state'}}),'Power-on behavior');
 assert.equal(smart.batchConfigurationAvailable(device,known),true);
 assert.equal(smart.batchConfigurationAvailable({...device,status:'offline'},known),false);
 assert.equal(smart.batchConfigurationAvailable(device,{...known,registry:{...known.registry,disabled_by:'user'}}),false);
 assert.equal(smart.batchConfigurationValue(known,'on'),true);
 assert.equal(smart.batchConfigurationValue(known,'invalid'),false);
 assert.equal(smart.batchConfigurationSignature(device,{...known,registry:{original_name:'Power'}}),null);
 assert.notEqual(smart.batchConfigurationSignature(device,known),smart.batchConfigurationSignature({...device,model:'other'},known));
 const numeric={id:'number.example',state:{state:'5',attributes:{min:1,max:9,step:2}},registry:{translation_key:'example'}};
 assert.equal(smart.batchConfigurationAvailable(device,numeric),true);
 assert.equal(smart.batchConfigurationValue(numeric,'5'),true);
 assert.equal(smart.batchConfigurationValue(numeric,'4'),false);
 assert.equal(smart.batchConfigurationValue(numeric,'11'),false);
 assert.equal(smart.batchConfigurationValue(numeric,''),false);
 console.log('PASS: batch availability, exact compatibility, enum and numeric constraints');

 smart.configurationEntities=()=>[known];
 const backup=smart.configurationBackup([device]);
 assert.equal(backup.schema,'zcc-native-configuration');
 assert.equal(backup.entries.length,1);
 assert.equal(backup.entries[0].value,'off');
 assert.equal(smart.configurationRestorePreview(backup,[device])[0].valid,true);
 assert.equal(smart.configurationRestorePreview(backup,[device])[0].changed,false);
 const modified=JSON.parse(JSON.stringify(backup));modified.entries[0].value='on';
 assert.equal(smart.configurationRestorePreview(modified,[device])[0].changed,true);
 assert.equal(smart.configurationRestorePreview(modified,[{...device,model:'other'}])[0].valid,false);
 assert.equal(smart.configurationRestorePreview(modified,[])[0].valid,false);
 modified.entries[0].value='invalid';
 assert.equal(smart.configurationRestorePreview(modified,[device])[0].valid,false);
 assert.throws(()=>smart.configurationRestorePreview({...backup,version:99},[device]));
 assert.throws(()=>smart.configurationRestorePreview({...backup,entries:[backup.entries[0],backup.entries[0]]},[device]));
 assert.equal(smart.configurationBackup([{...device,status:'offline'}]).entries.length,0);
 console.log('PASS: private native backup, restore preview, identity and duplicate validation');

 modified.entries[0].value='on';
 smart._restoreBackup=modified;
 smart.data={devices:[device]};
 smart.loadConfigurationHistory=async()=>{};
 const restoreRow=smart.configurationRestorePreview(modified,[device])[0];
 smartContext.lastWrite=undefined;
 smartContext.confirmWrite=false;
 await smart.restoreBackupEntry(restoreRow);
 assert.equal(smartContext.lastWrite,undefined);
 assert.equal(smart._configBusy,false);
 smartContext.confirmWrite=true;
 known.state.state='on';
 await smart.restoreBackupEntry(restoreRow);
 assert.equal(smartContext.lastWrite,undefined);
 assert.match(smart._restoreError,/changed/);
 known.state.state='off';
 smartContext.writeReply={status:'state_verified',after:'on'};
 await smart.restoreBackupEntry(restoreRow);
 assert.equal(smartContext.lastWrite.expected_before,'off');
 assert.equal(smartContext.lastWrite.entity_id,known.id);
 assert.equal(smartContext.lastWrite.value,'on');
 assert.equal(smartContext.lastWrite.confirm,true);
 smartContext.writeReply={status:'unconfirmed'};
 await smart.restoreBackupEntry(restoreRow);
 assert.match(smart._restoreError,/not confirmed/);
 assert.equal(smart._configBusy,false);
 console.log('PASS: selective restore confirmation, stale state, backend precondition and error handling');

 // Smart ZCL selective restore: stale-radio guard, preventive backup, write and second readback.
 smart._restoreBackup={schema:'zcc-smart-zcl-configuration',version:1,entries:[]};
 smart.data={devices:[device]};
 smart._restoreError='';
 smart._hass={callWS:async payload=>{smartContext.lastWrite=payload;smartContext.radioValue=payload.value;return {status:'radio_verified',after:payload.value};}};
 smart.loadConfigurationHistory=async()=>{};
 const zclEntry={device:device.id,manufacturer:device.manufacturer,model:device.model,endpoint:1,cluster:0xE001,cluster_type:'in',attribute:0xD030,value:2,source:'zha_attribute_read'};
 smart._restoreBackup.entries=[zclEntry];
 const zclRow={entry:zclEntry,device:'Tuya TS000F',current:0,valid:true,changed:true};
 smartContext.confirmWrite=true;
 smartContext.radioValue=1;
 smartContext.lastWrite=undefined;smartContext.preventiveBackup=undefined;
 await smart.restoreSmartRadioBackupEntry(zclRow);
 assert.equal(smartContext.lastWrite,undefined);
 assert.equal(smartContext.preventiveBackup,undefined);
 assert.match(smart._restoreError,/changed/);
 smartContext.radioValue=0;
 smart._restoreError='';
 smartContext.confirmSequence=[true,false];
 smartContext.confirmCalls=0;
 smartContext.lastWrite=undefined;smartContext.preventiveBackup=undefined;
 await smart.restoreSmartRadioBackupEntry(zclRow);
 assert.equal(smartContext.preventiveBackup.schema,'zcc-smart-zcl-configuration');
 assert.equal(smartContext.lastWrite,undefined);
 assert.equal(smartContext.confirmCalls,2);
 assert.equal(smart._restoreError,'');
 smartContext.confirmSequence=null;
 smartContext.confirmWrite=true;
 await smart.restoreSmartRadioBackupEntry(zclRow);
 assert.equal(smartContext.lastWrite.smart_switch,true);
 assert.equal(smartContext.lastWrite.expected_before,0);
 assert.equal(smartContext.lastWrite.value,2);
 assert.equal(smartContext.preventiveBackup.schema,'zcc-smart-zcl-configuration');
 assert.equal(smartContext.preventiveBackup.entries.length,1);
 assert.equal(smartContext.preventiveBackup.entries[0].value,0);
 assert.match(smartContext.preventiveName,/pre-restore/);
 assert.equal(smartContext.radioValue,2);
 assert.equal(smart._restoreError,'');
 assert.match(smart.notice,/radio-verified/i);
 assert.equal(smart._configBusy,false);
 console.log('PASS: smart ZCL restore blocks stale radio state, downloads pre-write backup, and verifies post-write radio value');




 // ZCL restore: verify metadata, target-only reads and final confirmation race.
 const secondDevice={...device,id:'other-test',name:'Other relay'};
 const secondEntry={...zclEntry,device:secondDevice.id};
 const restoreBackup={schema:'zcc-smart-zcl-configuration',version:1,entries:[zclEntry,secondEntry]};
 smart._restoreBackup=restoreBackup;smart.data={devices:[device,secondDevice]};
 let radioReads=[],metaReads=[],writes=[],historyLoads=0;
 let radioValues=new Map([[device.id,0],[secondDevice.id,1]]);
 smartContext.fetchDeviceClusters=async(_hass,id)=>{metaReads.push(id);return [{id:0xE001,type:'in',endpoint_id:1}];};
 smartContext.fetchClusterAttributes=async()=>[{id:0xD030,name:'external_switch_type'}];
 smartContext.readClusterAttribute=async(_hass,id)=>{radioReads.push(id);return radioValues.get(id);};
 smart.loadConfigurationHistory=async()=>{historyLoads++;};
 smart._hass={callWS:async payload=>{writes.push(payload);radioValues.set(payload.ieee,payload.value);return {status:'radio_verified',after:payload.value};}};
 smartContext.confirmSequence=null;smartContext.confirmWrite=true;
 smart._restoreRows=await smart.smartRadioRestorePreview(restoreBackup,smart.data.devices);
 assert.equal(smart._restoreRows.length,2);
 assert.ok(smart._restoreRows.every(r=>r.valid&&r.changed));
 const previewOther=smart._restoreRows[1];
 radioReads=[];metaReads=[];
 await smart.restoreSmartRadioBackupEntry(smart._restoreRows[0]);
 assert.equal(writes.length,1);
 assert.equal(radioReads.length,4);
 assert.ok(radioReads.every(id=>id===device.id));
 assert.ok(metaReads.every(id=>id===device.id));
 assert.equal(smart._restoreRows[0].changed,false);
 assert.equal(smart._restoreRows[0].current,2);
 assert.equal(smart._restoreRows[1],previewOther);
 assert.equal(historyLoads,1);
 console.log('PASS: selective ZCL restore reads only chosen endpoint and preserves other preview rows');

 radioValues.set(device.id,0);
 smart._restoreRows=await smart.smartRadioRestorePreview(restoreBackup,smart.data.devices);
 writes=[];radioReads=[];
 let confirmations=0;
 smartContext.confirmPrompt=async()=>{if(++confirmations===2)radioValues.set(device.id,1);return true;};
 await smart.restoreSmartRadioBackupEntry(smart._restoreRows[0]);
 assert.equal(writes.length,0);
 assert.match(smart._restoreError,/changed/);
 assert.equal(smart._restoreRows[0].valid,false);
 assert.equal(smart._restoreRows[0].current,null);
 assert.equal(historyLoads,1);
 console.log('PASS: change during second confirmation aborts before write and requires a fresh preview');

 smartContext.confirmPrompt=async()=>true;
 radioValues.set(device.id,0);
 smart._restoreRows=await smart.smartRadioRestorePreview(restoreBackup,smart.data.devices);
 let readCount=0;
 smartContext.readClusterAttribute=async(_hass,id)=>{if(++readCount===4)return 1;return radioValues.get(id);};
 await smart.restoreSmartRadioBackupEntry(smart._restoreRows[0]);
 assert.equal(writes.length,1);
 assert.match(smart._restoreError,/verification does not match/);
 assert.equal(smart._restoreRows[0].valid,false);
 assert.equal(smart._restoreRows[0].current,null);
 assert.equal(historyLoads,2);
 assert.equal(smart._configBusy,false);
 console.log('PASS: independent readback failure invalidates selected preview and refreshes journal');

 radioReads=[];
 smartContext.readClusterAttribute=async(_hass,id)=>{radioReads.push(id);return radioValues.get(id);};
 const offlinePreview=await smart.smartRadioRestorePreview(restoreBackup,[{...device,status:'offline'},{...secondDevice,model:'other'}]);
 assert.equal(radioReads.length,0);
 assert.match(offlinePreview[0].reason,/not online/);
 assert.match(offlinePreview[1].reason,/model differs/);
 smartContext.fetchDeviceClusters=async()=>[{id:0xE001,type:'out',endpoint_id:1}];
 const missingCluster=await smart.smartRadioRestorePreview(restoreBackup,[device,secondDevice]);
 assert.equal(radioReads.length,0);
 assert.ok(missingCluster.every(r=>!r.valid&&/server cluster not found/.test(r.reason)));
 await assert.rejects(smart.smartRadioRestorePreview({...restoreBackup,entries:[zclEntry,zclEntry]},smart.data.devices),/Duplicate/);
 await assert.rejects(smart.smartRadioRestorePreview({...restoreBackup,entries:[zclEntry,{...secondEntry,endpoint:0}]},smart.data.devices),/Invalid/);
 assert.equal(radioReads.length,0);
 console.log('PASS: offline, wrong-model, missing server-cluster, malformed and duplicate backup entries are blocked before radio reads');

// ZCL batch regression: exact device/cluster/attribute allowlist, preventive backup,
// stale-state refusal, serialized per-endpoint writes and mandatory radio readback.
const startBatch=panel.indexOf(' async inspectSmartZclBatch(devices) {');
const endBatch=panel.indexOf(' smartConfigurationView(d) {',startBatch);
assert.ok(startBatch>=0&&endBatch>startBatch);
const batchContext=vm.createContext({
  confirmPrompt:async()=>true,
  downloadReport:(value,name)=>{batchContext.backup=value;batchContext.backupName=name;},
  fetchDeviceClusters:async(_hass,ieee)=>ieee==='00:11:22:33:44:55:66:77' ? [
    {id:0xE001,type:'in',endpoint_id:1},
    {id:0xE001,type:'in',endpoint_id:2},
    {id:0xE001,type:'out',endpoint_id:3},
    {id:6,type:'in',endpoint_id:4}
  ] : [{id:0xE001,type:'in',endpoint_id:1}],
  fetchClusterAttributes:async(_hass,_ieee,endpoint)=>endpoint<3?
    [{id:0xD030,name:'external_switch_type'}]:[{id:0xD030,name:'other'}],
  radio:new Map(),
  readClusterAttribute:async(_hass,ieee,endpoint)=>batchContext.radio.get(ieee+'|'+endpoint),
});
vm.runInContext('this.BatchHost=class { tr(it,en){return it;} requestUpdate(){} async loadConfigurationHistory(){this.historyLoads=(this.historyLoads||0)+1;} '+panel.slice(startBatch,endBatch)+' };',batchContext);
const batchHost=new batchContext.BatchHost();
batchHost.admin=true;batchHost._configBusy=false;batchHost._hass={callWS:async payload=>{
  batchContext.writes=(batchContext.writes||[]).concat([payload]);
  if(batchContext.replyStatus==='unconfirmed')return {status:'unconfirmed',after:payload.expected_before};
  batchContext.radio.set(payload.ieee+'|'+payload.endpoint_id,payload.value);
  return {status:'radio_verified',after:payload.value};
}};
const batchDevices=[
  {id:'00:11:22:33:44:55:66:77',name:'TS000F uno',manufacturer:'_TZ3000_m8f3z8ju',model:'TS000F',status:'online'},
  {id:'00:11:22:33:44:55:66:88',name:'TS000F due',manufacturer:'_TZ3000_m8f3z8ju',model:'TS000F',status:'online'},
  {id:'00:11:22:33:44:55:66:99',name:'Altro modello',manufacturer:'_TZ3000_m8f3z8ju',model:'TS011F',status:'online'}
];
batchContext.radio.set(batchDevices[0].id+'|1',0);
batchContext.radio.set(batchDevices[0].id+'|2',1);
batchContext.radio.set(batchDevices[1].id+'|1',0);
await batchHost.inspectSmartZclBatch(batchDevices);
assert.equal(batchHost._smartBatch.rows.length,3);
assert.equal(batchHost._smartBatch.rows.filter(r=>!r.error).length,3);
assert.equal(batchHost._smartBatch.selected.size,0);
batchHost._smartBatch.selected=new Set(batchHost._smartBatch.rows.filter(r=>!r.error).map(r=>r.key));
assert.equal(batchHost._smartBatch.rows.some(r=>r.model==='TS011F'),false);
batchHost._smartBatch.mode='Momentary';
batchContext.radio.set(batchDevices[0].id+'|2',0); // stale after preview: abort before backup and before any write
batchContext.writes=[];
batchContext.backup=undefined;
await batchHost.applySmartZclBatch();
assert.equal(batchContext.writes.length,0);
assert.equal(batchContext.backup,undefined);
assert.match(batchHost.notice,/Anteprima non più valida/);
assert.equal(batchHost._smartBatch.rows[1].value,null);
assert.equal(batchHost._smartBatch.selected.has(batchHost._smartBatch.rows[1].key),false);
assert.equal(batchHost.historyLoads,undefined);
console.log('PASS: ZCL batch refuses stale preview before creating backup or writing');

batchContext.radio.set(batchDevices[0].id+'|2',1);
await batchHost.inspectSmartZclBatch(batchDevices);
batchHost._smartBatch.selected=new Set(batchHost._smartBatch.rows.filter(r=>!r.error).map(r=>r.key));
batchHost._smartBatch.mode='Momentary';
batchContext.writes=[];
batchContext.backup=undefined;
await batchHost.applySmartZclBatch();
assert.equal(batchContext.backup.schema,'zcc-smart-zcl-configuration');
assert.equal(batchContext.backup.entries.length,3);
assert.match(batchContext.backupName,/pre-batch-backup/);
assert.equal(batchContext.writes.length,3);
assert.equal(batchHost.historyLoads,1);
assert.ok(batchContext.writes.every(w=>w.smart_switch===true&&w.expected_before!==undefined&&w.confirm===true));
assert.ok(batchHost._smartBatch.outcomes.every(r=>r.status==='radio_verified'));
assert.ok(batchHost._smartBatch.rows.filter(r=>batchHost._smartBatch.selected.has(r.key)).every(r=>r.value==='Momentary'));
console.log('PASS: ZCL batch creates preventive backup and verifies every endpoint individually');

await batchHost.inspectSmartZclBatch(batchDevices);
batchHost._smartBatch.selected=new Set(batchHost._smartBatch.rows.filter(r=>!r.error).map(r=>r.key));
batchHost._smartBatch.mode='Toggle';
batchContext.replyStatus='unconfirmed';
batchContext.writes=[];
await batchHost.applySmartZclBatch();
assert.equal(batchContext.writes.length,1);
assert.equal(batchHost._smartBatch.outcomes[0].status,'failed');
assert.equal(batchHost._smartBatch.outcomes.length,1);
assert.equal(batchHost.historyLoads,2);
assert.equal(batchHost._smartBatch.rows[0].before,null);
assert.equal(batchHost._smartBatch.selected.has(batchHost._smartBatch.rows[0].key),false);
batchContext.replyStatus=null;
console.log('PASS: ZCL batch stops at first unconfirmed write and does not continue');

async function resetBatch(){
  batchContext.confirmPrompt=async()=>true;
  batchContext.readClusterAttribute=async(_hass,ieee,endpoint)=>batchContext.radio.get(ieee+'|'+endpoint);
  for(const key of batchContext.radio.keys())batchContext.radio.set(key,2);
  await batchHost.inspectSmartZclBatch(batchDevices);
  batchHost._smartBatch.mode='Toggle';
  batchContext.writes=[];batchContext.backup=undefined;
}
const selectAllBatch=()=>{batchHost._smartBatch.selected=new Set(batchHost._smartBatch.rows.filter(r=>!r.error).map(r=>r.key));};
await resetBatch();
await batchHost.applySmartZclBatch();
assert.equal(batchContext.writes.length,0);
assert.equal(batchContext.backup,undefined);
selectAllBatch();batchHost._smartBatch.mode='Momentary';
await batchHost.applySmartZclBatch();
assert.equal(batchContext.writes.length,0);
assert.equal(batchContext.backup,undefined);
console.log('PASS: ZCL batch never writes without explicit changed selection');

await resetBatch();selectAllBatch();
batchContext.confirmPrompt=async()=>false;
await batchHost.applySmartZclBatch();
assert.equal(batchContext.backup,undefined);
assert.equal(batchContext.writes.length,0);
assert.equal(batchHost._smartBatch.outcomes[0].status,'cancelled_before_write');
await resetBatch();selectAllBatch();
let confirms=0;
batchContext.confirmPrompt=async()=>++confirms===1;
await batchHost.applySmartZclBatch();
assert.ok(batchContext.backup);
assert.equal(batchContext.writes.length,0);
assert.equal(batchHost._smartBatch.outcomes[0].status,'cancelled_before_write');
console.log('PASS: declining either confirmation prevents writes');

await resetBatch();selectAllBatch();
let reads=0;
batchContext.readClusterAttribute=async(_hass,ieee,endpoint)=>{
  if(++reads===1)batchHost._smartBatch.cancelRequested=true;
  return batchContext.radio.get(ieee+'|'+endpoint);
};
await batchHost.applySmartZclBatch();
assert.equal(batchContext.backup,undefined);
assert.equal(batchContext.writes.length,0);
assert.equal(batchHost._smartBatch.outcomes[0].status,'cancelled_before_write');
await resetBatch();selectAllBatch();reads=0;
batchContext.readClusterAttribute=async(_hass,ieee,endpoint)=>{
  if(++reads===4)batchHost._smartBatch.cancelRequested=true;
  return batchContext.radio.get(ieee+'|'+endpoint);
};
await batchHost.applySmartZclBatch();
assert.ok(batchContext.backup);
assert.equal(batchContext.writes.length,0);
assert.equal(batchHost._smartBatch.outcomes[0].status,'cancelled_before_write');
console.log('PASS: cancellation during preflight or per-endpoint pre-read prevents radio writes');

await resetBatch();selectAllBatch();reads=0;
batchContext.readClusterAttribute=async(_hass,ieee,endpoint)=>{
  if(++reads===5)batchHost._smartBatch.cancelRequested=true;
  return batchContext.radio.get(ieee+'|'+endpoint);
};
await batchHost.applySmartZclBatch();
assert.equal(batchContext.writes.length,1);
assert.equal(batchHost._smartBatch.outcomes[0].status,'radio_verified');
assert.equal(batchHost._smartBatch.outcomes[1].status,'cancelled_before_write');
assert.equal(batchHost.historyLoads,3);
console.log('PASS: cancellation in flight verifies current write and stops before next endpoint');

await resetBatch();selectAllBatch();reads=0;
batchContext.readClusterAttribute=async(_hass,ieee,endpoint)=>{
  if(++reads===5)return 2;
  return batchContext.radio.get(ieee+'|'+endpoint);
};
await batchHost.applySmartZclBatch();
assert.equal(batchContext.writes.length,1);
assert.equal(batchHost._smartBatch.outcomes[0].status,'failed');
assert.match(batchHost._smartBatch.outcomes[0].error,/Rilettura radio finale/);
assert.equal(batchHost._smartBatch.rows[0].value,null);
assert.equal(batchHost.historyLoads,4);
assert.equal(batchHost._configBusy,false);
console.log('PASS: final readback mismatch invalidates endpoint and refreshes journal');
