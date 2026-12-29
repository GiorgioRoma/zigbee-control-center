/** Normalize the native ZHA `zha/devices` response for the Control Center UI. */
export const numeric = v => typeof v === 'number' && Number.isFinite(v)
  ? v
  : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))
    ? Number(v)
    : null;

const array = v => Array.isArray(v) ? v : [];
const bounded = (v, max) => { const n = numeric(v); return n !== null && n >= 0 && n <= max ? n : null; };

function timestamp(value) {
  const n = numeric(value);
  if (n !== null) return n > 1e12 ? n / 1000 : n;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed / 1000;
  }
  return null;
}

function roleOf(device) {
  if (device?.active_coordinator === true) return 'Coordinator';
  const raw = String(device?.device_type || '').toLowerCase();
  if (raw.includes('coordinator')) return 'Coordinator';
  if (raw.includes('router')) return 'Router';
  if (raw.includes('enddevice') || raw.includes('end_device') || raw.includes('end device')) return 'EndDevice';
  return 'Unknown';
}

function batteryFor(entities, states) {
  for (const entity of entities) {
    const id = entity.entity_id || entity.id;
    const state = id ? states?.[id] : null;
    if (!state) continue;
    const attrs = state.attributes || {};
    const isBattery = attrs.device_class === 'battery'
      || /(^|[._])(battery|batteria)([._]|$)/i.test(id)
      || (attrs.unit_of_measurement === '%' && /battery|batteria/i.test(attrs.friendly_name || ''));
    if (!isBattery) continue;
    const value = bounded(state.state, 100);
    if (value !== null) return { value, entity: id, updated: state.last_updated || state.last_changed || null };
  }
  return { value: null, entity: null, updated: null };
}

function entityRecords(device, states) {
  return array(device.entities).map(item => {
    const id = item?.entity_id || item?.id;
    const state = id ? states?.[id] : null;
    return {
      id: typeof id === 'string' ? id : '',
      name: String(item?.name || state?.attributes?.friendly_name || id || '—'),
      class: state?.attributes?.device_class || null,
      category: state?.attributes?.entity_category || null,
      s: state || null,
    };
  }).filter(item => item.id);
}

function neighborRecords(device) {
  return array(device.neighbors).filter(n => n && typeof n.ieee === 'string').map(n => ({
    ieee: n.ieee,
    lqi: bounded(n.lqi, 255),
    relationship: String(n.relationship || '—'),
    type: String(n.device_type || 'Unknown'),
    nwk: n.nwk == null ? null : String(n.nwk),
    depth: n.depth == null ? null : String(n.depth),
  }));
}

function routeRecords(device) {
  return array(device.routes).map(route => ({
    destination: route?.DstNWK == null ? '—' : String(route.DstNWK),
    status: String(route?.RouteStatus || 'Unknown'),
    nextHop: route?.NextHop == null ? '—' : String(route.NextHop),
    manyToOne: route?.ManyToOne === true,
    memoryConstrained: route?.MemoryConstrained === true,
  }));
}

function statusOf(device, entities) {
  if (typeof device.available === 'boolean') return device.available ? 'online' : 'offline';
  const operational = entities.filter(e => !/(battery|batteria|lqi|rssi|linkquality)/i.test(e.id));
  if (!operational.length) return 'unknown';
  const available = operational.filter(e => e.s && !['unknown', 'unavailable'].includes(e.s.state));
  if (!available.length) return 'offline';
  return available.length === operational.length ? 'online' : 'partial';
}

/**
 * @param {Array<object>} zhaDevices raw result of `zha/devices`
 * @param {object} states Home Assistant state map
 * @param {object} areas area_id -> display name
 * @param {Array<object>} storedHistory LQI samples from the Control Center persistent store
 * @param {number} refreshedAt epoch seconds
 */
export function inventory(zhaDevices, states = {}, areas = {}, storedHistory = [], refreshedAt = Date.now() / 1000, topologyUpdatedAt = null) {
  const available = Array.isArray(zhaDevices);
  const raw = available ? zhaDevices : [];
  const devices = raw.filter(d => d && typeof d.ieee === 'string').map(d => {
    const id = d.ieee;
    const entities = entityRecords(d, states);
    const battery = batteryFor(entities, states);
    const neighbors = neighborRecords(d);
    const routesList = routeRecords(d);
    const role = roleOf(d);
    const ownLqi = bounded(d.lqi, 255);
    const ownRssi = numeric(d.rssi);
    const incoming = [];
    const outgoing = neighbors.map(n => ({ source: n.ieee, lqi: n.lqi, relationship: n.relationship, type: n.type }));
    const last = timestamp(d.last_seen);
    const ageHours = last !== null && last > 0 ? Math.max(0, (refreshedAt - last) / 3600) : null;
    const status = statusOf(d, entities);
    const routesActive = routesList.filter(r => /active/i.test(r.status)).length;
    const children = neighbors.filter(n => /child/i.test(n.relationship) && /end.?device/i.test(n.type)).map(n => n.ieee);
    const bestNeighbor = neighbors.map(n => n.lqi).filter(v => v !== null).reduce((max, v) => max === null || v > max ? v : max, null);
    const diagnostic = entities.find(e => /(?:^|[._])(?:lqi|linkquality)(?:[._]|$)/i.test(e.id) && bounded(e.s?.state,255)!==null);
    const lqi = ownLqi;
    const entityLqi = diagnostic ? bounded(diagnostic.s.state,255) : null;
    const powerSource = String(d.power_source || 'Unknown');
    const issues = [];
    if (status === 'offline') issues.push('ZHA segnala il dispositivo non disponibile');
    if (battery.value !== null && battery.value <= 20) issues.push(`Batteria ${battery.value}%`);
    if (lqi !== null && lqi < 80 && role !== 'Coordinator') issues.push(`LQI ${lqi}`);
    if (ownRssi !== null && ownRssi <= -85) issues.push(`RSSI debole (${ownRssi} dBm)`);
    if (ageHours !== null && ageHours > (role === 'Router' ? 24 * 3 : 24 * 7) && role !== 'Coordinator') issues.push('Ultima comunicazione datata');
    if (!neighbors.length && role === 'Router') issues.push('Tabella vicini non disponibile');
    return {
      id,
      name: String(d.user_given_name || d.name || id),
      manufacturer: String(d.manufacturer || '—'),
      model: String(d.model || '—'),
      role,
      area: String((d.area_id && areas[d.area_id]) || d.area_id || 'Area non assegnata'),
      areaId: d.area_id || null,
      nwk: d.nwk == null ? '—' : String(d.nwk),
      powerSource,
      quirkApplied: d.quirk_applied === true,
      quirkClass: d.quirk_class || null,
      entities,
      operational: entities.filter(e => !/(battery|batteria|lqi|rssi|linkquality)/i.test(e.id)).length,
      unavailable: entities.filter(e => !e.s || ['unknown', 'unavailable'].includes(e.s.state)).length,
      battery: battery.value,
      batteryEntity: battery.entity,
      batteryUpdated: battery.updated,
      lqi,
      displayLqi: lqi ?? entityLqi,
      lqiSource: lqi !== null ? 'ZHA diretto' : entityLqi !== null ? 'Entità diagnostica' : null,
      lqiUpdated: lqi !== null ? d.last_seen ?? null : diagnostic?.s?.last_updated ?? null,
      rssi: ownRssi,
      best: bestNeighbor ?? lqi,
      links: incoming,
      outgoing,
      neighbors,
      routesList,
      routes: routesActive,
      children,
      table: neighbors.length > 0,
      reported: Array.isArray(d.neighbors),
      last: d.last_seen ?? null,
      lastEpoch: last,
      age: ageHours,
      available: d.available,
      status,
      issues,
      stale: ageHours !== null && ageHours > (role === 'Router' ? 72 : 168),
      coordinator: d.active_coordinator === true,
      endpointNames: array(d.endpoint_names).map(x => x?.name).filter(Boolean),
      signature: d.signature || null,
      deviceType: d.device_type || 'Unknown',
    };
  });

  // Invert ZHA neighbor tables. This preserves the former Monitor's best
  // inbound LQI metric without using its live inventory sensor.
  const byId = new Map(devices.map(d => [d.id, d]));
  for (const source of devices) {
    for (const neighbor of source.neighbors) {
      const target = byId.get(neighbor.ieee);
      if (target && source.id !== target.id) {
        target.links.push({ receiver: source.id, lqi: neighbor.lqi, relationship: neighbor.relationship, type: neighbor.type });
      }
    }
  }
  for (const device of devices) {
    const inbound = device.links.map(link => link.lqi).filter(value => value !== null);
    device.best = inbound.length ? Math.max(...inbound) : null;
  }

  const history = array(storedHistory)
    .filter(x => x && numeric(x.t) !== null && x.devices && typeof x.devices === 'object')
    .sort((a, b) => Number(a.t) - Number(b.t));
  for (const device of devices) {
    if (device.displayLqi !== null) continue;
    if (device.best !== null) {
      device.displayLqi = device.best;
      device.lqiSource = 'Topologia (link in ingresso)';
      device.lqiUpdated = topologyUpdatedAt;
      continue;
    }
    const previous = samples(history, device.id).at(-1);
    if (previous) {
      device.displayLqi = previous.v;
      device.lqiSource = 'Storico';
      device.lqiUpdated = previous.t;
    }
  }
  const errors = [];
  if (!available) errors.push(['ZHA', 'Risposta inventario non disponibile']);
  return {
    available,
    devices: devices.sort((a, b) => a.name.localeCompare(b.name, 'it')),
    byId,
    history,
    updated: refreshedAt,
    scan: topologyUpdatedAt,
    errors,
    alerts: devices.filter(d => d.issues.length).sort((a, b) => Number(b.status === 'offline') - Number(a.status === 'offline') || Number(b.lqi !== null && b.lqi < 30) - Number(a.lqi !== null && a.lqi < 30) || a.name.localeCompare(b.name, 'it')),
    historyAvailable: history.length > 0,
  };
}

export function samples(history, id) {
  return array(history).map(x => ({ t: Number(x.t), v: bounded(x.devices?.[id], 255) })).filter(p => Number.isFinite(p.t) && p.v !== null);
}
export const statusLabel = s => ({ online: 'Disponibile', offline: 'Non disponibile', partial: 'Parziale', unknown: 'Non valutabile' })[s] || 'Non valutabile';
export const roleLabel = s => ({ Coordinator: 'Coordinatore', Router: 'Router', EndDevice: 'Terminale', Unknown: 'Ruolo ignoto' })[s] || '—';
export const fmt = t => {
  if (t == null || t === '') return '—';
  const n = timestamp(t);
  const d = n === null ? new Date(t) : new Date(n * 1000);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('it-IT');
};


/** Read-only common inventory. Provider and network are part of device identity. */
export function unifiedInventory(zhaDevices, z2mNetworks, zhaNetworkId='default') {
  const result=[];
  const seen=new Set();
  const add=(provider,networkId,id,d)=>{
    if(typeof networkId!=='string'||!networkId.trim()||typeof id!=='string'||!id.trim())return;
    const deviceId=id.toLowerCase();
    const key=JSON.stringify([provider,networkId,deviceId]);
    if(seen.has(key))return;
    seen.add(key);
    const availability=provider==='zha'?d.status:d.availability;
    result.push({
      key,provider,network_id:networkId,device_id:deviceId,
      name:d.name||id,manufacturer:d.manufacturer||null,model:d.model||null,
      role:d.role||'Unknown',battery:bounded(d.battery,100),
      link_quality:bounded(provider==='zha'?d.lqi:d.link_quality,255),
      availability:['online','offline','partial'].includes(availability)?availability:null,
      availability_source:provider==='zha'?'zha_inventory':'mqtt_reported',
      telemetry_freshness:provider==='zigbee2mqtt'?(d.telemetry_freshness||{}):{},
      live_verified:false,
    });
  };
  for(const d of array(zhaDevices))if(d)add('zha',zhaNetworkId,d.id,d);
  for(const n of array(z2mNetworks))if(n)for(const d of array(n.devices))if(d)add('zigbee2mqtt',n.network_id,d.device_id,d);
  return result;
}


/** Summarize received inventory only; unknown measurements are never counted as failures. */
export function summarizeUnifiedInventory(rows) {
  const summarize=devices=>{
    const result={total:devices.length,online:0,offline:0,partial:0,unknown:0,
      coordinator:0,router:0,end_device:0,unknown_role:0,
      battery_known:0,battery_low:0,lqi_known:0,lqi_low:0,
      mqtt_stale_devices:0,mqtt_retained_devices:0,mqtt_unknown_devices:0};
    for(const d of devices){
      result[['online','offline','partial'].includes(d.availability)?d.availability:'unknown']++;
      result[({Coordinator:'coordinator',Router:'router',EndDevice:'end_device'})[d.role]||'unknown_role']++;
      if(Number.isFinite(d.battery)){result.battery_known++;if(d.battery<=20)result.battery_low++;}
      if(Number.isFinite(d.link_quality)){result.lqi_known++;if(d.link_quality<80)result.lqi_low++;}
      if(d.provider==='zigbee2mqtt'){
        const statuses=['battery','link_quality','availability'].map(field=>d.telemetry_freshness?.[field]?.status||'unknown');
        if(statuses.includes('stale'))result.mqtt_stale_devices++;
        if(statuses.includes('retained'))result.mqtt_retained_devices++;
        if(statuses.includes('unknown'))result.mqtt_unknown_devices++;
      }
    }
    return result;
  };
  const devices=array(rows).filter(d=>d&&['zha','zigbee2mqtt'].includes(d.provider));
  const groups=new Map();
  for(const d of devices){
    const key=JSON.stringify([d.provider,d.network_id]);
    if(!groups.has(key))groups.set(key,{provider:d.provider,network_id:d.network_id,devices:[]});
    groups.get(key).devices.push(d);
  }
  return {total:summarize(devices),providers:{zha:summarize(devices.filter(d=>d.provider==='zha')),
    zigbee2mqtt:summarize(devices.filter(d=>d.provider==='zigbee2mqtt'))},
    networks:[...groups.values()].map(g=>({provider:g.provider,network_id:g.network_id,...summarize(g.devices)}))};
}


/** Read-only observations, not confirmed faults or notification events. */
export function unifiedAnomalies(rows) {
  const result=[];
  for(const d of array(rows)){
    if(!d||!d.key||!['zha','zigbee2mqtt'].includes(d.provider))continue;
    const add=(kind,value,field)=>result.push({key:JSON.stringify([d.key,kind]),device_key:d.key,provider:d.provider,network_id:d.network_id,device_id:d.device_id,name:d.name,kind,value,
      freshness:d.provider==='zigbee2mqtt'?(d.telemetry_freshness?.[field]?.status||'unknown'):'unclassified'});
    if(Number.isFinite(d.battery)&&d.battery>=0&&d.battery<=20)add('low_battery',d.battery,'battery');
    if(Number.isFinite(d.link_quality)&&d.link_quality>=0&&d.link_quality<80)add('low_lqi',d.link_quality,'link_quality');
    if(d.availability==='offline')add('reported_offline','offline','availability');
    if(d.provider==='zigbee2mqtt'){
      for(const field of ['battery','link_quality','availability']){
        if(d.telemetry_freshness?.[field]?.status==='stale')add('stale_'+field,null,field);
      }
    }
  }
  return result;
}
