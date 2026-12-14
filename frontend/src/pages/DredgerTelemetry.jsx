import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  Tag,
  Table,
  Tabs,
  Button,
  Space,
  Switch,
  Select,
  Progress,
  Descriptions,
  Badge,
  Alert,
  Modal,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Typography,
  Empty,
  Spin,
  message,
} from 'antd';
import {
  ReloadOutlined,
  DownloadOutlined,
  CheckOutlined,
  EditOutlined,
  PlusOutlined,
  DeleteOutlined,
  WifiOutlined,
  WarningOutlined,
  CompassOutlined,
  DashboardOutlined,
  FireOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts';
import dayjs from 'dayjs';
import api from '../api/client';

const { Title, Text } = Typography;

const WAGO_ALARM_BITS = [
  { mask: 0x0001, description: 'High Hydraulic Oil Temp' },
  { mask: 0x0002, description: 'Low Engine Lube Oil Pressure' },
  { mask: 0x0004, description: 'High Engine Coolant Temp' },
  { mask: 0x0008, description: 'Dredge Pump Overload / Trip' },
  { mask: 0x0010, description: 'Gland Seal Water Low Pressure' },
  { mask: 0x0020, description: 'Suction Vacuum Limit' },
  { mask: 0x0040, description: 'Discharge Overpressure' },
  { mask: 0x0080, description: 'Gearbox High Temperature' },
  { mask: 0x0100, description: 'Bilge High Water Level' },
  { mask: 0x0200, description: 'Alternator / Charging Fault' },
  { mask: 0x0400, description: 'Water in Fuel Separator' },
  { mask: 0x0800, description: 'Cutter Head Stall / Overload' },
  { mask: 0x1000, description: 'Winch / Spud System Fault' },
  { mask: 0x2000, description: 'Emergency Stop Active' },
  { mask: 0x4000, description: 'PLC Comms Timeout' },
  { mask: 0x8000, description: 'General System Trip' },
];

function decodeAlarmWordClient(plc) {
  if (!plc) return [];
  if (Array.isArray(plc.decodedAlarms)) return plc.decodedAlarms;
  const val = Number(plc.alarmWord);
  if (!Number.isFinite(val) || val === 0) return [];
  return WAGO_ALARM_BITS.filter((b) => (val & b.mask) !== 0);
}

const SEVERITY_COLORS = {
  CRITICAL: 'red',
  WARNING: 'orange',
  INFO: 'blue',
};

export default function DredgerTelemetry() {
  const [fleetSummary, setFleetSummary] = useState(null);
  const [devices, setDevices] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [geofences, setGeofences] = useState([]);
  const [selectedImei, setSelectedImei] = useState(null);
  const [liveOnly, setLiveOnly] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  const [historyRange, setHistoryRange] = useState('24h');
  const [historyData, setHistoryData] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [alertSeverityFilter, setAlertSeverityFilter] = useState(undefined);
  const [alertUnackOnly, setAlertUnackOnly] = useState(true);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm] = Form.useForm();

  const [geoModalOpen, setGeoModalOpen] = useState(false);
  const [geoForm] = Form.useForm();

  const reconnectTimerRef = useRef(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const [fleetRes, alertRes, geoRes] = await Promise.all([
        api.get('/telemetry/fleet'),
        api.get('/telemetry/alerts').catch(() => ({ data: { alerts: [] } })),
        api.get('/telemetry/geofences').catch(() => ({ data: { geofences: [] } })),
      ]);
      const devs = fleetRes.data?.devices || [];
      setFleetSummary(fleetRes.data?.fleetSummary || null);
      setDevices(devs);
      setAlerts(alertRes.data?.alerts || []);
      setGeofences(geoRes.data?.geofences || []);
      setSelectedImei((prev) => prev || devs[0]?.imei || null);
    } catch (err) {
      message.error(err.response?.data?.error || 'Failed to load telemetry data');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async (imei, range) => {
    if (!imei) return;
    setHistoryLoading(true);
    try {
      const res = await api.get(`/telemetry/devices/${imei}/history?range=${range}`);
      const rows = res.data?.records || res.data?.history || res.data?.data || [];
      const formatted = rows.map((r) => ({
        time: dayjs(r.timestamp || r.ts || r.recordTimestamp || r.createdAt).format('HH:mm'),
        filteredTotalL: r.filteredTotalL ?? r.fuel?.filteredTotalL ?? null,
        rawTotalL: r.rawTotalL ?? r.fuel?.rawTotalL ?? null,
        mainEngineRpm: r.mainEngineRpm ?? r.plc?.mainEngineRpm ?? null,
        actualBurnLph: r.actualBurnLph ?? r.analytics?.actualBurnLph ?? null,
      }));
      setHistoryData(formatted);
    } catch {
      setHistoryData([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // SSE stream via fetch (sends JWT Authorization header)
  useEffect(() => {
    let aborted = false;
    const controller = new AbortController();

    async function connectSSE() {
      const token = localStorage.getItem('pms_token');
      const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
      try {
        const res = await fetch(`${base}/telemetry/stream`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        });
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        setStreamConnected(true);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';

        while (!aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const rawLine of lines) {
            const line = rawLine.trimEnd();
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const jsonStr = line.slice(5).trim();
              if (!jsonStr) continue;
              try {
                const parsed = JSON.parse(jsonStr);
                const payload = parsed.data || parsed;
                if (currentEvent === 'snapshot') {
                  if (payload.fleetSummary) setFleetSummary(payload.fleetSummary);
                  if (Array.isArray(payload.devices)) {
                    setDevices(payload.devices);
                    setSelectedImei((prev) => prev || payload.devices[0]?.imei || null);
                  }
                  if (Array.isArray(payload.alerts)) setAlerts(payload.alerts);
                  if (Array.isArray(payload.geofences)) setGeofences(payload.geofences);
                } else if (currentEvent === 'telemetry' || currentEvent === 'device_update') {
                  if (payload.fleetSummary) setFleetSummary(payload.fleetSummary);
                  if (payload.device) {
                    setDevices((prev) => {
                      const idx = prev.findIndex((d) => d.imei === payload.device.imei);
                      if (idx === -1) return [...prev, payload.device];
                      const next = [...prev];
                      next[idx] = payload.device;
                      return next;
                    });
                  }
                  if (payload.alert) {
                    setAlerts((prev) => [payload.alert, ...prev.filter((a) => a.id !== payload.alert.id)]);
                  }
                } else if (currentEvent === 'device_status') {
                  if (payload.fleetSummary) setFleetSummary(payload.fleetSummary);
                  setDevices((prev) =>
                    prev.map((d) =>
                      d.imei === payload.imei
                        ? { ...d, status: payload.status, lastSeen: payload.lastSeen || d.lastSeen }
                        : d
                    )
                  );
                } else if (currentEvent === 'alerts_update') {
                  if (payload.fleetSummary) setFleetSummary(payload.fleetSummary);
                  if (Array.isArray(payload.alerts)) setAlerts(payload.alerts);
                } else if (currentEvent === 'geofences_update') {
                  if (Array.isArray(payload.geofences)) setGeofences(payload.geofences);
                }
              } catch {
                // ignore malformed keepalive/event JSON
              }
            }
          }
        }
      } catch {
        // stream dropped or aborted
      } finally {
        setStreamConnected(false);
        if (!aborted) {
          reconnectTimerRef.current = setTimeout(connectSSE, 3000);
        }
      }
    }

    loadSnapshot();
    connectSSE();

    return () => {
      aborted = true;
      controller.abort();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
  }, [loadSnapshot]);

  useEffect(() => {
    if (selectedImei) {
      loadHistory(selectedImei, historyRange);
    }
  }, [selectedImei, historyRange, loadHistory]);

  const filteredDevices = liveOnly
    ? devices.filter((d) => !d.isReplay && d.status === 'ONLINE')
    : devices;

  const selectedDevice =
    filteredDevices.find((d) => d.imei === selectedImei) ||
    filteredDevices[0] ||
    null;

  const handleAckAlert = async (alertId) => {
    try {
      await api.post(`/telemetry/alerts/${alertId}/ack`);
      message.success('Alert acknowledged');
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true, ackedAt: new Date().toISOString() } : a))
      );
    } catch (err) {
      message.error(err.response?.data?.error || 'Failed to acknowledge alert');
    }
  };

  const handleExportCsv = async (imei) => {
    try {
      const res = await api.get(`/telemetry/reports/csv?imei=${imei || 'all'}&range=${historyRange}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `telemetry-${imei || 'all'}-${historyRange}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      message.error('CSV export failed');
    }
  };

  const openEditDevice = (dev) => {
    editForm.setFieldsValue({
      name: dev.name,
      fleet: dev.fleet,
      portCapacityL: dev.portCapacityL,
      stbdCapacityL: dev.stbdCapacityL,
    });
    setEditModalOpen(true);
  };

  const handleUpdateDevice = async () => {
    if (!selectedDevice) return;
    const values = await editForm.validateFields();
    try {
      await api.post(`/telemetry/devices/${selectedDevice.imei}`, values);
      message.success('Vessel metadata updated');
      setEditModalOpen(false);
      loadSnapshot();
    } catch (err) {
      message.error(err.response?.data?.error || 'Update failed');
    }
  };

  const handleCreateGeofence = async () => {
    const values = await geoForm.validateFields();
    try {
      await api.post('/telemetry/geofences', values);
      message.success('Geofence created');
      setGeoModalOpen(false);
      geoForm.resetFields();
      loadSnapshot();
    } catch (err) {
      message.error(err.response?.data?.error || 'Failed to create geofence');
    }
  };

  const handleDeleteGeofence = async (id) => {
    try {
      await api.delete(`/telemetry/geofences/${id}`);
      message.success('Geofence deleted');
      loadSnapshot();
    } catch (err) {
      message.error(err.response?.data?.error || 'Delete failed');
    }
  };

  const visibleAlerts = alerts.filter((a) => {
    if (alertSeverityFilter && a.severity !== alertSeverityFilter) return false;
    if (alertUnackOnly && (a.acknowledged || a.acked)) return false;
    return true;
  });

  const deviceColumns = [
    {
      title: 'Vessel / IMEI',
      key: 'name',
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong>{r.name || 'Unnamed Dredger'}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.imei}</Text>
        </Space>
      ),
    },
    {
      title: 'Status',
      key: 'status',
      render: (_, r) => (
        <Space>
          <Tag color={r.status === 'ONLINE' ? 'green' : 'default'}>{r.status}</Tag>
          {r.isReplay ? <Tag color="purple">REPLAY</Tag> : <Tag color="cyan">LIVE HW</Tag>}
        </Space>
      ),
    },
    {
      title: 'Fleet',
      dataIndex: 'fleet',
      render: (v) => v || '-',
    },
    {
      title: 'Filtered Fuel',
      key: 'fuel',
      render: (_, r) =>
        r.fuel?.filteredTotalL != null ? `${Number(r.fuel.filteredTotalL).toFixed(1)} L` : '-',
    },
    {
      title: 'Engine RPM',
      key: 'rpm',
      render: (_, r) => (r.plc?.mainEngineRpm != null ? `${r.plc.mainEngineRpm} RPM` : '-'),
    },
    {
      title: 'Last Seen',
      dataIndex: 'lastSeen',
      render: (v) => (v ? dayjs(v).format('HH:mm:ss') : '-'),
    },
  ];

  const alertColumns = [
    {
      title: 'Severity',
      dataIndex: 'severity',
      render: (s) => <Tag color={SEVERITY_COLORS[s] || 'default'}>{s || 'INFO'}</Tag>,
    },
    { title: 'Vessel / IMEI', dataIndex: 'imei', render: (v, r) => r.deviceName || v || '-' },
    { title: 'Message', dataIndex: 'message' },
    {
      title: 'Time',
      dataIndex: 'timestamp',
      render: (v, r) => dayjs(v || r.createdAt).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: 'Status',
      key: 'ack',
      render: (_, r) =>
        r.acknowledged || r.acked ? (
          <Tag color="green">Acknowledged</Tag>
        ) : (
          <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleAckAlert(r.id)}>
            Acknowledge
          </Button>
        ),
    },
  ];

  const geoColumns = [
    { title: 'Name', dataIndex: 'name' },
    { title: 'Type', dataIndex: 'type', render: (t) => <Tag>{t}</Tag> },
    {
      title: 'Coordinates / Radius',
      key: 'coords',
      render: (_, r) =>
        r.type === 'circle'
          ? `${r.lat}, ${r.lon} (r=${r.radiusM || r.radius}m)`
          : `${(r.points || r.coordinates || []).length} vertices`,
    },
    {
      title: 'Action',
      key: 'action',
      render: (_, r) => (
        <Popconfirm title="Delete geofence?" onConfirm={() => handleDeleteGeofence(r.id)}>
          <Button size="small" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  if (loading) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Spin size="large" tip="Connecting to Barium Sodium Telemetry..." />
      </div>
    );
  }

  const plcAlarms = decodeAlarmWordClient(selectedDevice?.plc);
  const portPct =
    selectedDevice?.portCapacityL && selectedDevice?.fuel?.filteredPortL != null
      ? Math.min(100, Math.round((selectedDevice.fuel.filteredPortL / selectedDevice.portCapacityL) * 100))
      : 0;
  const stbdPct =
    selectedDevice?.stbdCapacityL && selectedDevice?.fuel?.filteredStbdL != null
      ? Math.min(100, Math.round((selectedDevice.fuel.filteredStbdL / selectedDevice.stbdCapacityL) * 100))
      : 0;

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }} gutter={[12, 12]}>
        <Col>
          <Space align="center">
            <Title level={4} style={{ margin: 0 }}>
              Live Dredger Telemetry (Barium Sodium)
            </Title>
            <Badge
              status={streamConnected ? 'processing' : 'error'}
              text={
                <Tag icon={<WifiOutlined />} color={streamConnected ? 'green' : 'red'}>
                  {streamConnected ? 'SSE Live Stream' : 'Reconnecting...'}
                </Tag>
              }
            />
          </Space>
        </Col>
        <Col>
          <Space wrap>
            <span>
              <Text type="secondary" style={{ marginRight: 8 }}>Live Hardware Only:</Text>
              <Switch checked={liveOnly} onChange={setLiveOnly} />
            </span>
            <Button icon={<ReloadOutlined />} onClick={loadSnapshot}>
              Refresh
            </Button>
            <Button
              icon={<DownloadOutlined />}
              onClick={() => handleExportCsv(selectedDevice?.imei || 'all')}
            >
              Export CSV
            </Button>
          </Space>
        </Col>
      </Row>

      {fleetSummary && (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={12} sm={8} lg={4}>
            <Card size="small">
              <Statistic
                title="Online Dredgers"
                value={fleetSummary.onlineDevices ?? 0}
                suffix={`/ ${fleetSummary.totalDevices ?? 0}`}
                valueStyle={{ color: '#3f8600' }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} lg={4}>
            <Card size="small">
              <Statistic title="Engines Running" value={fleetSummary.enginesRunningCount ?? 0} />
            </Card>
          </Col>
          <Col xs={12} sm={8} lg={5}>
            <Card size="small">
              <Statistic
                title="Total Filtered Fuel"
                value={Number(fleetSummary.totalFilteredFuelL ?? 0).toFixed(1)}
                suffix="L"
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} lg={5}>
            <Card size="small">
              <Statistic
                title="Actual / Expected Burn"
                value={`${Number(fleetSummary.totalActualBurnLph ?? 0).toFixed(1)} / ${Number(
                  fleetSummary.totalExpectedBurnLph ?? 0
                ).toFixed(1)}`}
                suffix="L/h"
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} lg={3}>
            <Card size="small">
              <Statistic
                title="Burn Efficiency"
                value={Number(fleetSummary.avgBurnEfficiency ?? 1).toFixed(2)}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} lg={3}>
            <Card size="small">
              <Statistic
                title="Unack Alerts"
                value={fleetSummary.unackAlertsCount ?? 0}
                valueStyle={{
                  color: (fleetSummary.criticalAlertsCount ?? 0) > 0 ? '#cf1322' : undefined,
                }}
              />
            </Card>
          </Col>
        </Row>
      )}

      <Tabs
        defaultActiveKey="telemetry"
        items={[
          {
            key: 'telemetry',
            label: (
              <span>
                <DashboardOutlined /> Live Telemetry
              </span>
            ),
            children: (
              <>
                <Card size="small" style={{ marginBottom: 16 }} title="Connected Dredger Units">
                  <Table
                    rowKey="imei"
                    size="small"
                    pagination={false}
                    dataSource={filteredDevices}
                    columns={deviceColumns}
                    rowClassName={(r) => (r.imei === selectedDevice?.imei ? 'ant-table-row-selected' : '')}
                    onRow={(r) => ({
                      onClick: () => setSelectedImei(r.imei),
                      style: { cursor: 'pointer' },
                    })}
                  />
                </Card>

                {!selectedDevice ? (
                  <Card>
                    <Empty description="No matching dredger devices (try turning off 'Live Hardware Only' if only replay devices are active)" />
                  </Card>
                ) : (
                  <>
                    {plcAlarms.length > 0 && (
                      <Alert
                        type="error"
                        showIcon
                        icon={<WarningOutlined />}
                        style={{ marginBottom: 16 }}
                        message={`Wago PLC Active Alarms (${selectedDevice.plc?.alarmWordHex || ''})`}
                        description={
                          <Space wrap>
                            {plcAlarms.map((a) => (
                              <Tag color="red" key={a.description}>
                                {a.description}
                              </Tag>
                            ))}
                          </Space>
                        }
                      />
                    )}

                    {(selectedDevice.analytics?.cusumScore ?? 0) >=
                      (selectedDevice.analytics?.cusumThreshold ?? 18) && (
                      <Alert
                        type="error"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message="CUSUM Fuel Theft / Siphon Threshold Exceeded"
                        description={`CUSUM Score: ${selectedDevice.analytics.cusumScore} >= Threshold: ${selectedDevice.analytics.cusumThreshold}`}
                      />
                    )}

                    <Row gutter={[16, 16]}>
                      <Col xs={24} lg={12}>
                        <Card
                          size="small"
                          title={
                            <Space>
                              <CompassOutlined />
                              <span>{selectedDevice.name || selectedDevice.imei} — Navigation & Power</span>
                            </Space>
                          }
                          extra={
                            <Button
                              size="small"
                              icon={<EditOutlined />}
                              onClick={() => openEditDevice(selectedDevice)}
                            >
                              Edit Metadata
                            </Button>
                          }
                        >
                          <Descriptions size="small" column={2} bordered>
                            <Descriptions.Item label="IMEI">{selectedDevice.imei}</Descriptions.Item>
                            <Descriptions.Item label="Remote Client">
                              {selectedDevice.remoteClient || '-'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Lat / Lon">
                              {selectedDevice.navigation?.lat != null
                                ? `${selectedDevice.navigation.lat.toFixed(5)}, ${selectedDevice.navigation.lon.toFixed(5)}`
                                : '-'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Speed / Heading">
                              {selectedDevice.navigation?.speedKnots ?? 0} kn /{' '}
                              {selectedDevice.navigation?.headingDeg ?? 0}°
                            </Descriptions.Item>
                            <Descriptions.Item label="Movement">
                              <Tag>{selectedDevice.navigation?.movement || '-'}</Tag>
                            </Descriptions.Item>
                            <Descriptions.Item label="Ignition / Satellites">
                              <Tag color={selectedDevice.navigation?.ignition === 'ON' ? 'green' : 'default'}>
                                {selectedDevice.navigation?.ignition || 'OFF'}
                              </Tag>
                              <span>({selectedDevice.navigation?.satellites ?? 0} sats)</span>
                            </Descriptions.Item>
                            <Descriptions.Item label="Main Power">
                              {selectedDevice.power?.mainVoltageV ?? '-'} V
                            </Descriptions.Item>
                            <Descriptions.Item label="Backup Battery / RSSI">
                              {selectedDevice.power?.backupBatteryV ?? '-'} V / RSSI{' '}
                              {selectedDevice.power?.gsmRssi ?? '-'}
                            </Descriptions.Item>
                          </Descriptions>
                        </Card>
                      </Col>

                      <Col xs={24} lg={12}>
                        <Card
                          size="small"
                          title={
                            <Space>
                              <FireOutlined />
                              <span>Fuel Tanks, Kalman Filter & CUSUM Analytics</span>
                            </Space>
                          }
                        >
                          <Row gutter={16} style={{ marginBottom: 12 }}>
                            <Col span={12}>
                              <Text strong>Port Tank (Bulk Storage)</Text>
                              <Progress percent={portPct} status="active" />
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                Filtered: {selectedDevice.fuel?.filteredPortL ?? '-'} L | Raw:{' '}
                                {selectedDevice.fuel?.rawPortL ?? '-'} L | Temp:{' '}
                                {selectedDevice.fuel?.portTempC ?? '-'}°C
                              </Text>
                            </Col>
                            <Col span={12}>
                              <Text strong>Stbd Tank (Day / Service)</Text>
                              <Progress percent={stbdPct} strokeColor="#52c41a" />
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                Filtered: {selectedDevice.fuel?.filteredStbdL ?? '-'} L | Raw:{' '}
                                {selectedDevice.fuel?.rawStbdL ?? '-'} L | Temp:{' '}
                                {selectedDevice.fuel?.stbdTempC ?? '-'}°C
                              </Text>
                            </Col>
                          </Row>
                          <Descriptions size="small" column={2} bordered>
                            <Descriptions.Item label="Expected Burn">
                              {selectedDevice.analytics?.expectedBurnLph ?? 0} L/h
                            </Descriptions.Item>
                            <Descriptions.Item label="Actual Burn">
                              {selectedDevice.analytics?.actualBurnLph ?? 0} L/h
                            </Descriptions.Item>
                            <Descriptions.Item label="Burn Efficiency">
                              {selectedDevice.analytics?.burnEfficiencyRatio ?? 1}
                            </Descriptions.Item>
                            <Descriptions.Item label="CUSUM / Z-Score">
                              {selectedDevice.analytics?.cusumScore ?? 0} /{' '}
                              {selectedDevice.analytics?.cusumThreshold ?? 18} (z=
                              {selectedDevice.analytics?.zScore ?? 0})
                            </Descriptions.Item>
                          </Descriptions>
                        </Card>
                      </Col>

                      <Col xs={24}>
                        <Card
                          size="small"
                          title={
                            <Space>
                              <SettingOutlined />
                              <span>Wago PLC & Engine Telemetry</span>
                            </Space>
                          }
                        >
                          <Descriptions size="small" column={{ xs: 1, sm: 2, md: 4 }} bordered>
                            <Descriptions.Item label="PLC Operating Status">
                              <Tag color={selectedDevice.plc?.operatingStatus === 1 ? 'green' : 'default'}>
                                {selectedDevice.plc?.operatingStatus === 1
                                  ? 'Dredging (1)'
                                  : selectedDevice.plc?.operatingStatus === 0
                                  ? 'Idle (0)'
                                  : '-'}
                              </Tag>
                            </Descriptions.Item>
                            <Descriptions.Item label="Main Engine RPM">
                              {selectedDevice.plc?.mainEngineRpm ?? '-'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Dredge Pump RPM">
                              {selectedDevice.plc?.dredgePumpRpm ?? '-'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Alarm Word">
                              {selectedDevice.plc?.alarmWordHex || '0x0000'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Main Pump Pressure">
                              {selectedDevice.plc?.mainPumpPressureBar ?? '-'} bar
                            </Descriptions.Item>
                            <Descriptions.Item label="Suction Vacuum">
                              {selectedDevice.plc?.suctionVacuumBar ?? '-'} bar
                            </Descriptions.Item>
                            <Descriptions.Item label="Discharge Pressure">
                              {selectedDevice.plc?.dischargePressureBar ?? '-'} bar
                            </Descriptions.Item>
                            <Descriptions.Item label="Engine / Pump Hours">
                              {selectedDevice.plc?.mainEngineHours ?? '-'}h /{' '}
                              {selectedDevice.plc?.dredgePumpHours ?? '-'}h
                            </Descriptions.Item>
                          </Descriptions>
                        </Card>
                      </Col>

                      <Col xs={24}>
                        <Card
                          size="small"
                          title="Historical Time-Series (Fuel & RPM)"
                          extra={
                            <Select
                              size="small"
                              value={historyRange}
                              onChange={setHistoryRange}
                              options={[
                                { value: '1h', label: 'Last 1h' },
                                { value: '6h', label: 'Last 6h' },
                                { value: '24h', label: 'Last 24h' },
                                { value: '7d', label: 'Last 7d' },
                              ]}
                            />
                          }
                        >
                          {historyLoading ? (
                            <div style={{ padding: 32, textAlign: 'center' }}>
                              <Spin />
                            </div>
                          ) : historyData.length === 0 ? (
                            <Empty description="No historical records returned for this range" />
                          ) : (
                            <div style={{ width: '100%', height: 280 }}>
                              <ResponsiveContainer>
                                <AreaChart data={historyData}>
                                  <CartesianGrid strokeDasharray="3 3" />
                                  <XAxis dataKey="time" />
                                  <YAxis />
                                  <RechartsTooltip />
                                  <Legend />
                                  <Area
                                    type="monotone"
                                    dataKey="filteredTotalL"
                                    name="Filtered Fuel (L)"
                                    stroke="#1677ff"
                                    fill="#1677ff"
                                    fillOpacity={0.15}
                                  />
                                  <Area
                                    type="monotone"
                                    dataKey="rawTotalL"
                                    name="Raw Fuel (L)"
                                    stroke="#fa8c16"
                                    fill="#fa8c16"
                                    fillOpacity={0.08}
                                  />
                                </AreaChart>
                              </ResponsiveContainer>
                            </div>
                          )}
                        </Card>
                      </Col>
                    </Row>
                  </>
                )}
              </>
            ),
          },
          {
            key: 'alerts',
            label: (
              <Badge count={visibleAlerts.length} offset={[8, 0]} size="small">
                <span>
                  <WarningOutlined /> Alerts
                </span>
              </Badge>
            ),
            children: (
              <Card
                size="small"
                extra={
                  <Space>
                    <Select
                      allowClear
                      placeholder="Severity"
                      style={{ width: 130 }}
                      value={alertSeverityFilter}
                      onChange={setAlertSeverityFilter}
                      options={[
                        { value: 'CRITICAL', label: 'CRITICAL' },
                        { value: 'WARNING', label: 'WARNING' },
                        { value: 'INFO', label: 'INFO' },
                      ]}
                    />
                    <span>
                      <Text type="secondary" style={{ marginRight: 6 }}>Unacknowledged:</Text>
                      <Switch checked={alertUnackOnly} onChange={setAlertUnackOnly} />
                    </span>
                  </Space>
                }
              >
                <Table
                  rowKey="id"
                  size="small"
                  dataSource={visibleAlerts}
                  columns={alertColumns}
                  pagination={{ pageSize: 10 }}
                />
              </Card>
            ),
          },
          {
            key: 'geofences',
            label: 'Geofences',
            children: (
              <Card
                size="small"
                extra={
                  <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => setGeoModalOpen(true)}>
                    Add Geofence
                  </Button>
                }
              >
                <Table rowKey="id" size="small" dataSource={geofences} columns={geoColumns} pagination={false} />
              </Card>
            ),
          },
        ]}
      />

      <Modal
        title="Edit Vessel Metadata"
        open={editModalOpen}
        onOk={handleUpdateDevice}
        onCancel={() => setEditModalOpen(false)}
      >
        <Form form={editForm} layout="vertical">
          <Form.Item name="name" label="Vessel Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="fleet" label="Fleet / Sector">
            <Input />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="portCapacityL" label="Port Tank Capacity (L)">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="stbdCapacityL" label="Stbd Tank Capacity (L)">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title="Create Dredging Zone Geofence"
        open={geoModalOpen}
        onOk={handleCreateGeofence}
        onCancel={() => setGeoModalOpen(false)}
      >
        <Form form={geoForm} layout="vertical" initialValues={{ type: 'circle', radiusM: 500 }}>
          <Form.Item name="name" label="Zone Name" rules={[{ required: true }]}>
            <Input placeholder="e.g. Yanam Dredging Sector A" />
          </Form.Item>
          <Form.Item name="type" label="Type" rules={[{ required: true }]}>
            <Select options={[{ value: 'circle', label: 'Circle' }]} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="lat" label="Latitude" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} step={0.0001} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="lon" label="Longitude" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} step={0.0001} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="radiusM" label="Radius (m)" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} min={10} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
}

