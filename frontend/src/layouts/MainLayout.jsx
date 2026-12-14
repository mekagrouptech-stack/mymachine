import React, { useState, useEffect } from 'react';
import Logo from '../assets/Logo';
import { Layout, Menu, Dropdown, Avatar, Badge, theme, Carousel, Card, Row, Col, Input, Popover, List, Button, Tag, Empty, message, Select, Drawer, Grid } from 'antd';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  DashboardOutlined,
  GlobalOutlined,
  TeamOutlined,
  ToolOutlined,
  FileTextOutlined,
  CalendarOutlined,
  FormOutlined,
  HistoryOutlined,
  InboxOutlined,
  BarChartOutlined,
  UserOutlined,
  LogoutOutlined,
  BellOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ThunderboltOutlined,
  SafetyOutlined,
  SearchOutlined,
  CarOutlined,
  AimOutlined,
  FundOutlined,
  ProjectOutlined,
  ClockCircleOutlined,
  FileProtectOutlined,
  AlertOutlined,
  SettingOutlined,
  DatabaseOutlined,
  EnvironmentOutlined,
  AppstoreOutlined,
  PartitionOutlined,
  RocketOutlined,
  HeatMapOutlined,
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

const { Header, Sider, Content } = Layout;
const { useBreakpoint } = Grid;

const ALL_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER', 'CHIEF_ENGINEER', 'DECK_OFFICER', 'ELECTRICIAN', 'TECHNICIAN', 'SUPERVISOR', 'WORKER'];
const ADMIN_MANAGER = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER'];
const ADMIN_MANAGER_ENGINEER = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER', 'CHIEF_ENGINEER', 'SUPERVISOR'];
const ADMIN_MANAGER_SUPERVISOR = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER', 'SUPERVISOR'];

const ALL_MENU_ITEMS = [
  {
    type: 'group',
    label: 'Fleet & Assets',
    children: [
      { key: '/dashboard', icon: <DashboardOutlined />, label: 'Dashboard', roles: ALL_ROLES },
      { key: '/assets', icon: <CarOutlined />, label: 'Assets', roles: ADMIN_MANAGER },
      { key: '/vessels', icon: <GlobalOutlined />, label: 'Vessels', roles: ADMIN_MANAGER },
      { key: '/equipment-classification', icon: <AppstoreOutlined />, label: 'Equipment Classification', roles: ['ADMIN', 'SUPER_ADMIN'] },
      { key: '/fleet-map', icon: <EnvironmentOutlined />, label: 'Fleet Map', roles: ALL_ROLES },
    ],
  },
  {
    type: 'group',
    label: 'Maintenance',
    children: [
      { key: '/equipment', icon: <ToolOutlined />, label: 'Equipment Register', roles: ADMIN_MANAGER_ENGINEER },
      { key: '/jobs', icon: <FileTextOutlined />, label: 'Maintenance Jobs', roles: ADMIN_MANAGER_ENGINEER },
      { key: '/schedules', icon: <CalendarOutlined />, label: 'Schedules', roles: ADMIN_MANAGER_ENGINEER },
      { key: '/work-orders', icon: <FormOutlined />, label: 'Work Orders', roles: ALL_ROLES },
      { key: '/maintenance-history', icon: <HistoryOutlined />, label: 'Maintenance History', roles: ALL_ROLES },
    ],
  },
  {
    type: 'group',
    label: 'IoT & Tracking',
    children: [
      { key: '/dredger-telemetry', icon: <DashboardOutlined />, label: 'Live Telemetry', roles: ALL_ROLES },
      { key: '/iot-devices', icon: <DatabaseOutlined />, label: 'IoT Devices', roles: ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER'] },
      { key: '/fuel-tracking', icon: <HeatMapOutlined />, label: 'Fuel Tracking', roles: [...ADMIN_MANAGER_ENGINEER, 'CHIEF_ENGINEER'] },
      { key: '/engine-hours', icon: <ClockCircleOutlined />, label: 'Engine Hours', roles: [...ADMIN_MANAGER_ENGINEER, 'CHIEF_ENGINEER'] },
      { key: '/alert-rules', icon: <ThunderboltOutlined />, label: 'Alert Rules', roles: ['ADMIN', 'SUPER_ADMIN', 'MANAGER'] },
    ],
  },
  {
    type: 'group',
    label: 'Operations',
    children: [
      { key: '/projects', icon: <ProjectOutlined />, label: 'Projects', roles: ADMIN_MANAGER },
      { key: '/asset-allocation', icon: <PartitionOutlined />, label: 'Asset Allocation', roles: ADMIN_MANAGER },
      { key: '/operator-assignment', icon: <TeamOutlined />, label: 'Operator Assignment', roles: ADMIN_MANAGER_SUPERVISOR },
      { key: '/utilization', icon: <FundOutlined />, label: 'Utilization', roles: ADMIN_MANAGER },
      { key: '/downtime', icon: <RocketOutlined />, label: 'Downtime Analysis', roles: [...ADMIN_MANAGER_ENGINEER, 'CHIEF_ENGINEER'] },
    ],
  },
  {
    type: 'group',
    label: 'Inventory & Docs',
    children: [
      { key: '/spare-parts', icon: <InboxOutlined />, label: 'Spare Parts', roles: ADMIN_MANAGER_ENGINEER },
      { key: '/asset-certificates', icon: <SafetyOutlined />, label: 'Asset Certificates', roles: ADMIN_MANAGER },
      { key: '/document-center', icon: <FileProtectOutlined />, label: 'Document Center', roles: ADMIN_MANAGER },
      { key: '/compliance', icon: <AimOutlined />, label: 'Compliance', roles: ADMIN_MANAGER },
    ],
  },
  {
    type: 'group',
    label: 'Reports & Admin',
    children: [
      { key: '/reports', icon: <BarChartOutlined />, label: 'Reports', roles: ADMIN_MANAGER },
      { key: '/alert-center', icon: <AlertOutlined />, label: 'Alert Center', roles: ALL_ROLES },
      { key: '/users', icon: <UserOutlined />, label: 'User Management', roles: ['ADMIN', 'SUPER_ADMIN'] },
      { key: '/company-settings', icon: <SettingOutlined />, label: 'Company Settings', roles: ['ADMIN', 'SUPER_ADMIN', 'MANAGER'] },
    ],
  },
];

// Flatten for search and quick nav
const flatMenuItems = ALL_MENU_ITEMS.flatMap(group => group.children || []);

const QUICK_NAV_ITEMS = [
  { path: '/dashboard', icon: <DashboardOutlined />, label: 'Dashboard', desc: 'Overview & Analytics', roles: ALL_ROLES },
  { path: '/assets', icon: <CarOutlined />, label: 'Assets', desc: 'Asset Management', roles: ADMIN_MANAGER },
  { path: '/vessels', icon: <GlobalOutlined />, label: 'Vessels', desc: 'Fleet Management', roles: ADMIN_MANAGER },
  { path: '/fleet-map', icon: <EnvironmentOutlined />, label: 'Fleet Map', desc: 'GPS Positions', roles: ALL_ROLES },
  { path: '/equipment', icon: <ToolOutlined />, label: 'Equipment', desc: 'Machinery Register', roles: ADMIN_MANAGER_ENGINEER },
  { path: '/work-orders', icon: <FormOutlined />, label: 'Work Orders', desc: 'Active Tasks', roles: ALL_ROLES },
  { path: '/projects', icon: <ProjectOutlined />, label: 'Projects', desc: 'Project Management', roles: ADMIN_MANAGER },
  { path: '/fuel-tracking', icon: <HeatMapOutlined />, label: 'Fuel Tracking', desc: 'Consumption & Costs', roles: [...ADMIN_MANAGER_ENGINEER, 'CHIEF_ENGINEER'] },
  { path: '/utilization', icon: <FundOutlined />, label: 'Utilization', desc: 'Fleet Performance', roles: ADMIN_MANAGER },
  { path: '/alert-center', icon: <AlertOutlined />, label: 'Alert Center', desc: 'Active Alerts', roles: ALL_ROLES },
  { path: '/compliance', icon: <AimOutlined />, label: 'Compliance', desc: 'Checklists & Records', roles: ADMIN_MANAGER },
  { path: '/reports', icon: <BarChartOutlined />, label: 'Reports', desc: 'Analytics & Export', roles: ADMIN_MANAGER },
];

export default function MainLayout() {
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [searchValue, setSearchValue] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, companies, activeCompanyId, switchCompany } = useAuth();

  // Close mobile drawers on route change
  useEffect(() => {
    setMobileDrawerOpen(false);
    setNotifDrawerOpen(false);
  }, [location.pathname]);

  // Auto-collapse sidebar on mobile
  useEffect(() => {
    if (isMobile) setCollapsed(false);
  }, [isMobile]);

  const roleCode = user?.role?.code || '';

  // Build menu items filtered by role
  const menuItems = ALL_MENU_ITEMS.map((group, idx) => {
    const visibleChildren = (group.children || []).filter(item => item.roles.includes(roleCode));
    if (visibleChildren.length === 0) return null;
    return {
      key: `group-${idx}`,
      label: group.label,
      children: visibleChildren.map(({ key, icon, label }) => ({ key, icon, label })),
    };
  }).filter(Boolean);

  const quickNavItems = QUICK_NAV_ITEMS.filter((item) => item.roles.includes(roleCode));
  const slides = [];
  for (let i = 0; i < quickNavItems.length; i += 4) {
    slides.push(quickNavItems.slice(i, i + 4));
  }

  const {
    token: { colorBgContainer, colorPrimary },
  } = theme.useToken();

  const loadNotifications = () => {
    api.get('/notifications').then((r) => setNotifications(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  };

  React.useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAsRead = async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      loadNotifications();
    } catch (err) { /* ignore */ }
  };

  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      loadNotifications();
      message.success('All notifications marked as read');
    } catch (err) { /* ignore */ }
  };

  const typeColors = { SYSTEM: 'blue', OVERDUE: 'red', LOW_STOCK: 'orange', WORK_ORDER: 'green', MAINTENANCE: 'purple' };

  const notificationList = (
    <>
      {!isMobile && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderBottom: '1px solid #f0f0f0' }}>
          <span style={{ fontWeight: 600, fontSize: 15 }}>Notifications</span>
          {unreadCount > 0 && <Button type="link" size="small" onClick={markAllRead}>Mark all read</Button>}
        </div>
      )}
      {notifications.length === 0 ? (
        <Empty description="No notifications" style={{ padding: 24 }} image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <List
          dataSource={notifications}
          renderItem={(item) => (
            <List.Item
              style={{ padding: '10px 12px', cursor: item.link ? 'pointer' : 'default', background: item.isRead ? '#fff' : '#f6ffed' }}
              onClick={() => {
                if (!item.isRead) markAsRead(item.id);
                if (item.link) navigate(item.link);
              }}
            >
              <List.Item.Meta
                title={
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: item.isRead ? 400 : 600, fontSize: 13 }}>{item.title}</span>
                    <Tag color={typeColors[item.type] || 'default'} style={{ fontSize: 10, marginLeft: 8 }}>{item.type?.replace(/_/g, ' ')}</Tag>
                  </div>
                }
                description={
                  <div>
                    <div style={{ fontSize: 12, color: '#666' }}>{item.message}</div>
                    <div style={{ fontSize: 11, color: '#999', marginTop: 4 }}>{new Date(item.createdAt).toLocaleString()}</div>
                  </div>
                }
              />
            </List.Item>
          )}
        />
      )}
    </>
  );

  const notificationContent = (
    <div style={{ width: 380, maxHeight: 450, overflow: 'auto' }}>
      {notificationList}
    </div>
  );

  const userMenu = {
    items: [
      { key: 'profile', icon: <UserOutlined />, label: 'Profile' },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, label: 'Logout', danger: true },
    ],
    onClick: ({ key }) => {
      if (key === 'logout') {
        logout();
        navigate('/login');
      }
    },
  };

  const sidebarContent = (
    <>
      <div style={{ height: isMobile ? 80 : 110, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 0' }}>
        <Logo width={collapsed && !isMobile ? 76 : (isMobile ? 180 : 236)} height={isMobile ? 72 : 110} />
      </div>
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[location.pathname]}
        defaultOpenKeys={menuItems.map(m => m.key)}
        items={menuItems}
        onClick={({ key }) => navigate(key)}
        style={{ background: 'transparent', borderRight: 0 }}
      />
      {(!collapsed || isMobile) && (
        <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          <Input
            placeholder="Search pages..."
            prefix={<SearchOutlined style={{ color: 'rgba(255,255,255,0.5)' }} />}
            style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff' }}
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onPressEnter={(e) => {
              const q = e.target?.value?.trim().toLowerCase();
              if (!q) return;
              const match = flatMenuItems.find((item) => item.label.toLowerCase().includes(q));
              if (match) {
                navigate(match.key);
                setSearchValue('');
              }
            }}
          />
          {searchValue && (
            <div style={{ marginTop: 4 }}>
              {flatMenuItems.filter((item) => item.roles.includes(roleCode) && item.label.toLowerCase().includes(searchValue.toLowerCase())).map((item) => (
                <div
                  key={item.key}
                  onClick={() => { navigate(item.key); setSearchValue(''); }}
                  style={{ padding: '6px 8px', color: '#fff', cursor: 'pointer', borderRadius: 4, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  {item.icon} {item.label}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!isMobile && (
        <Sider
          trigger={null}
          collapsible
          collapsed={collapsed}
          theme="dark"
          width={240}
          style={{ background: '#0a1929' }}
        >
          {sidebarContent}
        </Sider>
      )}
      {isMobile && (
        <Drawer
          placement="left"
          open={mobileDrawerOpen}
          onClose={() => setMobileDrawerOpen(false)}
          width={260}
          styles={{ body: { padding: 0, background: '#0a1929' }, header: { display: 'none' } }}
        >
          {sidebarContent}
        </Drawer>
      )}
      {isMobile && (
        <Drawer
          title={
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <span>Notifications</span>
              {unreadCount > 0 && <Button type="link" size="small" onClick={markAllRead}>Mark all read</Button>}
            </div>
          }
          placement="right"
          open={notifDrawerOpen}
          onClose={() => setNotifDrawerOpen(false)}
          width="100%"
          styles={{ body: { padding: 0 } }}
        >
          {notificationList}
        </Drawer>
      )}
      <Layout>
        <Header style={{ padding: isMobile ? '0 12px' : '0 24px', background: colorBgContainer, display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 16, minWidth: 0, flex: 1 }}>
            {React.createElement(isMobile ? MenuUnfoldOutlined : (collapsed ? MenuUnfoldOutlined : MenuFoldOutlined), {
              onClick: () => isMobile ? setMobileDrawerOpen(true) : setCollapsed(!collapsed),
              style: { fontSize: 18, cursor: 'pointer', flexShrink: 0 },
            })}
            {companies.length > 1 ? (
              <Select
                value={activeCompanyId}
                onChange={(val) => switchCompany(val)}
                style={{ width: isMobile ? 120 : 200 }}
                options={companies.map(c => ({ label: c.name, value: c.id }))}
                size="small"
              />
            ) : (
              !isMobile && <span style={{ color: '#666', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{companies[0]?.name || user?.vessel?.name || 'Fleet View'}</span>
            )}
            {!isMobile && <span style={{ color: '#999', fontSize: 12 }}>({user?.role?.name})</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 12 : 24, flexShrink: 0 }}>
            {isMobile ? (
              <Badge count={unreadCount} size="small">
                <BellOutlined style={{ fontSize: 18, cursor: 'pointer' }} onClick={() => setNotifDrawerOpen(true)} />
              </Badge>
            ) : (
              <Popover content={notificationContent} trigger="click" placement="bottomRight" arrow={{ pointAtCenter: true }}>
                <Badge count={unreadCount} size="small">
                  <BellOutlined style={{ fontSize: 18, cursor: 'pointer' }} />
                </Badge>
              </Popover>
            )}
            <Dropdown menu={userMenu} placement="bottomRight">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <Avatar style={{ backgroundColor: colorPrimary }} icon={<UserOutlined />} />
                {!isMobile && <span>{user?.name}</span>}
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content style={{ margin: isMobile ? 12 : 24, padding: isMobile ? 12 : 24, background: colorBgContainer, borderRadius: 8, minHeight: 280, overflow: 'auto' }}>
          {quickNavItems.length > 0 && (
            <Carousel
              autoplay
              dots
              dotPosition="bottom"
              style={{ marginBottom: 24 }}
              autoplaySpeed={4000}
            >
              {slides.map((row, idx) => (
                <div key={idx}>
                  <Row gutter={[12, 12]}>
                    {row.map((item) => (
                      <Col xs={24} sm={12} lg={6} key={item.path + item.label}>
                        <Card
                          hoverable
                          size="small"
                          onClick={() => navigate(item.path)}
                          style={{
                            background: location.pathname === item.path ? 'linear-gradient(135deg, #e6f7ff 0%, #bae7ff 100%)' : 'linear-gradient(135deg, #fafafa 0%, #f5f5f5 100%)',
                            border: location.pathname === item.path ? '1px solid #1890ff' : '1px solid #f0f0f0',
                            cursor: 'pointer',
                            transition: 'all 0.3s',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ fontSize: 28, color: '#1890ff' }}>{item.icon}</div>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 14 }}>{item.label}</div>
                              <div style={{ fontSize: 12, color: '#666' }}>{item.desc}</div>
                            </div>
                          </div>
                        </Card>
                      </Col>
                    ))}
                  </Row>
                </div>
              ))}
            </Carousel>
          )}
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
