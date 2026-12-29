import {localizeTemplate} from './cc-localization.js';
import {maintenanceCss,maintenanceAnomalies} from './cc-ui.js';
import {supportReport,downloadReport} from './cc-support.js';
import './cc-lit-advanced.js';
import { LitElement, html, nothing, unsafeCSS } from './cc-lit-runtime.js';
import { uiCss, displayText as e, menuMarkup, toggleMenu, metric, UI_VERSION, fragments ,searchField,nativeSurfaceCss,syncDetailDialog,detailClosed,finalResponsiveCss,ux3Css,mobile4Css,mobileNavCss,mobileFilterCss,mobileDetailCss,haTheme4Css,detail41Css,inventory41Css,polish41Css,polish42Css,areaDisplay,technicalLabel,durationDisplay,deviceIcon,registeredDeviceEntities,diagnosticTable,confirmPrompt,finishPrompt,promptMarkup,loadingIndicator,statusNotice,detailHeader,intervalPrompt,VisiblePoll,boundedRead} from './cc-ui.js';
import { inventory, unifiedInventory, summarizeUnifiedInventory, unifiedAnomalies, samples, statusLabel, roleLabel, fmt } from './zcc-inventory.js';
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
  static styles = unsafeCSS(`.z-actions>label{display:flex;flex-direction:column;gap:4px;min-width:0;font-size:12px;color:var(--cc-muted)}.z-actions>label:has(input[type=checkbox]){flex-direction:row;align-items:center}.z-actions select,.z-actions input:not([type=checkbox]){box-sizing:border-box;min-height:36px;max-width:100%;border:1px solid var(--cc-border);border-radius:8px;background:var(--cc-card);color:var(--primary-text-color);padding:6px 10px;font:inherit}.z-actions select:focus-visible,.z-actions input:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}` + maintenanceCss + uiCss + nativeSurfaceCss + finalResponsiveCss + css + `.z-scan-spinner{width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:z-spin 1s linear infinite}@keyframes z-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.z-scan-spinner{animation:none}}` + ux3Css + mobile4Css + mobileNavCss + mobileFilterCss + mobileDetailCss + haTheme4Css + detail41Css + inventory41Css + polish41Css + polish42Css + ` .z-priority-list{display:grid;gap:6px}.z-priority-row{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:var(--card-background-color);color:var(--primary-text-color);border:1px solid var(--divider-color);border-radius:12px;padding:10px;cursor:pointer;box-sizing:border-box;font:inherit}.z-priority-content{flex:1;min-width:0;display:grid;gap:4px}.z-priority-line{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.z-priority-line strong{font-size:14px;overflow-wrap:anywhere}.z-priority-line>span:last-child{text-align:right}.z-priority-meta{font-size:12px;color:var(--secondary-text-color);overflow-wrap:anywhere}.z-critical{color:var(--error-color)}.z-warning{color:var(--warning-color,#e5ac40)}.z-priority-row:focus-visible{outline:2px solid var(--primary-color)}.z-head cc-ha-action{border:1px solid var(--divider-color);border-radius:8px;color:var(--primary-color)} ` + `@media(min-width:601px){.cc-device-dialog .detailfooter-left details.cc-more{display:contents!important}.cc-device-dialog .cc-more>summary{display:none!important}.cc-device-dialog .cc-more>div,.cc-device-dialog .cc-more[open]>div{display:flex!important;position:static!important;flex-direction:row!important;align-items:center!important;width:auto!important;max-width:none!important;padding:0!important;border:0!important;box-shadow:none!important;background:transparent!important;gap:8px}.cc-device-dialog .detailfooter-left{flex-wrap:wrap!important}.cc-device-dialog .cc-more>div>cc-ha-action{border:1px solid var(--divider-color);border-radius:8px;min-height:44px;color:var(--primary-text-color)}}.mqtt-monitor-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important}@media(max-width:600px){.mqtt-monitor-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}` + `@media(max-width:700px){.z-responsive-table{overflow:visible!important}.z-responsive-table table,.z-responsive-table tbody{display:block;width:100%;min-width:0!important}.z-responsive-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.z-responsive-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:12px;margin:0 0 8px;border:1px solid var(--cc-border);border-radius:var(--cc-radius);background:var(--cc-card)}.z-responsive-table td{display:block;min-width:0;white-space:normal!important;overflow-wrap:anywhere;padding:4px!important;border:0!important}.z-responsive-table td:first-child{grid-column:1/-1}.z-responsive-table td[data-label]::before{content:attr(data-label);display:block;font-size:12px;color:var(--cc-muted);margin-bottom:4px}.z-responsive-table .z-meter{max-width:100%}}`);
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
    this._entityRegistry=new Map(); this._entityRegistryLoaded=false; this._entityRegistryLoading=null; this._configBusy=false; this._zcl=null; this._scanState = {}; this._scanPoll = null; this._refreshTimer = null; this._topologyTask = null; this._loadPromise = null; this._hass = null; this._panel = null;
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
    this._z2mLoop=new VisiblePoll(async()=>{
      if(!['z2m','unified','multiprovider','multi-battery'].includes(this.section)||!this.admin||!this._hass?.callWS)return true;
      await this.z2mRefreshInventory();
      return !this._z2mInventoryError;
    },()=>30000);
    this._scanLoop.start();this._inventoryLoop.start();this._z2mLoop.start();
    if(this._hass&&!document.hidden)this.loadHistory({silent:true});
  }
  disconnectedCallback() {
    finishPrompt(this,false);
    super.disconnectedCallback();
    this._scanLoop?.stop();this._inventoryLoop?.stop();this._z2mLoop?.stop();if(this._zclReconfigureTimer)clearTimeout(this._zclReconfigureTimer);this._zclReconfigureUnsubscribe?.();this._zclReconfigureUnsubscribe=null;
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
        let providers;
        try { providers=await boundedRead(this._hass.callWS({type:'zigbee_control_center/providers'})); } catch (_) { /* Older backend: retain ZHA behavior. */ }
        if(Array.isArray(providers?.zigbee2mqtt?.networks)&&this.isConnected){
          this._z2mInventory=providers.zigbee2mqtt.networks;
          this._z2mInventoryError=providers.zigbee2mqtt.startup_error||'';
        }
        if (typeof providers?.zha?.configured==='boolean') {
          const wasAbsent=this._zhaAbsent;
          this._zhaAbsent=!providers.zha.configured;
          if(this._zhaAbsent) {
            this._zhaDevices=[]; this._loadError='';
            if(!wasAbsent || !['multiprovider','unified','z2m','settings','multi-battery','multi-anomalies','z2m-history','z2m-mesh'].includes(this.section)) this.section='multiprovider';
            if(!document.hidden)await this.z2mRefreshInventory();
            return;
          }
        }
        const snapshot = await boundedRead(fetchZhaSnapshot(this._hass));
        await this.loadEntityRegistry();
        if(!this.isConnected)return;
        this._zhaDevices = snapshot.devices;
        this._areas = snapshot.areas;
        this._inventoryUpdated = snapshot.fetchedAt;
        if(this.section==='overview'&&this._z2mInventory?.length&&!this._initialProviderViewResolved)this.section='multiprovider';
        this._initialProviderViewResolved=true;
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
    if (this._zhaAbsent || !this.admin || !this._hass?.callWS || this._syncing) return;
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
    return supportReport({integration:'zigbee',version:'1.1.2',core:this._hass?.config?.version,devices:data.devices,journal:this._configurationHistory,journalAvailable:Array.isArray(this._configurationHistory)&&!this._configurationHistoryError,inventoryError:this._loadError,journalError:this._configurationHistoryError,scanError:state.schedule_error||state.journal_error||state.status==='failed',scans:state.records,historySamples:data.history.length,scheduled:state.auto_enabled});
  }
  async downloadSupport(){
    if(!this.admin)return;
    await this.loadConfigurationHistory();
    downloadReport(this.supportSummary(),'zigbee-control-center-support.json');
  }
  diagnosticSummary(){
    const r=this.supportSummary();
    const compact=(title,items)=>html`<h3>${title}</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:8px">${items.map(([label,value])=>html`<div style="border:1px solid var(--divider-color);border-radius:8px;padding:12px"><div class="cc-caption">${label}</div><strong>${value}</strong></div>`)}</div>`;
    return html`<cc-ha-card class="cc-card"><h2>Centro diagnostico</h2><p class="cc-caption">Report aggregato, senza nomi, indirizzi, identificativi o testi di errore.</p>${compact('Anomalie rilevate',[['Offline',r.devices.offline],['LQI non disponibile',r.devices.signal_missing],['Batterie ≤ 20%',r.devices.battery_low],['Scansioni fallite',r.scans.results.failed],['Configurazioni non confermate',r.configuration.available?r.configuration.results.unconfirmed:'Non acquisito']])}${compact('Stato delle sorgenti',[['Inventario',r.errors.inventory?'Errore rilevato':'Nessun errore segnalato'],['Scansioni',r.errors.scan?'Errore rilevato':'Nessun errore segnalato'],['Storico configurazioni',r.configuration.available?'Disponibile':'Non acquisito o in errore']])}</cc-ha-card>`;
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

 configurationView(d) {
   const items=this.configurationEntities(d);
   return html`<cc-ha-card class="cc-card"><h2>Configurazione · ${d.name}</h2><p class="cc-caption">Parametri esposti da ZHA come entità di configurazione. I dispositivi a batteria potrebbero richiedere un risveglio. Per attributi e reporting ZCL usa la sezione dedicata sottostante.</p>${items.length?items.map(({id,state})=>{const domain=id.split('.')[0],a=state?.attributes||{},disabled=!this.admin||this._configBusy||d.status==='offline'||!state||['unknown','unavailable'].includes(state.state);return html`<div class="z-setting"><span>${a.friendly_name||id} · ${state?.state??'—'} ${a.unit_of_measurement||''}</span><div class="z-actions">${domain==='number'?html`<input aria-label=${id} type="number" min=${a.min} max=${a.max} step=${a.step} .value=${state?.state||''} ?disabled=${disabled}>`:html`<select aria-label=${id} .value=${state?.state||''} ?disabled=${disabled}>${(domain==='select'?a.options||[]:['off','on']).map(v=>html`<option value=${v}>${v}</option>`)}</select>`}<button ?disabled=${disabled} @click=${ev=>this.applyConfiguration(d,id,ev.currentTarget.parentElement.querySelector('input,select').value)}>Applica</button></div></div>`; }):html`<p>Nessuna entità di configurazione compatibile rilevata.</p>`}</cc-ha-card>`;
 }
 async applyConfigurationBatch(rows,raw){
   if(!this.admin||this._configBusy||!rows.length||String(raw).trim()==='')return;
   const targets=rows.filter(({d,item})=>d.status==='online'&&item.state&&!['unknown','unavailable'].includes(item.state.state));
   if(!targets.length)return;
   if(!await confirmPrompt(this,'Applicare il valore '+raw+' a '+targets.length+' entità selezionate? Ogni dispositivo verrà validato separatamente.'))return;
   this._configBusy=true;this.requestUpdate();
   const outcomes=[];
   try{
     for(const {d,item} of targets){
       try{const r=await this._hass.callWS({type:'zigbee_control_center/configuration_entity',entity_id:item.id,value:String(raw),confirm:true});outcomes.push({name:d.name,id:item.id,status:r.status});}
       catch(e){outcomes.push({name:d.name,id:item.id,status:String(e.message||e)});}
     }
   }finally{this._batchOutcomes=outcomes;this._configBusy=false;await this.loadConfigurationHistory();this.requestUpdate();}
 }
 configurationOverview(data) {
   const rows=data.devices.filter(d=>this.configurationEntities(d).length);
   const candidates=rows.flatMap(d=>this.configurationEntities(d).map(item=>({d,item}))).filter(({d,item})=>d.status==='online'&&item.state&&!['unknown','unavailable'].includes(item.state.state));
   const signature=({d,item})=>JSON.stringify([d.manufacturer,d.model,item.id.split('.')[0],item.registry?.translation_key||item.registry?.original_name||item.id,item.state.attributes?.min,item.state.attributes?.max,item.state.attributes?.step,item.state.attributes?.options]);
   const groups=new Map();
   for(const row of candidates){const key=signature(row);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
   const compatible=[...groups].filter(([,rs])=>rs.length>1);
   const key=compatible.some(([k])=>k===this._batchKey)?this._batchKey:compatible[0]?.[0], matches=groups.get(key)||[];
   const selected=matches.filter(({d,item})=>this._batchSelected?.has(item.id)&&d.status==='online');
   return html`<cc-ha-card class="cc-card"><h2>Configurazioni dispositivi</h2><p class="cc-caption">Dispositivi con parametri esposti da ZHA: ${rows.length}</p>${rows.map(d=>html`<div class="z-setting"><span>${d.name} · ${this.configurationEntities(d).length} parametri</span><button @click=${()=>{this.go(d.id);this.detailTab='configuration';}}>Configura</button></div>`)}</cc-ha-card>
   <cc-ha-card class="cc-card"><h2>Configurazione multipla</h2><p class="cc-caption">Solo entità con stesso produttore, modello, parametro e vincoli. I dispositivi offline sono esclusi.</p>
   ${compatible.length?html`<select aria-label="Parametro comune" .value=${key} @change=${ev=>{this._batchKey=ev.target.value;this._batchSelected=new Set();this._batchOutcomes=[];this.requestUpdate();}}>${compatible.map(([k,rs])=>html`<option value=${k} ?selected=${k===key}>${rs[0].d.model} · ${rs[0].item.registry?.original_name||rs[0].item.id} (${rs.length})</option>`)}</select>
   ${matches.map(({d,item})=>html`<div class="z-setting"><label><input type="checkbox" ?checked=${this._batchSelected?.has(item.id)} ?disabled=${this._configBusy||d.status!=='online'||['unknown','unavailable'].includes(item.state.state)} @change=${ev=>{this._batchSelected=new Set(this._batchSelected||[]);ev.target.checked?this._batchSelected.add(item.id):this._batchSelected.delete(item.id);this.requestUpdate();}}> ${d.name}</label><span>${item.state.state}</span></div>`)}
   <div class="z-actions"><input id="batch-value" aria-label="Nuovo valore" placeholder="Nuovo valore"><button ?disabled=${!this.admin||this._configBusy||!selected.length} @click=${ev=>this.applyConfigurationBatch(selected,ev.currentTarget.parentElement.querySelector('input').value)}>Applica a ${selected.length}</button></div>`:html`<p>Nessun gruppo di parametri compatibili.</p>`}
   ${(this._batchOutcomes||[]).map(r=>html`<div class="z-setting"><span>${r.name} · ${r.id}</span><span>${r.status==='state_verified'?'Stato HA verificato':r.status}</span></div>`)}</cc-ha-card>${this.configurationHistoryView()}`;
 }

  detail(d, data) {
    const tabs = [['general', this.tr('Generale','General')], ['mesh', this.tr('Rete mesh','Mesh network')], ['battery', this.tr('Batteria','Battery')], ['routing', 'Routing'], ['configuration', 'Configurazione'], ['diagnostics', this.tr('Diagnostica','Diagnostics')]];
    let body = '';
    if (this.detailTab === 'configuration') body = html`${this.configurationView(d)}${this.zclView(d)}`;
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

  async z2mLoad(save=false) {
    if (!this.admin || this._z2mBusy || !this._hass?.callWS) return;
    this._z2mBusy=true; this._z2mError=''; this.requestUpdate();
    try {
      if(save) await this._hass.callWS({type:'zigbee_control_center/z2m/networks/save',networks:this._z2mDraft.map(n=>({...n}))});
      const result=await this._hass.callWS({type:'zigbee_control_center/z2m/networks/get'});
      this._z2mDraft=result.networks.map(n=>({...n}));
      this._z2mStatus=result.status;
      if(Array.isArray(result.status))this._z2mInventory=result.status;
      this._z2mError=result.startup_error||'';
    } catch (_) { this._z2mError=this.tr('Operazione non confermata. Ricaricare la configurazione.','Operation not confirmed. Reload configuration.'); }
    finally { this._z2mBusy=false; this.requestUpdate(); }
  }

  async z2mRefreshInventory() {
    if (!this.admin || this._z2mInventoryBusy || !this._hass?.callWS) return;
    this._z2mInventoryBusy=true; this.requestUpdate();
    try {
      const result=await boundedRead(this._hass.callWS({type:'zigbee_control_center/z2m/networks/status'}));
      if(!Array.isArray(result.status))throw Error('Invalid inventory response');
      if(!this.isConnected)return;
      this._z2mInventory=result.status;
      this._z2mInventoryError=result.startup_error||'';
    } catch (_) {
      this._z2mInventoryError=this.tr('Lettura inventario non riuscita','Inventory read failed');
    } finally { this._z2mInventoryBusy=false; this.requestUpdate(); }
  }

  z2mTelemetryField(device, field, label, value) {
    const status=device.telemetry_freshness?.[field]?.status;
    const labels={recent:this.tr('Recente','Recent'),stale:this.tr('Obsoleto','Stale'),
      retained:this.tr('Retained MQTT','MQTT retained'),unknown:this.tr('Sconosciuto','Unknown')};
    return html`<div class="z-setting"><span>${label}: <strong>${value ?? '—'}</strong></span>
      <small>${labels[status] || labels.unknown}</small></div>`;
  }

  openUnifiedInventory(provider='',network='',availability='') {
    this._unifiedProvider=provider;
    this._unifiedNetwork=network?JSON.stringify([provider,network]):'';
    this._unifiedAvailability=availability;
    this._unifiedRole='';this._unifiedSearch='';
    this.navigate('unified');this.requestUpdate();
  }

  async loadZ2mMesh(scan=false) {
    if(!this.admin||this._z2mMeshBusy)return;
    this._z2mMeshBusy=true;this._z2mMeshError=false;this.requestUpdate();
    try{
      if(scan&&this._z2mMeshNetwork)await this._hass.callWS({type:'zigbee_control_center/z2m/topology/scan',network_id:this._z2mMeshNetwork});
      const result=await boundedRead(this._hass.callWS({type:'zigbee_control_center/z2m/topology'}));
      if(!Array.isArray(result.networks))throw Error('Invalid topology');
      this._z2mMeshNetworks=result.networks;
      if(!result.networks.some(n=>n.network_id===this._z2mMeshNetwork))this._z2mMeshNetwork=result.networks[0]?.network_id||'';
    }catch{this._z2mMeshError=true;}
    finally{this._z2mMeshBusy=false;this.requestUpdate();}
  }

  async loadMeshEvolution() {
    const network=this._z2mMeshNetwork;
    if(!this.admin||!network||this._meshEvolutionBusy)return;
    this._meshEvolutionBusy=true;this._meshEvolutionError=false;this.requestUpdate();
    try{
      const data=await boundedRead(this._hass.callWS({type:'zigbee_control_center/z2m/topology/history',network_id:network}));
      if(!Array.isArray(data.maps))throw Error('Invalid archive');
      this._meshEvolution={network,maps:data.maps};this._meshOld=Math.max(0,data.maps.length-2);this._meshNew=Math.max(0,data.maps.length-1);
    }catch{this._meshEvolutionError=true;}
    finally{this._meshEvolutionBusy=false;this.requestUpdate();}
  }

  meshEvolutionView() {
    const maps=this._meshEvolution&&this._meshEvolution.network===this._z2mMeshNetwork?this._meshEvolution.maps:[];
    const old=maps[this._meshOld],current=maps[this._meshNew];
    const ids=m=>new Set(m.nodes.map(n=>n.device_id));
    const edges=m=>{const out=new Map();for(const l of m.links){const k=JSON.stringify([l.source,l.target]);out.set(k,[...(out.get(k)||[]),l.link_quality]);}return out;};
    const difference=(a,b)=>[...a].filter(k=>!b.has(k));
    const selector=(label,index,change)=>html`<label>${label}<select aria-label=${label} .value=${String(index)} @change=${e=>{change(Number(e.target.value));this.requestUpdate();}}>${maps.map((m,i)=>html`<option value=${i} ?selected=${i===index}>${new Date(m.received_at*1000).toLocaleString()}</option>`)}</select></label>`;
    const list=(label,items)=>html`<details><summary>${label}: ${items.length}</summary>${items.map(x=>html`<p>${x}</p>`)}</details>`;
    let comparison=nothing;
    if(old&&current&&this._meshOld<this._meshNew){
      const a=ids(old),b=ids(current),x=edges(old),y=edges(current);
      const changed=[...x.keys()].filter(k=>x.get(k).length===1&&y.get(k)?.length===1&&Number.isFinite(x.get(k)[0])&&Number.isFinite(y.get(k)[0])&&x.get(k)[0]!==y.get(k)[0]).map(k=>JSON.parse(k).join(' → ')+' · '+x.get(k)[0]+' → '+y.get(k)[0]);
      comparison=html`${list(this.tr('Nuovi nodi','Added nodes'),difference(b,a))}
      ${list(this.tr('Nodi non più riportati','Nodes no longer reported'),difference(a,b))}
      ${list(this.tr('Nuovi collegamenti','Added links'),difference(y.keys(),x).map(k=>JSON.parse(k).join(' → ')))}
      ${list(this.tr('Collegamenti non più riportati','Links no longer reported'),difference(x.keys(),y).map(k=>JSON.parse(k).join(' → ')))}
      ${list(this.tr('Variazioni LQI','LQI changes'),changed)}`;
    }
    return html`<section><h3>Mesh Evolution</h3><cc-ha-action ?disabled=${this._meshEvolutionBusy||!this._z2mMeshNetwork} @click=${()=>this.loadMeshEvolution()}>${this.tr('Carica storico mappe','Load map history')}</cc-ha-action>
    ${this._meshEvolutionError?html`<p role="alert">${this.tr('Storico non disponibile','History unavailable')}</p>`:nothing}
    ${maps.length<2?html`<p>${this.tr('Servono almeno due mappe archiviate','At least two archived maps required')}</p>`:html`${selector(this.tr('Mappa precedente','Earlier map'),this._meshOld,v=>this._meshOld=v)}${selector(this.tr('Mappa successiva','Later map'),this._meshNew,v=>this._meshNew=v)}${this._meshOld>=this._meshNew?html`<p>${this.tr('Selezionare mappe in ordine temporale','Select maps in chronological order')}</p>`:comparison}`}
    <p>${this.tr('Differenze osservate, non guasti confermati.','Observed differences, not confirmed faults.')}</p></section>`;
  }

  z2mMeshView() {
    const networks=this._z2mMeshNetworks||[];
    const network=networks.find(n=>n.network_id===this._z2mMeshNetwork);
    const map=network?.map;
    const nodes=map?.nodes||[], links=map?.links||[];
    const connected=new Set(links.flatMap(l=>[l.source,l.target]));
    const isolated=nodes.filter(n=>!connected.has(n.device_id));
    const weak=links.filter(l=>Number.isFinite(l.link_quality)&&l.link_quality<80);
    const unknown=links.filter(l=>!Number.isFinite(l.link_quality));
    const routers=nodes.filter(n=>n.role==='Router');
    const coordinator=nodes.filter(n=>n.role==='Coordinator');
    const positions=new Map(nodes.map((n,i)=>[n.device_id,{x:160+125*Math.cos(i*2*Math.PI/Math.max(1,nodes.length)),y:160+125*Math.sin(i*2*Math.PI/Math.max(1,nodes.length))}]));
    const selected=nodes.find(n=>n.device_id===this._z2mMeshNode);
    return html`<cc-ha-card class="cc-card"><h2>${this.tr('Topologia Zigbee2MQTT','Zigbee2MQTT topology')}</h2>
      <label>${this.tr('Rete mesh MQTT','MQTT mesh network')}<select aria-label=${this.tr('Rete mesh MQTT','MQTT mesh network')} .value=${this._z2mMeshNetwork||''} @change=${ev=>{this._z2mMeshNetwork=ev.target.value;this._z2mMeshNode='';this.requestUpdate();}}>${networks.map(n=>html`<option value=${n.network_id} ?selected=${n.network_id===this._z2mMeshNetwork}>${n.network_id}</option>`)}</select></label>
      <div class="z-actions"><cc-ha-action ?disabled=${this._z2mMeshBusy} @click=${()=>this.loadZ2mMesh()}>${this.tr('Aggiorna mappa','Refresh map')}</cc-ha-action>
      <cc-ha-action ?disabled=${this._z2mMeshBusy||!network||network.busy} @click=${()=>this.loadZ2mMesh(true)}>${this.tr('Avvia scansione mesh','Start mesh scan')}</cc-ha-action></div>
      ${this._z2mMeshError?html`<p role="alert">${this.tr('Richiesta mappa non riuscita','Map request failed')}</p>`:nothing}
      ${!map?html`<p>${this.tr('Mappa non acquisita','Map not acquired')}</p>`:html`
        <p>${new Date(map.received_at*1000).toLocaleString()} · ${nodes.length} ${this.tr('nodi','nodes')} · ${links.length} ${this.tr('collegamenti','links')}</p>
        <div class="z-actions">
          <span>${this.tr('Coordinator','Coordinators')}: ${coordinator.length}</span>
          <span>${this.tr('Router','Routers')}: ${routers.length}</span>
          <span>${this.tr('Collegamenti deboli','Weak links')}: ${weak.length}</span>
          <span>${this.tr('LQI sconosciuto','Unknown LQI')}: ${unknown.length}</span>
          <span>${this.tr('Nodi senza collegamenti riportati','Nodes without reported links')}: ${isolated.length}</span>
        </div>
        <details><summary>${this.tr('Analisi collegamenti','Link analysis')}</summary>
          ${weak.map(l=>html`<p>${l.source} → ${l.target} · LQI ${l.link_quality}</p>`)}
          ${isolated.map(n=>html`<p>${n.device_id} · ${this.tr('Nessun collegamento riportato','No reported link')}</p>`)}
          <p>${this.tr('LQI inferiore a 80: soglia indicativa. Un nodo senza collegamenti riportati non è necessariamente offline.','LQI below 80: indicative threshold. A node without reported links is not necessarily offline.')}</p>
        </details>
        <svg viewBox="0 0 320 320" style="width:100%;max-height:520px" role="img" aria-label=${this.tr('Mappa mesh riportata','Reported mesh map')}>
          ${links.map(l=>{const a=positions.get(l.source),b=positions.get(l.target);return a&&b?html`<line x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y} stroke=${l.link_quality==null?'var(--secondary-text-color)':l.link_quality<80?'var(--error-color)':'var(--success-color)'} stroke-width="1.5" opacity=".7"></line>`:nothing;})}
          ${nodes.map(n=>{const p=positions.get(n.device_id);return html`<circle cx=${p.x} cy=${p.y} r=${n.role==='Coordinator'?9:n.role==='Router'?7:5} fill=${n.role==='Coordinator'?'var(--primary-color)':n.role==='Router'?'var(--success-color)':'var(--secondary-text-color)'}><title>${n.device_id} · ${n.role||'?'}</title></circle>`;})}
        </svg>
        <label>${this.tr('Nodo mesh','Mesh node')}<select aria-label=${this.tr('Nodo mesh','Mesh node')} .value=${this._z2mMeshNode||''} @change=${ev=>{this._z2mMeshNode=ev.target.value;this.requestUpdate();}}><option value="">—</option>${nodes.map(n=>html`<option value=${n.device_id}>${n.device_id} · ${n.role||'?'}</option>`)}</select></label>
        ${selected?html`<p><strong>${selected.device_id}</strong> · ${selected.role||'?'}</p>${links.filter(l=>l.source===selected.device_id||l.target===selected.device_id).map(l=>html`<p>${l.source} → ${l.target} · LQI ${l.link_quality??'—'}</p>`)}`:nothing}
        <p>${this.tr('Mappa riportata, non verifica della connettività in tempo reale.','Reported map, not live connectivity verification.')}</p>`}
      ${this.meshEvolutionView()}
    </cc-ha-card>`;
  }

  async loadZ2mHistory() {
    if(!this.admin||this._z2mHistoryBusy)return;
    this._z2mHistoryBusy=true;this.requestUpdate();
    try{
      const data=await boundedRead(this._hass.callWS({type:'zigbee_control_center/z2m/history'}));
      if(!Array.isArray(data.rows))throw Error('Invalid history');
      this._z2mHistory=data.rows;this._z2mHistoryError=false;
    }catch{this._z2mHistoryError=true;}
    finally{this._z2mHistoryBusy=false;this.requestUpdate();}
  }

  z2mHistoryView() {
    const rows=this._z2mHistory||[];
    const keys=[...new Set(rows.map(r=>JSON.stringify([r.network_id,r.device_id])))];
    const selected=keys.includes(this._z2mHistoryDevice)?this._z2mHistoryDevice:keys[0];
    const days=Number(this._z2mHistoryDays||0);
    const cutoff=days?Date.now()/1000-days*86400:0;
    const samples=rows.filter(r=>JSON.stringify([r.network_id,r.device_id])===selected&&r.time>=cutoff);
    const chart=(field,max,label)=>{
      const points=samples.filter(r=>r.field===field).sort((a,b)=>a.time-b.time);
      const first=points[0]?.time||0,last=points.at(-1)?.time||first;
      const values=points.map(p=>p.value), threshold=field==='battery'?20:80;
      return html`<h3>${label}</h3>${points.length?html`
        <svg viewBox="0 0 320 120" style="width:100%;max-height:200px" role="img" aria-label=${label}>
          <path d="M25 5 V100 H315" stroke="currentColor" fill="none" opacity=".5"></path>
          <text x="0" y="12" font-size="9" fill="currentColor">${max}</text><text x="8" y="100" font-size="9" fill="currentColor">0</text>
          <line x1="25" x2="315" y1=${100-95*threshold/max} y2=${100-95*threshold/max} stroke="var(--error-color)" stroke-dasharray="4 4"></line>
          <polyline fill="none" stroke="var(--primary-color)" stroke-width="2" points=${points.map(p=>[25+290*(p.time-first)/Math.max(1,last-first),100-95*p.value/max].join(',')).join(' ')}></polyline>
          ${points.length===1?html`<circle cx="25" cy=${100-95*points[0].value/max} r="3" fill="var(--primary-color)"></circle>`:nothing}
        </svg><small>${new Date(first*1000).toLocaleString()} — ${new Date(last*1000).toLocaleString()} · ${points.length} ${this.tr('campioni','samples')}</small><div class="z-actions"><span>${this.tr('Minimo','Minimum')}: ${Math.min(...values)}</span><span>${this.tr('Media','Average')}: ${(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1)}</span><span>${this.tr('Massimo','Maximum')}: ${Math.max(...values)}</span><span>${this.tr('Soglia attenzione','Attention threshold')}: ${threshold}</span></div>
      `:html`<p>${this.tr('Nessun campione','No samples')}</p>`}`;
    };
    return html`<cc-ha-card class="cc-card"><h2>${this.tr('Storico telemetria Zigbee2MQTT','Zigbee2MQTT telemetry history')}</h2>
      <cc-ha-action ?disabled=${this._z2mHistoryBusy} @click=${()=>this.loadZ2mHistory()}>${this.tr('Aggiorna storico','Refresh history')}</cc-ha-action>
      ${this._z2mHistoryError?html`<p role="alert">${this.tr('Storico non disponibile','History unavailable')}</p>`:nothing}
      ${!this._z2mHistory?html`<p>${this.tr('Storico non ancora acquisito','History not yet loaded')}</p>`:nothing}
      <label>${this.tr('Rete e dispositivo','Network and device')} <select aria-label=${this.tr('Rete e dispositivo','Network and device')} .value=${selected||''} @change=${ev=>{this._z2mHistoryDevice=ev.target.value;this.requestUpdate();}}>${keys.map(k=>html`<option value=${k} ?selected=${k===selected}>${JSON.parse(k).join(' · ')}</option>`)}</select></label>
      <label>${this.tr('Periodo storico','History period')} <select aria-label=${this.tr('Periodo storico','History period')} .value=${String(days)} @change=${ev=>{this._z2mHistoryDays=ev.target.value;this.requestUpdate();}}>${[[0,this.tr('Tutto','All')],[1,'24 h'],[7,this.tr('7 giorni','7 days')],[30,this.tr('30 giorni','30 days')]].map(([v,n])=>html`<option value=${v} ?selected=${v===days}>${n}</option>`)}</select></label>
      ${chart('battery',100,this.tr('Batteria (%)','Battery (%)'))}
      ${chart('link_quality',255,'LQI')}
      <p class="cc-caption">${this.tr('Campioni MQTT acquisiti, non misure continue.','Collected MQTT samples, not continuous measurements.')}</p>
    </cc-ha-card>`;
  }

  async loadMultiAnomalies(notify) {
    if(!this.admin||this._multiAnomalyBusy)return;
    this._multiAnomalyBusy=true;this.requestUpdate();
    try{
      this._multiAnomalyData=await boundedRead(this._hass.callWS({type:'zigbee_control_center/multiprovider/anomalies',...(typeof notify==='boolean'?{notify}:{})}));
      this._multiAnomalyError=false;
    }catch{this._multiAnomalyError=true;}
    finally{this._multiAnomalyBusy=false;this.requestUpdate();}
  }

  multiAnomalyView() {
    const data=this._multiAnomalyData;
    const decode=(key)=>{try{const v=JSON.parse(key);return Array.isArray(v)&&v.length===4?v:['','','',key];}catch{return ['','','',key];}};
    const rows=[...Object.entries(data?.active||{}).map(([key,v])=>({key,time:v.opened_at,state:'active'})),...(data?.history||[])].map(r=>({...r,parts:decode(r.key)}));
    const query=(this._multiAnomalySearch||'').toLowerCase();
    const filtered=rows.filter(r=>(!this._multiAnomalyProvider||r.parts[0]===this._multiAnomalyProvider)&&(!this._multiAnomalyState||r.state===this._multiAnomalyState)&&r.parts.join(' ').toLowerCase().includes(query)).sort((a,b)=>b.time-a.time);
    const select=(label,value,choices,change)=>html`<label>${label}<select aria-label=${label} .value=${value} @change=${ev=>{change(ev.target.value);this.requestUpdate();}}>${choices.map(([k,n])=>html`<option value=${k} ?selected=${k===value}>${n}</option>`)}</select></label>`;
    return html`<cc-ha-card class="cc-card"><h2>${this.tr('Storico anomalie multiprovider','Multiprovider anomaly history')}</h2>
      <cc-ha-action ?disabled=${this._multiAnomalyBusy} @click=${()=>this.loadMultiAnomalies()}>${this.tr('Aggiorna storico','Refresh history')}</cc-ha-action>
      ${this._multiAnomalyError?html`<p role="alert">${this.tr('Storico non disponibile','History unavailable')}</p>`:nothing}
      ${!data?html`<p>${this.tr('Storico non ancora acquisito','History not yet loaded')}</p>`:nothing}
      ${data&&typeof data.notify==='boolean'?html`<label><input type="checkbox" .checked=${data.notify} ?disabled=${this._multiAnomalyBusy} @change=${ev=>this.loadMultiAnomalies(ev.target.checked)}> ${this.tr('Notifiche anomalie confermate','Confirmed anomaly notifications')}</label>`:nothing}
      <div class="z-actions">
        ${select(this.tr('Provider anomalie','Anomaly provider'),this._multiAnomalyProvider||'',[['',this.tr('Tutti','All')],['zha','ZHA'],['zigbee2mqtt','Zigbee2MQTT']],v=>this._multiAnomalyProvider=v)}
        ${select(this.tr('Stato anomalia','Anomaly state'),this._multiAnomalyState||'',[['',this.tr('Tutti','All')],['active',this.tr('Attiva','Active')],['opened',this.tr('Aperta','Opened')],['resolved',this.tr('Risolta','Resolved')]],v=>this._multiAnomalyState=v)}
        <input aria-label=${this.tr('Cerca rete o dispositivo','Search network or device')} .value=${this._multiAnomalySearch||''} @input=${ev=>{this._multiAnomalySearch=ev.target.value;this.requestUpdate();}}>
      </div>
      ${filtered.map(r=>html`<div class="z-setting"><strong>${r.parts[2]}</strong><span>${r.parts[0]} · ${r.parts[1]} · ${r.parts[3]}</span><small>${r.state} · ${new Date(r.time*1000).toLocaleString()}</small></div>`)}
      ${data&&!filtered.length?html`<p>${this.tr('Nessuna anomalia corrispondente','No matching anomalies')}</p>`:nothing}
    </cc-ha-card>`;
  }

  multiBatteryView(data) {
    const all=unifiedInventory(this._zhaAbsent?[]:data.devices,this._z2mInventory);
    const provider=this._batteryProvider||'';
    const key=d=>JSON.stringify([d.provider,d.network_id]);
    const networks=[...new Map(all.filter(d=>!provider||d.provider===provider).map(d=>[key(d),d])).entries()];
    const network=networks.some(([k])=>k===this._batteryNetwork)?this._batteryNetwork:'';
    const scoped=all.filter(d=>(!provider||d.provider===provider)&&(!network||key(d)===network));
    const known=scoped.filter(d=>Number.isFinite(d.battery));
    const rows=scoped.filter(d=>this._batteryLevel==='low'?Number.isFinite(d.battery)&&d.battery<=20:this._batteryLevel==='unknown'?d.battery===null:Number.isFinite(d.battery))
      .sort((a,b)=>(a.battery??101)-(b.battery??101)||a.name.localeCompare(b.name)||a.key.localeCompare(b.key));
    const any=this.tr('Tutti','All');
    const select=(label,value,choices,change)=>html`<label>${label} <select aria-label=${label} .value=${value} @change=${ev=>{change(ev.target.value);this.requestUpdate();}}>${choices.map(([k,n])=>html`<option value=${k} ?selected=${k===value}>${n}</option>`)}</select></label>`;
    return html`<cc-ha-card class="cc-card">
      <h2>${this.tr('Batterie multiprovider','Multiprovider batteries')}</h2>
      <p class="cc-caption">${this.tr('Valori riportati, non una verifica della connettività. Un valore assente non indica necessariamente una batteria scarica.','Reported values, not connectivity verification. Missing values do not necessarily indicate a low battery.')}</p>
      ${this._z2mInventoryError?html`<p role="alert">${this._z2mInventoryError}</p>`:nothing}
      ${!Array.isArray(this._z2mInventory)?html`<p>${this.tr('Inventario MQTT non ancora ricevuto','MQTT inventory not yet received')}</p>`:nothing}
      <div class="z-actions">
        ${select(this.tr('Provider batterie','Battery provider'),provider,[['',any],['zha','ZHA'],['zigbee2mqtt','Zigbee2MQTT']],v=>{this._batteryProvider=v;this._batteryNetwork='';})}
        ${select(this.tr('Rete batterie','Battery network'),network,[['',any],...networks.map(([k,d])=>[k,d.provider+' · '+d.network_id])],v=>this._batteryNetwork=v)}
        ${select(this.tr('Livello batteria','Battery level'),this._batteryLevel||'known',[['known',this.tr('Valori noti','Known values')],['low',this.tr('Scariche (≤20%)','Low (≤20%)')],['unknown',this.tr('Valori assenti','Missing values')]],v=>this._batteryLevel=v)}
      </div>
      <p>${this.tr('Batterie scariche','Low batteries')}: ${known.filter(d=>d.battery<=20).length} / ${known.length} · ${this.tr('Valori assenti','Missing values')}: ${scoped.length-known.length}</p>
      <div class="cc-table-wrap z-table z-responsive-table"><table><thead><tr><th>${this.tr('Dispositivo','Device')}</th><th>Provider</th><th>${this.tr('Rete','Network')}</th><th>${this.tr('Batteria','Battery')}</th><th>${this.tr('Qualità del dato','Data quality')}</th></tr></thead><tbody>${rows.map(d=>html`<tr><td><strong class="z-device">${d.name}</strong></td><td data-label="Provider">${d.provider==='zha'?'ZHA':'Zigbee2MQTT'}</td><td data-label=${this.tr("Rete","Network")}>${d.network_id}</td><td data-label=${this.tr("Batteria","Battery")}><span class="z-meter"><span class="z-track"><span style=${'display:block;height:100%;width:'+(d.battery??0)+'%;background:'+(d.battery<=20?'var(--cc-warning)':'var(--cc-success)')}></span></span><strong>${d.battery===null?'—':d.battery+'%'}</strong></span></td><td data-label=${this.tr("Qualità del dato","Data quality")}>${d.provider==='zigbee2mqtt'?this.z2mTelemetryField(d,'battery',this.tr('Batteria','Battery'),d.battery===null?null:d.battery+'%'):this.tr('Inventario ZHA','ZHA inventory')}</td></tr>`)}</tbody></table></div>
      ${!rows.length?html`<p>${this.tr('Nessun dispositivo corrispondente','No matching inventory devices')}</p>`:nothing}
    </cc-ha-card>`;
  }

  multiproviderView(data) {
    const rows=unifiedInventory(this._zhaAbsent?[]:data.devices,this._z2mInventory);
    const summary=summarizeUnifiedInventory(rows);
    const anomalies=unifiedAnomalies(rows);
    const anomalyLabels={low_battery:this.tr('Batteria scarica riportata','Reported low battery'),low_lqi:this.tr('LQI basso riportato','Reported low LQI'),reported_offline:this.tr('Offline riportato','Reported offline'),stale_battery:this.tr('Batteria: dato obsoleto','Battery: stale data'),stale_link_quality:this.tr('LQI: dato obsoleto','LQI: stale data'),stale_availability:this.tr('Disponibilità: dato obsoleto','Availability: stale data')};
    const freshnessLabels={recent:this.tr('Recente','Recent'),stale:this.tr('Obsoleto','Stale'),retained:'MQTT retained',unknown:this.tr('Sconosciuto','Unknown'),unclassified:this.tr('Non classificato','Unclassified')};
    const observations=(items)=>html`<p>${this.tr('Osservazioni','Observations')}: ${items.length}</p>
      <div class="z-alerts">${items.map(a=>html`<div class="z-setting"><strong>${a.name}</strong><span>${anomalyLabels[a.kind]} ${a.value===null?'':a.kind==='low_battery'?a.value+'%':a.kind==='low_lqi'?a.value:''}
      <small> · ${a.provider} · ${a.network_id} · ${freshnessLabels[a.freshness]||freshnessLabels.unknown}</small></span></div>`)}</div>`;
    const t=summary.total;
    const availabilityGroups=[['online',this.tr('Online riportati','Reported online'),'var(--cc-success)'],['offline',this.tr('Offline riportati','Reported offline'),'var(--cc-error)'],['partial',this.tr('Parziali','Partial'),'var(--cc-warning)'],['unknown',this.tr('Sconosciuti','Unknown'),'var(--cc-muted)']];
    const distribution=(d,provider='',network='')=>html`
      <div role="img" aria-label=${availabilityGroups.map(([key,label])=>label+': '+d[key]).join(', ')} style="display:flex;height:12px;border-radius:6px;overflow:hidden;background:var(--cc-border);margin:8px 0">
        ${availabilityGroups.filter(([key])=>d[key]>0).map(([key,label,color])=>html`<span title=${label+': '+d[key]} style=${'width:'+100*d[key]/d.total+'%;background:'+color}></span>`)}
      </div>
      <div class="z-actions">${availabilityGroups.map(([key,label])=>html`<cc-ha-action ?disabled=${!d[key]} @click=${()=>this.openUnifiedInventory(provider,network,key)}>${label}: ${d[key]}</cc-ha-action>`)}</div>`;

    const stats=(d)=>html`<div class="z-actions">
      <span>${this.tr('Dispositivi ricevuti','Received devices')}: <b>${d.total}</b></span>
      <span>${this.tr('Online riportati','Reported online')}: <b>${d.online}</b></span>
      <span>${this.tr('Offline riportati','Reported offline')}: <b>${d.offline}</b></span>
      <span>${this.tr('Parziali','Partial')}: <b>${d.partial}</b></span>
      <span>${this.tr('Sconosciuti','Unknown')}: <b>${d.unknown}</b></span>
      <span>${this.tr('Batterie scariche','Low batteries')}: <b>${d.battery_low} / ${d.battery_known}</b></span>
      <span>${this.tr('LQI basso','Low LQI')}: <b>${d.lqi_low} / ${d.lqi_known}</b></span>
    </div>`;
    return html`<cc-ha-card class="cc-card">
      <h2>${this.tr('Riepilogo multiprovider','Multiprovider summary')}</h2>
      <p class="cc-caption">${this.tr('Statistiche dei soli dispositivi ricevuti; la disponibilità riportata non certifica la connettività.','Statistics of received devices only; reported availability does not verify connectivity.')}</p>
      ${this._z2mInventoryError?html`<p role="alert">${this._z2mInventoryError}</p>`:nothing}
      ${!Array.isArray(this._z2mInventory)?html`<p>${this.tr('Inventario MQTT non ancora ricevuto','MQTT inventory not yet received')}</p>`:nothing}
      <p>${this.tr('Reti con dispositivi','Networks with devices')}: <b>${summary.networks.length}</b></p>
      ${distribution(t)}
      <cc-ha-action @click=${()=>this.openUnifiedInventory()}>${this.tr('Apri inventario completo','Open full inventory')}</cc-ha-action>
      <p>Coordinator: ${t.coordinator} · Router: ${t.router} · EndDevice: ${t.end_device} · ${this.tr('Ruolo sconosciuto','Unknown role')}: ${t.unknown_role}</p>
      <h3>${this.tr('Telemetria MQTT','MQTT telemetry')}</h3>
      <p>${this.tr('Dispositivi con dati obsoleti','Devices with stale data')}: ${t.mqtt_stale_devices} · Retained: ${t.mqtt_retained_devices} · ${this.tr('Sconosciuti','Unknown')}: ${t.mqtt_unknown_devices}</p>
      <p class="cc-caption">${this.tr('Le categorie possono sovrapporsi.','Categories may overlap.')}</p>
      <h3>${this.tr('Osservazioni multiprovider','Multiprovider observations')}</h3>
      <p class="cc-caption">${this.tr('Segnalazioni istantanee, non guasti confermati o notifiche.','Snapshot observations, not confirmed faults or notifications.')}</p>
      ${observations(anomalies)}
      <h3>Provider</h3>
      <div class="z-alerts">${Object.entries(summary.providers).map(([provider,d])=>html`<cc-ha-card class="cc-card"><strong>${provider==='zha'?'ZHA':'Zigbee2MQTT'}</strong>${stats(d)}${distribution(d,provider)}<cc-ha-action @click=${()=>this.openUnifiedInventory(provider)}>${this.tr('Apri dispositivi provider','Open provider devices')}</cc-ha-action></cc-ha-card>`)}</div>
      <h3>${this.tr('Reti con dispositivi','Networks with devices')}</h3>
      <div class="z-alerts">${summary.networks.map(d=>html`<cc-ha-card class="cc-card"><strong>${d.provider==='zha'?'ZHA':'Zigbee2MQTT'} · ${d.network_id}</strong>${stats(d)}${distribution(d,d.provider,d.network_id)}<cc-ha-action @click=${()=>this.openUnifiedInventory(d.provider,d.network_id)}>${this.tr('Apri dispositivi rete','Open network devices')}</cc-ha-action></cc-ha-card>`)}</div>
    </cc-ha-card>`;
  }

  unifiedInventoryView(data) {
    const all=unifiedInventory(this._zhaAbsent?[]:data.devices,this._z2mInventory);
    const provider=this._unifiedProvider||'';
    const networkKey=d=>JSON.stringify([d.provider,d.network_id]);
    const networks=[...new Map(all.filter(d=>!provider||d.provider===provider).map(d=>[networkKey(d),d])).entries()];
    const network=networks.some(([key])=>key===this._unifiedNetwork)?this._unifiedNetwork:'';
    const query=(this._unifiedSearch||'').trim().toLowerCase();
    const rows=all.filter(d=>(!provider||d.provider===provider)&&(!network||networkKey(d)===network)
      &&(!this._unifiedRole||d.role===this._unifiedRole)
      &&(!this._unifiedAvailability||(d.availability||'unknown')===this._unifiedAvailability)
      &&(!query||[d.name,d.device_id,d.manufacturer,d.model,d.role].join(' ').toLowerCase().includes(query)));
    const sortFields=[['name',this.tr('Nome','Name')],['battery',this.tr('Batteria','Battery')],['link_quality','LQI'],['provider','Provider'],['network_id',this.tr('Rete','Network')],['availability',this.tr('Disponibilità riportata','Reported availability')]];
    const field=sortFields.some(([key])=>key===this._unifiedSort)?this._unifiedSort:'name';
    const direction=this._unifiedDescending?-1:1;
    const collator=new Intl.Collator(this._hass?.language?.startsWith('it')?'it':'en',{numeric:true,sensitivity:'base'});
    const value=d=>['battery','link_quality'].includes(field)?(Number.isFinite(d[field])?d[field]:null):(typeof d[field]==='string'&&d[field].trim()?d[field]:null);
    rows.sort((a,b)=>{
      const x=value(a),y=value(b);
      if(x===null||y===null){if(x!==y)return x===null?1:-1;}
      else {const order=typeof x==='number'?x-y:collator.compare(x,y);if(order)return direction*order;}
      return collator.compare(a.name,b.name)||collator.compare(a.key,b.key)||(a.key<b.key?-1:a.key>b.key?1:0);
    });
    const select=(label,value,choices,change)=>html`<label>${label} <select aria-label=${label} .value=${value} @change=${ev=>{change(ev.target.value);this.requestUpdate();}}>${choices.map(([key,name])=>html`<option value=${key} ?selected=${key===value}>${name}</option>`)}</select></label>`;
    const any=this.tr('Tutti','All');
    return html`<cc-ha-card class="cc-card">
      <h2>${this.tr('Inventario unificato','Unified inventory')}</h2>
      <p class="cc-caption">${this.tr('Vista in sola lettura. La disponibilità riportata non certifica la connettività.','Read-only view. Reported availability does not verify connectivity.')}</p>
      ${this._z2mInventoryError?html`<p role="alert">${this._z2mInventoryError}</p>`:nothing}
      ${!Array.isArray(this._z2mInventory)?html`<p>${this.tr('Inventario MQTT non ancora ricevuto','MQTT inventory not yet received')}</p>`:nothing}
      <div class="z-actions">
        ${select(this.tr('Provider inventario','Inventory provider'),provider,[['',any],['zha','ZHA'],['zigbee2mqtt','Zigbee2MQTT']],v=>{this._unifiedProvider=v;this._unifiedNetwork='';})}
        ${select(this.tr('Rete inventario','Inventory network'),network,[['',any],...networks.map(([key,d])=>[key,(d.provider==='zha'?'ZHA':'Zigbee2MQTT')+' · '+d.network_id])],v=>this._unifiedNetwork=v)}
        ${select(this.tr('Ruolo','Role'),this._unifiedRole||'',[['',any],...['Coordinator','Router','EndDevice','Unknown'].map(r=>[r,r])],v=>this._unifiedRole=v)}
        ${select(this.tr('Disponibilità riportata','Reported availability'),this._unifiedAvailability||'',[['',any],...['online','offline','partial','unknown'].map(r=>[r,r])],v=>this._unifiedAvailability=v)}
        ${select(this.tr('Ordina inventario','Sort inventory'),field,sortFields,v=>this._unifiedSort=v)}
        <label><input type="checkbox" aria-label=${this.tr('Ordine decrescente inventario','Inventory descending')} .checked=${!!this._unifiedDescending} @change=${ev=>{this._unifiedDescending=ev.target.checked;this.requestUpdate();}}> ${this.tr('Decrescente','Descending')}</label>
        <label>${this.tr('Cerca inventario','Search inventory')} <input aria-label=${this.tr('Cerca inventario','Search inventory')} .value=${this._unifiedSearch||''} @input=${ev=>{this._unifiedSearch=ev.target.value;this.requestUpdate();}}></label>
      </div>
      <p>${this.tr('Dispositivi ricevuti','Received devices')}: ${all.length} · ${this.tr('Risultati','Results')}: ${rows.length}</p>
      ${!rows.length?html`<p>${this.tr('Nessun dispositivo corrispondente','No matching inventory devices')}</p>`:nothing}
      <div class="cc-table-wrap z-table z-responsive-table"><table><thead><tr>${[this.tr('Dispositivo','Device'),'Provider',this.tr('Rete','Network'),this.tr('Tipo','Type'),this.tr('Stato','Status'),this.tr('Batteria','Battery'),'LQI'].map(label=>html`<th>${label}</th>`)}</tr></thead><tbody>${rows.map(d=>html`<tr>
        <td>${d.provider==='zha'?html`<button class="z-device" @click=${()=>this.go(data.devices.find(z=>String(z.id).toLowerCase()===d.device_id)?.id||d.device_id)}>${d.name}</button>`:html`<strong>${d.name}</strong>`}<div class="cc-caption">${d.manufacturer||'—'} · ${d.model||'—'}</div><div class="cc-caption">${d.device_id}</div></td>
        <td data-label="Provider">${d.provider==='zha'?'ZHA':'Zigbee2MQTT'}</td><td data-label=${this.tr("Rete","Network")}>${d.network_id}</td><td data-label=${this.tr("Tipo","Type")}>${roleLabel(d.role)}</td>
        <td data-label=${this.tr("Stato","Status")}>${d.provider==='zigbee2mqtt'?this.z2mTelemetryField(d,'availability',this.tr('Stato','Status'),d.availability):statusLabel(d.availability||'unknown')}</td>
        <td data-label=${this.tr("Batteria","Battery")}>${d.provider==='zigbee2mqtt'?this.z2mTelemetryField(d,'battery',this.tr('Batteria','Battery'),d.battery===null?null:d.battery+'%'):d.battery===null?'—':d.battery+'%'}</td>
        <td data-label="LQI">${d.provider==='zigbee2mqtt'?this.z2mTelemetryField(d,'link_quality','LQI',d.link_quality===null?null:d.link_quality+' / 255'):d.link_quality??'—'}</td>
      </tr>`)}</tbody></table></div>
      <p class="cc-caption">${this.tr('Connettività effettiva non verificata','Live connectivity not verified')}</p>
    </cc-ha-card>`;
  }

  z2mInventoryView() {
    const networks=this._z2mInventory||[];
    const selected=networks.some(n=>n.network_id===this._z2mNetworkFilter)?this._z2mNetworkFilter:'';
    const query=(this._z2mSearch||'').trim().toLowerCase();
    const filtered=networks.filter(n=>!selected||n.network_id===selected);
    const sortFields=[['name',this.tr('Nome','Name')],['battery',this.tr('Batteria','Battery')],['link_quality','LQI'],['availability',this.tr('Disponibilità riportata','Reported availability')],['manufacturer',this.tr('Produttore','Manufacturer')],['model',this.tr('Modello','Model')]];
    const field=sortFields.some(([key])=>key===this._z2mSort)?this._z2mSort:'name';
    const direction=this._z2mDescending?-1:1;
    const collator=new Intl.Collator(this._hass?.language==='it'?'it':'en',{numeric:true,sensitivity:'base'});
    const value=d=>['battery','link_quality'].includes(field)?(Number.isFinite(d[field])?d[field]:null):(typeof d[field]==='string'&&d[field].trim()?d[field]:null);
    const compare=(a,b)=>{
      const x=value(a),y=value(b);
      if(x===null||y===null){if(x!==y)return x===null?1:-1;}
      else {const order=typeof x==='number'?x-y:collator.compare(x,y);if(order)return direction*order;}
      return collator.compare(a.name||'',b.name||'')||collator.compare(a.device_id||'',b.device_id||'');
    };
    const matching=n=>(n.devices||[]).filter(d=>!query||[d.name,d.device_id,d.manufacturer,d.model,d.role].join(' ').toLowerCase().includes(query)).sort(compare);
    return html`<cc-ha-card class="cc-card"><h2>Zigbee2MQTT</h2>
      <p class="cc-caption">${this.tr('Inventario separato per rete, in sola lettura. I dati possono essere memorizzati dal broker.','Read-only inventory separated by network. Data may be retained by the broker.')}</p>
      <cc-ha-action ?disabled=${!!this._z2mInventoryBusy} @click=${()=>this.z2mRefreshInventory()}>${this.tr('Leggi inventario MQTT','Read MQTT inventory')}</cc-ha-action>
      ${this._z2mInventoryError?html`<p role="alert">${this._z2mInventoryError}</p>`:nothing}
      <div class="z-actions">
        <label>${this.tr('Rete MQTT','MQTT network')} <select aria-label=${this.tr('Rete MQTT','MQTT network')} .value=${selected} @change=${ev=>{this._z2mNetworkFilter=ev.target.value;this.requestUpdate();}}>
          <option value="">${this.tr('Tutte le reti','All networks')}</option>
          ${networks.map(n=>html`<option value=${n.network_id} ?selected=${selected===n.network_id}>${n.network_id}</option>`)}
        </select></label>
        <label>${this.tr('Cerca dispositivi MQTT','Search MQTT devices')} <input type="search" .value=${this._z2mSearch||''} @input=${ev=>{this._z2mSearch=ev.target.value;this.requestUpdate();}}></label>
        <label>${this.tr('Ordina per','Sort by')} <select aria-label=${this.tr('Ordina per','Sort by')} .value=${field} @change=${ev=>{this._z2mSort=ev.target.value;this.requestUpdate();}}>
          ${sortFields.map(([key,label])=>html`<option value=${key} ?selected=${key===field}>${label}</option>`)}
        </select></label>
        <label><input type="checkbox" .checked=${!!this._z2mDescending} @change=${ev=>{this._z2mDescending=ev.target.checked;this.requestUpdate();}}> ${this.tr('Decrescente','Descending')}</label>
      </div>
      ${filtered.map(n=>html`<h3>${n.network_id}</h3>
        <p>${this.tr('Stato riportato dal bridge','Reported bridge state')}: ${n.bridge_reported_state||'—'}</p>
        ${n.inventory_error?html`<p role="alert">${this.tr('Ultimo inventario non valido','Latest inventory invalid')}</p>`:nothing}
        ${Array.isArray(n.devices)?html`<div class="cc-table-wrap z-table z-responsive-table">${matching(n).length===0?html`<p>${this.tr('Nessun dispositivo corrispondente','No matching devices')}</p>`:nothing}<table><thead><tr><th>${this.tr('Dispositivo','Device')}</th><th>${this.tr('Ruolo','Role')}</th><th>${this.tr('Batteria','Battery')}</th><th>LQI</th><th>${this.tr('Disponibilità riportata','Reported availability')}</th><th>${this.tr('Ultimo contatto riportato','Reported last seen')}</th></tr></thead><tbody>${matching(n).map(d=>html`<tr><td><strong>${d.name}</strong><div class="cc-caption">${d.device_id}</div><div class="cc-caption">${d.manufacturer||'—'} · ${d.model||'—'}</div></td><td data-label=${this.tr("Ruolo","Role")}>${d.role||'—'}</td><td data-label=${this.tr("Batteria","Battery")}>${this.z2mTelemetryField(d,'battery',this.tr('Batteria','Battery'),Number.isFinite(d.battery)?d.battery+'%':null)}
          </td><td data-label="LQI">${this.z2mTelemetryField(d,'link_quality','LQI',Number.isFinite(d.link_quality)?d.link_quality+' / 255':null)}
          </td><td data-label=${this.tr("Disponibilità riportata","Reported availability")}>${this.z2mTelemetryField(d,'availability',this.tr('Disponibilità riportata','Reported availability'),d.availability==='online'?'Online':d.availability==='offline'?'Offline':null)}
          </td><td data-label=${this.tr("Ultimo contatto riportato","Reported last seen")}>${this.z2mTelemetryField(d,'last_seen_reported',this.tr('Ultimo contatto riportato','Reported last seen'),d.last_seen_reported)}
          </td></tr>`)}</tbody></table></div><p class="cc-caption">${this.tr('Connettività effettiva non verificata','Live connectivity not verified')}</p>`:html`<p>${this.tr('Inventario non ancora ricevuto','Inventory not yet received')}</p>`}
      `)}
    </cc-ha-card>`;
  }

  z2mSettings() {
    const busy=!!this._z2mBusy;
    const draft=this._z2mDraft;
    return html`<cc-ha-card class="cc-card"><h2>Zigbee2MQTT</h2>
      <p class="cc-caption">${this.tr('Inventario in sola lettura. Lo stato riportato dal bridge non prova la connessione attiva.','Read-only inventory. Reported bridge state does not prove live connectivity.')}</p>
      <cc-ha-action ?disabled=${busy} @click=${()=>this.z2mLoad()}>${this.tr('Carica configurazione','Load configuration')}</cc-ha-action>
      ${this._z2mError?html`<p role="alert">${this._z2mError}</p>`:nothing}
      ${draft?html`${draft.map((n,i)=>html`<div class="z-setting">
        <label>${this.tr('Identificativo rete','Network ID')} <input .value=${n.network_id} ?disabled=${busy} @input=${ev=>{n.network_id=ev.target.value;}}></label>
        <label>MQTT base topic <input .value=${n.base_topic} ?disabled=${busy} @input=${ev=>{n.base_topic=ev.target.value;}}></label>
        <cc-ha-action ?disabled=${busy} @click=${()=>{draft.splice(i,1);this.requestUpdate();}}>${this.tr('Rimuovi','Remove')}</cc-ha-action>
      </div>`)}
      <div class="z-actions"><cc-ha-action ?disabled=${busy} @click=${()=>{draft.push({network_id:'',base_topic:'zigbee2mqtt'});this.requestUpdate();}}>${this.tr('Aggiungi rete','Add network')}</cc-ha-action>
      <cc-ha-action ?disabled=${busy} @click=${()=>this.z2mLoad(true)}>${this.tr('Salva reti','Save networks')}</cc-ha-action></div>`:nothing}
      ${(this._z2mStatus||[]).map(n=>html`<div class="z-setting"><strong>${n.network_id}</strong><span>${n.bridge_reported_state||'—'} · ${this.tr('Dispositivi','Devices')}: ${Array.isArray(n.devices)?n.devices.length:'—'}</span></div>`)}
    </cc-ha-card>`;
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
    const groups = [
      ['overview',this.tr('Panoramica','Overview'),'multiprovider'],
      ['devices',this.tr('Dispositivi','Devices'),'unified','z2m'],
      ['mesh',this.tr('Rete Zigbee','Zigbee network'),'z2m-mesh'],
      ['battery',this.tr('Batterie','Batteries'),'multi-battery'],
      ['history',this.tr('Storico','History'),'z2m-history'],
      ['configuration',this.tr('Configurazioni','Configuration')],
      ['diagnostics',this.tr('Diagnostica','Diagnostics'),'multi-anomalies'],
      ['settings',this.tr('Impostazioni','Settings')]
    ];
    const mqttConfigured=Array.isArray(this._z2mInventory)&&this._z2mInventory.length>0;
    const activeGroup=groups.find(g=>g[0]===this.section||g.slice(2).includes(this.section));
    const primary=g=>(this._zhaAbsent||mqttConfigured)&&['overview','devices','battery'].includes(g[0])?g[2]:this._zhaAbsent&&g.length>2?g[2]:g[0];
    const tabs=groups.filter(g=>!this._zhaAbsent||g.length>2||g[0]==='settings').map(g=>[primary(g),g[1]]);
    const activeTab=activeGroup?primary(activeGroup):this.section;
    const subnav=activeGroup&&['mesh','history','diagnostics'].includes(activeGroup[0])&&!this._zhaAbsent&&(mqttConfigured||activeGroup[0]==='diagnostics')?html`<div class="cc-tools" style="margin:8px 0"><label>${activeGroup[0]==='diagnostics'?this.tr('Vista','View'):this.tr('Provider','Provider')} <select aria-label=${this.tr('Vista della sezione','Section view')} .value=${this.section} @change=${ev=>this.navigate(ev.target.value)}><option value=${activeGroup[0]} ?selected=${this.section===activeGroup[0]}>${activeGroup[0]==='diagnostics'?this.tr('Centro diagnostico','Diagnostic center'):'ZHA'}</option><option value=${activeGroup[2]} ?selected=${this.section===activeGroup[2]}>${activeGroup[0]==='diagnostics'?this.tr('Storico anomalie','Anomaly history'):'Zigbee2MQTT'}</option></select></label></div>`:nothing;

    let body = '';

    if (this.section === 'overview') {
      const priority = d => d.status === 'offline' ? 0 : d.battery != null && d.battery <= 20 ? 1 : d.lqi != null && d.lqi < 80 ? 2 : 3;
      const alerts = [...data.alerts].sort((a,b)=>priority(a)-priority(b)||(priority(a)===1?a.battery-b.battery:priority(a)===2?a.lqi-b.lqi:0)||a.name.localeCompare(b.name,'it'));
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
    if (this.section === 'z2m') body = this.z2mInventoryView();
    if (this.section === 'z2m-mesh') body = this.z2mMeshView();
    if (this.section === 'z2m-history') body = this.z2mHistoryView();
    if (this.section === 'multi-anomalies') body = this.multiAnomalyView();
    if (this.section === 'multi-battery') body = this.multiBatteryView(data);
    if (this.section === 'multiprovider') body = this.multiproviderView(data);
    if (this.section === 'unified') body = this.unifiedInventoryView(data);
    if (this.section === 'settings' && this._zhaAbsent) body = this.z2mSettings();
    if (this.section === 'settings' && !this._zhaAbsent) body = html`<cc-ha-card class="cc-card"><h2>Acquisizione ZHA</h2><div class="z-setting"><span>Fonte inventario, stato e diagnostica</span><strong class="ok">ZHA nativo</strong></div><div class="z-setting"><span>Aggiornamento dati mentre la dashboard è aperta</span><strong>Ogni 60 secondi</strong></div><div class="z-setting"><span>Scansione topologia radio</span><cc-ha-action id="scan-settings" ?disabled=${disabled || this._topologyScanning || this.scanActive}>${icon('access-point')} ${this.tr('Scansiona topologia','Scan topology')}</cc-ha-action>${this.scanControls(false)}</div><div class="z-setting"><span>Scansione automatica</span><strong>${this._scanState.auto_enabled ? 'Attiva' : 'Disattivata'} · ${this._scanState.interval_minutes || 60} min</strong><label class="cc-caption">${this.tr('Intervallo (0 per disattivare)','Interval (0 to disable)')} <input id="scan-interval" type="number" min="0" max="1440" step="1" .value=${String(this._scanState.auto_enabled?this._scanState.interval_minutes||60:0)} ?disabled=${disabled}></label><cc-ha-action id="scan-auto-config" ?disabled=${disabled}>${this.tr('Salva','Save')}</cc-ha-action></div><div class="z-setting"><span>Ultimo aggiornamento inventario</span><strong>${e(fmt(data.updated))}</strong></div><p class="cc-caption">Le scansioni automatiche funzionano anche a dashboard chiusa. Lo storico acquisisce il LQI in cache al termine della scansione.</p><cc-ha-action @click=${()=>this.navigate("diagnostics")}>${this.tr('Diagnostica e registro scansioni','Diagnostics and scan log')}</cc-ha-action></cc-ha-card>${this.z2mSettings()}`;
    if (this.section === 'diagnostics') body = html`<cc-ha-action @click=${()=>this.navigate("settings")}>← Impostazioni</cc-ha-action>${this.diagnosticSummary()}${this.anomalyView()}<details class="cc-card"><summary>${this.tr('Registro scansioni','Scan log')}</summary>${this.scanLog()}</details><cc-ha-action @click=${()=>this.downloadSupport()}>${this.tr('Scarica report di assistenza','Download support report')}</cc-ha-action><details class="cc-card"><summary>${this.tr('Informazioni tecniche','Technical information')}</summary><div class="z-groups">${group('Sorgente dati', [['Integrazione', 'ZHA'], ['API frontend ZHA', ZHA_API_COMPATIBILITY], ['Inventario', avail ? 'Disponibile' : 'Non disponibile']])}${group('Acquisizione', [['Dispositivi ZHA', ds.length], ['Ultimo aggiornamento', fmt(data.updated)], ['Completamento radio', 'Gestito dal backend']])}${group('Topologia', [['Nodi con vicini', ds.filter(d => d.neighbors.length).length], ['Collegamenti osservati', ds.reduce((n, d) => n + d.neighbors.length, 0)], ['Rotte attive', ds.reduce((n, d) => n + d.routes, 0)]])}${group('Archivio storico', [['Memorizzazione', 'Storage Home Assistant'], ['Campioni', this._historyMeta.sample_count ?? this._history.length], ['Conservazione', `${this._historyMeta.days_retained ?? 30} giorni`], ['Importazione legacy', this._historyMeta.legacy_import?.status || 'In attesa']])}</div></details>
${this._loadError ? html`${statusNotice(`Errore ZHA: ${e(this._loadError)}`,"error")}` : ''}`;

    return html`<main class="cc-main" data-section=${this.section} @click=${this.handleClick} @input=${this.handleInput} @change=${this.handleChange} @keydown=${this.handleKey}>
      <header class="cc-head">${menuMarkup}<div class="cc-title"><h1>Zigbee Control Center</h1><p>${this.tr('Gestione e diagnostica Zigbee','Zigbee management and diagnostics')} · v1.1.2 · UI ${UI_VERSION}</p></div><div class="cc-head-actions"><cc-ha-action id="refresh" ?disabled=${disabled || this._loading}>${icon('refresh')} ${this.tr('Aggiorna inventario','Refresh inventory')}</cc-ha-action><cc-ha-action-primary id="scan" ?hidden=${this._zhaAbsent||this.section==='z2m-mesh'} ?disabled=${disabled || this._zhaAbsent || this._topologyScanning || this.scanActive}>${icon('access-point')} ${this._topologyScanning ? this.tr('Scansione in corso…','Scan running…') : this.tr('Scansione topologia','Scan topology')}</cc-ha-action-primary>${this.scanControls(false)}</div></header>
      <label class="cc-mobile-nav">Sezione <select aria-label="Sezione" .value=${activeTab} @change=${ev=>this.navigate(ev.target.value)}>${tabs.map(([id,label])=>({id,label})).map(x=>html`<option value=${x.id} ?selected=${x.id===activeTab}>${x.label}</option>`)}</select></label><cc-tabs-v320 class="cc-main-tabs" .tabs=${tabs.map(([id, label]) => ({ id, label }))} .active=${activeTab} @cc-navigate=${ev => this.navigate(ev.detail.id)}></cc-tabs-v320>${subnav}
      ${mqttConfigured||this._zhaAbsent?html`<div class="cc-stats">${(()=>{const t=summarizeUnifiedInventory(unifiedInventory(this._zhaAbsent?[]:ds,this._z2mInventory)).total;return [
        [this.tr('Dispositivi ricevuti','Received devices'),t.total,'','mdi:devices'],
        [this.tr('Disponibili riportati','Reported available'),t.online,'ok','mdi:check-circle-outline'],
        [this.tr('Non disponibili riportati','Reported unavailable'),t.offline,'bad','mdi:close-circle-outline'],
        ['Router',t.router,'','mdi:router-wireless'],
        [this.tr('Batterie basse','Low batteries'),t.battery_low,'warn','mdi:battery-low'],
        [this.tr('Stato sconosciuto','Unknown status'),t.unknown,'','mdi:help-circle-outline']
      ].map(([label,value,tone,ico])=>metric(label,value,tone,ico,''));})()}</div>`:html`<div class="cc-stats">${stat(this.tr('Dispositivi','Devices'), ds.length, '', 'mdi:devices', 'all')}${stat(this.tr('Disponibili','Available'), count('online'), 'ok', 'mdi:check-circle-outline', 'online')}${stat(this.tr('Non disponibili','Unavailable'), count('offline'), 'bad', 'mdi:close-circle-outline', 'offline')}${stat('Router', ds.filter(d => d.role === 'Router').length, '', 'mdi:router-wireless', 'router')}${stat(this.tr('Batterie basse','Low batteries'), low.length, 'warn', 'mdi:battery-low', 'low')}${stat(this.tr('Anomalie','Issues'), data.alerts.length, 'warn', 'mdi:alert-outline', 'alert')}</div>`}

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

  navigate(id) { if(this._zhaAbsent&&!['multiprovider','unified','z2m','settings','multi-battery','multi-anomalies','z2m-history','z2m-mesh'].includes(id))return; if(id!==this.section&&(id==='battery'||id==='devices')){this.tableSort=id==='battery'?'battery':'name';this.tableDesc=false;} this.section = id; if(id==='multi-anomalies')this.loadMultiAnomalies(); if(id==='z2m-history')this.loadZ2mHistory(); if(id==='z2m-mesh')this.loadZ2mMesh(); if(['z2m','unified','multiprovider','multi-battery'].includes(id)&&!document.hidden)this.z2mRefreshInventory(); if(id==='configuration'||id==='diagnostics')this.loadConfigurationHistory();if(id==='diagnostics')this.loadAnomalies(); this.filter = ''; this.search = ''; this.roleFilter = ''; this.area = ''; this.selected = ''; }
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
    if (button.id === 'refresh') { await this.loadZhaDevices(); if(this._zhaAbsent||this._z2mInventory?.length)await this.z2mRefreshInventory(); return; }
    if (button.id === 'detail-refresh') { await this.loadZhaDevices(); return; }
    if (button.hasAttribute('data-cancel-scan')) { await this.cancelScan(); return; }
    if (button.id === 'scan-auto-config') {
      const raw = this.shadowRoot.querySelector('#scan-interval')?.value ?? null;
      if (raw === null) return;
      if (!/^\d+$/.test(raw) || (Number(raw)!==0 && (Number(raw)<15 || Number(raw)>1440))) {this.notice=this.tr('Intervallo non valido: inserire 0 oppure 15–1440 minuti.','Invalid interval: enter 0 or 15–1440 minutes.');return;}
      try { this._scanState = await this._hass.callWS({type:'zigbee_control_center/scan/configure',enabled:Number(raw)!==0,minutes:Number(raw)||60}); } catch(err) {this.notice=String(err?.message||err);}
      return;
    }
    if (button.id === 'scan' || button.id === 'scan-settings') { await this.scanTopology(); return; }
    if (button.id === 'remove-device') { await this.removeDevice(this.data.byId.get(this.selected)); return; }
    if (button.id === 'close-detail') { this.selected = ''; return; }
  }
}

if (!customElements.get('zcc-panel-v112')) customElements.define('zcc-panel-v112', ZCCPanel);
