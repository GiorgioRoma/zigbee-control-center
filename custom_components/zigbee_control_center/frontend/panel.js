import './cc-lit-advanced.js';
import { LitElement, html, nothing, unsafeCSS } from './cc-lit-runtime.js';
import { uiCss, displayText as e, menuMarkup, toggleMenu, metric, UI_VERSION, fragments ,searchField,nativeSurfaceCss,syncDetailDialog,detailClosed,finalResponsiveCss,ux3Css,diagnosticTable,uiAudit,confirmPrompt,finishPrompt,promptMarkup,loadingIndicator,statusNotice,detailHeader,intervalPrompt,VisiblePoll,boundedRead} from './cc-ui.js';
import { inventory, samples, statusLabel, roleLabel, fmt } from './zcc-inventory.js';
import { fetchZhaSnapshot, requestTopologyScan, topologySignature, ZHA_API_COMPATIBILITY } from './zha-adapter.js';

const HISTORY_GET = 'zigbee_control_center/history/get';
const HISTORY_MIGRATE = 'zigbee_control_center/history/migrate';
const HISTORY_APPEND = 'zigbee_control_center/history/append';
const DEPENDENCY_AUDIT = 'zigbee_control_center/dependencies/audit';
const LEGACY_CLEANUP_PREVIEW = 'zigbee_control_center/legacy/cleanup/preview';
const LEGACY_CLEANUP_APPLY = 'zigbee_control_center/legacy/cleanup/apply';
const REFRESH_INTERVAL_MS = 60_000;
const icon = name => html`<cc-icon-v320 icon="mdi:${name}"></cc-icon-v320>`;
const tone = s => s === 'online' ? 'ok' : s === 'offline' ? 'bad' : s === 'partial' ? 'warn' : 'muted';
const copy = (v, label) => v == null || v === '—' ? nothing : html`<cc-copy-v320 .value=${String(v)} .label=${label}></cc-copy-v320>`;
const group = (title, rows) => html`<cc-info-fields-v320 class="z-group-lit" .heading=${title} .fields=${rows.map(([label, value], i) => ({ id: String(i), label, value: String(value ?? '—'), copy: true }))}></cc-info-fields-v320>`;
const meter = (v, max = 255, suffix = '') => v === null || v === undefined ? '—' : html`<span class="z-meter"><span class="z-track"><i style=${`width:${Math.min(100, Math.max(0, v / max * 100))}%;background:var(--cc-${v / max < .2 ? 'error' : v / max < .4 ? 'warning' : 'success'})`}></i></span><b>${e(v)}${suffix}</b></span>`;
const expandable = (title, body, key) => html`<cc-ha-card class="cc-card z-expand"><details data-key="${key}"><summary>${e(title)}</summary>${body}</details></cc-ha-card>`;
const delay = ms => new Promise(resolve => window.setTimeout(resolve, ms));

const css = `
:host{min-height:100vh}.z-split{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:12px;align-items:start}.z-split.single{grid-template-columns:1fr}.z-split>.cc-card{margin:0}.z-groups{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:stretch}.z-group{display:block;background:var(--cc-card);border:1px solid var(--cc-border);border-radius:var(--cc-radius);padding:12px;min-width:0}.z-group dl{margin:0}.z-group dl>div{border-top:1px solid var(--cc-border);padding:7px 0;display:grid;grid-template-columns:minmax(0,1fr);gap:2px}.z-group dt{color:var(--cc-muted);font-size:12px}.z-group dd{margin:0;font-weight:500;overflow-wrap:anywhere;min-width:0}.z-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.z-head h2{margin:0}.z-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.z-device,.cc-copy{background:none;border:0;text-align:left;padding:2px;color:var(--cc-accent);min-height:24px}.cc-copy{color:var(--cc-muted);vertical-align:middle}.cc-copy cc-icon-v320{--cc-icon-size:16px}.z-table table{min-width:760px}.z-meter{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}.z-track{display:inline-block;width:36px;height:5px;background:var(--cc-border);border-radius:3px;overflow:hidden}.z-track i{display:block;height:100%}.z-meter b{font-weight:500}.z-expand summary{cursor:pointer;color:var(--cc-accent);font-weight:500}.z-expand details[open] summary{margin-bottom:12px}.z-expand pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-height:300px;overflow:auto}.z-notice{margin:8px 0;padding:10px;border:1px solid var(--cc-border);border-radius:8px}.z-alerts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px}.z-alerts .cc-card{margin:0}.z-network{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:12px}.z-network svg{width:100%;max-height:470px}.z-chart{width:100%;max-height:240px}.z-setting{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid var(--cc-border);padding:12px 0}.z-mini{font-size:12px}.z-mini th,.z-mini td{padding:7px 5px}.z-table .cc-caption{margin-top:8px}.z-tabs{overflow-x:auto;flex-wrap:nowrap}.z-tabs button{white-space:nowrap}.z-history-select{max-width:100%}.z-status-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.z-route-table{font-size:12px}.z-route-table td{white-space:nowrap}.z-test-list{display:grid;gap:7px;margin-top:12px}.z-test-row{display:grid;grid-template-columns:minmax(180px,1fr) minmax(0,2fr) auto;gap:12px;align-items:center;padding:9px 0;border-top:1px solid var(--cc-border)}.z-test-row small{color:var(--cc-muted)}.z-test-actions{display:flex;gap:8px;flex-wrap:wrap}.z-test-summary{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}.z-test-summary span{padding:5px 9px;border:1px solid var(--cc-border);border-radius:8px}@media(max-width:700px){.z-test-row{grid-template-columns:1fr auto;gap:4px}.z-test-row small{grid-column:1/-1}}
@media(max-width:1250px){.z-split{grid-template-columns:1fr}.z-groups{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:800px){.z-network{grid-template-columns:1fr}.z-groups{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:520px){.z-groups{grid-template-columns:1fr}.z-head{align-items:flex-start}.z-table table{min-width:720px}}`;

class ZCCPanel extends LitElement {
  static styles = unsafeCSS(uiCss + nativeSurfaceCss + finalResponsiveCss + css + `.z-scan-spinner{width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:z-spin 1s linear infinite}@keyframes z-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.z-scan-spinner{animation:none}}` + ux3Css);
  static properties = Object.fromEntries([
    '_uiPrompt', 'section', 'search', 'filter', 'area', 'roleFilter', 'selected', 'detailTab', 'historyId',
    '_busy', 'notice', 'tableSort', 'tableDesc', '_panel', '_zhaDevices', '_areas',
    '_loading', '_loadError', '_inventoryUpdated', '_topologyUpdated', '_topologyScanning',
    '_history', '_historyMeta', '_historyError', '_historyLoading',
    '_dependencyReport', '_dependencyRunning', '_topologyTestRunning', '_scanState', '_scanConnectionError',
    '_legacyCleanupPreview', '_legacyCleanupRunning', '_advancedOpen',
  ].map(k => [k, { state: true }]).concat([['narrow', { type: Boolean, reflect: true }]]));

  constructor() {
    super();
    this._advancedOpen = false; this.section = 'overview'; this.search = ''; this.filter = ''; this.area = ''; this.roleFilter = '';
    this.selected = ''; this.detailTab = 'general'; this.historyId = ''; this._busy = false; this.notice = '';
    this.tableSort = 'name'; this.tableDesc = false; this.narrow = false;
    this._zhaDevices = null; this._areas = {}; this._loading = false; this._loadError = '';
    this._inventoryUpdated = null; this._topologyUpdated = null; this._topologyScanning = false;
    this._history = []; this._historyMeta = {}; this._historyError = ''; this._historyLoading = false;
    this._dependencyReport = null; this._dependencyRunning = false; this._topologyTestRunning = false;
    this._legacyCleanupPreview = null; this._legacyCleanupRunning = false;
    this._scanState = {}; this._scanPoll = null; this._refreshTimer = null; this._topologyTask = null; this._loadPromise = null; this._hass = null; this._panel = null;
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
    this._scanLoop?.stop();this._inventoryLoop?.stop();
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
      if(JSON.stringify(previous)!==JSON.stringify(state)){this._scanState=state;this.mergeRadioResult();}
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
    try { this._scanRevision = (this._scanRevision || 0) + 1; this._scanState = await this._hass.callWS({type:'zigbee_control_center/scan/cancel',job_id:this._scanState.id}); this.mergeRadioResult(); this.notice='Interruzione della scansione richiesta.'; }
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

  async runDependencyTests() {
    if (!this.admin || this._dependencyRunning || !this._hass?.callWS) return;
    this._dependencyRunning = true;
    this.notice = 'Esecuzione dei test automatici in sola lettura…';
    const tests = [];
    const add = (id, label, status, detail) => tests.push({ id, label, status, detail: String(detail ?? '') });
    let audit = null, snapshot = null, history = null, cleanupPreview = null;
    let areaList = null;
    const settled = await Promise.allSettled([
      this._hass.callWS({ type: DEPENDENCY_AUDIT }),
      fetchZhaSnapshot(this._hass),
      this._hass.callWS({ type: HISTORY_GET }),
      this._hass.callWS({ type: 'config/area_registry/list' }),
    ]);
    if (settled[0].status === 'fulfilled') audit = settled[0].value;
    if (settled[1].status === 'fulfilled') snapshot = settled[1].value;
    if (settled[2].status === 'fulfilled') history = settled[2].value;
    if (settled[3].status === 'fulfilled') areaList = settled[3].value;

    if (!audit) add('audit-api', 'Audit dipendenze backend', 'fail', settled[0].reason?.message || 'Comando audit non disponibile');
    else {
      add('zha-loaded', 'Integrazione ZHA caricata', audit.runtime?.zha_loaded ? 'pass' : 'fail', audit.runtime?.zha_loaded ? 'ZHA risulta caricata.' : 'ZHA non risulta caricata.');
      add('monitor-frontend', 'Frontend indipendente da Zigbee Monitor', audit.own_code?.frontend_monitor_references === 0 ? 'pass' : 'fail', `${audit.own_code?.frontend_monitor_references ?? '—'} riferimenti nel frontend.`);
      add('monitor-presence', 'Presenza di Zigbee Monitor (informativa)', 'pass', `${audit.runtime?.zigbee_monitor_loaded ? 'Integrazione caricata' : 'Integrazione non rilevata'} · sensore legacy ${audit.runtime?.monitor_sensor_present ? 'presente' : 'assente'} · file archivio ${audit.runtime?.monitor_archive_json_files ?? 0}. La presenza non dimostra una dipendenza attiva.`);
      add('monitor-manifest', 'Manifest senza dipendenza da Monitor', audit.own_code?.manifest_monitor_dependency === 0 ? 'pass' : 'fail', 'Controllo dependencies e after_dependencies.');
      add('toolkit-runtime', 'Codice Control Center indipendente da ZHA Toolkit', (audit.own_code?.frontend_toolkit_references === 0 && audit.own_code?.runtime_toolkit_references === 0 && audit.own_code?.manifest_toolkit_dependency === 0) ? 'pass' : 'fail', 'Controllati frontend, moduli runtime e manifest.');
      add('toolkit-presence', 'Presenza di ZHA Toolkit (informativa)', 'pass', `${audit.runtime?.zha_toolkit_loaded ? 'Integrazione caricata' : 'Integrazione non caricata'} · ${audit.runtime?.zha_toolkit_services?.length ?? 0} servizi registrati. La presenza non dimostra che sia utilizzata.`);
      const monRefs = audit.external_references?.zigbee_monitor;
      add('monitor-config-refs', 'Riferimenti esterni a Zigbee Monitor', monRefs?.count === 0 && audit.assessment?.scan_complete ? 'pass' : 'warn', `${monRefs?.count ?? 'Non disponibili'} riferimenti rilevati · ${audit.external_references?.files_scanned ?? 0} file analizzati; file grandi in streaming.`);
      const toolkitRefs = audit.external_references?.zha_toolkit;
      add('toolkit-config-refs', 'Riferimenti esterni a ZHA Toolkit', toolkitRefs?.count === 0 && audit.assessment?.scan_complete ? 'pass' : 'warn', `${toolkitRefs?.count ?? 'Non disponibili'} riferimenti rilevati · ${audit.external_references?.files_scanned ?? 0} file analizzati; file grandi in streaming.`);
      add('audit-coverage', 'Copertura completa audit configurazione', audit.assessment?.scan_complete ? 'pass' : 'warn', `${audit.external_references?.files_scanned ?? 0} file analizzati · ${audit.external_references?.large_files_streamed ?? 0} file grandi analizzati in streaming · ${audit.external_references?.files_unreadable ?? 0} non leggibili · scansione troncata: ${audit.external_references?.truncated ? 'sì' : 'no'}.`);
      const migration = audit.history?.legacy_import || {};
      add('history-migration', 'Migrazione storico legacy', migration.status === 'completed' ? 'pass' : 'warn', `Stato: ${migration.status || 'pending'} · importati: ${migration.imported ?? 0}.`);
      add('monitor-candidate', 'Valutazione rimozione Zigbee Monitor', audit.assessment?.zigbee_monitor_removal_candidate ? 'pass' : 'warn', audit.assessment?.zigbee_monitor_removal_candidate ? 'Nessun riferimento trovato e migrazione completata; verificare comunque i flussi esterni.' : 'Non ancora candidabile: verificare migrazione, riferimenti e copertura audit.');
      add('toolkit-candidate', 'Valutazione rimozione ZHA Toolkit', audit.assessment?.zha_toolkit_removal_candidate ? 'pass' : 'warn', audit.assessment?.zha_toolkit_removal_candidate ? 'Nessun riferimento trovato nella configurazione scansionata; verificare eventuali usi esterni.' : 'Verificare riferimenti, dipendenze e copertura audit.');
      cleanupPreview = audit.legacy_cleanup || null;
      this._legacyCleanupPreview = cleanupPreview;
      add('legacy-cleanup-preview', 'Anteprima pulizia entità legacy', cleanupPreview?.scan_complete ? 'pass' : 'warn', cleanupPreview ? `${cleanupPreview.removable_entity_count ?? 0} record rimovibili · Monitor archiviabile: ${cleanupPreview.archive_monitor ? 'sì' : 'no'} · Toolkit archiviabile: ${cleanupPreview.archive_toolkit ? 'sì' : 'no'} · ${cleanupPreview.blockers?.length ?? 0} blocchi.` : 'Anteprima non disponibile.');
    }
    add('zha-inventory', 'Lettura inventario nativo zha/devices', snapshot && Array.isArray(snapshot.devices) && snapshot.devices.length > 0 ? 'pass' : 'fail', snapshot ? `${snapshot.devices.length} dispositivi restituiti da ZHA.` : (settled[1].reason?.message || 'Inventario ZHA non disponibile.'));
    add('area-registry', 'Lettura registro aree', Array.isArray(areaList) ? 'pass' : 'warn', Array.isArray(areaList) ? `${areaList.length} aree restituite dal registro HA.` : (settled[3].reason?.message || 'Risposta non disponibile o in formato inatteso.'));
    add('history-store', 'Lettura archivio persistente', history && Array.isArray(history.history) && history.meta ? 'pass' : 'fail', history ? `${history.meta?.sample_count ?? history.history?.length ?? 0} campioni nello Store Home Assistant.` : (settled[2].reason?.message || 'Store non leggibile.'));

    const report = {
      suite: 'Zigbee Control Center Dependency Test Suite',
      version: '0.10.25',
      generated_at: new Date().toISOString(),
      mode: 'read_only',
      tests,
      audit,
      zha: snapshot ? { device_count: snapshot.devices.length, area_count: Object.keys(snapshot.areas || {}).length } : null,
      history: history?.meta || null,
      legacy_cleanup: cleanupPreview,
      note: 'I test automatici non disinstallano, disabilitano o modificano Zigbee Monitor e ZHA Toolkit. I riferimenti trovati richiedono revisione manuale.'
    };
    this._dependencyReport = report;
    this.mergeRadioResult();
    const finalTests = this._dependencyReport.tests;
    const failed = finalTests.filter(x => x.status === 'fail').length;
    const warnings = finalTests.filter(x => x.status === 'warn').length;
    const pending = finalTests.filter(x => x.status === 'pending').length;
    this.notice = `Collaudo completato: ${finalTests.length - failed - warnings - pending} PASS · ${warnings} WARNING · ${failed} FAIL · ${pending} in corso.`;
    this._dependencyRunning = false;
    this.requestUpdate();
  }

  async runTopologyDiagnostic() {
    if (!this.admin || this._topologyTestRunning || !this._hass?.callWS) return;
    if (!await confirmPrompt(this, 'Il test invia a ZHA una richiesta di aggiornamento delle tabelle vicini e routing. Non modifica associazioni o configurazioni, ma genera traffico radio. Continuare?')) return;
    this._topologyTestRunning = true;
    this.notice = 'Test scansione radio ZHA in corso…';
    try {
      this._scanRevision = (this._scanRevision || 0) + 1;
      this._scanState = await requestTopologyScan(this._hass, true);
      this._radioStartError = null;
      this.mergeRadioResult();
      this.notice = 'Scansione diagnostica avviata sul server.';
    } catch (err) {
      this._radioStartError = String(err?.message || err);
      this.mergeRadioResult();
      this.notice = `Test scansione ZHA non riuscito: ${this._radioStartError}`;
    } finally { this._topologyTestRunning = false; this.requestUpdate(); }
  }

  mergeRadioResult() {
    const state = this._scanState || {};
    const job = state.diagnostic && state.id ? state : state.last_diagnostic;
    if (!job && !this._radioStartError && !this._dependencyReport) return;
    const report = this._dependencyReport || {suite:'Zigbee Control Center Dependency Test Suite',version:'0.10.25',mode:'read_only',tests:[]};
    const tests = (report.tests || []).filter(t=>t.id !== 'zha-topology-scan');
    const result = this._radioStartError ? {status:'failed',error:this._radioStartError,diagnostic:true} : job;
    if (result) {
      const active = result.status === 'running' || (result.active === true && !result.finished);
      const status = this._scanConnectionError && active ? 'warn' : active ? 'pending' : result.status === 'completed' ? 'pass' : result.status === 'failed' ? 'fail' : 'warn';
      const detail = `${active ? 'In corso' : result.status === 'completed' ? 'Completata' : result.status === 'cancelled' ? 'Annullata' : 'Non riuscita'} · ${result.elapsed ?? 0} s · diagnostica: nessun campione salvato${result.error ? ' · '+result.error : ''}${this._scanConnectionError ? ' · Stato non aggiornato: '+this._scanConnectionError : ''}`;
      tests.push({id:'zha-topology-scan',label:'Scansione radio nativa ZHA',status,detail});
    }
    this._dependencyReport = {...report,audit_generated_at:report.audit_generated_at || report.generated_at || null,generated_at:new Date().toISOString(),mode:result?'read_only_plus_explicit_radio_request':report.mode,tests,radio_scan:result ? Object.fromEntries(Object.entries(result).filter(([k])=>!['records','last_diagnostic'].includes(k))) : null,scan_log:state.records || [],scheduler:{enabled:state.auto_enabled,interval_minutes:state.interval_minutes,next_run:state.next_run,error:state.schedule_error},journal_error:state.journal_error,scan_status_error:this._scanConnectionError || null};
  }

  scanLog() {
    const state = this._scanState || {};
    return html`<cc-ha-card class="cc-card"><h2>Registro scansioni</h2><p class="cc-caption">Ultima: ${e(fmt(state.records?.at(-1)?.finished))} · Prossima: ${e(fmt(state.next_run))} · ${state.auto_enabled?'Pianificatore attivo':'Pianificatore disattivato'}</p><p>${e(state.schedule_error || state.journal_error || '')}</p><div class="cc-table-wrap">${diagnosticTable(["Inizio", "Fine", "Tipo", "Esito", "Durata", "Storico"],(fragments([...(state.records || [])].reverse().map(x=>[html`${e(fmt(x.started))}`,html`${e(fmt(x.finished))}`,html`${e(x.origin)}`,html`${e(x.status)} ${e(x.error || x.history_error || '')}`,html`${x.elapsed} s`,html`${x.saved?'Salvato':'Non salvato'}`]))))}</div><p class="cc-caption">Conteggi topologia in cache nel JSON: non dimostrano che tutti i nodi abbiano risposto.</p></cc-ha-card>`;
  }

  async previewLegacyCleanup() {
    if (!this.admin || this._legacyCleanupRunning || !this._hass?.callWS) return;
    this._legacyCleanupRunning = true;
    this.notice = 'Analisi in sola lettura dei residui legacy…';
    try {
      this._legacyCleanupPreview = await this._hass.callWS({ type: LEGACY_CLEANUP_PREVIEW });
      const p = this._legacyCleanupPreview;
      this.notice = p.can_apply
        ? `Pulizia sicura disponibile: ${p.removable_entity_count} record entità rimovibili; archiviazione reversibile ${p.archive_monitor || p.archive_toolkit ? 'disponibile' : 'non necessaria'}.`
        : `Pulizia non autorizzata automaticamente. ${p.blockers?.join(' ') || 'Nessun residuo rimovibile.'}`;
    } catch (err) {
      this.notice = `Analisi residui non riuscita: ${String(err?.message || err)}`;
    } finally {
      this._legacyCleanupRunning = false;
      this.requestUpdate();
    }
  }

  async applyLegacyCleanup() {
    const p = this._legacyCleanupPreview;
    if (!this.admin || this._legacyCleanupRunning || !p?.can_apply || !this._hass?.callWS) return;
    const question = 'Eseguire la pulizia sicura? Verranno rimossi soltanto record legacy orfani senza riferimenti e senza stato reale. È necessario un backup completo HA per ripristinare esattamente il registro. Le vecchie schede non utilizzate potranno essere archiviate. Le cartelle Zigbee Monitor/ZHA Toolkit, se candidabili, verranno SPOSTATE in backup_control_center, non cancellate. I dispositivi e lo storico ZHA non saranno modificati.';
    if (!await confirmPrompt(this, question)) return;
    this._legacyCleanupRunning = true;
    this.notice = 'Pulizia legacy in corso…';
    try {
      const result = await this._hass.callWS({ type: LEGACY_CLEANUP_APPLY, confirm: true, plan_token: p.plan_token });
      this._legacyCleanupPreview = await this._hass.callWS({ type: LEGACY_CLEANUP_PREVIEW });
      await this.loadHistory({ silent: true });
      this.notice = `${result.status === 'completed' ? 'Pulizia completata' : 'Pulizia parziale'} . Record entità rimossi: ${result.removed_entity_registry_entries?.length ?? 0}. Cartelle archiviate: ${result.archived_directories?.length ?? 0}. Backup conservato. ${(result.errors || []).join(' · ')} ${(result.remaining_blockers || []).join(' · ')}`;
      if (this._dependencyReport) await this.runDependencyTests();
    } catch (err) {
      this.notice = `Pulizia non completata: ${String(err?.message || err)}`;
    } finally {
      this._legacyCleanupRunning = false;
      this.requestUpdate();
    }
  }

  downloadDependencyReport() {
    this.mergeRadioResult();
    if (!this._dependencyReport) return;
    const blob = new Blob([JSON.stringify(this._dependencyReport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zigbee-control-center-dependency-report-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  chart(data, id) { const values=new Map(samples(data.history,id).map(p=>[p.t,p.v]));const points=data.history.map(p=>({t:Number(p.t),v:values.get(Number(p.t))??null}));return html`<cc-history-v320 .points=${points} .gap=${Math.max(7200,120*(this._scanState.interval_minutes||60))} .unit=${'LQI'} .min=${0} .max=${255}></cc-history-v320>`; }
  linksTable(links, key, data) {
    return links.length ? html`<div class="cc-table-wrap">${diagnosticTable(["Dispositivo", "LQI", "Relazione"],(fragments(links.map(l => [html`${e(data.byId.get(l[key])?.name || l[key])}`,html`${meter(l.lqi)}`,html`${e(l.relationship || '—')}`]))))}</div>` : html`<p class="cc-caption">Nessun dato rilevato da ZHA.</p>`;
  }

  detail(d, data) {
    const tabs = [['general', 'Generale'], ['mesh', 'Rete mesh'], ['battery', 'Batteria'], ['routing', 'Routing'], ['diagnostics', 'Diagnostica']];
    let body = '';
    if (this.detailTab === 'general') body = html`
      <div class="z-groups">
        ${group('Dispositivo', [['Produttore', d.manufacturer], ['Modello', d.model], ['IEEE', d.id], ['NWK', d.nwk], ['Tipo', roleLabel(d.role)], ['Alimentazione', d.powerSource], ['Area', d.area]])}
        ${group('Connessione', [['Disponibilità ZHA', statusLabel(d.status)], ['LQI diretto', d.lqi], ['RSSI', d.rssi === null ? '—' : `${d.rssi} dBm`], ['Ultimo contatto', fmt(d.last)]])}
        ${group('Batteria', [['Livello', d.battery === null ? 'Non rilevato' : `${d.battery}%`], ['Entità', d.batteryEntity], ['Ultimo aggiornamento', fmt(d.batteryUpdated)]])}
      </div>
      ${d.issues.length ? html`<cc-ha-card class="cc-card"><h3>Da verificare</h3><p class="warn">${e(d.issues.join(' · '))}</p></cc-ha-card>` : ''}
      <cc-ha-card class="cc-card"><h3>Andamento LQI storico</h3>${this.chart(data, d.id)}<p class="cc-caption">Lo storico è conservato nello storage locale del Control Center. I valori correnti arrivano direttamente da ZHA.</p></cc-ha-card>`;
    if (this.detailTab === 'mesh') body = html`
      <div class="z-groups">
        ${group('Dispositivo', [['Ruolo', roleLabel(d.role)], ['Vicini dichiarati da ZHA', d.neighbors.length], ['Terminali figli', d.children.length]])}
        ${group('Qualità radio', [['LQI diretto', d.lqi], ['RSSI diretto', d.rssi === null ? '—' : `${d.rssi} dBm`], ['Miglior LQI vicino', d.best]])}
        ${group('Topologia', [['Rotte attive', d.routes], ['Ultimo aggiornamento inventario', fmt(data.updated)], ['Completamento radio', 'Gestito dal backend']])}
      </div>
      ${expandable('Vicini rilevati dalla tabella ZHA', this.linksTable(d.outgoing, 'source', data), 'rx')}
      ${expandable('Nodi che riportano questo dispositivo', this.linksTable(d.links, 'receiver', data), 'own')}`;
    if (this.detailTab === 'battery') body = html`
      <div class="z-groups">${group('Livello batteria', [['Carica', d.battery === null ? 'Non rilevata' : `${d.battery}%`], ['Stato', d.battery === null ? 'Non disponibile' : d.battery <= 20 ? 'Bassa' : 'OK']])}${group('Origine', [['Entità', d.batteryEntity], ['Ultimo aggiornamento', fmt(d.batteryUpdated)], ['Alimentazione ZHA', d.powerSource]])}</div>
      <p class="cc-caption">Il valore viene letto dalle entità batteria associate al dispositivo ZHA. Se il dispositivo non espone una misura, il Control Center non stima né inventa la percentuale.</p>`;
    if (this.detailTab === 'routing') body = html`
      <div class="z-groups">${group('Routing', [['Rotte nella tabella ZHA', d.routesList.length], ['Rotte attive', d.routes], ['Vicini', d.neighbors.length]])}${group('Percorso radio', [['LQI dispositivo', d.lqi], ['RSSI dispositivo', d.rssi === null ? '—' : `${d.rssi} dBm`], ['Ultimo contatto', fmt(d.last)]])}</div>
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
        <div class="z-groups">${group('Disponibilità', [['Stato ZHA', statusLabel(d.status)], ['Entità associate', d.entities.length], ['Non disponibili', d.unavailable]])}${group('Radio', [['LQI', d.lqi], ['RSSI', d.rssi === null ? '—' : `${d.rssi} dBm`], ['Ultimo contatto', fmt(d.last)]])}${group('Hardware', [['Produttore', d.manufacturer], ['Modello', d.model], ['Quirk applicata', d.quirkApplied ? 'Sì' : 'No']])}</div>
        ${expandable('Entità Home Assistant', html`<div class="cc-table-wrap">${diagnosticTable(["Entità", "Stato"],(fragments(d.entities.map(x => [html`${e(x.id)} ${copy(x.id, 'entità')}`,html`${e(x.s?.state)}`]))))}</div>`, 'entities')}
        ${expandable('Dati diagnostici JSON da ZHA', html`<div class="z-actions">${copy(JSON.stringify(diagnostic, null, 2), 'JSON diagnostico')}</div><pre>${e(JSON.stringify(diagnostic, null, 2))}</pre>`, 'json')}`;
    }
    return html`<section class="cc-detail-shell"><div class="cc-detail-top"><div>${detailHeader({iconName:"mdi:devices",name:e(d.name),model:[e(d.manufacturer),e(d.model)].join(" · "),area:e(d.area),status:statusLabel(d.status),tone:tone(d.status)})}</div><button type="button" class="cc-detail-close" id="close-detail" aria-label="Chiudi dettaglio">×</button></div><div class="detailfooter"><div class="detailfooter-left"><cc-ha-action id="detail-refresh" title="Aggiorna inventario ZHA" ?disabled=${Boolean(!this.admin || this._busy || this._loading)}>${icon('refresh')} Aggiorna</cc-ha-action><details class="cc-more"><summary>Altre azioni</summary><div><cc-ha-action id="remove-device" class="cc-danger" title=${d.role === 'Coordinator' ? 'Il coordinatore non può essere rimosso' : 'Rimuovi realmente dalla rete Zigbee tramite ZHA'} ?disabled=${Boolean(!this.admin || this._busy || d.role === 'Coordinator')}>${icon('delete-outline')} Rimuovi da rete</cc-ha-action></div></details></div></div><cc-tabs-v320 .tabs=${tabs.map(([id, label]) => ({ id, label }))} .active=${this.detailTab} @cc-navigate=${ev => { this.detailTab = ev.detail.id; }}></cc-tabs-v320>${body}</section>`;
  }

  topology(data) { return html`<cc-ha-card class="cc-card"><h2>Rete mesh · topologia ZHA</h2><cc-mesh-v320 .devices=${data.devices} @cc-open=${ev => this.go(ev.detail.id)}></cc-mesh-v320><p class="cc-caption">Collegamenti ricavati dalle tabelle vicini restituite da ZHA. Non sono una garanzia della rotta effettiva usata da ogni pacchetto.</p></cc-ha-card>`; }

  distribution(data) {
    const routers = data.devices.filter(d => ['Coordinator', 'Router'].includes(d.role));
    return html`<cc-ha-card class="cc-card"><h2>Distribuzione terminali</h2><div class="cc-table-wrap">${diagnosticTable(["Coordinatore / router", "Terminali figli", "Rotte attive", "Vicini"],(fragments(routers.map(d => [html`<cc-ha-action @click=${()=>this.go(d.id)}>${e(d.name)}</cc-ha-action>`,html`${d.children.length}`,html`${e(d.routes)}`,html`${d.neighbors.length}`]))))}</div></cc-ha-card>`;
  }

  render() {
    const data = this.data, ds = data.devices, avail = data.available, find = id => data.byId.get(id), detail = find(this.selected);
    const low = ds.filter(d => d.battery !== null && d.battery <= 20);
    const count = status => ds.filter(d => d.status === status).length;
    const stat = (label, value, t, ico, filter) => metric(label, avail ? value : '—', t, ico, filter);
    const rows = ds.filter(d => (!this.search || [d.name, d.area, d.id, d.model, d.manufacturer].join(' ').toLowerCase().includes(this.search.toLowerCase()))
      && (!this.area || d.area === this.area) && (!this.roleFilter || d.role === this.roleFilter)
      && (!this.filter || (this.filter === 'alert' && d.issues.length) || (this.filter === 'low' && d.battery !== null && d.battery <= 20) || d.status === this.filter)
      && (this.section !== 'battery' || d.batteryEntity || d.battery !== null));
    if (this.section === 'battery') rows.sort((a, b) => (a.battery ?? 101) - (b.battery ?? 101));
    const options = (values, selected) => fragments(values.map(([key, label]) => html`<option value="${e(key)}" ?selected=${Boolean(selected === key)}>${e(label)}</option>`));
    const disabled = !this.admin || this._busy;
    const tabs = [['overview', 'Panoramica'], ['devices', 'Dispositivi'], ['mesh', 'Rete Zigbee'], ['battery', 'Batterie'], ['history', 'Storico'], ['settings', 'Impostazioni']];
    let body = '';

    if (this.section === 'overview') body = html`<cc-ha-card class="cc-card"><div class="z-head"><h2>Priorità di intervento</h2><cc-ha-action data-filter="alert">Tutte le anomalie (${data.alerts.length})</cc-ha-action></div><div class="z-alerts">${fragments(data.alerts.slice(0, 6).map(d => html`<cc-ha-card class="cc-card"><cc-ha-action @click=${()=>this.go(d.id)}>${e(d.name)}</cc-ha-action><p class="cc-caption">${e(d.area)} · ${roleLabel(d.role)}</p><span class="${tone(d.status)}">${statusLabel(d.status)}</span><p class="warn">${e(d.issues.join(' · '))}</p><small>Ultimo contatto: ${e(fmt(d.last))}</small></cc-ha-card>`)) || html`<p>${avail ? 'Nessuna anomalia rilevata' : 'Inventario ZHA non disponibile'}</p>`}</div></cc-ha-card>${this.distribution(data)}`;

    if (this.section === 'devices' || this.section === 'battery') body = html`<div class="z-split single"><cc-ha-card class="cc-card"><h2>${this.section === 'battery' ? 'Batterie Zigbee' : 'Inventario ZHA'}</h2><div class="cc-tools">${searchField(this.search,'Cerca nome, produttore, modello, area o IEEE…')}<cc-select-v320 id="area" .value=${this.area} aria-label="Area"><option value="">Tutte le aree</option>${options([...new Set(ds.map(d => d.area))].sort().map(x => [x, x]), this.area)}</cc-select-v320><cc-select-v320 id="role" .value=${this.roleFilter} aria-label="Tipo"><option value="">Tutti i tipi</option>${options(['Coordinator', 'Router', 'EndDevice', 'Unknown'].map(x => [x, roleLabel(x)]), this.roleFilter)}</cc-select-v320><cc-select-v320 id="filter" .value=${this.filter} aria-label="Stato"><option value="">Tutti gli stati</option>${options([['alert', 'Anomalie'], ['online', 'Disponibili'], ['offline', 'Non disponibili'], ['partial', 'Parziali'], ['unknown', 'Non valutabili'], ['low', 'Batterie basse']], this.filter)}</cc-select-v320>${this.search||this.area||this.roleFilter||this.filter?html`<button type="button" class="cc-filter-reset" @click=${()=>{this.search="";this.area="";this.roleFilter="";this.filter=""}}>Azzera filtri</button>`:""}</div><div class="cc-table-wrap z-table">${this.inventoryTemplate(rows)}</div><p class="cc-caption">${rows.length}/${ds.length} dispositivi · Inventario, stato e radio letti direttamente da ZHA.</p></cc-ha-card></div>`;

    if (this.section === 'mesh') body = html`${this.topology(data)}${this.distribution(data)}`;
    if (this.section === 'history') {
      const d = find(this.historyId) || ds[0];
      body = html`<cc-ha-card class="cc-card"><div class="z-head"><h2>Storico LQI</h2><cc-ha-action id="save-cache-snapshot" ?disabled=${disabled || this._busy || this.scanActive}>Salva campione cache ZHA</cc-ha-action></div><p class="cc-caption">I nuovi campioni sono fotografie della cache, non scansioni radio certificate.</p>${d ? html`<cc-select-v320 class="z-history-select" id="history" .value=${d.id} aria-label="Dispositivo per storico">${options(ds.map(x => [x.id, x.name]), d.id)}</cc-select-v320>${this.chart(data, d.id)}` : html`<p>Nessun dispositivo disponibile.</p>`}<p class="cc-caption">Archivio persistente del Control Center · ${e(this._historyMeta.days_retained ?? 30)} giorni · ${e(this._historyMeta.sample_count ?? data.history.length)} campioni. Importazione legacy: ${e(this._historyMeta.legacy_import?.status || 'in attesa')} (${e(this._historyMeta.legacy_import?.imported ?? 0)} campioni).</p>${this._historyError ? html`<div class="cc-error">${e(this._historyError)}</div>` : ''}</cc-ha-card>`;
    }
    if (this.section === 'settings') body = html`<cc-ha-card class="cc-card"><h2>Acquisizione ZHA</h2><div class="z-setting"><span>Fonte inventario, stato e diagnostica</span><strong class="ok">ZHA nativo</strong></div><div class="z-setting"><span>Aggiornamento dati mentre la dashboard è aperta</span><strong>Ogni 60 secondi</strong></div><div class="z-setting"><span>Scansione topologia radio</span><cc-ha-action id="scan-settings" ?disabled=${disabled || this._topologyScanning || this.scanActive}>${icon('access-point')} Scansiona topologia</cc-ha-action>${this.scanControls(false)}</div><div class="z-setting"><span>Scansione automatica</span><strong>${this._scanState.auto_enabled ? 'Attiva' : 'Disattivata'} · ${this._scanState.interval_minutes || 60} min</strong><cc-ha-action id="scan-auto-config" ?disabled=${disabled}>Configura</cc-ha-action></div><div class="z-setting"><span>Ultimo aggiornamento inventario</span><strong>${e(fmt(data.updated))}</strong></div><p class="cc-caption">Le scansioni automatiche funzionano anche a dashboard chiusa. Lo storico acquisisce il LQI in cache al termine della scansione.</p><cc-ha-action @click=${()=>this.navigate("diagnostics")}>Diagnostica e registro scansioni</cc-ha-action></cc-ha-card>`;
    if (this.section === 'diagnostics') body = html`<cc-ha-action @click=${()=>this.navigate("settings")}>← Impostazioni</cc-ha-action>${this.scanLog()}<div class="z-groups">${group('Sorgente dati', [['Integrazione', 'ZHA'], ['API frontend ZHA', ZHA_API_COMPATIBILITY], ['Inventario', avail ? 'Disponibile' : 'Non disponibile']])}${group('Acquisizione', [['Dispositivi ZHA', ds.length], ['Ultimo aggiornamento', fmt(data.updated)], ['Completamento radio', 'Gestito dal backend']])}${group('Topologia', [['Nodi con vicini', ds.filter(d => d.neighbors.length).length], ['Collegamenti osservati', ds.reduce((n, d) => n + d.neighbors.length, 0)], ['Rotte attive', ds.reduce((n, d) => n + d.routes, 0)]])}${group('Archivio storico', [['Memorizzazione', 'Storage Home Assistant'], ['Campioni', this._historyMeta.sample_count ?? this._history.length], ['Conservazione', `${this._historyMeta.days_retained ?? 30} giorni`], ['Importazione legacy', this._historyMeta.legacy_import?.status || 'In attesa']])}</div>
      <details class="cc-advanced" @toggle=${ev=>{this._advancedOpen=ev.currentTarget.open}}><summary>Strumenti avanzati di sviluppo e migrazione</summary><p>Solo per assistenza tecnica e installazioni precedenti.</p>${this._advancedOpen?html`<cc-ha-card class="cc-card"><h2>Funzioni ZHA Toolkit: sostituibilità</h2><div class="cc-table-wrap">${diagnosticTable(["Funzione Toolkit", "Alternativa nativa ZHA", "Copertura"],[[html`all_routes_and_neighbours / get_routes_and_neighbours`,html`zha/topology/update + zha/devices`,html`Sostituita per inventario e topologia`],[html`scan_device / lettura info`,html`zha/device, zha/devices/clusters`,html`Parziale`],[html`attr_read`,html`zha/devices/clusters/attributes/value`,html`Parziale, per attributo singolo`],[html`permit / leave`,html`zha.permit / zha.remove`,html`Nativa`],[html`bind / unbind`,html`Gestione binding ZHA e comandi websocket`,html`Nativa per i casi supportati`],[html`backup / ezsp_backup`,html`Backup automatici e manuali della rete ZHA`,html`Non equivalente a ogni backup raw del radio`],[html`attr_write, conf_report, Tuya magic, ZDO avanzato, EZSP token/key`,html`Nessuna copertura nativa generale equivalente`,html`Non sostituibile per funzioni avanzate; non necessario al Control Center se non usato altrove`]])}</div><p class="cc-caption">La mappatura distingue la copertura della dashboard dalle funzioni avanzate disponibili in ZHA Toolkit. Non disinstalla né disabilita Toolkit e non modifica automazioni o script che lo utilizzano.</p></cc-ha-card>
      <cc-ha-card class="cc-card"><div class="z-head"><div><h2>Collaudo automatico dipendenze</h2><p class="cc-caption">Test in sola lettura di ZHA, storico, Zigbee Monitor e ZHA Toolkit. Nessuna dipendenza viene disinstallata o disabilitata.</p></div><div class="z-test-actions"><cc-ha-action id="dependency-tests" ?disabled=${disabled || this._dependencyRunning}>${icon('test-tube')} ${this._dependencyRunning ? 'Test in corso…' : 'Esegui test automatici'}</cc-ha-action><cc-ha-action id="dependency-topology" ?disabled=${disabled || this._topologyTestRunning || this.scanActive}>${icon('access-point')} Test scansione radio</cc-ha-action>${this.scanControls(true)}${this._dependencyReport ? html`<cc-ha-action id="dependency-report-download">${icon('download')} Scarica JSON</cc-ha-action>` : nothing}</div></div>
      ${this._dependencyReport ? html`<div class="z-test-summary"><span class="ok">PASS ${this._dependencyReport.tests.filter(x => x.status === 'pass').length}</span><span class="warn">IN CORSO ${this._dependencyReport.tests.filter(x => x.status === 'pending').length}</span><span class="warn">WARNING ${this._dependencyReport.tests.filter(x => x.status === 'warn').length}</span><span class="bad">FAIL ${this._dependencyReport.tests.filter(x => x.status === 'fail').length}</span></div><div class="z-test-list">${fragments(this._dependencyReport.tests.map(test => html`<div class="z-test-row"><strong>${e(test.label)}</strong><small>${e(test.detail)}</small><span class="${test.status === 'pass' ? 'ok' : test.status === 'fail' ? 'bad' : 'warn'}">${test.status.toUpperCase()}</span></div>`))}</div>
      ${this._dependencyReport.audit?.external_references ? html`<h3>Riferimenti da revisionare</h3><div class="cc-table-wrap">${diagnosticTable(["Dipendenza", "File", "Riga"],(fragments(['zigbee_monitor', 'zha_toolkit'].flatMap(kind => (this._dependencyReport.audit.external_references[kind]?.references || []).map(ref => [html`${kind}`,html`${e(ref.file)}`,html`${ref.line || '—'}`])))))}</div><p class="cc-caption">File analizzati: ${this._dependencyReport.audit.external_references.files_scanned ?? 0} · Config entry controllate: ${this._dependencyReport.audit.runtime.config_entry_domains?.length ?? 0} · File storici esclusi: ${this._dependencyReport.audit.external_references.historical_files ?? 0} · File grandi analizzati in streaming: ${this._dependencyReport.audit.external_references.large_files_streamed ?? 0} · Non leggibili: ${this._dependencyReport.audit.external_references.files_unreadable ?? 0} · Scansione troncata: ${this._dependencyReport.audit.external_references.truncated ? 'sì' : 'no'}. Riferimenti e file di backup sono distinti.</p>` : nothing}` : html`<p class="cc-caption">Nessun collaudo eseguito in questa sessione. Avvia i test per ottenere un report basato sull'installazione Home Assistant corrente.</p>`}</cc-ha-card>
      <cc-ha-card class="cc-card"><div class="z-head"><div><h2>Bonifica residui legacy</h2><p class="cc-caption">Analisi in sola lettura. Rimozione dei soli record orfani senza stato reale o riferimenti. File archiviati, mai eliminati. Per ripristinare il registro serve un backup HA.</p></div><cc-ha-action id="legacy-cleanup-preview" ?disabled=${disabled || this._legacyCleanupRunning}>${icon('search')} ${this._legacyCleanupRunning ? 'Analisi…' : 'Analizza residui'}</cc-ha-action></div>
      ${this._legacyCleanupPreview ? html`<div class="z-test-summary"><span class="${this._legacyCleanupPreview.can_apply ? 'ok' : 'warn'}">${this._legacyCleanupPreview.can_apply ? 'PULIZIA DISPONIBILE' : this._legacyCleanupPreview.nothing_to_do ? 'GIA PULITO' : 'PULIZIA BLOCCATA'}</span><span>Record rimovibili: ${this._legacyCleanupPreview.removable_entity_count ?? 0}</span><span>Monitor archiviabile: ${this._legacyCleanupPreview.archive_monitor ? 'sì' : 'no'}</span><span>Toolkit archiviabile: ${this._legacyCleanupPreview.archive_toolkit ? 'sì' : 'no'}</span></div>
      <div class="z-test-list">${fragments((this._legacyCleanupPreview.entities || []).map(item => html`<div class="z-test-row"><strong>${e(item.entity_id)}</strong><small>${e(item.reason)}</small><span class="${item.status === 'removable' || item.status === 'absent' ? 'ok' : 'warn'}">${e(item.status.toUpperCase())}</span></div>`))}</div>
      ${(this._legacyCleanupPreview.blockers || []).length ? html`<p class="warn">${e(this._legacyCleanupPreview.blockers.join(' · '))}</p>` : html`<p class="ok">${this._legacyCleanupPreview.nothing_to_do ? 'Nessun residuo legacy da pulire.' : 'Nessun blocco rilevato. Controllare il piano e il backup HA prima di procedere.'}</p>`}
      <p class="cc-caption">Schede archiviabili: ${e((this._legacyCleanupPreview.archive_cards || []).join(', ') || 'nessuna')}</p>
      ${(this._legacyCleanupPreview.guidance || []).map(x => html`<p class="cc-caption">${e(x)}</p>`)}
      ${(this._legacyCleanupPreview.informational_references || []).map(x => html`<div class="z-test-row"><small>${e(x.classification)}</small><small>${e(x.file)}:${x.line}</small><span>INFO</span></div>`)}
      <p class="cc-caption">${e(this._legacyCleanupPreview.preservation || '')}</p>
      <cc-ha-action id="legacy-cleanup-apply" ?disabled=${disabled || this._legacyCleanupRunning || !this._legacyCleanupPreview.can_apply}>${icon('archive')} Esegui pulizia sicura</cc-ha-action>` : html`<p class="cc-caption">Nessuna analisi eseguita. Premi «Analizza residui» per verificare entità, riferimenti, migrazione storico e cartelle legacy.</p>`}</cc-ha-card>
      ${uiAudit()}`:nothing}</details>${this._loadError ? html`${statusNotice(`Errore ZHA: ${e(this._loadError)}`,"error")}` : ''}`;

    return html`<main class="cc-main" @click=${this.handleClick} @input=${this.handleInput} @change=${this.handleChange} @keydown=${this.handleKey}>
      <header class="cc-head">${menuMarkup}<div class="cc-title"><h1>Zigbee Control Center</h1><p>Inventario e diagnostica diretti da ZHA · v0.10.33 · UI ${UI_VERSION}</p></div><div class="cc-head-actions"><cc-ha-action id="refresh" ?disabled=${disabled || this._loading}>${icon('refresh')} Aggiorna inventario</cc-ha-action><cc-ha-action-primary id="scan" ?disabled=${disabled || this._topologyScanning || this.scanActive}>${icon('access-point')} ${this._topologyScanning ? 'Scansione in corso…' : 'Scansione topologia'}</cc-ha-action-primary>${this.scanControls(false)}</div></header>
      <cc-tabs-v320 .tabs=${tabs.map(([id, label]) => ({ id, label }))} .active=${this.section} @cc-navigate=${ev => this.navigate(ev.detail.id)}></cc-tabs-v320>
      <div class="cc-stats">${stat('Dispositivi', ds.length, '', 'mdi:devices', 'all')}${stat('Disponibili', count('online'), 'ok', 'mdi:check-circle-outline', 'online')}${stat('Non disponibili', count('offline'), 'bad', 'mdi:close-circle-outline', 'offline')}${stat('Router', ds.filter(d => d.role === 'Router').length, '', 'mdi:router-wireless', 'router')}${stat('Batterie basse', low.length, 'warn', 'mdi:battery-low', 'low')}${stat('Anomalie', data.alerts.length, 'warn', 'mdi:alert-outline', 'alert')}</div>
      <p class="cc-caption">Inventario: ${e(fmt(data.updated))} · Non valutabili: ${avail ? count('unknown') : '—'} · LQI/RSSI/ultimo contatto: dati ZHA</p>
      ${!avail ? html`${statusNotice(this._loadError ? e(this._loadError) : 'Inventario ZHA non ancora caricato.',this._loadError?"error":"info")}` : this._loadError ? statusNotice('Inventario non aggiornato: '+this._loadError,'warning') : ''}
      ${this._scanConnectionError ? statusNotice('Stato scansione non aggiornato: '+this._scanConnectionError,'warning') : ''}
      ${this.notice ? html`${statusNotice(this.notice)}` : ''}
      ${body}
      ${promptMarkup(this)}
      <cc-ha-dialog @closed=${ev=>detailClosed(ev,()=>{this.selected=""})} id="detail" class="cc-device-dialog" width="large" without-header prevent-scrim-close aria-label="Dettaglio dispositivo" @cancel=${ev=>{ev.preventDefault();this.selected=""}}><div class="cc-detail-content">${detail ? this.detail(detail,data) : nothing}</div></cc-ha-dialog>
      <p class="cc-caption">LQI e RSSI rappresentano le ultime informazioni riportate da ZHA; le tabelle vicini e routing sono aggiornate su richiesta. Nessun dato mancante viene stimato.</p>
    </main>`;
  }

  updated() { const modal=this.renderRoot.getElementById("detail"); const show=Boolean(this.data.byId.get(this.selected)); syncDetailDialog(modal,show,this.isConnected); syncDetailDialog(this.renderRoot.getElementById("ccPrompt"),!!this._uiPrompt,this.isConnected); }

  inventoryTemplate(rows) {
    const key = this.tableSort, desc = this.tableDesc;
    const value = d => ({ name: d.name, area: d.area, role: roleLabel(d.role), battery: d.battery, best: d.lqi, last: d.lastEpoch, status: statusLabel(d.status), manufacturer: d.manufacturer })[key];
    rows = [...rows].sort((a, b) => {
      const x = value(a), y = value(b);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return (desc ? -1 : 1) * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'it', { numeric: true }));
    });
    const columns = [['name', 'Dispositivo'], ['manufacturer', 'Produttore'], ['area', 'Area'], ['role', 'Tipo'], ['battery', 'Batteria'], ['best', 'LQI'], ['last', 'Ultimo contatto'], ['status', 'Stato']].map(([key, label]) => ({ key, label, sortable: true }));
    const items = rows.map(d => ({ id: d.id, name: d.name, firstExtra: html`<small>${e(d.model)}</small>`, cells: { manufacturer: d.manufacturer, area: d.area, role: roleLabel(d.role), battery: meter(d.battery, 100, '%'), best: meter(d.lqi), last: fmt(d.last), status: html`<span class=${tone(d.status)}>${statusLabel(d.status)}</span>` } }));
    return html`<cc-table-v320 id="litInventory" .columns=${columns} .rows=${items} .sort=${key} .descending=${desc} .active=${this.selected} @cc-sort=${ev => { const k = ev.detail.key; this.tableDesc = this.tableSort === k ? !this.tableDesc : false; this.tableSort = k; }} @cc-open=${ev => { this.selected = ev.detail.id; this.detailTab = 'general'; }}></cc-table-v320>`;
  }

  navigate(id) { this._advancedOpen = false; this.section = id; this.filter = ''; this.search = ''; this.roleFilter = ''; this.area = ''; this.selected = ''; }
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
    if (button.id === 'dependency-tests') { await this.runDependencyTests(); return; }
    if (button.id === 'dependency-topology') { await this.runTopologyDiagnostic(); return; }
    if (button.id === 'dependency-report-download') { this.downloadDependencyReport(); return; }
    if (button.id === 'legacy-cleanup-preview') { await this.previewLegacyCleanup(); return; }
    if (button.id === 'legacy-cleanup-apply') { await this.applyLegacyCleanup(); return; }
    if (button.id === 'remove-device') { await this.removeDevice(this.data.byId.get(this.selected)); return; }
    if (button.id === 'close-detail') { this.selected = ''; return; }
  }
}

if (!customElements.get('zcc-panel-v0133')) customElements.define('zcc-panel-v0133', ZCCPanel);
