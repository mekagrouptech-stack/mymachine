import express from 'express';
import { Readable } from 'stream';
import { authenticate, authorize } from '../middleware/auth.js';
import * as bs from '../services/bariumSodiumService.js';

const router = express.Router();
router.use(authenticate);

function enrichDevice(device) {
  if (!device || typeof device !== 'object') return device;
  return {
    ...device,
    plc: device.plc
      ? {
          ...device.plc,
          decodedAlarms: bs.decodeAlarmWord(device.plc.alarmWord),
        }
      : device.plc,
  };
}

function handleErr(res, err) {
  const status = err.status || 502;
  return res.status(status).json({ ok: false, error: err.message || 'Telemetry service error' });
}

// GET /api/telemetry/health
router.get('/health', async (req, res) => {
  try {
    const data = await bs.getHealth();
    res.json(data);
  } catch (err) {
    handleErr(res, err);
  }
});

// GET /api/telemetry/fleet?imei=
router.get('/fleet', async (req, res) => {
  try {
    const data = await bs.getTelemetry(req.query.imei);
    if (Array.isArray(data?.devices)) {
      data.devices = data.devices.map(enrichDevice);
    }
    res.json(data);
  } catch (err) {
    handleErr(res, err);
  }
});

// GET /api/telemetry/devices?status=ONLINE|OFFLINE
router.get('/devices', async (req, res) => {
  try {
    const data = await bs.getDevices(req.query.status);
    if (Array.isArray(data?.devices)) {
      data.devices = data.devices.map(enrichDevice);
    }
    res.json(data);
  } catch (err) {
    handleErr(res, err);
  }
});

// GET /api/telemetry/devices/:imei
router.get('/devices/:imei', async (req, res) => {
  try {
    const data = await bs.getDevice(req.params.imei);
    if (data?.device) data.device = enrichDevice(data.device);
    res.json(data);
  } catch (err) {
    handleErr(res, err);
  }
});

// POST /api/telemetry/devices/:imei - Update vessel name, fleet, tank capacities
router.post(
  '/devices/:imei',
  authorize('SUPER_ADMIN', 'ADMIN', 'FLEET_MANAGER', 'MANAGER'),
  async (req, res) => {
    try {
      const data = await bs.updateDevice(req.params.imei, req.body);
      res.json(data);
    } catch (err) {
      handleErr(res, err);
    }
  }
);

// GET /api/telemetry/devices/:imei/history?range=1h|6h|24h|7d
router.get('/devices/:imei/history', async (req, res) => {
  try {
    const data = await bs.getDeviceHistory(req.params.imei, req.query.range || '24h');
    res.json(data);
  } catch (err) {
    handleErr(res, err);
  }
});

// GET /api/telemetry/alerts?severity=&unacknowledged=true
router.get('/alerts', async (req, res) => {
  try {
    const data = await bs.getAlerts({
      severity: req.query.severity,
      unacknowledged: req.query.unacknowledged,
    });
    res.json(data);
  } catch (err) {
    handleErr(res, err);
  }
});

// POST /api/telemetry/alerts/:id/ack
router.post(
  '/alerts/:id/ack',
  authorize('SUPER_ADMIN', 'ADMIN', 'FLEET_MANAGER', 'MANAGER', 'CHIEF_ENGINEER', 'SUPERVISOR'),
  async (req, res) => {
    try {
      const data = await bs.ackAlert(req.params.id);
      res.json(data);
    } catch (err) {
      handleErr(res, err);
    }
  }
);

// GET /api/telemetry/geofences
router.get('/geofences', async (req, res) => {
  try {
    const data = await bs.getGeofences();
    res.json(data);
  } catch (err) {
    handleErr(res, err);
  }
});

// POST /api/telemetry/geofences
router.post(
  '/geofences',
  authorize('SUPER_ADMIN', 'ADMIN', 'FLEET_MANAGER', 'MANAGER'),
  async (req, res) => {
    try {
      const data = await bs.createGeofence(req.body);
      res.json(data);
    } catch (err) {
      handleErr(res, err);
    }
  }
);

// DELETE /api/telemetry/geofences/:id
router.delete(
  '/geofences/:id',
  authorize('SUPER_ADMIN', 'ADMIN', 'FLEET_MANAGER', 'MANAGER'),
  async (req, res) => {
    try {
      const data = await bs.deleteGeofence(req.params.id);
      res.json(data);
    } catch (err) {
      handleErr(res, err);
    }
  }
);

// GET /api/telemetry/reports?imei=all&range=24h
router.get('/reports', async (req, res) => {
  try {
    const data = await bs.getReports(req.query.imei || 'all', req.query.range || '24h');
    res.json(data);
  } catch (err) {
    handleErr(res, err);
  }
});

// GET /api/telemetry/reports/csv?imei=all&range=24h
router.get('/reports/csv', async (req, res) => {
  try {
    const imei = req.query.imei || 'all';
    const range = req.query.range || '24h';
    const upstream = await bs.getReportsCsvResponse(imei, range);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="telemetry-${imei}-${range}.csv"`);
    if (upstream.body) {
      Readable.fromWeb(upstream.body).pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    handleErr(res, err);
  }
});

// GET /api/telemetry/stream — SSE proxy to Barium Sodium /api/stream
router.get('/stream', async (req, res) => {
  const { url, apiKey } = bs.getStreamConfig();
  const controller = new AbortController();

  req.on('close', () => {
    controller.abort();
  });

  try {
    const upstream = await fetch(url, {
      headers: { 'X-API-Key': apiKey, Accept: 'text/event-stream' },
      signal: controller.signal,
    });

    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status || 502).json({ ok: false, error: 'Failed to open telemetry stream' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const stream = Readable.fromWeb(upstream.body);
    stream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    stream.pipe(res);
  } catch (err) {
    if (err.name !== 'AbortError' && !res.headersSent) {
      handleErr(res, err);
    }
  }
});

export default router;

