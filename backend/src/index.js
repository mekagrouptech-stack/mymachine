import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// Import database & models (initializes associations)
import sequelize from './config/database.js';
import './models/index.js';

// Import existing routes
import authRoutes from './routes/auth.js';
import vesselRoutes from './routes/vessels.js';
import departmentRoutes from './routes/departments.js';
import componentRoutes from './routes/components.js';
import maintenanceJobRoutes from './routes/maintenanceJobs.js';
import scheduleRoutes from './routes/schedules.js';
import workOrderRoutes from './routes/workOrders.js';
import maintenanceHistoryRoutes from './routes/maintenanceHistory.js';
import sparePartRoutes from './routes/spareParts.js';
import reportRoutes from './routes/reports.js';
import dashboardRoutes from './routes/dashboard.js';
import userRoutes from './routes/users.js';
import notificationRoutes from './routes/notifications.js';
import vesselTypeRoutes from './routes/vesselTypes.js';
import componentTypeRoutes from './routes/componentTypes.js';
import supplierRoutes from './routes/suppliers.js';
import permissionRoutes from './routes/permissions.js';
import aiRoutes from './routes/ai.js';

// Import new routes
import companyRoutes from './routes/companies.js';
import equipmentClassificationRoutes from './routes/equipmentClassification.js';
import assetRoutes from './routes/assets.js';
import iotDeviceRoutes from './routes/iotDevices.js';
import iotIngestRoutes from './routes/iotIngest.js';
import gpsTrackingRoutes from './routes/gpsTracking.js';
import fuelTrackingRoutes from './routes/fuelTracking.js';
import engineHoursRoutes from './routes/engineHours.js';
import alertRuleRoutes from './routes/alertRules.js';
import projectRoutes from './routes/projects.js';
import assetAllocationRoutes from './routes/assetAllocations.js';
import operatorAssignmentRoutes from './routes/operatorAssignments.js';
import utilizationRoutes from './routes/utilization.js';
import downtimeRoutes from './routes/downtime.js';
import assetCertificateRoutes from './routes/assetCertificates.js';
import complianceRoutes from './routes/compliance.js';
import alertManagementRoutes from './routes/alertManagement.js';
import documentRoutes from './routes/documents.js';
import bariumSodiumRoutes from './routes/bariumSodium.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware - CORS policy (single shared config, reused for preflight)
const corsOptions = {
  origin: '*', // allow all origins; set to a specific domain if you later use cookies
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'X-Company-Id', // required: frontend sends this on every request
    'Accept',
    'Origin',
  ],
  exposedHeaders: ['Content-Disposition'], // so file/report downloads expose the filename
  credentials: false, // must stay false while origin is '*'
  maxAge: 86400, // cache preflight for 24h to cut down OPTIONS requests
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); // answer all preflight (OPTIONS) requests with the same policy

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// API Routes — mount under /api (local) AND without prefix (for server proxy)
const apiRouter = express.Router();

// Existing routes
apiRouter.use('/auth', authRoutes);
apiRouter.use('/vessels', vesselRoutes);
apiRouter.use('/departments', departmentRoutes);
apiRouter.use('/components', componentRoutes);
apiRouter.use('/jobs', maintenanceJobRoutes);
apiRouter.use('/schedules', scheduleRoutes);
apiRouter.use('/workorders', workOrderRoutes);
apiRouter.use('/maintenance-history', maintenanceHistoryRoutes);
apiRouter.use('/spares', sparePartRoutes);
apiRouter.use('/reports', reportRoutes);
apiRouter.use('/dashboard', dashboardRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/vessel-types', vesselTypeRoutes);
apiRouter.use('/component-types', componentTypeRoutes);
apiRouter.use('/suppliers', supplierRoutes);
apiRouter.use('/permissions', permissionRoutes);
apiRouter.use('/ai', aiRoutes);

// New routes
apiRouter.use('/companies', companyRoutes);
apiRouter.use('/classification', equipmentClassificationRoutes);
apiRouter.use('/assets', assetRoutes);
apiRouter.use('/iot-devices', iotDeviceRoutes);
apiRouter.use('/iot', iotIngestRoutes);
apiRouter.use('/gps', gpsTrackingRoutes);
apiRouter.use('/fuel', fuelTrackingRoutes);
apiRouter.use('/engine-hours', engineHoursRoutes);
apiRouter.use('/alert-rules', alertRuleRoutes);
apiRouter.use('/projects', projectRoutes);
apiRouter.use('/asset-allocations', assetAllocationRoutes);
apiRouter.use('/operator-assignments', operatorAssignmentRoutes);
apiRouter.use('/utilization', utilizationRoutes);
apiRouter.use('/downtime', downtimeRoutes);
apiRouter.use('/asset-certificates', assetCertificateRoutes);
apiRouter.use('/compliance', complianceRoutes);
apiRouter.use('/alerts', alertManagementRoutes);
apiRouter.use('/documents', documentRoutes);
apiRouter.use('/telemetry', bariumSodiumRoutes);

apiRouter.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Ship PMS API is running' });
});

// Mount on both /api and / so it works locally AND on server
app.use('/api', apiRouter);
app.use('/', apiRouter);

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server with DB connection
async function start() {
  try {
    await sequelize.authenticate();
    console.log('Database connected successfully.');

    // Do NOT sync on every boot. Sequelize re-issues the UNIQUE constraint for
    // each `unique: true` column on every sync(), and MySQL keeps them as new
    // indexes (code, code_2, code_3 ...). After ~64 boots a table hits MySQL's
    // 64-key limit and startup dies with ER_TOO_MANY_KEYS.
    // Schema changes go through `npm run db:sync` (scripts/sync.js) followed by
    // `node scripts/fix-indexes.js`. Set DB_SYNC=true to opt in for a boot.
    if (process.env.DB_SYNC === 'true') {
      await sequelize.sync();
      console.log('Database tables synced.');
    } else {
      console.log('Skipping sync (DB_SYNC not set); using existing schema.');
    }

    app.listen(PORT, () => {
      console.log(`Ship PMS API running on http://localhost:${PORT}`);
      console.log(`API: http://localhost:${PORT}/api`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
