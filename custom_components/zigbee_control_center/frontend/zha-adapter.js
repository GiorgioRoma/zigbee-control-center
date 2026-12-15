/**
 * Isolated adapter for the ZHA frontend WebSocket commands.
 * These are the integration-specific commands used by the built-in ZHA UI.
 * They are not a general, version-independent public API; keep all coupling here
 * and validate against the Home Assistant Core version stated below.
 */
export const ZHA_API_COMPATIBILITY = 'Home Assistant Core 2026.10.4 · ZHA WebSocket';

function requireCallWS(hass) {
  if (!hass || typeof hass.callWS !== 'function') {
    throw new Error('Connessione WebSocket Home Assistant non disponibile.');
  }
  return hass.callWS.bind(hass);
}

export async function fetchZhaDevices(hass) {
  const result = await requireCallWS(hass)({ type: 'zha/devices' });
  if (!Array.isArray(result)) {
    throw new Error('ZHA ha restituito un inventario in formato non riconosciuto.');
  }
  return result;
}

export async function fetchAreas(hass) {
  try {
    const result = await requireCallWS(hass)({ type: 'config/area_registry/list' });
    if (!Array.isArray(result)) return {};
    return Object.fromEntries(result.filter(a => a && a.area_id).map(a => [a.area_id, a.name || a.area_id]));
  } catch (_err) {
    // Area names are an enhancement; device inventory must remain usable without them.
    return {};
  }
}

export async function fetchZhaSnapshot(hass) {
  const [devices, areas] = await Promise.all([fetchZhaDevices(hass), fetchAreas(hass)]);
  return { devices, areas, fetchedAt: Date.now() / 1000 };
}

export async function requestTopologyScan(hass, diagnostic = false) {
  return requireCallWS(hass)({type:'zigbee_control_center/scan/start', diagnostic});
}

export function topologySignature(devices) {
  return JSON.stringify((Array.isArray(devices) ? devices : []).map(d => ({
    ieee: d.ieee,
    neighbors: (d.neighbors || []).map(n => [n.ieee, n.lqi, n.relationship, n.device_type]),
    routes: (d.routes || []).map(r => [r.DstNWK, r.RouteStatus, r.NextHop]),
  })).sort((a, b) => String(a.ieee).localeCompare(String(b.ieee))));
}

/** ZHA native WebSocket helpers. Keep version-sensitive API calls isolated here. */
export async function fetchDeviceClusters(hass, ieee) {
  const result = await requireCallWS(hass)({ type: 'zha/devices/clusters', ieee });
  if (!Array.isArray(result)) throw new Error('ZHA non ha restituito i cluster del dispositivo.');
  return result;
}

export async function fetchClusterAttributes(hass, ieee, endpointId, clusterId, clusterType) {
  const result = await requireCallWS(hass)({
    type: 'zha/devices/clusters/attributes',
    ieee, endpoint_id: endpointId, cluster_id: clusterId, cluster_type: clusterType,
  });
  if (!Array.isArray(result)) throw new Error('Elenco attributi ZCL non valido.');
  return result;
}

export async function readClusterAttribute(hass, ieee, endpointId, clusterId, clusterType, attributeId, manufacturer) {
  const payload = {
    type: 'zha/devices/clusters/attributes/value',
    ieee, endpoint_id: endpointId, cluster_id: clusterId,
    cluster_type: clusterType, attribute: attributeId,
  };
  if (Number.isInteger(manufacturer) && manufacturer >= 0) payload.manufacturer = manufacturer;
  return requireCallWS(hass)(payload);
}

export async function reconfigureZhaDevice(hass, ieee, callback) {
  if (!hass?.connection?.subscribeMessage) throw new Error('Canale eventi ZHA non disponibile.');
  return hass.connection.subscribeMessage(
    message => callback?.(message),
    { type: 'zha/devices/reconfigure', ieee },
    { resubscribe: false },
  );
}

export async function writeClusterAttribute(hass, data) {
  if (!hass || typeof hass.callService !== 'function') throw new Error('Servizi Home Assistant non disponibili.');
  return hass.callService('zha', 'set_zigbee_cluster_attribute', data);
}
