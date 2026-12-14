/**
 * Barium Sodium Real-Time Dredger Telemetry Service
 * Proxies REST & SSE requests to the Barium Sodium telemetry server
 * and decodes Wago PLC 16-bit alarm bitmasks.
 */

const getBaseUrl = () => (process.env.BARIUM_SODIUM_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const getApiKey = () => process.env.BARIUM_SODIUM_API_KEY || 'meka-api-2026';

export const WAGO_ALARM_BITS = [
  { bit: 0, mask: 0x0001, description: 'High Hydraulic Oil Temp' },
  { bit: 1, mask: 0x0002, description: 'Low Engine Lube Oil Pressure' },
  { bit: 2, mask: 0x0004, description: 'High Engine Coolant Temp' },
  { bit: 3, mask: 0x0008, description: 'Dredge Pump Overload / Trip' },
  { bit: 4, mask: 0x0010, description: 'Gland Seal Water Low Pressure' },
  { bit: 5, mask: 0x0020, description: 'Suction Vacuum Limit' },
  { bit: 6, mask: 0x0040, description: 'Discharge Overpressure' },
  { bit: 7, mask: 0x0080, description: 'Gearbox High Temperature' },
  { bit: 8, mask: 0x0100, description: 'Bilge High Water Level' },
  { bit: 9, mask: 0x0200, description: 'Alternator / Charging Fault' },
  { bit: 10, mask: 0x0400, description: 'Water in Fuel Separator' },
  { bit: 11, mask: 0x0800, description: 'Cutter Head Stall / Overload' },
  { bit: 12, mask: 0x1000, description: 'Winch / Spud System Fault' },
  { bit: 13, mask: 0x2000, description: 'Emergency Stop Active' },
  { bit: 14, mask: 0x4000, description: 'PLC Comms Timeout' },
  { bit: 15, mask: 0x8000, description: 'General System Trip' },
];

export function decodeAlarmWord(alarmWord) {
  if (alarmWord === null || alarmWord === undefined) return [];
  const val = Number(alarmWord);
  if (!Number.isFinite(val) || val === 0) return [];
  return WAGO_ALARM_BITS.filter((b) => (val & b.mask) !== 0);
}

async function bsFetch(path, options = {}) {
  const url = `${getBaseUrl()}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 10000);

  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: {
        'X-API-Key': getApiKey(),
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (!res.ok) {
      let errPayload;
      try {
        errPayload = await res.json();
      } catch {
        errPayload = { error: `Upstream HTTP ${res.status}` };
      }
      const err = new Error(errPayload.error || `Upstream HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    if (options.rawResponse) return res;
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

export function getStreamConfig() {
  return {
    url: `${getBaseUrl()}/api/stream`,
    apiKey: getApiKey(),
  };
}

export const getHealth = () => bsFetch('/api/v1/health');

export const getTelemetry = (imei) => {
  const q = imei ? `?imei=${encodeURIComponent(imei)}` : '';
  return bsFetch(`/api/v1/telemetry${q}`);
};

export const getDevices = (status) => {
  const q = status ? `?status=${encodeURIComponent(status)}` : '';
  return bsFetch(`/api/v1/devices${q}`);
};

export const getDevice = (imei) => bsFetch(`/api/v1/devices/${encodeURIComponent(imei)}`);

export const updateDevice = (imei, data) =>
  bsFetch(`/api/devices/${encodeURIComponent(imei)}`, { method: 'POST', body: data });

export const getDeviceHistory = async (imei, range = '24h') => {
  const [report, devRes] = await Promise.all([
    bsFetch(`/api/v1/devices/${encodeURIComponent(imei)}/history?range=${encodeURIComponent(range)}`).catch(() => ({})),
    bsFetch(`/api/v1/devices/${encodeURIComponent(imei)}`).catch(() => ({})),
  ]);
  const existing = report?.records || report?.history || report?.data;
  if (Array.isArray(existing) && existing.length > 0) return report;

  const devHistory = devRes?.device?.history || [];
  const records = devHistory.map((h) => ({
    timestamp: h.t,
    filteredTotalL: h.filteredTotal ?? null,
    rawTotalL: h.rawTotal ?? null,
    mainEngineRpm: h.rpm ?? null,
    actualBurnLph: h.actualLph ?? null,
  }));
  return { ...report, ok: true, imei, range, records };
};

export const getAlerts = ({ severity, unacknowledged } = {}) => {
  const params = new URLSearchParams();
  if (severity) params.set('severity', severity);
  if (unacknowledged !== undefined) params.set('unacknowledged', String(unacknowledged));
  const q = params.toString() ? `?${params.toString()}` : '';
  return bsFetch(`/api/v1/alerts${q}`);
};

export const ackAlert = (id) =>
  bsFetch(`/api/v1/alerts/${encodeURIComponent(id)}/ack`, { method: 'POST' });

export const getGeofences = () => bsFetch('/api/geofences');

export const createGeofence = (data) =>
  bsFetch('/api/geofences', { method: 'POST', body: data });

export const deleteGeofence = (id) =>
  bsFetch(`/api/geofences/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const getReports = (imei = 'all', range = '24h') =>
  bsFetch(`/api/reports?imei=${encodeURIComponent(imei)}&range=${encodeURIComponent(range)}`);

export const getReportsCsvResponse = (imei = 'all', range = '24h') =>
  bsFetch(`/api/reports/csv?imei=${encodeURIComponent(imei)}&range=${encodeURIComponent(range)}`, {
    rawResponse: true,
    timeoutMs: 30000,
  });

