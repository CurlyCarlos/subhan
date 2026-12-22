import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type { BillingMode, DataScope, PaymentMethod, SafeAdministrator, VehicleType } from './shared/types.ts';
import { parkingDb, VEHICLE_TYPES } from './server/db.ts';
import { simulation } from './server/simulation.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

interface SessionPayload {
  sub: string;
  email: string;
  fullName: string;
  role: 'admin' | 'operator';
  exp: number;
}

interface AuthedRequest extends Request {
  admin?: SessionPayload;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function safeStringCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = { ...payload, exp: Date.now() + TOKEN_TTL_MS };
  const data = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
    if (!safeStringCompare(sig, expectedSig)) return null;
    const decoded = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8')) as SessionPayload;
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

function parseScope(val: unknown): DataScope {
  if (val === 'real' || val === 'demo') return val;
  return 'all';
}

function sanitizeCell(val: string | number | null | undefined): string | number {
  if (typeof val === 'number') return val;
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function formatDurationText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  req.admin = payload;
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers (avoid X-Frame-Options so AI Studio preview iframe works seamlessly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---- Health ----
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // ---- Auth Routes ----
  app.get('/api/auth/status', (_req, res) => {
    const adminCount = parkingDb.getAdministrators().length;
    res.json({
      needsSetup: adminCount === 0 && !ADMIN_PASSCODE,
      passcodeConfigured: Boolean(ADMIN_PASSCODE),
      adminCount,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    if (ADMIN_PASSCODE) {
      res.status(403).json({ error: 'Environment admin passcode is configured. Use sign in instead.' });
      return;
    }
    if (parkingDb.getAdministrators().length > 0) {
      res.status(403).json({ error: 'Initial administrator account has already been created.' });
      return;
    }
    const { email, fullName, password } = req.body ?? {};
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please provide a valid administrator email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }
    const nameStr = typeof fullName === 'string' && fullName.trim() ? fullName.trim().slice(0, 60) : 'Facility Administrator';
    try {
      const admin = parkingDb.createAdministrator(email, nameStr, hashPassword(password), 'admin');
      const token = signToken({
        sub: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
      });
      const safeAdmin: SafeAdministrator = {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        createdAt: admin.createdAt,
      };
      res.status(201).json({ token, admin: safeAdmin });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to create administrator.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    // If ADMIN_PASSCODE is configured in env, it overrides local accounts
    if (ADMIN_PASSCODE && safeStringCompare(password, ADMIN_PASSCODE)) {
      const emailStr = typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : 'admin@parkledger.local';
      const token = signToken({
        sub: 'env-admin',
        email: emailStr,
        fullName: 'Facility Administrator',
        role: 'admin',
      });
      res.json({
        token,
        admin: {
          id: 'env-admin',
          email: emailStr,
          fullName: 'Facility Administrator',
          role: 'admin',
          createdAt: new Date().toISOString(),
        } satisfies SafeAdministrator,
      });
      return;
    }

    if (typeof email !== 'string' || !email.trim()) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }

    const admin = parkingDb.getAdminByEmail(email);
    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signToken({
      sub: admin.id,
      email: admin.email,
      fullName: admin.fullName,
      role: admin.role,
    });
    res.json({
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        createdAt: admin.createdAt,
      } satisfies SafeAdministrator,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      admin: {
        id: req.admin!.sub,
        email: req.admin!.email,
        fullName: req.admin!.fullName,
        role: req.admin!.role,
        createdAt: new Date().toISOString(),
      } satisfies SafeAdministrator,
    });
  });

  // ---- Dashboard ----
  app.get('/api/dashboard', requireAuth, (req, res) => {
    const scope = parseScope(req.query.scope);
    res.json({
      stats: parkingDb.getDashboardStats(scope),
      simulation: simulation.getStatus(),
      rates: parkingDb.getRates(),
    });
  });

  // ---- Vehicles CRUD ----
  app.get('/api/vehicles', requireAuth, (req, res) => {
    const scope = parseScope(req.query.scope);
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';
    res.json({ vehicles: parkingDb.getVehicles(scope, search, type) });
  });

  app.post('/api/vehicles', requireAuth, (req, res) => {
    try {
      const { registrationNumber, ownerName, contactNumber, vehicleType, model, color } = req.body ?? {};
      const vehicle = parkingDb.registerVehicle({
        registrationNumber: String(registrationNumber || ''),
        ownerName: String(ownerName || ''),
        contactNumber: String(contactNumber || ''),
        vehicleType: vehicleType as VehicleType,
        model: String(model || ''),
        color: typeof color === 'string' ? color : undefined,
        isDemo: false,
      });
      res.status(201).json({ vehicle });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to register vehicle.' });
    }
  });

  app.put('/api/vehicles/:id', requireAuth, (req, res) => {
    try {
      const { registrationNumber, ownerName, contactNumber, vehicleType, model, color } = req.body ?? {};
      const vehicle = parkingDb.updateVehicle(req.params.id, {
        registrationNumber: registrationNumber !== undefined ? String(registrationNumber) : undefined,
        ownerName: ownerName !== undefined ? String(ownerName) : undefined,
        contactNumber: contactNumber !== undefined ? String(contactNumber) : undefined,
        vehicleType: vehicleType !== undefined ? (vehicleType as VehicleType) : undefined,
        model: model !== undefined ? String(model) : undefined,
        color: color !== undefined ? String(color) : undefined,
      });
      res.json({ vehicle });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update vehicle.' });
    }
  });

  app.delete('/api/vehicles/:id', requireAuth, (req, res) => {
    try {
      parkingDb.deleteVehicle(req.params.id);
      res.json({ ok: true });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to delete vehicle.' });
    }
  });

  app.get('/api/vehicles/:id/history', requireAuth, (req, res) => {
    const vehicle = parkingDb.getVehicleById(req.params.id);
    if (!vehicle) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    const transactions = parkingDb.getTransactions({ vehicleId: vehicle.id });
    res.json({ vehicle, transactions });
  });

  // ---- Parking Slots ----
  app.get('/api/slots', requireAuth, (req, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const slots = parkingDb.getSlots(type, status);
    const activeTxs = parkingDb.getTransactions({ status: 'active' });
    const txMap = new Map(activeTxs.map((t) => [t.id, t]));
    const enriched = slots.map((slot) => ({
      ...slot,
      activeTransaction: slot.currentTransactionId ? txMap.get(slot.currentTransactionId) ?? null : null,
    }));
    const allSlots = parkingDb.getSlots();
    res.json({
      slots: enriched,
      summary: {
        total: allSlots.length,
        available: allSlots.filter((s) => s.status === 'available').length,
        occupied: allSlots.filter((s) => s.status === 'occupied').length,
        reserved: allSlots.filter((s) => s.status === 'reserved').length,
      },
    });
  });

  app.post('/api/slots', requireAuth, (req, res) => {
    try {
      const { slotNumber, zone, floor, vehicleType } = req.body ?? {};
      const slot = parkingDb.createSlot({
        slotNumber: String(slotNumber || ''),
        zone: String(zone || 'Zone A'),
        floor: String(floor || 'Level 1'),
        vehicleType: vehicleType as VehicleType,
      });
      res.status(201).json({ slot });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to create parking slot.' });
    }
  });

  app.patch('/api/slots/:id', requireAuth, (req, res) => {
    try {
      const { status, reservedFor } = req.body ?? {};
      if (status !== 'available' && status !== 'reserved') {
        res.status(400).json({ error: 'Slot status can only be toggled between available and reserved.' });
        return;
      }
      const slot = parkingDb.updateSlotReservation(req.params.id, status, typeof reservedFor === 'string' ? reservedFor : undefined);
      res.json({ slot });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to update slot.' });
    }
  });

  // ---- Entry & Allocation ----
  app.post('/api/entries', requireAuth, (req, res) => {
    try {
      const { registrationNumber, slotId, notes } = req.body ?? {};
      const result = parkingDb.recordEntry({
        registrationNumber: String(registrationNumber || ''),
        slotId: typeof slotId === 'string' && slotId.trim() ? slotId.trim() : undefined,
        notes: typeof notes === 'string' ? notes : undefined,
      });
      res.status(201).json(result);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Entry could not be recorded.' });
    }
  });

  app.post('/api/allocations/reassign', requireAuth, (req, res) => {
    try {
      const { transactionId, newSlotId } = req.body ?? {};
      const result = parkingDb.reassignSlot(String(transactionId || ''), String(newSlotId || ''));
      res.json(result);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to reassign parking slot.' });
    }
  });

  // ---- Exit & Payment ----
  app.get('/api/exits/preview', requireAuth, (req, res) => {
    try {
      const plate = typeof req.query.registrationNumber === 'string' ? req.query.registrationNumber : '';
      res.json(parkingDb.previewExit(plate));
    } catch (error) {
      res.status(404).json({ error: error instanceof Error ? error.message : 'Active session not found.' });
    }
  });

  app.post('/api/exits', requireAuth, (req, res) => {
    try {
      const { registrationNumber, paymentMethod } = req.body ?? {};
      const result = parkingDb.recordExit({
        registrationNumber: String(registrationNumber || ''),
        paymentMethod: paymentMethod as PaymentMethod,
      });
      res.json(result);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Exit could not be processed.' });
    }
  });

  // ---- Transactions & Payments ----
  app.get('/api/transactions', requireAuth, (req, res) => {
    const scope = parseScope(req.query.scope);
    const status = req.query.status === 'active' || req.query.status === 'completed' ? req.query.status : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const vehicleType = typeof req.query.type === 'string' ? req.query.type : 'all';
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 250));
    res.json({ transactions: parkingDb.getTransactions({ scope, status, search, vehicleType, limit }) });
  });

  app.get('/api/payments', requireAuth, (req, res) => {
    const scope = parseScope(req.query.scope);
    res.json({ payments: parkingDb.getPayments(scope) });
  });

  // ---- Rates ----
  app.get('/api/rates', requireAuth, (_req, res) => {
    res.json({ rates: parkingDb.getRates() });
  });

  app.put('/api/rates/:vehicleType', requireAuth, (req, res) => {
    const vt = req.params.vehicleType as VehicleType;
    if (!VEHICLE_TYPES.includes(vt)) {
      res.status(400).json({ error: 'Invalid vehicle type.' });
      return;
    }
    try {
      const { hourlyRate, minimumChargeHours, billingMode } = req.body ?? {};
      const rate = parkingDb.updateRate(vt, {
        hourlyRate: Number(hourlyRate),
        minimumChargeHours: Number(minimumChargeHours) || 1,
        billingMode: (billingMode === 'hourly_ceiling' ? 'hourly_ceiling' : 'pro_rata') as BillingMode,
      });
      res.json({ rate });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update rate.' });
    }
  });

  // ---- Revenue Reports ----
  app.get('/api/reports', requireAuth, (req, res) => {
    const period = req.query.period === 'weekly' || req.query.period === 'monthly' ? req.query.period : 'daily';
    const scope = parseScope(req.query.scope);
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    res.json(parkingDb.getRevenueReport(period, scope, date));
  });

  app.get('/api/reports/export/excel', requireAuth, (req, res) => {
    try {
      const period = req.query.period === 'weekly' || req.query.period === 'monthly' ? req.query.period : 'daily';
      const scope = parseScope(req.query.scope);
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      const report = parkingDb.getRevenueReport(period, scope, date);

      const xmlEscape = (value: unknown): string =>
        String(sanitizeCell(value as string | number | null | undefined))
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;');

      const cell = (value: string | number, styleId?: string): string => {
        const isNum = typeof value === 'number' && Number.isFinite(value);
        const type = isNum ? 'Number' : 'String';
        const styleAttr = styleId ? ` ss:StyleID="${styleId}"` : '';
        return `<Cell${styleAttr}><Data ss:Type="${type}">${isNum ? value : xmlEscape(value)}</Data></Cell>`;
      };

      const row = (cells: Array<string | number>, styleId?: string): string =>
        `<Row>${cells.map((v) => cell(v, styleId)).join('')}</Row>`;

      const summaryRows: string[] = [
        row(['Metric', 'Value'], 'Header'),
        row(['Report Period', report.period.toUpperCase()]),
        row(['Date Range', report.dateLabel]),
        row(['Data Scope', report.scope.toUpperCase()]),
        row(['Total Revenue (Rs.)', report.totalRevenue]),
        row(['Total Vehicles Entered', report.totalEntries]),
        row(['Total Vehicles Exited', report.totalExits]),
        row(['Currently Parked', report.currentlyParked]),
        row(['Average Parking Duration', formatDurationText(report.averageDurationMinutes)]),
        row(['Average Fee (Rs.)', report.averageFee]),
        '<Row></Row>',
        row(['Vehicle Type Breakdown', 'Paid Exits', 'Revenue (Rs.)', 'Average Fee (Rs.)'], 'Header'),
        ...report.byVehicleType.map((item) =>
          row([item.vehicleType, item.count, item.revenue, item.avgFee])
        ),
      ];

      const txRows: string[] = [
        row([
          'Ticket Code',
          'Registration No',
          'Owner Name',
          'Vehicle Type',
          'Slot',
          'Entry Time',
          'Exit Time',
          'Duration',
          'Rate (Rs./hr)',
          'Amount (Rs.)',
          'Status',
          'Payment Status',
          'Source',
        ], 'Header'),
        ...report.transactions.map((t) =>
          row([
            t.ticketCode,
            t.registrationNumber,
            t.ownerName,
            t.vehicleType,
            t.slotNumber,
            new Date(t.entryTime).toLocaleString(),
            t.exitTime ? new Date(t.exitTime).toLocaleString() : 'Parked',
            formatDurationText(t.durationMinutes),
            t.hourlyRate,
            t.totalAmount,
            t.status,
            t.paymentStatus,
            t.isDemo ? 'Demo' : 'Real',
          ])
        ),
      ];

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1"/>
   <Interior ss:Color="#EEF2FF" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Summary">
  <Table>
   <Column ss:Width="200"/>
   <Column ss:Width="180"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   ${summaryRows.join('\n   ')}
  </Table>
 </Worksheet>
 <Worksheet ss:Name="Transactions">
  <Table>
   <Column ss:Width="120"/>
   <Column ss:Width="110"/>
   <Column ss:Width="140"/>
   <Column ss:Width="85"/>
   <Column ss:Width="65"/>
   <Column ss:Width="135"/>
   <Column ss:Width="135"/>
   <Column ss:Width="80"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="80"/>
   <Column ss:Width="95"/>
   <Column ss:Width="70"/>
   ${txRows.join('\n   ')}
  </Table>
 </Worksheet>
</Workbook>`;

      const filename = `parkledger-${period}-report-${new Date().toISOString().slice(0, 10)}.xls`;
      res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(xml);
    } catch (error) {
      console.error('Excel export error:', error);
      res.status(500).json({ error: 'Unable to generate Excel report.' });
    }
  });

  // ---- Simulation & Demo Data ----
  app.get('/api/simulation/status', requireAuth, (_req, res) => {
    res.json(simulation.getStatus());
  });

  app.post('/api/simulation/start', requireAuth, (req, res) => {
    const intervalMs = Number(req.body?.intervalMs) || 3500;
    res.json(simulation.start(intervalMs));
  });

  app.post('/api/simulation/stop', requireAuth, (_req, res) => {
    res.json(simulation.stop());
  });

  app.post('/api/simulation/step', requireAuth, (_req, res) => {
    const event = simulation.tick();
    res.json({ event, status: simulation.getStatus() });
  });

  app.post('/api/demo/seed', requireAuth, (req, res) => {
    const count = Math.max(30, Math.min(50, Number(req.body?.count) || 42));
    const wasRunning = simulation.getStatus().running;
    if (wasRunning) simulation.stop();
    const result = parkingDb.seedDemoData(count);
    res.json(result);
  });

  app.delete('/api/demo/clear', requireAuth, (_req, res) => {
    if (simulation.getStatus().running) simulation.stop();
    const result = parkingDb.clearDemoData(true);
    res.json(result);
  });

  // Serve Vite in dev or built dist in production
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      next();
    });
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ParkLedger server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start ParkLedger server:', error);
  process.exit(1);
});
