import {localizeTemplate} from './cc-localization.js';
import {maintenanceCss,maintenanceAnomalies} from './cc-ui.js';
import {supportReport,downloadReport} from './cc-support.js';
import './cc-lit-advanced.js';
import { LitElement, html, nothing, unsafeCSS } from './cc-lit-runtime.js';
import { uiCss, displayText as e, menuMarkup, toggleMenu, metric, UI_VERSION, fragments ,searchField,nativeSurfaceCss,syncDetailDialog,detailClosed,finalResponsiveCss,ux3Css,mobile4Css,mobileNavCss,mobileFilterCss,mobileDetailCss,haTheme4Css,detail41Css,inventory41Css,polish41Css,polish42Css,areaDisplay,technicalLabel,durationDisplay,deviceIcon,registeredDeviceEntities,diagnosticTable,confirmPrompt,finishPrompt,promptMarkup,loadingIndicator,statusNotice,detailHeader,intervalPrompt,VisiblePoll,boundedRead} from './cc-ui.js';
import { inventory, samples, statusLabel, roleLabel, fmt } from './zcc-inventory.js';
import { fetchZhaSnapshot, requestTopologyScan, topologySignature, ZHA_API_COMPATIBILITY, fetchDeviceClusters, fetchClusterAttributes, readClusterAttribute, reconfigureZhaDevice } from './zha-adapter.js';

const HISTORY_GET = 'zigbee_control_center/history/get';
const HISTORY_MIGRATE = 'zigbee_control_center/history/migrate';
const HISTORY_APPEND = 'zigbee_control_center/history/append';
const REFRESH_INTERVAL_MS = 60_000;
const icon = name => html`<cc-icon-v320 icon="mdi:${name}"></cc-icon-v320>`;
const tone = s => s === 'online' ? 'ok' : s === 'offline' ? 'bad' : s === 'partial' ? 'warn' : 'muted';
const copy = (v, label) => v == null || v === '—' ? nothing : html`<cc-copy-v320 .value=${String(v)} .label=${label}></cc-copy-v320>`;
const group = (title, rows) => html`<cc-info-fields-v320 class="z-group-lit" .heading=${title} .fields=${rows.map(([label, value], i) => ({ id: String(i), label, value: String(value ?? '—'), copy: true }))}></cc-info-fields-v320>`;
const meter = (v, max = 255, suffix = '') => v === null || v === undefined ? '—' : html`<span class="z-meter"><span class="z-track"><i style=${`width:${Math.min(100, Math.max(0, v / max * 100))}%;background:var(--cc-${v / max < .2 ? 'error' : v / max < .4 ? 'warning' : 'success'})`}></i></span><b>${e(v)}${suffix}</b></span>`;
const expandable = (title, body, key) => html`<cc-ha-card class="cc-card z-expand"><details data-key="${key}"><summary>${e(title)}</summary>${body}</details></cc-ha-card>`;
const delay = ms => new Promise(resolve => window.setTimeout(resolve, ms));

const css = `
:host{min-height:100vh}.z-split{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:12px;align-items:start}.z-split.single{grid-template-columns:1fr}.z-split>.cc-card{margin:0}.z-groups{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:stretch}.z-group{display:block;background:var(--cc-card);border:1px solid var(--cc-border);border-radius:var(--cc-radius);padding:12px;min-width:0}.z-group dl{margin:0}.z-group dl>div{border-top:1px solid var(--cc-border);padding:7px 0;display:grid;grid-template-columns:minmax(0,1fr);gap:2px}.z-group dt{color:var(--cc-muted);font-size:12px}.z-group dd{margin:0;font-weight:500;overflow-wrap:anywhere;min-width:0}.z-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.z-head h2{margin:0}.z-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.z-device,.cc-copy{background:none;border:0;text-align:left;padding:2px;color:var(--cc-accent);min-height:24px}.cc-copy{color:var(--cc-muted);vertical-align:middle}.cc-copy cc-icon-v320{--cc-icon-size:16px}.z-table table{min-width:760px}.z-meter{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}.z-track{display:inline-block;width:36px;height:5px;background:var(--cc-border);border-radius:3px;overflow:hidden}.z-track i{display:block;height:100%}.z-meter b{font-weight:500}.z-expand summary{cursor:pointer;color:var(--cc-accent);font-weight:500}.z-expand details[open] summary{margin-bottom:12px}.z-expand pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-height:300px;overflow:auto}.z-notice{margin:8px 0;padding:10px;border:1px solid var(--cc-border);border-radius:8px}.z-alerts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px}.z-alerts .cc-card{margin:0;padding:10px;gap:4px}.z-alerts .cc-card p,.z-alerts .cc-card small{margin:0;line-height:1.35}.z-alerts .cc-card cc-ha-action{color:var(--primary-text-color);font-weight:600;justify-self:start}.z-network{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:12px}.z-network svg{width:100%;max-height:470px}.z-chart{width:100%;max-height:240px}.z-setting{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid var(--cc-border);padding:12px 0}.z-mini{font-size:12px}.z-mini th,.z-mini td{padding:7px 5px}.z-table .cc-caption{margin-top:8px}.z-tabs{overflow-x:auto;flex-wrap:nowrap}.z-tabs button{white-space:nowrap}.z-history-select{max-width:100%}.z-status-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.z-route-table{font-size:12px}.z-route-table td{white-space:nowrap}.z-test-list{display:grid;gap:7px;margin-top:12px}.z-test-row{display:grid;grid-template-columns:minmax(180px,1fr) minmax(0,2fr) auto;gap:12px;align-items:center;padding:9px 0;border-top:1px solid var(--cc-border)}.z-test-row small{color:var(--cc-muted)}.z-test-actions{display:flex;gap:8px;flex-wrap:wrap}.z-test-summary{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}.z-test-summary span{padding:5px 9px;border:1px solid var(--cc-border);border-radius:8px}@media(max-width:700px){.z-test-row{grid-template-columns:1fr auto;gap:4px}.z-test-row small{grid-column:1/-1}}
@media(max-width:1250px){.z-split{grid-template-columns:1fr}.z-groups{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:800px){.z-network{grid-template-columns:1fr}.z-groups{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:520px){.z-groups{grid-template-columns:1fr}.z-head{align-items:flex-start}.z-table table{min-width:720px}}
.zcl-cluster-card{margin:8px 0;border:1px solid var(--cc-border);border-radius:var(--cc-radius);background:var(--cc-card);overflow:hidden}
.zcl-cluster>summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px;cursor:pointer}
.zcl-cluster>summary::-webkit-details-marker{display:none}
.zcl-cluster-title{display:grid;gap:4px;min-width:0}
.zcl-cluster-title strong{overflow-wrap:anywhere}
.zcl-cluster-title small{color:var(--cc-muted)}
.zcl-disclosure{display:inline-flex;align-items:center;gap:8px;white-space:nowrap;color:var(--cc-accent);font-weight:600}
.zcl-disclosure .when-open{display:none}
.zcl-cluster[open] .zcl-disclosure .when-open{display:inline}
.zcl-cluster[open] .zcl-disclosure .when-closed{display:none}
.zcl-cluster[open] .zcl-disclosure cc-icon-v320{transform:rotate(180deg)}
.zcl-cluster-body{padding:0 14px 14px}
.zcl-attribute{display:grid;gap:12px;border-top:1px solid var(--cc-border);padding:14px 0}
.zcl-attribute__head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.zcl-attribute__head small{color:var(--cc-muted)}
.zcl-attribute__actions{display:grid;grid-template-columns:auto minmax(100px,1fr) auto;gap:8px;align-items:center}
.zcl-reporting{display:grid;grid-template-columns:repeat(3,minmax(110px,1fr)) auto;gap:8px;align-items:end}
.zcl-reporting label{display:grid;gap:5px;font-size:12px;color:var(--cc-muted);min-width:0}
.zcl-reporting input,.zcl-attribute__actions input{min-width:0;width:100%;max-width:none}
.zcl-help{font-size:12px;color:var(--cc-muted);margin:0}
@media(max-width:700px){.zcl-attribute__actions{grid-template-columns:auto minmax(0,1fr) auto}.zcl-reporting{grid-template-columns:repeat(2,minmax(0,1fr))}.zcl-reporting button{grid-column:1/-1}.zcl-disclosure{font-size:12px}}
`;

class ZCCPanel extends LitElement {
  static styles = unsafeCSS(maintenanceCss + uiCss + nativeSurfaceCss + finalResponsiveCss + css + `.z-scan-spinner{width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:z-spin 1s linear infinite}@keyframes z-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.z-scan-spinner{animation:none}}` + ux3Css + mobile4Css + mobileNavCss + mobileFilterCss + mobileDetailCss + haTheme4Css + detail41Css + inventory41Css + polish41Css + polish42Css + ` .z-priority-list{display:grid;gap:6px}.z-priority-row{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:var(--card-background-color);color:var(--primary-text-color);border:1px solid var(--divider-color);border-radius:12px;padding:10px;cursor:pointer;box-sizing:border-box;font:inherit}.z-priority-content{flex:1;min-width:0;display:grid;gap:4px}.z-priority-line{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.z-priority-line strong{font-size:14px;overflow-wrap:anywhere}.z-priority-line>span:last-child{text-align:right}.z-priority-meta{font-size:12px;color:var(--secondary-text-color);overflow-wrap:anywhere}.z-critical{color:var(--error-color)}.z-warning{color:var(--warning-color,#e5ac40)}.z-priority-row:focus-visible{outline:2px solid var(--primary-color)}.z-head cc-ha-action{border:1px solid var(--divider-color);border-radius:8px;color:var(--primary-color)} ` + `@media(min-width:601px){.cc-device-dialog .detailfooter-left details.cc-more{display:contents!important}.cc-device-dialog .cc-more>summary{display:none!important}.cc-device-dialog .cc-more>div,.cc-device-dialog .cc-more[open]>div{display:flex!important;position:static!important;flex-direction:row!important;align-items:center!important;width:auto!important;max-width:none!important;padding:0!important;border:0!important;box-shadow:none!important;background:transparent!important;gap:8px}.cc-device-dialog .detailfooter-left{flex-wrap:wrap!important}.cc-device-dialog .cc-more>div>cc-ha-action{border:1px solid var(--divider-color);border-radius:8px;min-height:44px;color:var(--primary-text-color)}}.mqtt-monitor-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important}@media(max-width:600px){.mqtt-monitor-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}`);
  static properties = Object.fromEntries([
    '_uiPrompt', 'section', 'search', 'filtersOpen', 'filter', 'area', 'roleFilter', 'selected', 'detailTab', 'historyId',
    '_busy', 'notice', 'tableSort', 'tableDesc', '_panel', '_zhaDevices', '_areas',
    '_loading', '_loadError', '_inventoryUpdated', '_topologyUpdated', '_topologyScanning',
    '_history', '_historyMeta', '_historyError', '_historyLoading',
    '_scanState', '_scanConnectionError',
  ].map(k => [k, { state: true }]).concat([['narrow', { type: Boolean, reflect: true }]]));

  constructor() {
    super();
    this.section = 'overview'; this.filtersOpen = false; this.search = ''; this.filter = ''; this.area = ''; this.roleFilter = '';
    this.selected = ''; this.detailTab = 'general'; this.historyId = ''; this._busy = false; this.notice = '';
    this.tableSort = 'name'; this.tableDesc = false; this.narrow = false;
    this._zhaDevices = null; this._areas = {}; this._loading = false; this._loadError = '';
    this._inventoryUpdated = null; this._topologyUpdated = null; this._topologyScanning = false;
    this._history = []; this._historyMeta = {}; this._historyError = ''; this._historyLoading = false;
    this._entityRegistry=new Map(); this._entityRegistryLoaded=false; this._entityRegistryLoading=null; this._configBusy=false; this._zcl=null; this._smartBatch=null; this._scanState = {}; this._scanPoll = null; this._refreshTimer = null; this._topologyTask = null; this._loadPromise = null; this._hass = null; this._panel = null;
  }

  set panel(p) { this._panel = p; }
  get panel() { return this._panel; }
  set hass(v) {
    const old = this._hass, first = !old && v;
    this._hass = v;
    const relevant = first || (this._zhaDevices || []).some(d => (d.entities || []).some(e => {
      const id=e?.entity_id||e?.id; return id && old?.states?.[id]!==v?.states?.[id];
    }));
    if (relevant) this._stateRevision=(this._stateRevision||0)+1;
    if (relevant || old?.language!==v?.language || old?.user?.is_admin!==v?.user?.is_admin) this.requestUpdate();
    if (first && this.isConnected) {this._scanLoop?.wake();this._inventoryLoop?.wake();this.loadHistory({silent:true});}
  }
  tr(it,en) { return String(this._hass?.language || "it").startsWith("it") ? it : en; }
  get hass() { return this._hass; }
  get states() { return this._hass?.states || {}; }
  get admin() { return this._hass?.user?.is_admin === true; }
  get data() {
    const key=[this._zhaDevices,this._areas,this._history,this._inventoryUpdated,this._topologyUpdated,this._stateRevision];
    if (!this._inventoryCache || key.some((v,i)=>v!==this._inventoryCache.key[i])) this._inventoryCache={key,value:inventory(this._zhaDevices,this.states,this._areas,this._history,this._inventoryUpdated||Date.now()/1000,this._topologyUpdated)};
    return this._inventoryCache.value;
  }

  connectedCallback() {
    super.connectedCallback();
    this._scanLoop=new VisiblePoll(()=>this.syncScan(),()=>this.scanActive?1000:10000);
    this._inventoryLoop=new VisiblePoll(async()=>{if(!this._hass)return true;await this.loadZhaDevices({silent:true});if(!this._historyLoaded)await this.loadHistory({silent:true});return !this._loadError;},()=>REFRESH_INTERVAL_MS);
    this._scanLoop.start();this._inventoryLoop.start();
    if(this._hass&&!document.hidden)this.loadHistory({silent:true});
  }
  disconnectedCallback() {
    finishPrompt(this,false);
    super.disconnectedCallback();
    this._scanLoop?.stop();this._inventoryLoop?.stop();if(this._zclReconfigureTimer)clearTimeout(this._zclReconfigureTimer);this._zclReconfigureUnsubscribe?.();this._zclReconfigureUnsubscribe=null;
    if (this._topologyTask) window.clearTimeout(this._topologyTask);
    this._topologyTask = null;
  }

  async loadZhaDevices({ silent = false } = {}) {
    if (!this._hass?.callWS) return;
    if (this._loadPromise) return this._loadPromise;
    this._loading = true;
    if (!silent) this.notice = 'Lettura inventario direttamente da ZHA…';
    this._loadPromise = (async () => {
      try {
        const snapshot = await boundedRead(fetchZhaSnapshot(this._hass));
        await this.loadEntityRegistry();
        if(!this.isConnected)return;
        this._zhaDevices = snapshot.devices;
        this._areas = snapshot.areas;
        this._inventoryUpdated = snapshot.fetchedAt;
        this._loadError = '';
        if (!silent) this.notice = `Inventario ZHA aggiornato: ${snapshot.devices.length} dispositivi.`;
      } catch (err) {
        this._loadError = String(err?.message || err);
        if (!silent) this.notice = `Lettura inventario ZHA non riuscita: ${this._loadError}`;
      } finally {
        this._loading = false;
        this._loadPromise = null;
        this.requestUpdate();
      }
    })();
    return this._loadPromise;
  }

  async loadHistory({ silent = false } = {}) {
    if (!this._hass?.callWS || this._historyLoading) return;
    this._historyLoading = true;
    try {
      // Read history independently of the optional legacy import, with a bounded retry cadence.
      if(this._historyMeta?.legacy_import?.status!=='completed'&&Date.now()-(this._lastMigrationAttempt||0)>300000){
        this._lastMigrationAttempt=Date.now();
        try{await boundedRead(this._hass.callWS({type:HISTORY_MIGRATE}));}catch(_){/* History remains readable. */}
      }
      const payload = await boundedRead(this._hass.callWS({ type: HISTORY_GET }));
      if(!this.isConnected)return;
      this._historyLoaded=true;
      this._history = Array.isArray(payload?.history) ? payload.history : [];
      this._historyMeta = payload?.meta || {};
      this._historyError = '';
    } catch (err) {
      this._historyError = String(err?.message || err);
      if (!silent) this.notice = `Lettura archivio storico non riuscita: ${this._historyError}`;
    } finally {
      this._historyLoading = false;
      this.requestUpdate();
    }
  }

  async appendHistorySample() {
    if (!this._hass?.callWS) return false;
    const devices = this.data.devices
      .filter(device => Number.isInteger(device.best) && device.best >= 0 && device.best <= 255)
      .map(device => ({ ieee: device.id, lqi: device.best }));
    if (!devices.length) return false;
    await this._hass.callWS({
      type: HISTORY_APPEND,
      timestamp: Date.now() / 1000,
      devices,
    });
    await this.loadHistory({ silent: true });
    return true;
  }

  get scanActive() { return !!this._scanState?.active; }
  async syncScan() {
    if (!this.admin || !this._hass?.callWS || this._syncing) return;
    this._syncing = true;
    const revision = this._scanRevision || 0;
    try {
      const state = await boundedRead(this._hass.callWS({type:'zigbee_control_center/scan/status'}),10000);
      if(!this.isConnected)return true;
      if (revision !== (this._scanRevision || 0)) return;
      this._scanConnectionError = null;
      const previous = this._scanState;
      if(JSON.stringify(previous)!==JSON.stringify(state)){this._scanState=state;}
      if (state.id && !state.active && (previous.active || previous.id !== state.id)) {
        await this.loadZhaDevices({silent:true});
        await this.loadHistory({silent:true});
        this.notice = `Scansione: ${state.status}${state.saved ? ' · storico salvato' : ''}${state.error || state.history_error ? ' · '+(state.error || state.history_error) : ''}`;
      }
      return true;
    } catch (err) { this._scanConnectionError = String(err?.message || err); return false; } finally { this._syncing = false; }
  }
  scanControls(diagnostic) {
    const state = this._scanState || {};
    if (!this.scanActive || !!state.diagnostic !== diagnostic) return nothing;
    const seconds = Math.max(0, Math.floor(state.elapsed || 0));
    const clock = `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
    return html`<span role="status">${loadingIndicator()} ${state.status === 'completed' ? 'Salvataggio storico' : 'Scansione in corso'} · ${clock}</span><cc-ha-action data-cancel-scan ?disabled=${state.status !== 'running'}>Interrompi scansione</cc-ha-action>`;
  }
  async cancelScan() {
    try { this._scanRevision = (this._scanRevision || 0) + 1; this._scanState = await this._hass.callWS({type:'zigbee_control_center/scan/cancel',job_id:this._scanState.id});  this.notice='Interruzione della scansione richiesta.'; }
    catch (err) { this.notice = String(err?.message || err); }
  }
  async scanTopology() {
    if (!this.admin || this._busy || this.scanActive || !this._hass?.callWS) return;
    if (!await confirmPrompt(this, 'Avviare la scansione radio ZHA?')) return;
    this._busy = true; this._topologyScanning = true;
    try {
      this._scanRevision = (this._scanRevision || 0) + 1;
      this._scanState = await requestTopologyScan(this._hass, false);
      this.notice = 'Scansione avviata sul server Home Assistant.';this._scanLoop?.wake();
    } catch (err) { this.notice = `Richiesta ZHA non riuscita: ${String(err?.message || err)}`; }
    finally { this._busy = false; this._topologyScanning = false; this.requestUpdate(); }
  }
  async saveCacheSnapshot() {
    if (!this.admin || this._busy || this.scanActive) return;
    this._busy = true;
    try {
      await this.loadZhaDevices({silent:true});
      if (this._loadError) throw Error(this._loadError);
      if (!await this.appendHistorySample()) throw Error('Nessun LQI valido');
      this.notice='Campione della cache ZHA salvato; non certifica una scansione radio.';
    } catch (err) { this.notice=String(err?.message || err); }
    finally { this._busy=false; this.requestUpdate(); }
  }

 async loadAnomalies(changes={}){
   if(!this.admin||this._anomalyBusy)return;
   this._anomalyBusy=true;this.requestUpdate();
   try{this._anomalies=await this._hass.callWS({type:'zigbee_control_center/anomalies',...changes});this._anomalyError='';}
   catch(e){this._anomalyError=String(e.message||e);}
   finally{this._anomalyBusy=false;this.requestUpdate();}
 }
 anomalyView(){
   return html`<cc-ha-card>${maintenanceAnomalies({state:this._anomalies,error:this._anomalyError,busy:this._anomalyBusy,language:this._hass?.language,refresh:()=>this.loadAnomalies(),configure:changes=>this.loadAnomalies(changes)})}</cc-ha-card>`;
 }
 supportSummary(){
    const state=this._scanState||{},data=this.data;
    return supportReport({integration:'zigbee',version:'1.0.0',core:this._hass?.config?.version,devices:data.devices,journal:this._configurationHistory,journalAvailable:Array.isArray(this._configurationHistory)&&!this._configurationHistoryError,inventoryError:this._loadError,journalError:this._configurationHistoryError,scanError:state.schedule_error||state.journal_error||state.status==='failed',scans:state.records,historySamples:data.history.length,scheduled:state.auto_enabled});
  }
  async downloadSupport(){
    if(!this.admin)return;
    await this.loadConfigurationHistory();
    downloadReport(this.supportSummary(),'zigbee-control-center-support.json');
  }
  diagnosticSummary(){
    const r=this.supportSummary();
    return html`<cc-ha-card class="cc-card"><h2>Centro diagnostico</h2><p class="cc-caption">Report aggregato, senza nomi, indirizzi, identificativi o testi di errore.</p>${group('Anomalie rilevate',[['Offline',r.devices.offline],['LQI non disponibile',r.devices.signal_missing],['Batterie ≤ 20%',r.devices.battery_low],['Scansioni fallite',r.scans.results.failed],['Configurazioni non confermate',r.configuration.available?r.configuration.results.unconfirmed:'Non acquisito']])}${group('Stato delle sorgenti',[['Inventario',r.errors.inventory?'Errore rilevato':'Nessun errore segnalato'],['Scansioni',r.errors.scan?'Errore rilevato':'Nessun errore segnalato'],['Storico configurazioni',r.configuration.available?'Disponibile':'Non acquisito o in errore']])}</cc-ha-card>`;
  }
  scanLog() {
    const state = this._scanState || {};
    return html`<cc-ha-card class="cc-card"><h2>${this.tr('Registro scansioni','Scan log')}</h2><p class="cc-caption">Ultima: ${e(fmt(state.records?.at(-1)?.finished))} · Prossima: ${e(fmt(state.next_run))} · ${state.auto_enabled?'Pianificatore attivo':'Pianificatore disattivato'}</p><p>${e(state.schedule_error || state.journal_error || '')}</p><div class="cc-table-wrap">${diagnosticTable(["Inizio", "Fine", "Tipo", "Esito", "Durata", "Storico"],(fragments([...(state.records || [])].reverse().map(x=>[html`${e(fmt(x.started))}`,html`${e(fmt(x.finished))}`,html`${e(x.origin)}`,html`${e(x.status)} ${e(x.error || x.history_error || '')}`,html`${x.elapsed} s`,html`${x.saved?'Salvato':'Non salvato'}`]))))}</div><p class="cc-caption">Conteggi topologia in cache nel JSON: non dimostrano che tutti i nodi abbiano risposto.</p></cc-ha-card>`;
  }

  chart(data, id) { const values=new Map(samples(data.history,id).map(p=>[p.t,p.v]));const points=data.history.map(p=>({t:Number(p.t),v:values.get(Number(p.t))??null}));return html`<cc-history-v320 .points=${points} .gap=${Math.max(7200,120*(this._scanState.interval_minutes||60))} .unit=${'LQI'} .min=${0} .max=${255}></cc-history-v320>`; }
  linksTable(links, key, data) {
    return links.length ? html`<div class="cc-table-wrap">${diagnosticTable(["Dispositivo", "LQI", "Relazione"],(fragments(links.map(l => [html`${e(data.byId.get(l[key])?.name || l[key])}`,html`${meter(l.lqi)}`,html`${e(technicalLabel(l.relationship,this._hass?.language))}`]))))}</div>` : html`<p class="cc-caption">Nessun dato rilevato da ZHA.</p>`;
  }


 async loadEntityRegistry(force=false) {
   if(!this.admin||!this._hass?.callWS)return;
   if(this._entityRegistryLoading)return this._entityRegistryLoading;
   if(this._entityRegistryLoaded&&!force)return;
   this._entityRegistryLoading=(async()=>{try{const entries=await this._hass.callWS({type:'config/entity_registry/list'});this._entityRegistry=new Map((Array.isArray(entries)?entries:[]).map(x=>[x.entity_id,x]));this._entityRegistryLoaded=true;}catch(_err){this._entityRegistry=new Map();this._entityRegistryLoaded=false;}finally{this._entityRegistryLoading=null;this.requestUpdate();}})();
   return this._entityRegistryLoading;
 }
 configurationEntities(d) {
   return (d.entities||[]).map(e=>{const id=e.id||e.entity_id;const state=this.states[id];const registry=this._entityRegistry.get(id);return {id,state,registry};})
     .filter(x=>x.id&&['number','select','switch'].includes(x.id.split('.')[0])&&(x.registry?.entity_category==='config'||x.registry?.entity_category==='configuration'||x.state?.attributes?.entity_category==='config'||x.state?.attributes?.entity_category==='configuration'))
     .map(({id,state,registry})=>({id,state,registry}));
 }
 async applyConfiguration(d,id,value) {
   if(!this.admin||this._configBusy||d.status==='offline'||!this.configurationEntities(d).some(x=>x.id===id))return;
   if(!await confirmPrompt(this,'Modificare '+id+' su '+d.name+'?'))return;
   this._configBusy=true;this.requestUpdate();
   try{const r=await this._hass.callWS({type:'zigbee_control_center/configuration_entity',entity_id:id,value:String(value),confirm:true});this.notice=r.status==='state_verified'?'Stato Home Assistant verificato; conferma radio non garantita.':'Modifica non confermata.';}
   catch(e){this.notice=String(e.message||e);}
   finally{this._configBusy=false;this.requestUpdate();}
 }
 async loadConfigurationHistory(){
   try{this._configurationHistory=await this._hass.callWS({type:'zigbee_control_center/configuration_history'});this._configurationHistoryError='';}
   catch(e){this._configurationHistoryError=String(e.message||e);}
   this.requestUpdate();
 }
 async restoreConfigurationEvent(e){
   if(!this.admin||this._configBusy||!((e.kind==='entity'&&e.status==='state_verified')||(e.kind==='attribute'&&e.status==='radio_verified')||(e.kind==='reporting'&&e.status==='reporting_verified'&&e.before!=null)))return;
   if(!await confirmPrompt(this,'Ripristinare '+(e.entity_id||e.name)+' da '+JSON.stringify(e.after)+' a '+JSON.stringify(e.before)+'?'))return;
   this._configBusy=true;this.requestUpdate();
   try{
     const payload=e.kind==='reporting'?{type:'zigbee_control_center/configure_reporting',ieee:e.ieee,endpoint_id:e.endpoint_id,cluster_id:e.cluster_id,cluster_type:e.cluster_type,attribute_id:e.attribute_id,min_interval:e.before.min,max_interval:e.before.max,reportable_change:e.before.change}:e.kind==='entity'?{type:'zigbee_control_center/configuration_entity',entity_id:e.entity_id,value:e.before}:{type:'zigbee_control_center/configuration_attribute',ieee:e.ieee,endpoint_id:e.endpoint_id,cluster_id:e.cluster_id,cluster_type:e.cluster_type,attribute_id:e.attribute_id,value:e.before};
     const r=await this._hass.callWS({...payload,confirm:true,restore_id:e.id});
     this.notice=r.journal_status==='reporting_verified'?'Reporting ripristinato e verificato via radio.':r.status==='radio_verified'?'Valore ripristinato e verificato via radio.':r.status==='state_verified'?'Stato Home Assistant ripristinato; conferma radio non garantita.':'Ripristino non confermato.';
   }catch(err){this.notice=String(err.message||err);}
   finally{this._configBusy=false;await this.loadConfigurationHistory();}
 }
 configurationHistoryView(){
   const rows=this._configurationHistory||[],fmtValue=v=>v==null?'—':typeof v==='object'?JSON.stringify(v):String(v);
   return html`<cc-ha-card class="cc-card"><h2>Storico configurazioni</h2><p class="cc-caption">Ultime 500 operazioni registrate dal backend. La conferma dello stato Home Assistant non equivale a una conferma radio. Il reporting non è ripristinabile se il valore precedente non è noto.</p><cc-ha-action @click=${()=>this.loadConfigurationHistory()}>Aggiorna storico</cc-ha-action>${this._configurationHistoryError?html`<p class="bad">${this._configurationHistoryError}</p>`:nothing}${rows.map(e=>html`<div class="z-setting"><div><strong>${e.name||e.ieee} · ${e.entity_id||((e.kind==='attribute'?'Attributo ZCL ':'Reporting ')+e.cluster_id+'/'+e.attribute_id)}</strong><p>${new Date(e.time*1000).toLocaleString()} · Prima: ${fmtValue(e.before)} · Richiesto: ${fmtValue(e.requested)} · Dopo: ${fmtValue(e.after)}</p><small>${({state_verified:'Stato HA verificato',radio_verified:'Valore radio verificato',reporting_verified:'Reporting riletto e verificato',acknowledged:'Conferma ZCL ricevuta',pending:'In corso o interrotto',unconfirmed:'Non confermato'})[e.status]||e.status}</small></div>${(e.kind==='entity'&&e.status==='state_verified'||e.kind==='attribute'&&e.status==='radio_verified'||e.kind==='reporting'&&e.status==='reporting_verified'&&e.before!=null)?html`<cc-ha-action ?disabled=${this._configBusy||!this.admin} @click=${()=>this.restoreConfigurationEvent(e)}>Ripristina</cc-ha-action>`:nothing}</div>`)}${!rows.length?html`<p>Nessuna operazione registrata. Premi Aggiorna storico.</p>`:nothing}</cc-ha-card>`;
 }
 async loadClusters(d) {
   this._zclOpen=null;
   const token={id:d.id,loading:true,clusters:[],attributes:[],values:{}};this._zcl=token;this.requestUpdate();
   try{const clusters=await fetchDeviceClusters(this._hass,d.id);if(this._zcl!==token)return;this._zcl={...token,loading:false,clusters};}
   catch(e){if(this._zcl===token)this._zcl={...token,loading:false,error:String(e.message||e)};}
   this.requestUpdate();
 }
 async loadAttributes(d,c) {
   const previous=this._zcl?.id===d.id?this._zcl:{};
   const token={...previous,id:d.id,cluster:c,loading:true,attributes:[],values:{},error:null,success:null,reading:null};this._zcl=token;this.requestUpdate();
   try{const attributes=await fetchClusterAttributes(this._hass,d.id,c.endpoint_id,c.id,c.type);if(this._zcl!==token)return;this._zcl={...token,loading:false,attributes};}
   catch(e){if(this._zcl===token)this._zcl={...token,loading:false,error:String(e.message||e)};}
   this.requestUpdate();
 }
 async readZclAttribute(d,c,a) {
   if(!this.admin||this._configBusy)return;
   const key=String(a.id);this._configBusy=true;this._zcl={...this._zcl,reading:key};this.requestUpdate();
   try{const value=await readClusterAttribute(this._hass,d.id,c.endpoint_id,c.id,c.type,a.id);if(value==null||value==='None')throw new Error('ZHA non ha restituito un valore: il dispositivo potrebbe essere addormentato o non raggiungibile.');this._zcl={...this._zcl,values:{...(this._zcl.values||{}),[key]:String(value)},error:null};}
   catch(e){this._zcl={...this._zcl,error:String(e.message||e)};}
   finally{this._configBusy=false;this._zcl={...this._zcl,reading:null};this.requestUpdate();}
 }
 async writeZclAttribute(d,c,a,raw) {
   if(!this.admin||this._configBusy||d.status==='offline')return;
   const value=Number(raw);if(String(raw).trim()===''||!Number.isSafeInteger(value)){this.notice='Errore: questo editor supporta solo valori interi. Verifica il tipo ZCL prima di scrivere.';this.requestUpdate();return;}
   if(!await confirmPrompt(this, 'Scrivere il valore '+value+' nell’attributo '+(a.name||a.id)+' del dispositivo '+d.name+'?'))return;
   this._configBusy=true;this.requestUpdate();
   try{
     const result=await this._hass.callWS({type:'zigbee_control_center/configuration_attribute',ieee:d.id,endpoint_id:Number(c.endpoint_id),cluster_id:Number(c.id),cluster_type:c.type,attribute_id:Number(a.id),value,confirm:true});
     const verified=result.after;
     if(result.status!=='radio_verified')throw new Error('Scrittura non confermata dalla rilettura radio.');
     if(String(verified)!==String(value))throw new Error('Scrittura inviata, ma la rilettura non coincide. Valore letto: '+String(verified));
     this._zcl={...this._zcl,values:{...(this._zcl.values||{}),[String(a.id)]:String(verified)},error:null,success:'Attributo scritto e verificato.'};
   }catch(e){this._zcl={...this._zcl,error:String(e.message||e)};}
   finally{this._configBusy=false;this.requestUpdate();}
 }
 async readReportingZcl(d,c,a,row){
   if(!this.admin||this._configBusy)return;
   this._configBusy=true;this.requestUpdate();
   try{
     const r=await this._hass.callWS({type:'zigbee_control_center/read_reporting',ieee:d.id,endpoint_id:Number(c.endpoint_id),cluster_id:Number(c.id),cluster_type:c.type,attribute_id:Number(a.id)});
     row.querySelector('[data-report-min]').value=String(r.min);
     row.querySelector('[data-report-max]').value=String(r.max);
     row.querySelector('[data-report-change]').value=String(r.change);
     this._zcl={...this._zcl,success:'Reporting letto dal dispositivo.',error:null};
   }catch(e){this._zcl={...this._zcl,error:String(e.message||e)};}
   finally{this._configBusy=false;this.requestUpdate();}
 }
 async configureReportingZcl(d,c,a,minRaw,maxRaw,changeRaw) {
   if(!this.admin||this._configBusy||d.status==='offline')return;
   const min=Number(minRaw),max=Number(maxRaw),change=Number(changeRaw);
   if([minRaw,maxRaw,changeRaw].some(v=>String(v).trim()==='')||!Number.isInteger(min)||!Number.isInteger(max)||!Number.isInteger(change)||min<0||max<min||max>65535||change<0||change>4294967295){this.notice='Errore: valori reporting non validi. Min/max: 0–65535 secondi; variazione: 0–4294967295.';this.requestUpdate();return;}
   if(!await confirmPrompt(this, 'Configurare il reporting ZCL per '+(a.name||a.id)+' su '+d.name+'?'))return;
   this._configBusy=true;this.requestUpdate();
   try{
     const result=await this._hass.callWS({type:'zigbee_control_center/configure_reporting',ieee:d.id,endpoint_id:c.endpoint_id,cluster_id:c.id,cluster_type:c.type,attribute_id:a.id,min_interval:min,max_interval:max,reportable_change:change,confirm:true});
     if(!result.success)throw new Error('ZCL status: '+result.status);
     this._zcl={...this._zcl,reporting:[...(this._zcl.reporting||[]),{cluster:c.name||String(c.id),cluster_id:c.id,attributes:[{id:a.id,name:a.name,min,max,change,status:result.status}]}],success:result.journal_status==='reporting_verified'?'Reporting riletto e verificato.':result.journal_status==='acknowledged'?'Conferma ZCL ricevuta, rilettura non disponibile.':'Rilettura differente dal valore richiesto.',error:null};
   }catch(e){this._zcl={...this._zcl,error:String(e.message||e)};}
   finally{this._configBusy=false;this.requestUpdate();}
 }
 async reconfigureZha(d) {
   if(!this.admin||this._configBusy||d.status==='offline')return;
   if(!await confirmPrompt(this, 'Richiedere a ZHA una nuova intervista e riconfigurazione del dispositivo '+d.name+'?'))return;
   this._configBusy=true;this._zcl={...this._zcl,reconfigure:'Avvio riconfigurazione ZHA…',reporting:[]};this.requestUpdate();
   let unsubscribe=null,finished=false;
   const finish=()=>{finished=true;if(this._zclReconfigureTimer){clearTimeout(this._zclReconfigureTimer);this._zclReconfigureTimer=null;}if(unsubscribe){unsubscribe();unsubscribe=null;}this._zclReconfigureUnsubscribe=null;if(this._zcl?.id===d.id){this._zcl={...this._zcl,reconfigure:'Riconfigurazione completata da ZHA.'};this.requestUpdate();}};
   try{
     unsubscribe=await reconfigureZhaDevice(this._hass,d.id,message=>{
       if(this._zcl?.id!==d.id)return;
       if(message?.type==='zha_channel_configure_reporting'){
         const item=message.zha_channel_msg_data||{};
         const attrs=Array.isArray(item.attributes)?item.attributes:[];
         this._zcl={...this._zcl,reporting:[...(this._zcl.reporting||[]),{cluster:item.cluster_name||String(item.cluster_id),cluster_id:item.cluster_id,attributes:attrs}]};
       }else if(message?.type==='zha_channel_bind'){
         const item=message.zha_channel_msg_data||{};
         this._zcl={...this._zcl,reporting:[...(this._zcl.reporting||[]),{cluster:item.cluster_name||String(item.cluster_id),cluster_id:item.cluster_id,bindSuccess:item.success}]};
       }else if(message?.type==='zha_channel_cfg_done'){finish();return;}
       this.requestUpdate();
     });
     if(finished&&unsubscribe){unsubscribe();unsubscribe=null;}
     if(!finished){this._zcl={...this._zcl,reconfigure:'Riconfigurazione avviata. Attendo gli esiti di binding e reporting…'};this._zclReconfigureUnsubscribe=unsubscribe;
     if(this._zclReconfigureTimer)clearTimeout(this._zclReconfigureTimer);
     this._zclReconfigureTimer=setTimeout(()=>{if(this._zcl?.id===d.id&&this._zcl.reconfigure?.includes('Attendo')){this._zcl={...this._zcl,reconfigure:'Timeout: ZHA non ha comunicato il completamento. Il dispositivo potrebbe essere addormentato o fuori portata.'};this._zclReconfigureUnsubscribe?.();this._zclReconfigureUnsubscribe=null;this.requestUpdate();}},120000);}
   }catch(e){this._zcl={...this._zcl,error:String(e.message||e)};this._zclReconfigureUnsubscribe?.();this._zclReconfigureUnsubscribe=null;}
   finally{this._configBusy=false;this.requestUpdate();}
 }

 zclView(d) {
   const z=this._zcl?.id===d.id?this._zcl:{};
   const c=z.cluster;
   const isSelected=cluster=>Boolean(c&&String(c.id)===String(cluster.id)&&String(c.endpoint_id)===String(cluster.endpoint_id)&&String(c.type)===String(cluster.type));
   const attributeView=a=>{
     const current=z.values?.[String(a.id)];
     return html`<section class="zcl-attribute">
      <div class="zcl-attribute__head">
       <div><strong>${a.name||'Attributo'}</strong><br><small>ID ${a.id} · Valore: ${current??'non letto'}</small></div>
      </div>
      <div class="zcl-attribute__actions">
       <button ?disabled=${this._configBusy||!this.admin} @click=${()=>this.readZclAttribute(d,c,a)}>${z.reading===String(a.id)?'Lettura…':'Leggi valore'}</button>
       <input type="number" step="1" aria-label=${'Nuovo valore '+(a.name||a.id)} .value=${current??''} data-zcl-attribute=${a.id} ?disabled=${this._configBusy||!this.admin||d.status==='offline'}>
       <button ?disabled=${this._configBusy||!this.admin||d.status==='offline'} @click=${ev=>{const row=ev.currentTarget.closest('.zcl-attribute');this.writeZclAttribute(d,c,a,row.querySelector('[data-zcl-attribute]').value);}}>Scrivi</button>
      </div>
      ${c.type==='in'?html`
       <div class="zcl-reporting">
        <button ?disabled=${this._configBusy||!this.admin||d.status==='offline'} @click=${ev=>this.readReportingZcl(d,c,a,ev.currentTarget.closest('.zcl-attribute'))}>Leggi reporting</button>
        <label>Minimo (secondi)<input type="number" min="0" max="65535" step="1" data-report-min ?disabled=${this._configBusy||!this.admin||d.status==='offline'}></label>
        <label>Massimo (secondi)<input type="number" min="0" max="65535" step="1" data-report-max ?disabled=${this._configBusy||!this.admin||d.status==='offline'}></label>
        <label>Variazione<input type="number" min="0" max="4294967295" step="1" data-report-change ?disabled=${this._configBusy||!this.admin||d.status==='offline'}></label>
        <button ?disabled=${this._configBusy||!this.admin||d.status==='offline'} @click=${ev=>{const row=ev.currentTarget.closest('.zcl-attribute');this.configureReportingZcl(d,c,a,row.querySelector('[data-report-min]').value,row.querySelector('[data-report-max]').value,row.querySelector('[data-report-change]').value);}}>Configura reporting</button>
       </div>
       <p class="zcl-help">Minimo e massimo sono espressi in secondi. La variazione usa l’unità dell’attributo; per valori discreti inserire 0.</p>
      `:html`<p class="zcl-help">Reporting personalizzato non disponibile: questo è un cluster di uscita (out).</p>`}
     </section>`;
   };
   return html`<cc-ha-card class="cc-card">
    <div class="z-head"><h2>Attributi ZCL e reporting</h2><span class="cc-caption">${(z.clusters||[]).length} cluster rilevati</span></div>
    <p class="cc-caption">Apri un cluster per visualizzare i suoi attributi. Ogni pannello può essere aperto o chiuso selezionando la relativa intestazione. La scrittura richiede uno stack ZHA compatibile, salva il valore letto via radio e verifica il risultato con una nuova lettura. Per i dispositivi a batteria può essere necessario risvegliarli prima dell’operazione.</p>
    <div class="z-actions">
     <button ?disabled=${!this.admin||z.loading||this._configBusy} @click=${()=>this.loadClusters(d)}>Rileva cluster</button>
     <button ?disabled=${!this.admin||this._configBusy||d.status==='offline'} @click=${()=>this.reconfigureZha(d)}>Riconfigura ZHA / reporting standard</button>
    </div>
    ${z.loading&&!z.clusters?.length?html`<p class="cc-caption">Rilevamento cluster in corso…</p>`:nothing}
    ${z.error&&!c?html`<p class="bad">${z.error}</p>`:nothing}
    ${z.success?html`<p class="ok">${z.success}</p>`:nothing}
    ${z.reconfigure?html`<p>${z.reconfigure}</p>`:nothing}
    ${(z.reporting||[]).map(report=>html`<div class="z-setting"><strong>${report.cluster} · ${report.cluster_id}</strong><span>${report.bindSuccess===false?'Binding non riuscito':report.attributes?.length?report.attributes.map(a=>(a.name||a.id)+': '+(a.status||'esito ricevuto')+' · min '+(a.min??'—')+' · max '+(a.max??'—')+' · change '+(a.change??'—')).join(' | '):'Binding completato'}</span></div>`)}
    <div class="zcl-clusters">
     ${(z.clusters||[]).map(cluster=>{
       const key=String(cluster.endpoint_id)+':'+String(cluster.id)+':'+String(cluster.type);
       const selected=isSelected(cluster);
       return html`<div class="zcl-cluster-card">
        <details class="zcl-cluster" data-key=${key} ?open=${this._zclOpen===key} @toggle=${ev=>{
          if(ev.currentTarget.open){
            this._zclOpen=key;
            if(!selected)this.loadAttributes(d,cluster);
          }else if(this._zclOpen===key){
            this._zclOpen=null;
            this.requestUpdate();
          }
        }}>
         <summary>
          <span class="zcl-cluster-title"><strong>${cluster.name||'Cluster'}</strong><small>Cluster ID ${cluster.id} · Endpoint ${cluster.endpoint_id} · ${cluster.type==='in'?'Ingresso (in)':'Uscita (out)'}</small></span>
          <span class="zcl-disclosure"><span class="when-closed">Apri dettagli</span><span class="when-open">Chiudi dettagli</span>${icon('chevron-down')}</span>
         </summary>
         <div class="zcl-cluster-body">
          ${!selected?html`<p class="cc-caption">Apri il pannello per caricare gli attributi da ZHA.</p>`:nothing}
          ${selected&&z.loading?html`<p class="cc-caption">Caricamento attributi del cluster…</p>`:nothing}
          ${selected&&z.error?html`<p class="bad">${z.error}</p>`:nothing}
          ${selected&&!z.loading&&!z.error&&z.attributes?.length?z.attributes.map(attributeView):nothing}
          ${selected&&!z.loading&&!z.error&&!z.attributes?.length?html`<p class="cc-caption">ZHA non ha restituito attributi per questo cluster.</p>`:nothing}
         </div>
        </details>
       </div>`;
     })}
    </div>
    ${!z.loading&&!(z.clusters||[]).length?html`<p class="cc-caption">Nessun cluster caricato. Seleziona “Rileva cluster” per interrogare ZHA.</p>`:nothing}
    <p class="cc-caption">Direzione cluster: <b>Ingresso (in)</b> = il dispositivo espone il cluster; <b>Uscita (out)</b> = il dispositivo utilizza il cluster per inviare comandi. Il reporting personalizzato è proposto solo per i cluster di ingresso.</p>
   </cc-ha-card>`;
 }

 // Recognize exact native translation keys; do not infer capabilities from names.
 smartConfigurationLabel(item) {
   const key=item.registry?.translation_key;
   const labels={
     power_on_state:['Stato dopo blackout','Power-on behavior'],
     power_on_behavior:['Stato dopo blackout','Power-on behavior'],
     startup_behavior:['Stato dopo blackout','Power-on behavior'],
     start_up_on_off:['Stato dopo blackout','Power-on behavior'],
     external_switch_type:['Tipo interruttore esterno','External switch type'],
     external_trigger_mode:['Modalità comando esterno','External trigger mode'],
     detach_relay:['Separazione comando e relè','Detach relay'],
     child_lock:['Blocco comandi fisici','Child lock'],
     backlight_mode:['Retroilluminazione','Backlight mode'],
     backlight:['Retroilluminazione','Backlight'],
     turbo_mode:['Modalità Turbo','Turbo mode'],
     network_led:['LED di rete','Network LED'],
     indicator_mode:['Modalità indicatore','Indicator mode']
   };
   const pair=typeof key==='string'&&Object.hasOwn(labels,key)?labels[key]:null;
   return pair?this.tr(...pair):null;
 }
 configurationRow(d,item,label) {
   const {id,state,registry}=item, domain=id.split('.')[0],a=state?.attributes||{};
   const options=domain==='select'?(Array.isArray(a.options)?a.options:[]):['off','on'];
   const valid=domain==='number'?Number.isFinite(Number(a.min))&&Number.isFinite(Number(a.max))&&Number(a.step)>0:options.includes(state?.state);
   const disabled=!this.admin||this._configBusy||d.status==='offline'||!state||['unknown','unavailable'].includes(state.state)||Boolean(registry?.disabled_by)||!valid;
   return html`<div class="z-setting"><div><strong>${label||a.friendly_name||id}</strong><p>${state?.state??'—'} ${a.unit_of_measurement||''}</p></div><div class="z-actions">${domain==='number'?html`<input aria-label=${id} type="number" min=${a.min} max=${a.max} step=${a.step} .value=${state?.state||''} ?disabled=${disabled}>`:html`<select aria-label=${id} .value=${state?.state||''} ?disabled=${disabled}>${options.map(v=>html`<option value=${v}>${v}</option>`)}</select>`}<button ?disabled=${disabled} @click=${ev=>this.applyConfiguration(d,id,ev.currentTarget.parentElement.querySelector('input,select').value)}>${this.tr('Applica','Apply')}</button></div></div>`;
 }
 async detectSmartZcl(d) {
   if(!this.admin||this._configBusy||d.manufacturer!=='_TZ3000_m8f3z8ju'||d.model!=='TS000F')return;
   const token={id:d.id,loading:true,rows:[]};this._smartZcl=token;this.requestUpdate();
   try{
     const clusters=await fetchDeviceClusters(this._hass,d.id);
     const rows=[];
     for(const c of clusters.filter(c=>c.id===0xE001&&c.type==='in')){
       const attrs=await fetchClusterAttributes(this._hass,d.id,c.endpoint_id,c.id,c.type);
       if(attrs.some(a=>a.id===0xD030&&a.name==='external_switch_type'))rows.push({endpoint:c.endpoint_id});
     }
     if(this._smartZcl===token)this._smartZcl={id:d.id,rows,loading:false};
   }catch(e){if(this._smartZcl===token)this._smartZcl={id:d.id,rows:[],loading:false,error:String(e.message||e)};}
   finally{this.requestUpdate();}
 }
 async readSmartZcl(d,endpoint) {
   const z=this._smartZcl;
   if(!this.admin||this._configBusy||d.status==='offline'||d.manufacturer!=='_TZ3000_m8f3z8ju'||d.model!=='TS000F'||z?.id!==d.id||z.loading||!z.rows.some(r=>r.endpoint===endpoint))return;
   this._configBusy=true;this.requestUpdate();
   let result;
   try{
     const raw=await readClusterAttribute(this._hass,d.id,endpoint,0xE001,'in',0xD030);
     const modes=['Toggle','State','Momentary'];
     const value=typeof raw==='number'&&Number.isInteger(raw)?modes[raw]:modes.find(m=>raw===m||raw==='ExternalSwitchType.'+m);
     result=value?{value,error:null}:{value:null,error:this.tr('Valore non riconosciuto o non disponibile','Unrecognized or unavailable value')};
   }catch(e){result={value:null,error:String(e.message||e)};}
   finally{
     if(this._smartZcl===z)this._smartZcl={...z,rows:z.rows.map(r=>r.endpoint===endpoint?{...r,...result}:r)};
     this._configBusy=false;this.requestUpdate();
   }
 }
 async writeSmartZcl(d,endpoint,mode) {
   const z=this._smartZcl, modes=['Toggle','State','Momentary'];
   const row=z?.id===d.id&&!z.loading?z.rows.find(r=>r.endpoint===endpoint):null;
   const before=modes.indexOf(row?.value), value=modes.indexOf(mode);
   if(!this.admin||this._configBusy||d.status!=='online'||d.manufacturer!=='_TZ3000_m8f3z8ju'||d.model!=='TS000F'||!row||row.error||before<0||value<0||value===before)return;
   this._configBusy=true;this.requestUpdate();
   let result;
   try{
     if(!await confirmPrompt(this,this.tr('Modificare il tipo di comando fisico','Change physical switch type')+' · '+d.name+' · EP '+endpoint+': '+row.value+' → '+mode+'?'))return;
     if(this._smartZcl!==z||!this.admin)return;
     const reply=await this._hass.callWS({type:'zigbee_control_center/configuration_attribute',ieee:d.id,endpoint_id:endpoint,cluster_id:0xE001,cluster_type:'in',attribute_id:0xD030,value,expected_before:before,smart_switch:true,confirm:true});
     if(reply?.status!=='radio_verified'||reply.after!==value)throw new Error(this.tr('Scrittura non verificata: rileggere il valore','Write not verified: read value again'));
     result={value:mode,error:null};
     this.notice=this.tr('Attributo scritto e verificato via radio.','Attribute written and verified over radio.');
   }catch(e){result={value:null,error:String(e.message||e)};this.notice=result.error;}
   finally{
     if(result&&this._smartZcl===z)this._smartZcl={...z,rows:z.rows.map(r=>r.endpoint===endpoint?{...r,...result}:r)};
     this._configBusy=false;this.requestUpdate();
   }
 }
 async inspectSmartZclBatch(devices) {
   if(!this.admin||this._configBusy)return;
   this._configBusy=true;
   this._smartBatch={loading:true,applying:false,rows:[],selected:new Set(),mode:'Toggle',outcomes:[],skipped:0};
   this.requestUpdate();
   const rows=[];let skipped=0;const modes=['Toggle','State','Momentary'];
   try{
     for(const d of devices.filter(x=>x.manufacturer==='_TZ3000_m8f3z8ju'&&x.model==='TS000F')){
       if(d.status!=='online'){skipped++;continue;}
       try{
         const clusters=await fetchDeviceClusters(this._hass,d.id);
         for(const c of clusters.filter(x=>x.id===0xE001&&x.type==='in'&&Number.isInteger(x.endpoint_id)&&x.endpoint_id>=1&&x.endpoint_id<=240)){
           try{
             const attrs=await fetchClusterAttributes(this._hass,d.id,c.endpoint_id,c.id,c.type);
             if(!attrs.some(a=>a.id===0xD030&&a.name==='external_switch_type'))continue;
             const raw=await readClusterAttribute(this._hass,d.id,c.endpoint_id,0xE001,'in',0xD030);
             const value=typeof raw==='number'&&Number.isInteger(raw)?modes[raw]:modes.find(m=>raw===m||raw==='ExternalSwitchType.'+m);
             if(!value)throw new Error('Unrecognized radio value');
             rows.push({key:d.id+'|'+c.endpoint_id,ieee:d.id,device:d.name,manufacturer:d.manufacturer,model:d.model,endpoint:c.endpoint_id,value,before:modes.indexOf(value),error:null});
           }catch(e){rows.push({key:d.id+'|'+c.endpoint_id,ieee:d.id,device:d.name,manufacturer:d.manufacturer,model:d.model,endpoint:c.endpoint_id,value:null,before:null,error:String(e.message||e)});skipped++;}
         }
       }catch(e){skipped++;}
     }
     this._smartBatch={loading:false,applying:false,rows,selected:new Set(),mode:'Toggle',outcomes:[],skipped};
     this.notice=this.tr('Endpoint ZCL compatibili analizzati: ','Compatible ZCL endpoints inspected: ')+rows.length+' · '+this.tr('Non disponibili: ','Unavailable: ')+skipped;
   }catch(e){
     this._smartBatch={loading:false,applying:false,rows,selected:new Set(),mode:'Toggle',outcomes:[],skipped,error:String(e.message||e)};
     this.notice=String(e.message||e);
   }finally{this._configBusy=false;this.requestUpdate();}
 }
 async applySmartZclBatch() {
   const batch=this._smartBatch,modes=['Toggle','State','Momentary'];
   if(!this.admin||this._configBusy||!batch||batch.loading||batch.applying||!modes.includes(batch.mode))return;
   const value=modes.indexOf(batch.mode);
   const targets=batch.rows.filter(r=>batch.selected?.has(r.key)&&!r.error&&Number.isInteger(r.before)&&r.before>=0&&r.before<=2&&r.before!==value);
   if(!targets.length||new Set(targets.map(r=>r.key)).size!==targets.length||targets.some(r=>r.manufacturer!=='_TZ3000_m8f3z8ju'||r.model!=='TS000F'))return;
   this._configBusy=true;batch.applying=true;batch.cancelRequested=false;batch.outcomes=[];this.requestUpdate();
   const outcomes=batch.outcomes;let writeAttempted=false;
   const invalidate=(row,error)=>{row.value=null;row.before=null;row.error=String(error.message||error);batch.selected.delete(row.key);};
   const cancelled=row=>{outcomes.push({key:row?.key,device:row?.device,endpoint:row?.endpoint,status:'cancelled_before_write'});this.notice=this.tr('Batch annullato; nessuna ulteriore scrittura.','Batch cancelled; no further writes.');this.requestUpdate();};
   try{
     if(!await confirmPrompt(this,this.tr('Applicare ','Apply ')+batch.mode+this.tr(' a ',' to ')+targets.length+this.tr(' endpoint TS000F? Verrà creato un backup preventivo e ogni scrittura sarà verificata via radio.',' TS000F endpoints? A preventive backup will be created and every write verified over radio.'))){cancelled(targets[0]);return;}
     const backupEntries=[];
     for(const row of targets){
       if(batch.cancelRequested){cancelled(row);return;}
       try{
         const raw=await readClusterAttribute(this._hass,row.ieee,row.endpoint,0xE001,'in',0xD030);
         const live=typeof raw==='number'&&Number.isInteger(raw)?modes[raw]:modes.find(m=>raw===m||raw==='ExternalSwitchType.'+m);
         if(!live||modes.indexOf(live)!==row.before)throw new Error(this.tr('Anteprima non più valida per ','Preview is stale for ')+row.device+' · EP '+row.endpoint+'. '+this.tr('Nessuna scrittura eseguita.','No writes were made.'));
       }catch(e){invalidate(row,e);throw e;}
       if(batch.cancelRequested){cancelled(row);return;}
       backupEntries.push({device:row.ieee,manufacturer:row.manufacturer,model:row.model,endpoint:row.endpoint,cluster:0xE001,cluster_type:'in',attribute:0xD030,value:row.before,source:'zha_attribute_read',read_at:new Date().toISOString()});
     }
     downloadReport({schema:'zcc-smart-zcl-configuration',version:1,created:new Date().toISOString(),entries:backupEntries,skipped:[]},'zigbee-smart-zcl-pre-batch-backup.json');
     if(!await confirmPrompt(this,this.tr('Il download del backup è stato avviato. Verifica di aver salvato il file prima di autorizzare le scritture radio. Continuare?','The backup download has started. Verify that you saved the file before authorizing radio writes. Continue?'))){cancelled(targets[0]);return;}
     for(const row of targets){
       if(batch.cancelRequested){cancelled(row);break;}
       try{
         const raw=await readClusterAttribute(this._hass,row.ieee,row.endpoint,0xE001,'in',0xD030);
         const live=typeof raw==='number'&&Number.isInteger(raw)?modes[raw]:modes.find(m=>raw===m||raw==='ExternalSwitchType.'+m);
         if(!live||modes.indexOf(live)!==row.before)throw new Error(this.tr('Valore cambiato dopo il backup; batch interrotto.','Value changed after backup; batch stopped.'));
         if(batch.cancelRequested){cancelled(row);break;}
         writeAttempted=true;
         const reply=await this._hass.callWS({type:'zigbee_control_center/configuration_attribute',ieee:row.ieee,endpoint_id:row.endpoint,cluster_id:0xE001,cluster_type:'in',attribute_id:0xD030,value,expected_before:row.before,smart_switch:true,confirm:true});
         if(reply?.status!=='radio_verified'||reply.after!==value)throw new Error(this.tr('Scrittura non verificata dal backend.','Backend did not verify the write.'));
         const afterRaw=await readClusterAttribute(this._hass,row.ieee,row.endpoint,0xE001,'in',0xD030);
         const after=typeof afterRaw==='number'&&Number.isInteger(afterRaw)?modes[afterRaw]:modes.find(m=>afterRaw===m||afterRaw==='ExternalSwitchType.'+m);
         if(after!==batch.mode)throw new Error(this.tr('Rilettura radio finale non corrispondente.','Final radio readback does not match.'));
         outcomes.push({key:row.key,device:row.device,endpoint:row.endpoint,status:'radio_verified',value:batch.mode});
         row.value=batch.mode;row.before=value;this.requestUpdate();
       }catch(e){invalidate(row,e);outcomes.push({key:row.key,device:row.device,endpoint:row.endpoint,status:'failed',error:String(e.message||e)});this.requestUpdate();break;}
     }
     this.notice=this.tr('Batch ZCL terminato: ','ZCL batch finished: ')+outcomes.filter(x=>x.status==='radio_verified').length+'/'+targets.length+' '+this.tr('verificati.','verified.');
   }catch(e){
     outcomes.push({status:'aborted',error:String(e.message||e)});
     this.notice=String(e.message||e);
   }finally{
     try{if(writeAttempted)await this.loadConfigurationHistory?.();}
     finally{batch.applying=false;batch.outcomes=outcomes;this._configBusy=false;this.requestUpdate();}
   }
 }
 smartConfigurationView(d) {
   const items=this.configurationEntities(d).filter(item=>this.smartConfigurationLabel(item));
   const candidate=d.manufacturer==='_TZ3000_m8f3z8ju'&&d.model==='TS000F'&&!items.some(item=>item.registry?.translation_key==='external_switch_type');
   const z=this._smartZcl?.id===d.id?this._smartZcl:null;
   return html`<cc-ha-card class="cc-card"><h2>${this.tr('Configurazione intelligente','Smart configuration')}</h2>
   <p class="cc-caption">${this.tr('Parametri riconosciuti dalle entità native. Le modifiche utilizzano la verifica e lo storico esistenti.','Recognized native settings. Changes use existing verification and history.')}</p>
   ${items.map(item=>this.configurationRow(d,item,this.smartConfigurationLabel(item)))}
   ${candidate?html`<div class="z-setting"><div><strong>${this.tr('Tipo interruttore esterno','External switch type')}</strong><p>0xE001 / 0xD030</p><small>${this.tr('Parametro ZCL: leggere il valore prima della modifica.','ZCL setting: read the value before editing.')}</small></div><button ?disabled=${!this.admin||this._configBusy||Boolean(z?.loading)} @click=${()=>this.detectSmartZcl(d)}>${this.tr('Verifica metadati','Check metadata')}</button></div>
   ${z?.error?html`<p class="bad">${z.error}</p>`:nothing}
   ${z&&!z.loading&&!z.error?html`<p>${this.tr('Endpoint rilevati','Detected endpoints')}: ${z.rows.map(r=>r.endpoint).join(', ')||'—'}</p>${z.rows.map(r=>html`<div class="z-setting"><div><strong>Endpoint ${r.endpoint}</strong><p>${r.value||this.tr('Non letto','Not read')}</p>${r.error?html`<small class="bad">${r.error}</small>`:nothing}</div><div class="z-actions"><button ?disabled=${!this.admin||this._configBusy||d.status==='offline'} @click=${()=>this.readSmartZcl(d,r.endpoint)}>${this.tr('Leggi valore','Read value')}</button><select aria-label=${this.tr("Tipo interruttore","Switch type")+" EP "+r.endpoint} .value=${r.value||""} ?disabled=${!this.admin||this._configBusy||d.status!=='online'||!r.value||Boolean(r.error)}>${["Toggle","State","Momentary"].map(m=>html`<option value=${m}>${m}</option>`)}</select><button ?disabled=${!this.admin||this._configBusy||d.status!=='online'||!r.value||Boolean(r.error)} @click=${ev=>this.writeSmartZcl(d,r.endpoint,ev.currentTarget.parentElement.querySelector("select").value)}>${this.tr("Applica","Apply")}</button></div></div>`)}`:nothing}`:nothing}
   ${!items.length&&!candidate?html`<p>${this.tr('Nessun parametro riconosciuto; consulta la configurazione nativa.','No recognized settings; check native configuration.')}</p>`:nothing}
   </cc-ha-card>`;
 }
 configurationView(d) {
   const items=this.configurationEntities(d).filter(item=>!this.smartConfigurationLabel(item));
   return html`<cc-ha-card class="cc-card"><h2>${this.tr('Altri parametri nativi','Other native settings')} · ${d.name}</h2><p class="cc-caption">${this.tr('Parametri ZHA non classificati dal catalogo intelligente.','ZHA settings not classified by the smart catalog.')}</p>${items.length?items.map(item=>this.configurationRow(d,item)):html`<p>${this.tr('Nessun altro parametro nativo.','No other native settings.')}</p>`}</cc-ha-card>`;
 }
 batchConfigurationAvailable(d,item) {
   const state=item?.state,a=state?.attributes||{},domain=item?.id?.split('.')[0];
   if(d.status!=='online'||!state||item.registry?.disabled_by||['unknown','unavailable'].includes(state.state))return false;
   if(domain==='select')return Array.isArray(a.options)&&a.options.includes(state.state);
   if(domain==='switch')return ['on','off'].includes(state.state);
   if(domain==='number')return a.min!=null&&a.max!=null&&Number.isFinite(Number(a.min))&&Number.isFinite(Number(a.max))&&Number(a.step)>0&&Number(a.max)>=Number(a.min)&&String(state.state).trim()!==''&&Number.isFinite(Number(state.state));
   return false;
 }
 batchConfigurationSignature(d,item) {
   const a=item.state?.attributes||{},key=item.registry?.translation_key;
   // Do not infer identity from user names or translated original names.
   if(!key||!d.model||d.model==='—'||!d.manufacturer||d.manufacturer==='—')return null;
   return JSON.stringify([d.manufacturer,d.model,item.id.split('.')[0],key,a.min,a.max,a.step,a.options]);
 }
 batchConfigurationValue(item,raw) {
   const domain=item.id.split('.')[0],a=item.state.attributes||{};
   if(domain==='select')return Array.isArray(a.options)&&a.options.includes(raw);
   if(domain==='switch')return ['off','on'].includes(raw);
   if(domain!=='number'||String(raw).trim()==='')return false;
   const n=Number(raw),min=Number(a.min),max=Number(a.max),step=Number(a.step);
   return Number.isFinite(n)&&n>=min&&n<=max&&step>0&&Math.abs((n-min)/step-Math.round((n-min)/step))<1e-7;
 }
 async applyConfigurationBatch(rows,raw){
   if(!this.admin||this._configBusy||!rows.length||String(raw).trim()==='')return;
   const targets=rows.filter(({d,item})=>this.batchConfigurationAvailable(d,item));
   const signature=targets.length?this.batchConfigurationSignature(targets[0].d,targets[0].item):null;
   if(!signature||targets.length!==rows.length||new Set(targets.map(({d})=>d.id)).size!==targets.length||targets.some(({d,item})=>this.batchConfigurationSignature(d,item)!==signature||!this.batchConfigurationValue(item,String(raw))))return;
   this._configBusy=true;this.requestUpdate();
   const outcomes=[];
   try{
     if(!await confirmPrompt(this,'Applicare il valore '+raw+' a '+targets.length+' entità selezionate? Ogni dispositivo verrà validato separatamente.'))return;
     for(const {d,item} of targets){
       try{const r=await this._hass.callWS({type:'zigbee_control_center/configuration_entity',entity_id:item.id,value:String(raw),confirm:true});outcomes.push({name:d.name,id:item.id,status:r.status});}
       catch(e){outcomes.push({name:d.name,id:item.id,status:String(e.message||e)});}
     }
   }finally{this._batchOutcomes=outcomes;this._configBusy=false;await this.loadConfigurationHistory();this.requestUpdate();}
 }
 async captureSmartRadioBackup(devices) {
   const entries=[],skipped=[],modes=['Toggle','State','Momentary'];
   for(const d of devices.filter(d=>d.manufacturer==='_TZ3000_m8f3z8ju'&&d.model==='TS000F')){
     if(d.status!=='online'){skipped.push({device:d.id,reason:'offline'});continue;}
     try{
       const clusters=await fetchDeviceClusters(this._hass,d.id);
       for(const c of clusters.filter(c=>c.id===0xE001&&c.type==='in'&&Number.isInteger(c.endpoint_id)&&c.endpoint_id>=1&&c.endpoint_id<=240)){
         try{
           const attrs=await fetchClusterAttributes(this._hass,d.id,c.endpoint_id,c.id,c.type);
           if(!attrs.some(a=>a.id===0xD030&&a.name==='external_switch_type'))continue;
           const raw=await readClusterAttribute(this._hass,d.id,c.endpoint_id,0xE001,'in',0xD030);
           const value=typeof raw==='number'&&Number.isInteger(raw)?modes[raw]:modes.find(m=>raw===m||raw==='ExternalSwitchType.'+m);
           if(!value)throw new Error('Unrecognized radio value');
           entries.push({device:d.id,manufacturer:d.manufacturer,model:d.model,endpoint:c.endpoint_id,cluster:0xE001,cluster_type:'in',attribute:0xD030,value:modes.indexOf(value),source:'zha_attribute_read',read_at:new Date().toISOString()});
         }catch(e){skipped.push({device:d.id,endpoint:c.endpoint_id,reason:'attribute_read_failed'});}
       }
     }catch(e){skipped.push({device:d.id,reason:'cluster_discovery_failed'});}
   }
   return {schema:'zcc-smart-zcl-configuration',version:1,created:new Date().toISOString(),entries,skipped};
 }
 async exportSmartRadioBackup(devices) {
   if(!this.admin||this._configBusy)return;
   this._configBusy=true;this.requestUpdate();
   try{
     if(!await confirmPrompt(this,this.tr('Leggere via ZHA gli attributi intelligenti dei dispositivi compatibili e salvare un file privato? Nessuna scrittura.','Read smart attributes from compatible devices through ZHA and save a private file? No writes.')))return;
     const backup=await this.captureSmartRadioBackup(devices);
     downloadReport(backup,'zigbee-smart-zcl-backup.json');
     this.notice=this.tr('Parametri acquisiti','Captured settings')+': '+backup.entries.length+' · '+this.tr('Non acquisiti','Skipped')+': '+backup.skipped.length;
   }catch(e){this.notice=String(e.message||e);}
   finally{this._configBusy=false;this.requestUpdate();}
 }
 configurationBackup(devices) {
   const entries=[], skipped=[];
   for(const d of devices){
     for(const item of this.configurationEntities(d)){
       const signature=this.batchConfigurationSignature(d,item);
       if(!signature||!this.batchConfigurationAvailable(d,item)||!this.batchConfigurationValue(item,String(item.state.state))){
         skipped.push({device:d.id,entity_id:item.id,reason:'unavailable_or_unclassified'});continue;
       }
       entries.push({device:d.id,manufacturer:d.manufacturer,model:d.model,entity_id:item.id,signature,value:String(item.state.state),source:'ha_state'});
     }
   }
   return {schema:'zcc-native-configuration',version:1,created:new Date().toISOString(),entries,skipped};
 }
 async exportConfigurationBackup(devices) {
   if(!this.admin||this._configBusy)return;
   this._configBusy=true;this.requestUpdate();
   try{
     if(!await confirmPrompt(this,this.tr('Il backup contiene identificativi privati e valori Home Assistant, non una lettura radio. Salvare localmente?','The backup contains private identifiers and Home Assistant states, not radio reads. Save locally?')))return;
     downloadReport(this.configurationBackup(devices),'zigbee-configuration-backup.json');
   }finally{this._configBusy=false;this.requestUpdate();}
 }
 configurationRestorePreview(backup,devices) {
   if(!backup||backup.schema!=='zcc-native-configuration'||backup.version!==1||!Array.isArray(backup.entries)||backup.entries.length>10000)throw new Error(this.tr('Formato backup non supportato','Unsupported backup format'));
   const known=new Map(devices.map(d=>[d.id,d])),seen=new Set(),rows=[];
   for(const e of backup.entries){
     if(!e||typeof e.device!=='string'||typeof e.entity_id!=='string'||typeof e.signature!=='string'||typeof e.value!=='string'||e.source!=='ha_state')throw new Error(this.tr('Voce backup non valida','Invalid backup entry'));
     const key=JSON.stringify([e.device,e.entity_id]);if(seen.has(key))throw new Error(this.tr('Voci duplicate nel backup','Duplicate backup entries'));seen.add(key);
     const d=known.get(e.device),item=d&&this.configurationEntities(d).find(x=>x.id===e.entity_id);
     const valid=Boolean(d&&item&&d.manufacturer===e.manufacturer&&d.model===e.model&&this.batchConfigurationSignature(d,item)===e.signature&&this.batchConfigurationAvailable(d,item)&&this.batchConfigurationValue(item,e.value));
     rows.push({entry:e,device:d?.name||e.device,current:item?.state?.state??null,valid,changed:valid&&String(item.state.state)!==e.value});
   }
   return rows;
 }
 smartRadioRestoreRows(backup,devices) {
   if(!backup||backup.schema!=='zcc-smart-zcl-configuration'||backup.version!==1||!Array.isArray(backup.entries)||backup.entries.length>10000)throw new Error(this.tr('Formato backup ZCL non supportato','Unsupported ZCL backup format'));
   const seen=new Set(),known=new Map(devices.map(d=>[d.id,d])),rows=[];
   for(const e of backup.entries){
     if(!e||typeof e.device!=='string'||!e.device||e.manufacturer!=='_TZ3000_m8f3z8ju'||e.model!=='TS000F'||!Number.isInteger(e.endpoint)||e.endpoint<1||e.endpoint>240||e.cluster!==0xE001||e.cluster_type!=='in'||e.attribute!==0xD030||!Number.isInteger(e.value)||e.value<0||e.value>2||e.source!=='zha_attribute_read')throw new Error(this.tr('Voce backup ZCL non valida','Invalid ZCL backup entry'));
     const key=JSON.stringify([e.device,e.endpoint,e.cluster,e.cluster_type,e.attribute]);
     if(seen.has(key))throw new Error(this.tr('Voci duplicate nel backup','Duplicate backup entries'));
     seen.add(key);
     const d=known.get(e.device);
     const reason=!d?this.tr('Dispositivo non presente','Device not found'):d.manufacturer!==e.manufacturer||d.model!==e.model?this.tr('Produttore o modello differente','Manufacturer or model differs'):d.status!=='online'?this.tr('Dispositivo non online','Device is not online'):null;
     rows.push({entry:e,device:d?.name||e.device,current:null,valid:false,changed:false,compatible:!reason,reason});
   }
   return rows;
 }
 async inspectSmartRadioRestoreRow(row,clusterCache=new Map()) {
   if(!row?.compatible)return row;
   const e=row.entry;
   try{
     if(!clusterCache.has(e.device))clusterCache.set(e.device,await fetchDeviceClusters(this._hass,e.device));
     const clusters=clusterCache.get(e.device);
     if(!clusters.some(c=>c.id===e.cluster&&c.type===e.cluster_type&&c.endpoint_id===e.endpoint))throw new Error(this.tr('Endpoint o cluster server non presente','Endpoint or server cluster not found'));
     const attrs=await fetchClusterAttributes(this._hass,e.device,e.endpoint,e.cluster,e.cluster_type);
     if(!attrs.some(a=>a.id===e.attribute&&a.name==='external_switch_type'))throw new Error(this.tr('Attributo ZCL non riconosciuto','ZCL attribute not recognized'));
     const raw=await readClusterAttribute(this._hass,e.device,e.endpoint,e.cluster,e.cluster_type,e.attribute);
     const modes=['Toggle','State','Momentary'];
     const value=typeof raw==='number'&&Number.isInteger(raw)?raw:modes.findIndex(m=>raw===m||raw==='ExternalSwitchType.'+m);
     if(!Number.isInteger(value)||value<0||value>2)throw new Error(this.tr('Valore radio non riconosciuto','Unrecognized radio value'));
     row.current=value;row.valid=true;row.changed=value!==e.value;row.reason=null;
   }catch(err){row.current=null;row.valid=false;row.changed=false;row.reason=String(err.message||err);}
   return row;
 }
 async smartRadioRestorePreview(backup,devices) {
   const rows=this.smartRadioRestoreRows(backup,devices),clusterCache=new Map();
   for(const row of rows.filter(r=>r.compatible))await this.inspectSmartRadioRestoreRow(row,clusterCache);
   return rows;
 }
 async importConfigurationBackup(file,data) {
   if(!this.admin||this._configBusy||!file)return;
   this._configBusy=true;this._restoreRows=[];this._restoreBackup=null;this._restoreError='';this.requestUpdate();
   try{
     if(file.size>5*1024*1024)throw new Error(this.tr('File troppo grande (massimo 5 MB)','File too large (maximum 5 MB)'));
     const backup=JSON.parse(await file.text());
     if(backup?.schema==='zcc-smart-zcl-configuration'){this._restoreRows=await this.smartRadioRestorePreview(backup,data.devices);this._restoreBackup=backup;return;}
     this._restoreRows=this.configurationRestorePreview(backup,data.devices);this._restoreBackup=backup;
   }catch(e){this._restoreError=String(e.message||e);}
   finally{this._configBusy=false;this.requestUpdate();}
 }
 async restoreSmartRadioBackupEntry(row) {
   if(!this.admin||this._configBusy||!row?.changed||!row?.valid||this._restoreBackup?.schema!=='zcc-smart-zcl-configuration')return;
   const backup=this._restoreBackup,e={...row.entry};
   let writeAttempted=false;
   const matches=r=>r.entry.device===e.device&&r.entry.endpoint===e.endpoint&&r.entry.cluster===e.cluster&&r.entry.cluster_type===e.cluster_type&&r.entry.attribute===e.attribute;
   const fresh=async()=>{
     const candidate=this.smartRadioRestoreRows(backup,this.data.devices).find(matches);
     return candidate?await this.inspectSmartRadioRestoreRow(candidate):null;
   };
   const stillValid=r=>Boolean(r?.valid&&r.changed&&r.current===row.current&&r.entry.value===e.value);
   this._configBusy=true;this._restoreError='';this.requestUpdate();
   try{
     let current=await fresh();
     if(!stillValid(current))throw new Error(this.tr('Valore radio cambiato: aggiorna l’anteprima','Radio value changed: refresh preview'));
     if(!await confirmPrompt(this,this.tr('Ripristinare il parametro ZCL','Restore ZCL parameter')+' · '+row.device+' · EP '+e.endpoint+' · 0xD030: '+current.current+' → '+e.value+'?\n\n'+this.tr('Prima verrà scaricato un backup preventivo del valore radio attuale.','A preventive backup of the current radio value will be downloaded first.')))return;
     if(!this.admin||this._restoreBackup!==backup)throw new Error(this.tr('Anteprima non più valida','Preview is no longer valid'));
     current=await fresh();
     if(!stillValid(current))throw new Error(this.tr('Valore radio cambiato: aggiorna l’anteprima','Radio value changed: refresh preview'));
     const preventive={schema:'zcc-smart-zcl-configuration',version:1,created:new Date().toISOString(),entries:[{...e,value:current.current,source:'zha_attribute_read',read_at:new Date().toISOString()}],skipped:[]};
     const safeId=String(e.device).replace(/[^a-zA-Z0-9_-]/g,'_');
     downloadReport(preventive,'zigbee-pre-restore-'+safeId+'-ep'+e.endpoint+'.json');
     if(!await confirmPrompt(this,this.tr('Il download del backup preventivo è stato avviato. Verifica che il file JSON sia stato scaricato; solo dopo potrà iniziare la scrittura radio. Procedere?','The preventive backup download has been started. Verify that the JSON file was downloaded; only then will the radio write begin. Continue?')))return;
     if(!this.admin||this._restoreBackup!==backup)throw new Error(this.tr('Anteprima non più valida','Preview is no longer valid'));
     current=await fresh();
     if(!stillValid(current)||!this.admin||this._restoreBackup!==backup)throw new Error(this.tr('Valore radio cambiato: aggiorna l’anteprima','Radio value changed: refresh preview'));
     writeAttempted=true;
     const reply=await this._hass.callWS({type:'zigbee_control_center/configuration_attribute',ieee:e.device,endpoint_id:e.endpoint,cluster_id:e.cluster,cluster_type:e.cluster_type,attribute_id:e.attribute,value:e.value,expected_before:current.current,smart_switch:true,confirm:true});
     if(reply?.status!=='radio_verified'||reply.after!==e.value)throw new Error(this.tr('Scrittura non confermata dalla rilettura radio del backend','Write was not confirmed by the backend radio readback'));
     const raw=await readClusterAttribute(this._hass,e.device,e.endpoint,e.cluster,e.cluster_type,e.attribute);
     const modes=['Toggle','State','Momentary'];
     const verified=typeof raw==='number'&&Number.isInteger(raw)?raw:modes.findIndex(m=>raw===m||raw==='ExternalSwitchType.'+m);
     if(verified!==e.value)throw new Error(this.tr('La verifica radio successiva non coincide con il valore richiesto','The subsequent radio verification does not match the requested value'));
     if(this._restoreBackup===backup)this._restoreRows=(this._restoreRows||[]).map(r=>matches(r)?{...r,current:e.value,valid:true,changed:false,reason:null}:r);
     this.notice=this.tr('Parametro ripristinato e verificato via radio. Backup preventivo scaricato.','Parameter restored and radio-verified. Preventive backup downloaded.');
   }catch(err){
     this._restoreError=String(err.message||err);
     if(this._restoreBackup===backup)this._restoreRows=(this._restoreRows||[]).map(r=>matches(r)?{...r,current:null,valid:false,changed:false,reason:this.tr('Aggiorna l’anteprima prima di riprovare','Refresh preview before retrying')}:r);
   }
   finally{
     try{if(writeAttempted)await this.loadConfigurationHistory();}
     finally{this._configBusy=false;this.requestUpdate();}
   }
 }
 async restoreBackupEntry(row) {
   if(!this.admin||this._configBusy||!row?.changed||!this._restoreBackup||this._restoreBackup.schema!=='zcc-native-configuration')return;
   const backup=this._restoreBackup;
   const match=r=>r.entry.device===row.entry.device&&r.entry.entity_id===row.entry.entity_id;
   const fresh=()=>this.configurationRestorePreview(backup,this.data.devices).find(match);
   const stillValid=r=>r?.valid&&r.changed&&r.current===row.current&&r.entry.value===row.entry.value;
   this._configBusy=true;this._restoreError='';this.requestUpdate();
   try{
     if(!stillValid(fresh()))throw new Error(this.tr('Configurazione cambiata: aggiorna l’anteprima','Configuration changed: refresh preview'));
     if(!await confirmPrompt(this,this.tr('Ripristinare','Restore')+' '+row.device+' · '+row.entry.entity_id+' : '+row.current+' → '+row.entry.value+'?'))return;
     if(!this.admin||this._restoreBackup!==backup||!stillValid(fresh()))throw new Error(this.tr('Configurazione cambiata: aggiorna l’anteprima','Configuration changed: refresh preview'));
     const reply=await this._hass.callWS({type:'zigbee_control_center/configuration_entity',entity_id:row.entry.entity_id,value:row.entry.value,expected_before:String(row.current),confirm:true});
     if(reply?.status!=='state_verified')throw new Error(this.tr('Ripristino non confermato','Restore not confirmed'));
     this.notice=this.tr('Stato Home Assistant ripristinato; conferma radio non garantita.','Home Assistant state restored; radio confirmation not guaranteed.');
   }catch(e){this._restoreError=String(e.message||e);}
   finally{
     try{if(this._restoreBackup===backup)this._restoreRows=this.configurationRestorePreview(backup,this.data.devices);await this.loadConfigurationHistory();}
     catch(e){this._restoreError=String(e.message||e);}
     finally{this._configBusy=false;this.requestUpdate();}
   }
 }
 async refreshBackupPreview(){
   if(!this.admin||!this._restoreBackup||this._configBusy)return;
   this._configBusy=true;this.requestUpdate();
   try{this._restoreRows=this._restoreBackup.schema==='zcc-smart-zcl-configuration'?await this.smartRadioRestorePreview(this._restoreBackup,this.data.devices):this.configurationRestorePreview(this._restoreBackup,this.data.devices);this._restoreError='';}
   catch(e){this._restoreError=String(e.message||e);this._restoreRows=(this._restoreRows||[]).map(r=>({...r,current:null,valid:false,changed:false,reason:this.tr('Aggiorna l’anteprima','Refresh preview')}));}
   finally{this._configBusy=false;this.requestUpdate();}
 }
 configurationBackupView(data) {
   return html`<cc-ha-card class="cc-card"><h2>${this.tr('Backup configurazioni','Configuration backup')}</h2><p class="cc-caption">${this.tr('Esporta separatamente i parametri nativi e gli attributi ZCL intelligenti supportati. I file sono privati; il reporting non è incluso.','Export native settings and supported smart ZCL attributes separately. Files are private; reporting is not included.')}</p><cc-ha-action ?disabled=${!this.admin||this._configBusy} @click=${()=>this.exportConfigurationBackup(data.devices)}>${this.tr('Esporta backup JSON','Export JSON backup')}</cc-ha-action><cc-ha-action ?disabled=${!this.admin||this._configBusy} @click=${()=>this.exportSmartRadioBackup(data.devices)}>${this.tr('Esporta backup ZCL intelligente','Export smart ZCL backup')}</cc-ha-action><p class="cc-caption">${this.tr('Il backup ZCL consente anteprima e ripristino selettivo dei parametri compatibili.','ZCL backups support preview and selective restore of compatible settings.')}</p><div class="z-actions"><label>${this.tr('Importa backup per anteprima','Import backup for preview')} <input type="file" accept=".json,application/json" ?disabled=${!this.admin||this._configBusy} @change=${ev=>{const file=ev.target.files?.[0];ev.target.value='';this.importConfigurationBackup(file,data);}}></label></div>${this._restoreError?html`<p class="bad">${this._restoreError}</p>`:nothing}${this._restoreBackup?html`<p>${this.tr('Parametri da ripristinare','Settings to restore')}: ${this._restoreRows.filter(r=>r.changed).length} · ${this.tr('Non compatibili','Incompatible')}: ${this._restoreRows.filter(r=>!r.valid).length}</p><p class="cc-caption">${this.tr('Per ripristinare un parametro ZCL differente viene richiesto un backup preventivo e una verifica radio.','Restoring a changed ZCL setting requires a preventive backup and radio verification.')}</p><cc-ha-action ?disabled=${!this.admin||this._configBusy} @click=${()=>this.refreshBackupPreview()}>${this.tr('Aggiorna anteprima','Refresh preview')}</cc-ha-action>${this._restoreRows.map(r=>html`<div class="z-setting"><div><strong>${r.device}</strong><p>${r.entry.entity_id??('ZCL '+r.entry.endpoint+' / 0xD030')}</p></div><span>${r.current??'—'} → ${r.entry.value} · ${r.valid?(r.changed?this.tr('Differente','Different'):this.tr('Invariato','Unchanged')):(r.reason||this.tr('Non compatibile','Incompatible'))}</span>${r.changed&&this._restoreBackup.schema==='zcc-native-configuration'?html`<cc-ha-action ?disabled=${!this.admin||this._configBusy} @click=${()=>this.restoreBackupEntry(r)}>${this.tr('Ripristina','Restore')}</cc-ha-action>`:r.changed&&r.valid&&this._restoreBackup.schema==='zcc-smart-zcl-configuration'?html`<cc-ha-action ?disabled=${!this.admin||this._configBusy} @click=${()=>this.restoreSmartRadioBackupEntry(r)}>${this.tr('Ripristina con backup','Restore with backup')}</cc-ha-action>`:nothing}</div>`) }`:nothing}</cc-ha-card>`;
 }
 configurationOverview(data) {
   const rows=data.devices.filter(d=>this.configurationEntities(d).length);
   const candidates=rows.flatMap(d=>this.configurationEntities(d).map(item=>({d,item}))).filter(({d,item})=>this.batchConfigurationAvailable(d,item));
   const groups=new Map();
   for(const row of candidates){const key=this.batchConfigurationSignature(row.d,row.item);if(!key)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
   // Multiple identical parameters on a single multi-channel device are ambiguous.
   const compatible=[...groups].filter(([,rs])=>rs.length>1&&new Set(rs.map(r=>r.d.id)).size===rs.length);
   const key=compatible.some(([k])=>k===this._batchKey)?this._batchKey:compatible[0]?.[0], matches=compatible.find(([k])=>k===key)?.[1]||[];
   const selected=matches.filter(({d,item})=>this._batchSelected?.has(item.id)&&this.batchConfigurationAvailable(d,item));
   const item=matches[0]?.item,domain=item?.id.split('.')[0],attrs=item?.state.attributes||{};
   const zclBatch=this._smartBatch;
   const zclSelected=zclBatch?.rows?.filter(r=>zclBatch.selected?.has(r.key)&&!r.error)||[];
   const zclChanged=zclSelected.filter(r=>r.value!==zclBatch?.mode);
   return html`<cc-ha-card class="cc-card"><h2>Configurazioni dispositivi</h2><p class="cc-caption">Dispositivi con parametri esposti da ZHA: ${rows.length}</p>${rows.map(d=>html`<div class="z-setting"><span>${d.name} · ${this.configurationEntities(d).length} parametri</span><button @click=${()=>{this.go(d.id);this.detailTab='configuration';}}>Configura</button></div>`)}</cc-ha-card>
   <cc-ha-card class="cc-card"><h2>Configurazione multipla ZCL</h2><p class="cc-caption">Solo Tuya TS000F identificati esattamente (_TZ3000_m8f3z8ju), cluster server 0xE001, attributo 0xD030. Lettura radio, backup preventivo e verifica per endpoint.</p>
   <div class="z-actions"><button ?disabled=${!this.admin||this._configBusy} @click=${()=>this.inspectSmartZclBatch(data.devices)}>${this.tr('Analizza TS000F','Inspect TS000F')}</button>${zclBatch?.applying?html`<button ?disabled=${zclBatch.cancelRequested} @click=${()=>{zclBatch.cancelRequested=true;this.requestUpdate();}}>${zclBatch.cancelRequested?this.tr('Interruzione richiesta…','Cancellation requested…'):this.tr('Interrompi dopo endpoint corrente','Stop after current endpoint')}</button>`:nothing}</div>
   ${zclBatch?.loading?html`<p>${this.tr('Lettura metadati e valori radio…','Reading metadata and radio values…')}</p>`:nothing}
   ${zclBatch&&!zclBatch.loading?html`${zclBatch.rows.map(r=>html`<div class="z-setting"><label><input type="checkbox" ?checked=${zclBatch.selected.has(r.key)} ?disabled=${this._configBusy||Boolean(r.error)} @change=${ev=>{const next=new Set(zclBatch.selected);ev.target.checked?next.add(r.key):next.delete(r.key);zclBatch.selected=next;this.requestUpdate();}}> ${r.device} · EP ${r.endpoint}</label><span>${r.error?html`<small class="bad">${r.error} · ${this.tr('Ripetere l’analisi per aggiornare il valore','Inspect again to refresh the value')}</small>`:r.value}</span></div>`)}
   <div class="z-actions"><select aria-label="Tipo interruttore ZCL" .value=${zclBatch.mode} ?disabled=${this._configBusy} @change=${ev=>{zclBatch.mode=ev.target.value;this.requestUpdate();}}>${['Toggle','State','Momentary'].map(m=>html`<option value=${m}>${m}</option>`)}</select><button ?disabled=${!this.admin||this._configBusy||!zclChanged.length} @click=${()=>this.applySmartZclBatch()}>${this.tr('Applica a','Apply to')} ${zclChanged.length}</button></div>
   ${zclBatch.skipped?html`<p class="cc-caption">${this.tr('Dispositivi/endpoint non disponibili o non leggibili: ','Unavailable or unreadable devices/endpoints: ')}${zclBatch.skipped}</p>`:nothing}
   ${zclBatch.outcomes?.map(r=>html`<div class="z-setting"><span>${r.device||''} · EP ${r.endpoint??'—'}</span><span>${r.status==='radio_verified'?this.tr('Verificato via radio','Radio verified'):r.error||r.status}</span></div>`)}`:nothing}
   </cc-ha-card>
   <cc-ha-card class="cc-card"><h2>Configurazione multipla</h2><p class="cc-caption">Solo entità con stesso produttore, modello, parametro e vincoli. I dispositivi offline sono esclusi.</p>
   ${compatible.length?html`<select aria-label="Parametro comune" .value=${key} @change=${ev=>{this._batchKey=ev.target.value;this._batchSelected=new Set();this._batchOutcomes=[];this.requestUpdate();}}>${compatible.map(([k,rs])=>html`<option value=${k} ?selected=${k===key}>${rs[0].d.model} · ${this.smartConfigurationLabel(rs[0].item)||rs[0].item.registry?.original_name||rs[0].item.id} (${rs.length})</option>`)}</select>
   ${matches.map(({d,item})=>html`<div class="z-setting"><label><input type="checkbox" ?checked=${this._batchSelected?.has(item.id)} ?disabled=${this._configBusy||d.status!=='online'||['unknown','unavailable'].includes(item.state.state)} @change=${ev=>{this._batchSelected=new Set(this._batchSelected||[]);ev.target.checked?this._batchSelected.add(item.id):this._batchSelected.delete(item.id);this.requestUpdate();}}> ${d.name}</label><span>${item.state.state}</span></div>`)}
   <div class="z-actions">${domain==="number"?html`<input id="batch-value" type="number" aria-label=${this.tr("Nuovo valore","New value")} min=${attrs.min} max=${attrs.max} step=${attrs.step} placeholder=${this.tr("Nuovo valore","New value")}>`:html`<select id="batch-value" aria-label=${this.tr("Nuovo valore","New value")}><option value="">${this.tr("Seleziona valore","Select value")}</option>${(domain==="switch"?["off","on"]:attrs.options||[]).map(v=>html`<option value=${v}>${v}</option>`)}</select>`}<button ?disabled=${!this.admin||this._configBusy||!selected.length} @click=${ev=>this.applyConfigurationBatch(selected,ev.currentTarget.parentElement.querySelector('#batch-value').value)}>Applica a ${selected.length}</button></div>`:html`<p>Nessun gruppo di parametri compatibili.</p>`}
   ${(this._batchOutcomes||[]).map(r=>html`<div class="z-setting"><span>${r.name} · ${r.id}</span><span>${r.status==='state_verified'?'Stato HA verificato':r.status}</span></div>`)}</cc-ha-card>${this.configurationBackupView(data)}${this.configurationHistoryView()}`;
 }

  detail(d, data) {
    const tabs = [['general', this.tr('Generale','General')], ['mesh', this.tr('Rete mesh','Mesh network')], ['battery', this.tr('Batteria','Battery')], ['routing', 'Routing'], ['configuration', 'Configurazione'], ['diagnostics', this.tr('Diagnostica','Diagnostics')]];
    let body = '';
    if (this.detailTab === 'configuration') body = html`${this.smartConfigurationView(d)}${this.configurationView(d)}${this.zclView(d)}`;
    if (this.detailTab === 'general') body = html`
      <div class="z-groups">
        ${group(this.tr('Dispositivo','Device'), [[this.tr('Produttore','Manufacturer'), d.manufacturer], ['Modello', d.model], ['IEEE', d.id], ['NWK', d.nwk], [this.tr('Tipo','Type'), roleLabel(d.role)], ['Alimentazione', technicalLabel(d.powerSource,this._hass?.language)], ['Area', d.area]])}
        ${group('Connessione', [['Disponibilità ZHA', statusLabel(d.status)], ['LQI diretto', d.lqi], ['LQI disponibile', d.displayLqi], ['Fonte LQI', d.lqiSource], ['Aggiornamento LQI', fmt(d.lqiUpdated)], ['RSSI', d.rssi === null ? '—' : `${d.rssi} dBm`], [this.tr('Ultimo contatto','Last seen'), fmt(d.last)]])}
        ${group(this.tr('Batteria','Battery'), [['Livello', d.battery === null ? 'Non rilevato' : `${d.battery}%`], ['Entità', d.batteryEntity], ['Ultimo aggiornamento', fmt(d.batteryUpdated)]])}
      </div>
      ${d.issues.length ? html`<cc-ha-card class="cc-card"><h3>Da verificare</h3><p class="warn">${e(d.issues.filter(x=>x!=='ZHA segnala il dispositivo non disponibile').join(' · '))}</p></cc-ha-card>` : ''}
      <cc-ha-card class="cc-card"><h3>Andamento LQI storico</h3>${this.chart(data, d.id)}<p class="cc-caption">Lo storico è conservato nello storage locale del Control Center. I valori correnti arrivano direttamente da ZHA.</p></cc-ha-card>`;
    if (this.detailTab === 'mesh') body = html`
      <div class="z-groups">
        ${group(this.tr('Dispositivo','Device'), [['Ruolo', roleLabel(d.role)], ['Vicini dichiarati da ZHA', d.neighbors.length], ['Terminali collegati', d.children.length]])}
        ${group('Qualità radio', [['LQI diretto', d.lqi], ['RSSI diretto', d.rssi === null ? '—' : `${d.rssi} dBm`], ['Miglior LQI vicino', d.best]])}
        ${group('Topologia', [['Rotte attive', d.routes], ['Ultimo aggiornamento inventario', fmt(data.updated)], ['Completamento radio', 'Gestito dal backend']])}
      </div>
      ${expandable('Vicini rilevati dalla tabella ZHA', this.linksTable(d.outgoing, 'source', data), 'rx')}
      ${expandable('Nodi che riportano questo dispositivo', this.linksTable(d.links, 'receiver', data), 'own')}`;
    if (this.detailTab === 'battery') body = html`
      <div class="z-groups">${group('Livello batteria', [['Carica', d.battery === null ? 'Non rilevata' : `${d.battery}%`], [this.tr('Stato','Status'), d.battery === null ? 'Non disponibile' : d.battery <= 20 ? 'Bassa' : 'OK']])}${group('Origine', [['Entità', d.batteryEntity], ['Ultimo aggiornamento', fmt(d.batteryUpdated)], ['Alimentazione ZHA', technicalLabel(d.powerSource,this._hass?.language)]])}</div>
      <p class="cc-caption">Il valore viene letto dalle entità batteria associate al dispositivo ZHA. Se il dispositivo non espone una misura, il Control Center non stima né inventa la percentuale.</p>`;
    if (this.detailTab === 'routing') body = html`
      <div class="z-groups">${group('Routing', [['Rotte nella tabella ZHA', d.routesList.length], ['Rotte attive', d.routes], ['Vicini', d.neighbors.length]])}${group('Percorso radio', [['LQI dispositivo', d.lqi], ['RSSI dispositivo', d.rssi === null ? '—' : `${d.rssi} dBm`], [this.tr('Ultimo contatto','Last seen'), fmt(d.last)]])}</div>
      ${expandable('Tabella routing ZHA', d.routesList.length ? html`<div class="cc-table-wrap">${diagnosticTable(["Destinazione NWK", "Stato", "Next hop", "Many-to-one"],(fragments(d.routesList.map(r => [html`${e(r.destination)}`,html`${e(r.status)}`,html`${e(r.nextHop)}`,html`${r.manyToOne ? 'Sì' : 'No'}`]))))}</div>` : html`<p class="cc-caption">ZHA non ha restituito rotte per questo dispositivo.</p>`, 'routes')}
      ${expandable('Vicini e LQI', this.linksTable(d.outgoing, 'source', data), 'routes-links')}
      <p class="cc-caption">Le tabelle vicini e routing sono quelle attualmente memorizzate da ZHA. Una scansione manuale richiede risposte radio e può non aggiornare tutti i dispositivi, soprattutto quelli alimentati a batteria.</p>`;
    if (this.detailTab === 'diagnostics') {
      const diagnostic = {
        ieee: d.id, manufacturer: d.manufacturer, model: d.model, nwk: d.nwk, role: d.role,
        available: d.available, lqi: d.lqi, rssi: d.rssi, last_seen: d.last,
        power_source: d.powerSource, quirk_applied: d.quirkApplied, quirk_class: d.quirkClass,
        neighbors: d.neighbors, routes: d.routesList, endpoint_names: d.endpointNames,
        entities: d.entities.map(x => ({ id: x.id, name: x.name, state: x.s?.state, device_class: x.class, last_updated: x.s?.last_updated })),
      };
      body = html`
        <div class="z-groups">${group('Disponibilità', [['Stato ZHA', statusLabel(d.status)], ['Entità associate', d.entities.length], [this.tr('Non disponibili','Unavailable'), d.unavailable]])}${group('Radio', [['LQI', d.lqi], ['RSSI', d.rssi === null ? '—' : `${d.rssi} dBm`], [this.tr('Ultimo contatto','Last seen'), fmt(d.last)]])}${group('Hardware', [[this.tr('Produttore','Manufacturer'), d.manufacturer], ['Modello', d.model], ['Quirk applicata', d.quirkApplied ? 'Sì' : 'No']])}</div>
        ${expandable('Entità Home Assistant', html`<div class="cc-table-wrap">${diagnosticTable(["Entità", "Stato"],(fragments(d.entities.map(x => [html`${e(x.id)} ${copy(x.id, 'entità')}`,html`${e(x.s?.state)}`]))))}</div>`, 'entities')}
        ${expandable('Dati diagnostici JSON da ZHA', html`<div class="z-actions">${copy(JSON.stringify(diagnostic, null, 2), 'JSON diagnostico')}</div><pre>${e(JSON.stringify(diagnostic, null, 2))}</pre>`, 'json')}`;
    }
    return html`<section class="cc-detail-shell"><div class="cc-detail-top"><div>${detailHeader({iconName:deviceIcon(d,d.entities),name:e(d.name),model:[e(d.manufacturer),e(d.model)].join(" · "),area:e(d.area),status:statusLabel(d.status),tone:tone(d.status)})}</div><button type="button" class="cc-detail-close" id="close-detail" aria-label="Chiudi dettaglio"><span class="cc-detail-x">×</span><span class="cc-detail-back-label"><cc-icon-v320 icon="mdi:arrow-left"></cc-icon-v320></span></button></div><div class="detailfooter"><div class="detailfooter-left"><cc-ha-action id="detail-refresh" title="Aggiorna inventario ZHA" ?disabled=${Boolean(!this.admin || this._busy || this._loading)}><span class="cc-action-label">${icon('refresh')}<span>Aggiorna</span></span></cc-ha-action><details class="cc-more" ?open=${!this.narrow}><summary aria-label="Altre azioni"><span class="cc-more-text">Altre azioni</span><cc-icon-v320 class="cc-more-icon" icon="mdi:dots-vertical" size="24"></cc-icon-v320></summary><div><cc-ha-action id="remove-device" class="cc-danger" title=${d.role === 'Coordinator' ? 'Il coordinatore non può essere rimosso' : 'Rimuovi realmente dalla rete Zigbee tramite ZHA'} ?disabled=${Boolean(!this.admin || this._busy || d.role === 'Coordinator')}>${icon('delete-outline')} Rimuovi da rete</cc-ha-action></div></details></div></div><label class="cc-detail-mobile-nav">Sezione <select aria-label="Sezione dettaglio" .value=${this.detailTab} @change=${ev=>{this.detailTab=ev.target.value}}>${tabs.map(([id,label])=>({id,label})).map(x=>html`<option value=${x.id} ?selected=${x.id===this.detailTab}>${x.label}</option>`)}</select></label><cc-tabs-v320 class="cc-detail-tabs" .tabs=${tabs.map(([id, label]) => ({ id, label }))} .active=${this.detailTab} @cc-navigate=${ev => { this.detailTab = ev.detail.id; }}></cc-tabs-v320>${body}</section>`;
  }

  topology(data) { return html`<cc-ha-card class="cc-card"><h2>Rete mesh · topologia ZHA</h2><cc-mesh-v320 .devices=${data.devices} @cc-open=${ev => this.go(ev.detail.id)}></cc-mesh-v320><p class="cc-caption">Collegamenti ricavati dalle tabelle vicini restituite da ZHA. Non sono una garanzia della rotta effettiva usata da ogni pacchetto.</p></cc-ha-card>`; }

  distribution(data) {
    const routers = data.devices.filter(d => ['Coordinator', 'Router'].includes(d.role));
    return html`<cc-ha-card class="cc-card"><h2>Distribuzione terminali</h2><div class="cc-table-wrap">${diagnosticTable(["Coordinatore / router", "Terminali collegati", "Rotte attive", "Vicini"],(fragments(routers.map(d => [html`<cc-ha-action @click=${()=>this.go(d.id)}>${e(d.name)}</cc-ha-action>`,html`${d.children.length}`,html`${e(d.routes)}`,html`${d.neighbors.length}`]))))}</div></cc-ha-card>`;
  }

  render(){return localizeTemplate(this.renderContent(),this._hass?.language);}
  renderContent(){
    const data = this.data, ds = data.devices, avail = data.available, find = id => data.byId.get(id), detail = find(this.selected);
    const low = ds.filter(d => d.battery !== null && d.battery <= 20);
    const count = status => ds.filter(d => d.status === status).length;
    const stat = (label, value, t, ico, filter) => metric(label, avail ? value : '—', t, ico, filter);
    const rows = ds.filter(d => (!this.search || [d.name, d.area, d.id, d.model, d.manufacturer].join(' ').toLowerCase().includes(this.search.toLowerCase()))
      && (!this.area || d.area === this.area) && (!this.roleFilter || d.role === this.roleFilter)
      && (!this.filter || (this.filter === 'firmware' && this.firmwareAvailable(d)) || (this.filter === 'alert' && d.issues.length) || (this.filter === 'low' && d.battery !== null && d.battery <= 20) || d.status === this.filter)
      && (this.section !== 'battery' || d.batteryEntity || d.battery !== null));
    if (this.section === 'battery') rows.sort((a, b) => (a.battery ?? 101) - (b.battery ?? 101));
    const options = (values, selected) => fragments(values.map(([key, label]) => html`<option value="${e(key)}" ?selected=${Boolean(selected === key)}>${e(label)}</option>`));
    const disabled = !this.admin || this._busy;
    const tabs = [['overview', this.tr('Panoramica','Overview')], ['devices', this.tr('Dispositivi','Devices')], ['mesh', this.tr('Rete Zigbee','Zigbee network')], ['battery', this.tr('Batterie','Batteries')], ['history', this.tr('Storico','History')], ['configuration', 'Configurazioni dispositivi'], ['settings', this.tr('Impostazioni','Settings')]];
    let body = '';

    if (this.section === 'overview') {
      const priority = d => d.status === 'offline' ? 0 : d.battery != null && d.battery <= 20 ? 1 : d.lqi != null && d.lqi < 80 ? 2 : 3;
      const alerts = [...data.alerts].sort((a,b)=>priority(a)-priority(b)||a.name.localeCompare(b.name,'it'));
      body = html`<cc-ha-card class="cc-card"><div class="z-head"><h2>${this.tr('Priorità di intervento','Priority issues')}</h2><cc-ha-action data-filter="alert">Tutte (${alerts.length})</cc-ha-action></div><div class="z-priority-list">${alerts.length ? alerts.slice(0,6).map(d=>{
        const offline=d.status==='offline', low=d.battery!=null&&d.battery<=20, weak=d.lqi!=null&&d.lqi<80;
        const icon=offline?'mdi:close-circle-outline':low?'mdi:battery-low':weak?'mdi:signal-cellular-outline':d.stale?'mdi:clock-outline':'mdi:alert-outline';
        const label=offline?statusLabel(d.status):low?d.battery+'%':weak?'LQI '+d.lqi:d.stale?'Contatto datato':'Anomalia';
        const reasons=d.issues.filter(x=>!(offline&&/non disponibile|comunicazione datata/i.test(x))&&!(low&&/^Batteria /i.test(x))&&!(weak&&/^LQI /i.test(x)));
        return html`<button class="z-priority-row" @click=${()=>this.go(d.id)}><cc-icon-v320 class=${offline?'z-critical':'z-warning'} icon=${icon}></cc-icon-v320><span class="z-priority-content"><span class="z-priority-line"><strong>${d.name}</strong><span class=${offline?'z-critical':'z-warning'}>${label}</span></span><span class="z-priority-line z-priority-meta"><span>${d.area} · ${roleLabel(d.role)}</span>${!offline&&low?html`<span>Batteria bassa</span>`:!offline&&weak?html`<span>Segnale debole</span>`:nothing}</span>${offline||d.stale?html`<span class="z-priority-meta">Ultimo contatto: ${fmt(d.last)}</span>`:nothing}${reasons.length?html`<span class="z-priority-meta">${reasons.join(' · ')}</span>`:nothing}</span><cc-icon-v320 icon="mdi:chevron-right"></cc-icon-v320></button>`;
      }):html`<p>${avail?'Nessuna anomalia rilevata':'Inventario ZHA non disponibile'}</p>`}</div></cc-ha-card>${this.distribution(data)}`;
    }

    if (this.section === 'devices' || this.section === 'battery') body = html`<div class="z-split single"><cc-ha-card class="cc-card cc-inventory-shell"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><h2>${this.section === 'battery' ? this.tr('Batterie Zigbee','Zigbee batteries') : 'Inventario ZHA'}</h2><small>${e(fmt(data.updated).replace(/:\d{2}$/,''))}</small></div><div class="cc-tools cc-inventory-search ${this.filtersOpen?'cc-filter-open':''}">${searchField(this.search,this.tr('Cerca dispositivo…','Search devices…'))}<button type="button" class="cc-mobile-filter-toggle" aria-expanded=${String(this.filtersOpen)} @click=${()=>this.filtersOpen=!this.filtersOpen}>${icon('filter-variant')} ${this.tr('Filtri','Filters')} ${[this.area,this.roleFilter,this.filter].filter(Boolean).length||''}</button><cc-select-v320 class="cc-filter-mobile-field" id="area" .value=${this.area} aria-label="Area"><option value="">${this.tr('Tutte le aree','All areas')}</option>${options([...new Set(ds.map(d => d.area))].sort().map(x => [x, x]), this.area)}</cc-select-v320><cc-select-v320 class="cc-filter-mobile-field" id="role" .value=${this.roleFilter} aria-label="Tipo"><option value="">${this.tr('Tutti i tipi','All types')}</option>${options(['Coordinator', 'Router', 'EndDevice', 'Unknown'].map(x => [x, roleLabel(x)]), this.roleFilter)}</cc-select-v320><cc-select-v320 class="cc-filter-mobile-field" id="filter" .value=${this.filter} aria-label="Stato"><option value="">${this.tr('Tutti gli stati','All statuses')}</option>${options([['firmware','Aggiornamento firmware'], ['alert', this.tr('Anomalie','Issues')], ['online', this.tr('Disponibili','Available')], ['offline', this.tr('Non disponibili','Unavailable')], ['partial', 'Parziali'], ['unknown', 'Non valutabili'], ['low', this.tr('Batterie basse','Low batteries')]], this.filter)}</cc-select-v320>${this.search||this.area||this.roleFilter||this.filter?html`<button type="button" class="cc-filter-reset" @click=${()=>{this.search="";this.area="";this.roleFilter="";this.filter=""}}>${this.tr('Azzera filtri','Clear filters')}</button>`:""}${this.filtersOpen?html`<button type="button" class="cc-mobile-filter-done" @click=${()=>this.filtersOpen=false}>${this.tr('Mostra risultati','Show results')} (${rows.length})</button>`:nothing}</div>${!this.filtersOpen&&(this.area||this.roleFilter||this.filter)?html`<p class="cc-caption">${this.tr('Filtri attivi','Active filters')}: ${[this.area,this.roleFilter?roleLabel(this.roleFilter):'',this.filter?this.tr('Stato selezionato','Selected status'):''].filter(Boolean).join(' · ')}</p>`:nothing}<div class="cc-table-wrap z-table">${this.inventoryTemplate(rows,ds.length)}</div></cc-ha-card></div>`;

    if (this.section === 'mesh') body = html`${this.topology(data)}${this.distribution(data)}`;
    if (this.section === 'history') {
      const d = find(this.historyId) || ds[0];
      body = html`<cc-ha-card class="cc-card"><div class="z-head"><h2>${this.tr('Storico LQI','LQI history')}</h2><cc-ha-action id="save-cache-snapshot" ?disabled=${disabled || this._busy || this.scanActive}>Salva campione cache ZHA</cc-ha-action></div><p class="cc-caption">I nuovi campioni sono fotografie della cache, non scansioni radio certificate.</p>${d ? html`<cc-select-v320 class="z-history-select" id="history" .value=${d.id} aria-label="Dispositivo per storico">${options(ds.map(x => [x.id, x.name]), d.id)}</cc-select-v320>${this.chart(data, d.id)}` : html`<p>Nessun dispositivo disponibile.</p>`}<p class="cc-caption">Archivio persistente del Control Center · ${e(this._historyMeta.days_retained ?? 30)} giorni · ${e(this._historyMeta.sample_count ?? data.history.length)} campioni. Importazione legacy: ${e(this._historyMeta.legacy_import?.status || 'in attesa')} (${e(this._historyMeta.legacy_import?.imported ?? 0)} campioni).</p>${this._historyError ? html`<div class="cc-error">${e(this._historyError)}</div>` : ''}</cc-ha-card>`;
    }
    if (this.section === 'configuration') body = this.configurationOverview(data);
    if (this.section === 'settings') body = html`<cc-ha-card class="cc-card"><h2>Acquisizione ZHA</h2><div class="z-setting"><span>Fonte inventario, stato e diagnostica</span><strong class="ok">ZHA nativo</strong></div><div class="z-setting"><span>Aggiornamento dati mentre la dashboard è aperta</span><strong>Ogni 60 secondi</strong></div><div class="z-setting"><span>Scansione topologia radio</span><cc-ha-action id="scan-settings" ?disabled=${disabled || this._topologyScanning || this.scanActive}>${icon('access-point')} ${this.tr('Scansiona topologia','Scan topology')}</cc-ha-action>${this.scanControls(false)}</div><div class="z-setting"><span>Scansione automatica</span><strong>${this._scanState.auto_enabled ? 'Attiva' : 'Disattivata'} · ${this._scanState.interval_minutes || 60} min</strong><cc-ha-action id="scan-auto-config" ?disabled=${disabled}>${this.tr('Configura','Configure')}</cc-ha-action></div><div class="z-setting"><span>Ultimo aggiornamento inventario</span><strong>${e(fmt(data.updated))}</strong></div><p class="cc-caption">Le scansioni automatiche funzionano anche a dashboard chiusa. Lo storico acquisisce il LQI in cache al termine della scansione.</p><cc-ha-action @click=${()=>this.navigate("diagnostics")}>${this.tr('Diagnostica e registro scansioni','Diagnostics and scan log')}</cc-ha-action></cc-ha-card>`;
    if (this.section === 'diagnostics') body = html`<cc-ha-action @click=${()=>this.navigate("settings")}>← Impostazioni</cc-ha-action>${this.diagnosticSummary()}${this.anomalyView()}${this.scanLog()}<cc-ha-action @click=${()=>this.downloadSupport()}>${this.tr('Scarica report di assistenza','Download support report')}</cc-ha-action><div class="z-groups">${group('Sorgente dati', [['Integrazione', 'ZHA'], ['API frontend ZHA', ZHA_API_COMPATIBILITY], ['Inventario', avail ? 'Disponibile' : 'Non disponibile']])}${group('Acquisizione', [['Dispositivi ZHA', ds.length], ['Ultimo aggiornamento', fmt(data.updated)], ['Completamento radio', 'Gestito dal backend']])}${group('Topologia', [['Nodi con vicini', ds.filter(d => d.neighbors.length).length], ['Collegamenti osservati', ds.reduce((n, d) => n + d.neighbors.length, 0)], ['Rotte attive', ds.reduce((n, d) => n + d.routes, 0)]])}${group('Archivio storico', [['Memorizzazione', 'Storage Home Assistant'], ['Campioni', this._historyMeta.sample_count ?? this._history.length], ['Conservazione', `${this._historyMeta.days_retained ?? 30} giorni`], ['Importazione legacy', this._historyMeta.legacy_import?.status || 'In attesa']])}</div>
${this._loadError ? html`${statusNotice(`Errore ZHA: ${e(this._loadError)}`,"error")}` : ''}`;

    return html`<main class="cc-main" data-section=${this.section} @click=${this.handleClick} @input=${this.handleInput} @change=${this.handleChange} @keydown=${this.handleKey}>
      <header class="cc-head">${menuMarkup}<div class="cc-title"><h1>Zigbee Control Center</h1><p>${this.tr('Inventario e diagnostica diretti da ZHA','Direct ZHA inventory and diagnostics')} · v1.0.0 · UI ${UI_VERSION}</p></div><div class="cc-head-actions"><cc-ha-action id="refresh" ?disabled=${disabled || this._loading}>${icon('refresh')} ${this.tr('Aggiorna inventario','Refresh inventory')}</cc-ha-action><cc-ha-action-primary id="scan" ?disabled=${disabled || this._topologyScanning || this.scanActive}>${icon('access-point')} ${this._topologyScanning ? this.tr('Scansione in corso…','Scan running…') : this.tr('Scansione topologia','Scan topology')}</cc-ha-action-primary>${this.scanControls(false)}</div></header>
      <label class="cc-mobile-nav">Sezione <select aria-label="Sezione" .value=${this.section} @change=${ev=>this.navigate(ev.target.value)}>${tabs.map(([id,label])=>({id,label})).map(x=>html`<option value=${x.id} ?selected=${x.id===this.section}>${x.label}</option>`)}</select></label><cc-tabs-v320 class="cc-main-tabs" .tabs=${tabs.map(([id, label]) => ({ id, label }))} .active=${this.section} @cc-navigate=${ev => this.navigate(ev.detail.id)}></cc-tabs-v320>
      <div class="cc-stats">${stat(this.tr('Dispositivi','Devices'), ds.length, '', 'mdi:devices', 'all')}${stat(this.tr('Disponibili','Available'), count('online'), 'ok', 'mdi:check-circle-outline', 'online')}${stat(this.tr('Non disponibili','Unavailable'), count('offline'), 'bad', 'mdi:close-circle-outline', 'offline')}${stat('Router', ds.filter(d => d.role === 'Router').length, '', 'mdi:router-wireless', 'router')}${stat(this.tr('Batterie basse','Low batteries'), low.length, 'warn', 'mdi:battery-low', 'low')}${stat(this.tr('Anomalie','Issues'), data.alerts.length, 'warn', 'mdi:alert-outline', 'alert')}</div>
      ${this.section!=='devices'&&this.section!=='battery'?html`<p class="cc-caption">Inventario: ${e(fmt(data.updated))}</p>`:nothing}
      ${!avail ? html`${statusNotice(this._loadError ? e(this._loadError) : 'Inventario ZHA non ancora caricato.',this._loadError?"error":"info")}` : this._loadError ? statusNotice('Inventario non aggiornato: '+this._loadError,'warning') : ''}
      ${this._scanConnectionError ? statusNotice('Stato scansione non aggiornato: '+this._scanConnectionError,'warning') : ''}
      ${this.notice ? html`${statusNotice(this.notice,this.notice.startsWith('Errore:')?'error':'info')}` : ''}
      ${body}
      ${promptMarkup(this)}
      <cc-ha-dialog @closed=${ev=>detailClosed(ev,()=>{this.selected=""})} id="detail" class="cc-device-dialog" width="large" without-header prevent-scrim-close aria-label="Dettaglio dispositivo" @cancel=${ev=>{ev.preventDefault();this.selected=""}}><div class="cc-detail-content">${detail ? this.detail(detail,data) : nothing}</div></cc-ha-dialog>
      <p class="cc-caption">LQI e RSSI rappresentano le ultime informazioni riportate da ZHA; le tabelle vicini e routing sono aggiornate su richiesta. Nessun dato mancante viene stimato.</p>
    </main>`;
  }

  updated() { const modal=this.renderRoot.getElementById("detail"); const show=Boolean(this.data.byId.get(this.selected)); syncDetailDialog(modal,show,this.isConnected); syncDetailDialog(this.renderRoot.getElementById("ccPrompt"),!!this._uiPrompt,this.isConnected); }

  firmwareAvailable(d){return (d.entities||[]).some(x=>String(x.id||x.entity_id||'').startsWith('update.')&&this.states[x.id||x.entity_id]?.state==='on');}
  inventoryTemplate(rows,totalCount) {
    const key = this.tableSort, desc = this.tableDesc;
    const value = d => ({ name: d.name, area: d.area, role: roleLabel(d.role), battery: d.battery, best: d.lqi, last: d.lastEpoch, status: statusLabel(d.status), manufacturer: d.manufacturer })[key];
    rows = [...rows].sort((a, b) => {
      const x = value(a), y = value(b);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return (desc ? -1 : 1) * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'it', { numeric: true }));
    });
    const columns = [['name', this.tr('Dispositivo','Device')], ['status', this.tr('Stato','Status')], ['manufacturer', this.tr('Produttore','Manufacturer')], ['area', 'Area'], ['role', this.tr('Tipo','Type')], ['battery', this.tr('Batteria','Battery')], ['best', 'LQI'], ['last', this.tr('Ultimo contatto','Last seen')]].map(([key, label]) => ({ key, label, sortable: true }));
    const items = rows.map(d => ({ id: d.id, name: d.name, icon: deviceIcon(d,d.entities), statusText:statusLabel(d.status), statusTone:tone(d.status), mobileInfo:html`<span class="mobile-area">${e(d.area)}</span><span class="mobile-metrics">${d.battery!=null?html`<span class=${d.battery<=20?'warn':''}><cc-icon-v320 icon="mdi:battery" aria-label="Batteria"></cc-icon-v320>${d.battery}%</span>`:nothing}<span title=${d.lqiSource||"LQI non disponibile"}>LQI ${d.displayLqi??"—"}${d.lqiSource&&d.lqiSource!=="ZHA diretto"?"*":""}</span></span>${d.status==='offline'?html`<span class="mobile-notice">Ultimo contatto: ${e(fmt(d.last))}</span>`:nothing}${this.firmwareAvailable(d)?html`<span class="firmware-alert">↑ Firmware disponibile</span>`:nothing}`, firstExtra: html`<small>${e(d.model)}</small>`, cells: { manufacturer: d.manufacturer, area: d.area, role: roleLabel(d.role), battery: meter(d.battery, 100, '%'), best: meter(d.lqi), last: fmt(d.last), status: html`<span class=${tone(d.status)}>${statusLabel(d.status)}</span>` } }));
    return html`<cc-table-v320 id="litInventory" .columns=${columns} .rows=${items} .totalCount=${totalCount??items.length} .sort=${key} .descending=${desc} .active=${this.selected} @cc-sort=${ev => { const k = ev.detail.key; this.tableDesc = this.tableSort === k ? !this.tableDesc : false; this.tableSort = k; }} @cc-open=${ev => { this.selected = ev.detail.id; this.detailTab = 'general'; }}></cc-table-v320>`;
  }

  navigate(id) { this.section = id; if(id==='configuration'||id==='diagnostics')this.loadConfigurationHistory();if(id==='diagnostics')this.loadAnomalies(); this.filter = ''; this.search = ''; this.roleFilter = ''; this.area = ''; this.selected = ''; }
  go(id) { if (!id) return; this.navigate('devices'); this.selected = id; this.detailTab = 'general'; }
  applyFilter(f) { this.navigate('devices'); this.roleFilter = f === 'router' ? 'Router' : ''; this.filter = ['all', 'router'].includes(f) ? '' : f; }
  async removeDevice(d) {
    if (!d || !this.admin || this._busy || !this._hass?.callService || d.role === 'Coordinator') return;
    const question = `Rimuovere realmente ${d.name} (${d.model}) dalla rete Zigbee tramite ZHA?\n\nIEEE: ${d.id}\n\nIl dispositivo verrà rimosso dalla rete e da ZHA. Per riutilizzarlo sarà necessario associarlo nuovamente.`;
    if (!await confirmPrompt(this, question)) return;
    this._busy = true; this.notice = 'Rimozione del dispositivo tramite ZHA in corso…';
    try {
      await this._hass.callService('zha', 'remove', { ieee: d.id });
      this.selected = '';
      await delay(1500);
      await this.loadZhaDevices({ silent: true });
      this.notice = 'Richiesta di rimozione completata da ZHA; inventario aggiornato.';
    } catch (err) {
      this.notice = `Rimozione non riuscita: ${String(err?.message || err)}`;
    } finally { this._busy = false; }
  }
  async handleKey(ev) {
    const stat = ev.target.closest?.('[data-stat]');
    if (stat && ['Enter', ' '].includes(ev.key)) { ev.preventDefault(); this.applyFilter(stat.dataset.stat); }
  }
  handleInput(ev) { if (ev.target.id === 'search') this.search = ev.target.value; }
  handleChange(ev) {
    const el = ev.target;
    if (['area', 'role', 'filter'].includes(el.id)) this[el.id === 'role' ? 'roleFilter' : el.id] = el.value;
    else if (el.id === 'history') this.historyId = el.value;
  }
  async handleClick(ev) {
    const el = ev.target;
    const stat = el.closest?.('[data-stat]');
    if (stat) { this.applyFilter(stat.dataset.stat); return; }
    if (el.closest?.('.cc-menu')) { toggleMenu(this); return; }
    const button = el.closest?.('button,ha-button');
    if (!button || button.disabled || button.hasAttribute('disabled')) return;
    if (button.hasAttribute('data-filter')) { this.applyFilter(button.dataset.filter); return; }
    if (button.hasAttribute('data-device')) { this.go(button.dataset.device); return; }
    if (button.id === 'save-cache-snapshot') { await this.saveCacheSnapshot(); return; }
    if (button.id === 'refresh' || button.id === 'detail-refresh') { await this.loadZhaDevices(); return; }
    if (button.hasAttribute('data-cancel-scan')) { await this.cancelScan(); return; }
    if (button.id === 'scan-auto-config') {
      const enabled = await confirmPrompt(this, 'OK: attiva scansione automatica. Annulla: non modificare.');
      if (!enabled) return;
      const raw = await intervalPrompt(this,this._scanState.interval_minutes || 60);
      if (raw === null || !/^\d+$/.test(raw)) return;
      try { this._scanState = await this._hass.callWS({type:'zigbee_control_center/scan/configure',enabled:Number(raw)!==0,minutes:Number(raw)||60}); } catch(err) {this.notice=String(err?.message||err);}
      return;
    }
    if (button.id === 'scan' || button.id === 'scan-settings') { await this.scanTopology(); return; }
    if (button.id === 'remove-device') { await this.removeDevice(this.data.byId.get(this.selected)); return; }
    if (button.id === 'close-detail') { this.selected = ''; return; }
  }
}

if (!customElements.get('zcc-panel-v100')) customElements.define('zcc-panel-v100', ZCCPanel);
