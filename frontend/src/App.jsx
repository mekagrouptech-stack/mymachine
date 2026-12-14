import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import MainLayout from './layouts/MainLayout';
import Login from './pages/Login';
import SsoLogin from './pages/SsoLogin';
import SignUp from './pages/SignUp';
import Dashboard from './pages/Dashboard';
import Intro from './intro/Intro';

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 48, textAlign: 'center' }}>Loading...</div>;
  if (user) return <Navigate to="/dashboard" replace />;
  return <Login />;
}

function SignUpRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 48, textAlign: 'center' }}>Loading...</div>;
  if (user) return <Navigate to="/dashboard" replace />;
  return <SignUp />;
}
import Vessels from './pages/Vessels';
import Departments from './pages/Departments';
import EquipmentRegister from './pages/EquipmentRegister';
import MaintenanceJobs from './pages/MaintenanceJobs';
import Schedules from './pages/Schedules';
import WorkOrders from './pages/WorkOrders';
import MaintenanceHistory from './pages/MaintenanceHistory';
import SpareParts from './pages/SpareParts';
import Reports from './pages/Reports';
import UserManagement from './pages/UserManagement';

import AssetManagement from './pages/AssetManagement';
import EquipmentClassification from './pages/EquipmentClassification';
import CompanySettings from './pages/CompanySettings';
import FleetMap from './pages/FleetMap';
import IoTDevices from './pages/IoTDevices';
import DredgerTelemetry from './pages/DredgerTelemetry';
import FuelTracking from './pages/FuelTracking';
import EngineHours from './pages/EngineHours';
import AlertRules from './pages/AlertRules';
import Projects from './pages/Projects';
import AssetAllocation from './pages/AssetAllocation';
import OperatorAssignment from './pages/OperatorAssignment';
import Utilization from './pages/Utilization';
import DowntimeAnalysis from './pages/DowntimeAnalysis';
import AssetCertificates from './pages/AssetCertificates';
import Compliance from './pages/Compliance';
import AlertCenter from './pages/AlertCenter';
import DocumentCenter from './pages/DocumentCenter';

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 48, textAlign: 'center' }}>Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function DefaultRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 48, textAlign: 'center' }}>Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to="/dashboard" replace />;
}

function AdminEntry() {
  // Hitting /admin: redirect to dashboard if logged in, else to login
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 48, textAlign: 'center' }}>Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to="/dashboard" replace />;
}

const ALL_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER', 'CHIEF_ENGINEER', 'DECK_OFFICER', 'ELECTRICIAN', 'TECHNICIAN', 'SUPERVISOR', 'WORKER'];
const ADMIN_MANAGER = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER'];
const ADMIN_MANAGER_ENGINEER = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER', 'CHIEF_ENGINEER', 'SUPERVISOR'];
const ADMIN_MANAGER_SUPERVISOR = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER', 'SUPERVISOR'];

const ROUTE_ROLES = {
  '/dashboard': ALL_ROLES,
  '/vessels': ADMIN_MANAGER,
  '/departments': ADMIN_MANAGER,
  '/equipment': ADMIN_MANAGER_ENGINEER,
  '/jobs': ADMIN_MANAGER_ENGINEER,
  '/schedules': ADMIN_MANAGER_ENGINEER,
  '/work-orders': ALL_ROLES,
  '/maintenance-history': ALL_ROLES,
  '/spare-parts': ADMIN_MANAGER_ENGINEER,
  '/reports': ADMIN_MANAGER,
  '/users': ['ADMIN', 'SUPER_ADMIN'],
  '/assets': ADMIN_MANAGER,
  '/equipment-classification': ['ADMIN', 'SUPER_ADMIN'],
  '/company-settings': ['ADMIN', 'SUPER_ADMIN', 'MANAGER'],
  '/fleet-map': ALL_ROLES,
  '/dredger-telemetry': ALL_ROLES,
  '/iot-devices': ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'FLEET_MANAGER'],
  '/fuel-tracking': [...ADMIN_MANAGER_ENGINEER, 'CHIEF_ENGINEER'],
  '/engine-hours': [...ADMIN_MANAGER_ENGINEER, 'CHIEF_ENGINEER'],
  '/alert-rules': ['ADMIN', 'SUPER_ADMIN', 'MANAGER'],
  '/projects': ADMIN_MANAGER,
  '/asset-allocation': ADMIN_MANAGER,
  '/operator-assignment': ADMIN_MANAGER_SUPERVISOR,
  '/utilization': ADMIN_MANAGER,
  '/downtime': [...ADMIN_MANAGER_ENGINEER, 'CHIEF_ENGINEER'],
  '/asset-certificates': ADMIN_MANAGER,
  '/compliance': ADMIN_MANAGER,
  '/alert-center': ALL_ROLES,
  '/document-center': ADMIN_MANAGER,
};

function RoleRoute({ path, children }) {
  const { user } = useAuth();
  const roleCode = user?.role?.code || '';
  const allowedRoles = ROUTE_ROLES[path] || [];
  if (!allowedRoles.includes(roleCode)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Intro />} />
          <Route path="/admin" element={<AdminEntry />} />
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/sso" element={<SsoLogin />} />
          <Route path="/signup" element={<SignUpRoute />} />
          <Route path="/" element={<PrivateRoute><MainLayout /></PrivateRoute>}>
            <Route path="dashboard" element={<RoleRoute path="/dashboard"><Dashboard /></RoleRoute>} />
            <Route path="vessels" element={<RoleRoute path="/vessels"><Vessels /></RoleRoute>} />
            <Route path="departments" element={<RoleRoute path="/departments"><Departments /></RoleRoute>} />
            <Route path="equipment" element={<RoleRoute path="/equipment"><EquipmentRegister /></RoleRoute>} />
            <Route path="jobs" element={<RoleRoute path="/jobs"><MaintenanceJobs /></RoleRoute>} />
            <Route path="schedules" element={<RoleRoute path="/schedules"><Schedules /></RoleRoute>} />
            <Route path="work-orders" element={<RoleRoute path="/work-orders"><WorkOrders /></RoleRoute>} />
            <Route path="maintenance-history" element={<RoleRoute path="/maintenance-history"><MaintenanceHistory /></RoleRoute>} />
            <Route path="spare-parts" element={<RoleRoute path="/spare-parts"><SpareParts /></RoleRoute>} />
            <Route path="reports" element={<RoleRoute path="/reports"><Reports /></RoleRoute>} />
            <Route path="users" element={<RoleRoute path="/users"><UserManagement /></RoleRoute>} />
            <Route path="assets" element={<RoleRoute path="/assets"><AssetManagement /></RoleRoute>} />
            <Route path="equipment-classification" element={<RoleRoute path="/equipment-classification"><EquipmentClassification /></RoleRoute>} />
            <Route path="company-settings" element={<RoleRoute path="/company-settings"><CompanySettings /></RoleRoute>} />
            <Route path="fleet-map" element={<RoleRoute path="/fleet-map"><FleetMap /></RoleRoute>} />
            <Route path="dredger-telemetry" element={<RoleRoute path="/dredger-telemetry"><DredgerTelemetry /></RoleRoute>} />
            <Route path="iot-devices" element={<RoleRoute path="/iot-devices"><IoTDevices /></RoleRoute>} />
            <Route path="fuel-tracking" element={<RoleRoute path="/fuel-tracking"><FuelTracking /></RoleRoute>} />
            <Route path="engine-hours" element={<RoleRoute path="/engine-hours"><EngineHours /></RoleRoute>} />
            <Route path="alert-rules" element={<RoleRoute path="/alert-rules"><AlertRules /></RoleRoute>} />
            <Route path="projects" element={<RoleRoute path="/projects"><Projects /></RoleRoute>} />
            <Route path="asset-allocation" element={<RoleRoute path="/asset-allocation"><AssetAllocation /></RoleRoute>} />
            <Route path="operator-assignment" element={<RoleRoute path="/operator-assignment"><OperatorAssignment /></RoleRoute>} />
            <Route path="utilization" element={<RoleRoute path="/utilization"><Utilization /></RoleRoute>} />
            <Route path="downtime" element={<RoleRoute path="/downtime"><DowntimeAnalysis /></RoleRoute>} />
            <Route path="asset-certificates" element={<RoleRoute path="/asset-certificates"><AssetCertificates /></RoleRoute>} />
            <Route path="compliance" element={<RoleRoute path="/compliance"><Compliance /></RoleRoute>} />
            <Route path="alert-center" element={<RoleRoute path="/alert-center"><AlertCenter /></RoleRoute>} />
            <Route path="document-center" element={<RoleRoute path="/document-center"><DocumentCenter /></RoleRoute>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
