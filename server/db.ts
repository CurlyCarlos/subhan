import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Administrator,
  BillingMode,
  DashboardStats,
  DataScope,
  ParkingEntry,
  ParkingExit,
  ParkingSlot,
  ParkingTransaction,
  PaymentMethod,
  PaymentRecord,
  RateSetting,
  RevenueReport,
  SlotStatus,
  Vehicle,
  VehicleType,
} from '../shared/types.ts';

export interface DatabaseSchema {
  version: number;
  counters: {
    vehicleSeq: number;
    ticketSeq: number;
    receiptSeq: number;
  };
  administrators: Administrator[];
  rates: RateSetting[];
  parkingSlots: ParkingSlot[];
  vehicles: Vehicle[];
  parkingEntries: ParkingEntry[];
  parkingExits: ParkingExit[];
  parkingTransactions: ParkingTransaction[];
  payments: PaymentRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'parking-db.json');

export const VEHICLE_TYPES: VehicleType[] = ['Car', 'Bike', 'SUV', 'Van'];

const DEFAULT_RATES: RateSetting[] = [
  { vehicleType: 'Car', hourlyRate: 100, minimumChargeHours: 1, billingMode: 'pro_rata', updatedAt: new Date().toISOString() },
  { vehicleType: 'Bike', hourlyRate: 50, minimumChargeHours: 1, billingMode: 'pro_rata', updatedAt: new Date().toISOString() },
  { vehicleType: 'SUV', hourlyRate: 150, minimumChargeHours: 1, billingMode: 'pro_rata', updatedAt: new Date().toISOString() },
  { vehicleType: 'Van', hourlyRate: 120, minimumChargeHours: 1, billingMode: 'pro_rata', updatedAt: new Date().toISOString() },
];

const FIRST_NAMES = [
  'Ahmed', 'Bilal', 'Usman', 'Hamza', 'Zainab', 'Ayesha', 'Fatima', 'Hassan',
  'Salman', 'Tariq', 'Imran', 'Kamran', 'Nadia', 'Sana', 'Omar', 'Faisal',
  'Hina', 'Saad', 'Maham', 'Waqas', 'Farhan', 'Sadia', 'Raza', 'Maryam',
  'Adeel', 'Junaid', 'Taha', 'Zohaib', 'Amna', 'Shoaib', 'Danish', 'Kiran',
];

const LAST_NAMES = [
  'Khan', 'Malik', 'Sheikh', 'Chaudhry', 'Butt', 'Raza', 'Qureshi', 'Siddiqui',
  'Hussain', 'Ahmed', 'Javed', 'Farooq', 'Akhtar', 'Mirza', 'Zafar', 'Iqbal',
  'Mehmood', 'Nawaz', 'Saeed', 'Aslam', 'Shah', 'Nadeem', 'Bhatti', 'Ghafoor',
];

const CITY_PREFIXES = ['LEA', 'LHR', 'ICT', 'KHI', 'RWP', 'FSD', 'MUX', 'PEW', 'ISB'];

const MODELS_BY_TYPE: Record<VehicleType, string[]> = {
  Car: ['Toyota Corolla GLi', 'Honda Civic RS', 'Suzuki Alto VXL', 'Toyota Yaris ATIV', 'Hyundai Elantra GLS', 'Kia Cerato', 'Honda City Aspire'],
  Bike: ['Honda CD-70', 'Honda CG-125', 'Yamaha YBR-125G', 'Suzuki GS-150', 'United US-125', 'Honda CB-150F'],
  SUV: ['Toyota Fortuner Legender', 'Kia Sportage AWD', 'Hyundai Tucson GLS', 'Haval H6 HEV', 'MG HS Essence', 'Toyota Prado TX'],
  Van: ['Toyota HiAce Grand', 'Suzuki Bolan VX', 'Kia Carnival GLS', 'Hyundai Staria', 'Changan Karvaan Plus'],
};

const COLORS = ['Pearl White', 'Graphite Gray', 'Obsidian Black', 'Metallic Silver', 'Deep Navy', 'Burgundy Red', 'Slate Blue', 'Titanium'];

function randomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function normalizePlate(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
}

export function calculateFee(
  durationMinutes: number,
  rate: RateSetting
): { billableMinutes: number; totalAmount: number } {
  const safeMinutes = Math.max(1, Math.round(durationMinutes));
  const minMinutes = Math.max(1, rate.minimumChargeHours) * 60;
  if (rate.billingMode === 'hourly_ceiling') {
    const hours = Math.max(rate.minimumChargeHours, Math.ceil(safeMinutes / 60));
    return { billableMinutes: hours * 60, totalAmount: hours * rate.hourlyRate };
  }
  const billableMinutes = Math.max(minMinutes, safeMinutes);
  const rawFee = (billableMinutes / 60) * rate.hourlyRate;
  // Round to nearest 5 Rs for clean cash receipts
  const totalAmount = Math.max(rate.hourlyRate * rate.minimumChargeHours, Math.round(rawFee / 5) * 5);
  return { billableMinutes, totalAmount };
}

export function calculateDurationMinutes(entryTimeIso: string, exitTimeIso?: string | null): number {
  const entryMs = Date.parse(entryTimeIso);
  const endMs = exitTimeIso ? Date.parse(exitTimeIso) : Date.now();
  if (Number.isNaN(entryMs) || Number.isNaN(endMs)) return 0;
  return Math.max(1, Math.round((endMs - entryMs) / 60000));
}

function buildInitialSlots(): ParkingSlot[] {
  const now = new Date().toISOString();
  const slots: ParkingSlot[] = [];

  const configs: Array<{ prefix: string; count: number; zone: string; floor: string; vehicleType: VehicleType }> = [
    { prefix: 'A', count: 20, zone: 'Zone A', floor: 'Level 1', vehicleType: 'Car' },
    { prefix: 'B', count: 12, zone: 'Zone B', floor: 'Level 1', vehicleType: 'Bike' },
    { prefix: 'C', count: 8, zone: 'Zone C', floor: 'Level 2', vehicleType: 'SUV' },
    { prefix: 'D', count: 8, zone: 'Zone D', floor: 'Level 2', vehicleType: 'Van' },
  ];

  for (const cfg of configs) {
    for (let i = 1; i <= cfg.count; i++) {
      const slotNumber = `${cfg.prefix}-${String(i).padStart(2, '0')}`;
      slots.push({
        id: `slot-${slotNumber.toLowerCase()}`,
        slotNumber,
        zone: cfg.zone,
        floor: cfg.floor,
        vehicleType: cfg.vehicleType,
        status: 'available',
        currentVehicleId: null,
        currentTransactionId: null,
        reservedFor: null,
        isDemo: false,
        updatedAt: now,
      });
    }
  }
  return slots;
}

function isSameDay(isoDate: string, reference: Date): boolean {
  const d = new Date(isoDate);
  return (
    d.getFullYear() === reference.getFullYear() &&
    d.getMonth() === reference.getMonth() &&
    d.getDate() === reference.getDate()
  );
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function generateRandomPlate(existingPlates: Set<string>): string {
  for (let attempt = 0; attempt < 200; attempt++) {
    const prefix = randomItem(CITY_PREFIXES);
    const num = randomInt(1000, 9999);
    const plate = `${prefix}-${num}`;
    if (!existingPlates.has(plate)) {
      return plate;
    }
  }
  return `PK-${randomInt(10000, 99999)}`;
}

export function generateRandomOwner(): { ownerName: string; contactNumber: string } {
  const ownerName = `${randomItem(FIRST_NAMES)} ${randomItem(LAST_NAMES)}`;
  const prefix = randomItem(['300', '301', '321', '322', '333', '345', '312']);
  const part1 = randomInt(100, 999);
  const part2 = randomInt(1000, 9999);
  return { ownerName, contactNumber: `+92 ${prefix} ${part1}${part2}` };
}

class ParkingDatabase {
  private state: DatabaseSchema;

  constructor() {
    this.state = this.load();
  }

  private load(): DatabaseSchema {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseSchema;
        if (parsed && Array.isArray(parsed.parkingSlots) && Array.isArray(parsed.vehicles)) {
          return parsed;
        }
      }
    } catch (error) {
      console.error('Failed to load parking database file, rebuilding seed store:', error);
    }

    const fresh: DatabaseSchema = {
      version: 1,
      counters: {
        vehicleSeq: 1000,
        ticketSeq: 1000,
        receiptSeq: 1000,
      },
      administrators: [],
      rates: structuredClone(DEFAULT_RATES),
      parkingSlots: buildInitialSlots(),
      vehicles: [],
      parkingEntries: [],
      parkingExits: [],
      parkingTransactions: [],
      payments: [],
    };
    this.state = fresh;
    this.seedDemoData(42);
    this.persist();
    return this.state;
  }

  private persist(): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.state, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  private nextVehicleCode(): string {
    this.state.counters.vehicleSeq += 1;
    return `VEH-${this.state.counters.vehicleSeq}`;
  }

  private nextTicketCode(): string {
    this.state.counters.ticketSeq += 1;
    const year = new Date().getFullYear();
    return `PKT-${year}-${this.state.counters.ticketSeq}`;
  }

  private nextReceiptNumber(): string {
    this.state.counters.receiptSeq += 1;
    return `RCP-${this.state.counters.receiptSeq}`;
  }

  // ---- Administrators ----
  public getAdministrators(): Administrator[] {
    return this.state.administrators;
  }

  public getAdminByEmail(email: string): Administrator | undefined {
    const clean = email.trim().toLowerCase();
    return this.state.administrators.find((a) => a.email.toLowerCase() === clean);
  }

  public createAdministrator(email: string, fullName: string, passwordHash: string, role: 'admin' | 'operator' = 'admin'): Administrator {
    const cleanEmail = email.trim().toLowerCase();
    if (this.getAdminByEmail(cleanEmail)) {
      throw new Error('An administrator with this email already exists.');
    }
    const admin: Administrator = {
      id: crypto.randomUUID(),
      email: cleanEmail,
      fullName: fullName.trim() || 'Facility Administrator',
      role,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    this.state.administrators.push(admin);
    this.persist();
    return admin;
  }

  // ---- Rates ----
  public getRates(): RateSetting[] {
    return this.state.rates;
  }

  public getRate(type: VehicleType): RateSetting {
    return this.state.rates.find((r) => r.vehicleType === type) ?? DEFAULT_RATES[0];
  }

  public updateRate(vehicleType: VehicleType, updates: { hourlyRate: number; minimumChargeHours: number; billingMode: BillingMode }): RateSetting {
    const idx = this.state.rates.findIndex((r) => r.vehicleType === vehicleType);
    if (idx === -1) throw new Error('Invalid vehicle type.');
    const updated: RateSetting = {
      vehicleType,
      hourlyRate: Math.max(10, Math.min(50000, Math.round(updates.hourlyRate))),
      minimumChargeHours: Math.max(1, Math.min(24, Math.round(updates.minimumChargeHours))),
      billingMode: updates.billingMode === 'hourly_ceiling' ? 'hourly_ceiling' : 'pro_rata',
      updatedAt: new Date().toISOString(),
    };
    this.state.rates[idx] = updated;
    this.persist();
    return updated;
  }

  // ---- Vehicles ----
  public getVehicles(scope: DataScope = 'all', search = '', typeFilter = 'all'): Vehicle[] {
    const q = search.trim().toLowerCase();
    return this.state.vehicles
      .filter((v) => {
        if (scope === 'real' && v.isDemo) return false;
        if (scope === 'demo' && !v.isDemo) return false;
        if (typeFilter !== 'all' && v.vehicleType !== typeFilter) return false;
        if (q) {
          return (
            v.registrationNumber.toLowerCase().includes(q) ||
            v.ownerName.toLowerCase().includes(q) ||
            v.vehicleCode.toLowerCase().includes(q) ||
            v.model.toLowerCase().includes(q) ||
            v.contactNumber.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  public getVehicleById(id: string): Vehicle | undefined {
    return this.state.vehicles.find((v) => v.id === id);
  }

  public getVehicleByPlate(plate: string): Vehicle | undefined {
    const norm = normalizePlate(plate);
    return this.state.vehicles.find((v) => v.registrationNumber === norm);
  }

  public registerVehicle(input: {
    registrationNumber: string;
    ownerName: string;
    contactNumber: string;
    vehicleType: VehicleType;
    model: string;
    color?: string;
    isDemo?: boolean;
  }): Vehicle {
    const reg = normalizePlate(input.registrationNumber);
    if (!reg || reg.length < 3) {
      throw new Error('Please enter a valid registration number (at least 3 characters).');
    }
    if (this.getVehicleByPlate(reg)) {
      throw new Error(`Vehicle ${reg} is already registered.`);
    }
    if (!VEHICLE_TYPES.includes(input.vehicleType)) {
      throw new Error('Invalid vehicle type selected.');
    }
    if (!input.ownerName.trim()) {
      throw new Error('Owner name is required.');
    }
    if (!input.contactNumber.trim()) {
      throw new Error('Contact number is required.');
    }
    const now = new Date().toISOString();
    const vehicle: Vehicle = {
      id: crypto.randomUUID(),
      vehicleCode: this.nextVehicleCode(),
      registrationNumber: reg,
      ownerName: input.ownerName.trim().slice(0, 80),
      contactNumber: input.contactNumber.trim().slice(0, 30),
      vehicleType: input.vehicleType,
      model: input.model.trim().slice(0, 60) || `${input.vehicleType} Standard`,
      color: (input.color || 'Silver').trim().slice(0, 30),
      isDemo: Boolean(input.isDemo),
      createdAt: now,
      updatedAt: now,
    };
    this.state.vehicles.push(vehicle);
    this.persist();
    return vehicle;
  }

  public updateVehicle(id: string, input: Partial<Pick<Vehicle, 'registrationNumber' | 'ownerName' | 'contactNumber' | 'vehicleType' | 'model' | 'color'>>): Vehicle {
    const idx = this.state.vehicles.findIndex((v) => v.id === id);
    if (idx === -1) throw new Error('Vehicle record not found.');
    const existing = this.state.vehicles[idx];

    let newReg = existing.registrationNumber;
    if (input.registrationNumber !== undefined) {
      newReg = normalizePlate(input.registrationNumber);
      if (newReg.length < 3) throw new Error('Invalid registration number.');
      const dup = this.state.vehicles.find((v) => v.id !== id && v.registrationNumber === newReg);
      if (dup) throw new Error(`Registration number ${newReg} belongs to another vehicle.`);
    }

    const updated: Vehicle = {
      ...existing,
      registrationNumber: newReg,
      ownerName: input.ownerName !== undefined ? input.ownerName.trim().slice(0, 80) : existing.ownerName,
      contactNumber: input.contactNumber !== undefined ? input.contactNumber.trim().slice(0, 30) : existing.contactNumber,
      vehicleType: input.vehicleType && VEHICLE_TYPES.includes(input.vehicleType) ? input.vehicleType : existing.vehicleType,
      model: input.model !== undefined ? input.model.trim().slice(0, 60) : existing.model,
      color: input.color !== undefined ? input.color.trim().slice(0, 30) : existing.color,
      updatedAt: new Date().toISOString(),
    };
    this.state.vehicles[idx] = updated;

    // Keep active transaction metadata consistent
    for (const tx of this.state.parkingTransactions) {
      if (tx.vehicleId === id && tx.status === 'active') {
        tx.registrationNumber = updated.registrationNumber;
        tx.ownerName = updated.ownerName;
        tx.vehicleType = updated.vehicleType;
        tx.model = updated.model;
      }
    }
    this.persist();
    return updated;
  }

  public deleteVehicle(id: string): void {
    const vehicle = this.getVehicleById(id);
    if (!vehicle) throw new Error('Vehicle record not found.');
    const hasActive = this.state.parkingTransactions.some((t) => t.vehicleId === id && t.status === 'active');
    if (hasActive) {
      throw new Error(`Cannot delete ${vehicle.registrationNumber} while currently parked. Exit the vehicle first.`);
    }
    this.state.vehicles = this.state.vehicles.filter((v) => v.id !== id);
    this.persist();
  }

  // ---- Parking Slots ----
  public getSlots(vehicleTypeFilter = 'all', statusFilter = 'all'): ParkingSlot[] {
    return this.state.parkingSlots.filter((s) => {
      if (vehicleTypeFilter !== 'all' && s.vehicleType !== vehicleTypeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      return true;
    });
  }

  public getSlotById(id: string): ParkingSlot | undefined {
    return this.state.parkingSlots.find((s) => s.id === id);
  }

  public updateSlotReservation(id: string, status: 'available' | 'reserved', reservedFor?: string): ParkingSlot {
    const slot = this.getSlotById(id);
    if (!slot) throw new Error('Parking slot not found.');
    if (slot.status === 'occupied') {
      throw new Error(`Slot ${slot.slotNumber} is currently occupied and cannot be modified.`);
    }
    slot.status = status;
    slot.reservedFor = status === 'reserved' ? (reservedFor?.trim().slice(0, 60) || 'VIP Reservation') : null;
    slot.updatedAt = new Date().toISOString();
    this.persist();
    return slot;
  }

  public createSlot(input: { slotNumber: string; zone: string; floor: string; vehicleType: VehicleType }): ParkingSlot {
    const slotNum = input.slotNumber.trim().toUpperCase().slice(0, 12);
    if (!slotNum) throw new Error('Slot number is required.');
    if (this.state.parkingSlots.some((s) => s.slotNumber === slotNum)) {
      throw new Error(`Slot ${slotNum} already exists.`);
    }
    const slot: ParkingSlot = {
      id: `slot-${slotNum.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${randomInt(10, 99)}`,
      slotNumber: slotNum,
      zone: input.zone.trim().slice(0, 30) || 'Zone A',
      floor: input.floor.trim().slice(0, 20) || 'Level 1',
      vehicleType: VEHICLE_TYPES.includes(input.vehicleType) ? input.vehicleType : 'Car',
      status: 'available',
      currentVehicleId: null,
      currentTransactionId: null,
      reservedFor: null,
      isDemo: false,
      updatedAt: new Date().toISOString(),
    };
    this.state.parkingSlots.push(slot);
    this.persist();
    return slot;
  }

  // ---- Entry & Allocation ----
  public findAvailableSlot(vehicleType: VehicleType, allowFallback = false): ParkingSlot | undefined {
    const exactMatch = this.state.parkingSlots.find(
      (s) => s.status === 'available' && s.vehicleType === vehicleType
    );
    if (exactMatch) return exactMatch;
    if (allowFallback) {
      return this.state.parkingSlots.find((s) => s.status === 'available');
    }
    return undefined;
  }

  public recordEntry(input: {
    registrationNumber: string;
    slotId?: string;
    notes?: string;
    entryTime?: string;
    isDemo?: boolean;
  }): { transaction: ParkingTransaction; entry: ParkingEntry; slot: ParkingSlot } {
    const vehicle = this.getVehicleByPlate(input.registrationNumber);
    if (!vehicle) {
      throw new Error(`Vehicle ${normalizePlate(input.registrationNumber)} is not registered. Please register it first.`);
    }

    const activeExisting = this.state.parkingTransactions.find(
      (t) => t.vehicleId === vehicle.id && t.status === 'active'
    );
    if (activeExisting) {
      throw new Error(`${vehicle.registrationNumber} is already parked in slot ${activeExisting.slotNumber}.`);
    }

    let slot: ParkingSlot | undefined;
    let entryMethod: 'auto' | 'manual' = 'auto';

    if (input.slotId) {
      slot = this.getSlotById(input.slotId);
      if (!slot) throw new Error('Selected parking slot does not exist.');
      if (slot.status === 'occupied') {
        throw new Error(`Slot ${slot.slotNumber} is already occupied.`);
      }
      if (slot.status === 'reserved') {
        throw new Error(`Slot ${slot.slotNumber} is reserved${slot.reservedFor ? ` for ${slot.reservedFor}` : ''}. Release the reservation first.`);
      }
      entryMethod = 'manual';
    } else {
      slot = this.findAvailableSlot(vehicle.vehicleType, true);
      if (!slot) {
        throw new Error('Parking facility is at full capacity. No available slots.');
      }
    }

    const entryTime = input.entryTime || new Date().toISOString();
    const rate = this.getRate(vehicle.vehicleType);
    const txId = crypto.randomUUID();
    const isDemo = input.isDemo !== undefined ? input.isDemo : vehicle.isDemo;

    const transaction: ParkingTransaction = {
      id: txId,
      ticketCode: this.nextTicketCode(),
      vehicleId: vehicle.id,
      registrationNumber: vehicle.registrationNumber,
      ownerName: vehicle.ownerName,
      vehicleType: vehicle.vehicleType,
      model: vehicle.model,
      slotId: slot.id,
      slotNumber: slot.slotNumber,
      entryTime,
      exitTime: null,
      durationMinutes: 1,
      hourlyRate: rate.hourlyRate,
      totalAmount: rate.hourlyRate * rate.minimumChargeHours,
      status: 'active',
      paymentStatus: 'pending',
      paymentMethod: null,
      isDemo,
      createdAt: entryTime,
    };

    const entry: ParkingEntry = {
      id: crypto.randomUUID(),
      transactionId: txId,
      vehicleId: vehicle.id,
      registrationNumber: vehicle.registrationNumber,
      slotId: slot.id,
      slotNumber: slot.slotNumber,
      entryTime,
      entryMethod,
      notes: (input.notes || '').trim().slice(0, 140),
      isDemo,
    };

    slot.status = 'occupied';
    slot.currentVehicleId = vehicle.id;
    slot.currentTransactionId = txId;
    slot.isDemo = isDemo;
    slot.updatedAt = entryTime;

    this.state.parkingTransactions.push(transaction);
    this.state.parkingEntries.push(entry);
    this.persist();

    return { transaction, entry, slot };
  }

  public reassignSlot(transactionId: string, newSlotId: string): { transaction: ParkingTransaction; slot: ParkingSlot } {
    const tx = this.state.parkingTransactions.find((t) => t.id === transactionId && t.status === 'active');
    if (!tx) throw new Error('Active parking session not found.');
    const oldSlot = this.getSlotById(tx.slotId);
    const newSlot = this.getSlotById(newSlotId);
    if (!newSlot) throw new Error('Target parking slot not found.');
    if (newSlot.id === tx.slotId) return { transaction: tx, slot: newSlot };
    if (newSlot.status !== 'available') {
      throw new Error(`Slot ${newSlot.slotNumber} is currently ${newSlot.status}. Select an available slot.`);
    }

    const now = new Date().toISOString();
    if (oldSlot) {
      oldSlot.status = 'available';
      oldSlot.currentVehicleId = null;
      oldSlot.currentTransactionId = null;
      oldSlot.isDemo = false;
      oldSlot.updatedAt = now;
    }

    newSlot.status = 'occupied';
    newSlot.currentVehicleId = tx.vehicleId;
    newSlot.currentTransactionId = tx.id;
    newSlot.isDemo = tx.isDemo;
    newSlot.updatedAt = now;

    tx.slotId = newSlot.id;
    tx.slotNumber = newSlot.slotNumber;

    const entryRec = this.state.parkingEntries.find((e) => e.transactionId === tx.id);
    if (entryRec) {
      entryRec.slotId = newSlot.id;
      entryRec.slotNumber = newSlot.slotNumber;
      entryRec.entryMethod = 'manual';
    }

    this.persist();
    return { transaction: tx, slot: newSlot };
  }

  // ---- Exit & Payment ----
  public previewExit(registrationNumber: string): {
    transaction: ParkingTransaction;
    vehicle: Vehicle | undefined;
    slot: ParkingSlot | undefined;
    durationMinutes: number;
    billableMinutes: number;
    hourlyRate: number;
    totalAmount: number;
    billingMode: BillingMode;
    previewExitTime: string;
  } {
    const plate = normalizePlate(registrationNumber);
    const tx = this.state.parkingTransactions.find(
      (t) => t.registrationNumber === plate && t.status === 'active'
    );
    if (!tx) {
      throw new Error(`No active parking record found for ${plate}.`);
    }
    const rate = this.getRate(tx.vehicleType);
    const previewExitTime = new Date().toISOString();
    const durationMinutes = calculateDurationMinutes(tx.entryTime, previewExitTime);
    const { billableMinutes, totalAmount } = calculateFee(durationMinutes, rate);
    return {
      transaction: tx,
      vehicle: this.getVehicleById(tx.vehicleId),
      slot: this.getSlotById(tx.slotId),
      durationMinutes,
      billableMinutes,
      hourlyRate: rate.hourlyRate,
      totalAmount,
      billingMode: rate.billingMode,
      previewExitTime,
    };
  }

  public recordExit(input: {
    registrationNumber: string;
    paymentMethod?: PaymentMethod;
    exitTime?: string;
  }): { transaction: ParkingTransaction; exit: ParkingExit; payment: PaymentRecord; slot: ParkingSlot | undefined } {
    const plate = normalizePlate(input.registrationNumber);
    const tx = this.state.parkingTransactions.find(
      (t) => t.registrationNumber === plate && t.status === 'active'
    );
    if (!tx) {
      throw new Error(`Cannot exit ${plate}: no active parking session exists.`);
    }

    const exitTime = input.exitTime || new Date().toISOString();
    const rate = this.getRate(tx.vehicleType);
    const durationMinutes = calculateDurationMinutes(tx.entryTime, exitTime);
    const { totalAmount } = calculateFee(durationMinutes, rate);
    const method: PaymentMethod = input.paymentMethod && ['cash', 'card', 'digital'].includes(input.paymentMethod)
      ? input.paymentMethod
      : 'cash';

    tx.exitTime = exitTime;
    tx.durationMinutes = durationMinutes;
    tx.hourlyRate = rate.hourlyRate;
    tx.totalAmount = totalAmount;
    tx.status = 'completed';
    tx.paymentStatus = 'paid';
    tx.paymentMethod = method;

    const exit: ParkingExit = {
      id: crypto.randomUUID(),
      transactionId: tx.id,
      vehicleId: tx.vehicleId,
      registrationNumber: tx.registrationNumber,
      slotId: tx.slotId,
      slotNumber: tx.slotNumber,
      entryTime: tx.entryTime,
      exitTime,
      durationMinutes,
      hourlyRate: rate.hourlyRate,
      totalAmount,
      isDemo: tx.isDemo,
    };

    const payment: PaymentRecord = {
      id: crypto.randomUUID(),
      receiptNumber: this.nextReceiptNumber(),
      transactionId: tx.id,
      vehicleId: tx.vehicleId,
      registrationNumber: tx.registrationNumber,
      ownerName: tx.ownerName,
      vehicleType: tx.vehicleType,
      amount: totalAmount,
      hourlyRate: rate.hourlyRate,
      durationMinutes,
      paymentMethod: method,
      status: 'paid',
      paidAt: exitTime,
      isDemo: tx.isDemo,
    };

    const slot = this.getSlotById(tx.slotId);
    if (slot) {
      slot.status = 'available';
      slot.currentVehicleId = null;
      slot.currentTransactionId = null;
      slot.isDemo = false;
      slot.updatedAt = exitTime;
    }

    this.state.parkingExits.push(exit);
    this.state.payments.push(payment);
    this.persist();

    return { transaction: tx, exit, payment, slot };
  }

  // ---- Transactions & History ----
  public getTransactions(options: {
    scope?: DataScope;
    status?: 'all' | 'active' | 'completed';
    search?: string;
    vehicleId?: string;
    vehicleType?: string;
    limit?: number;
  } = {}): ParkingTransaction[] {
    const scope = options.scope ?? 'all';
    const q = (options.search || '').trim().toLowerCase();
    const list = this.state.parkingTransactions
      .filter((t) => {
        if (scope === 'real' && t.isDemo) return false;
        if (scope === 'demo' && !t.isDemo) return false;
        if (options.status && options.status !== 'all' && t.status !== options.status) return false;
        if (options.vehicleId && t.vehicleId !== options.vehicleId) return false;
        if (options.vehicleType && options.vehicleType !== 'all' && t.vehicleType !== options.vehicleType) return false;
        if (q) {
          return (
            t.registrationNumber.toLowerCase().includes(q) ||
            t.ownerName.toLowerCase().includes(q) ||
            t.slotNumber.toLowerCase().includes(q) ||
            t.ticketCode.toLowerCase().includes(q) ||
            t.model.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .map((t) => {
        if (t.status === 'active') {
          const rate = this.getRate(t.vehicleType);
          const durationMinutes = calculateDurationMinutes(t.entryTime);
          const { totalAmount } = calculateFee(durationMinutes, rate);
          return { ...t, durationMinutes, hourlyRate: rate.hourlyRate, totalAmount };
        }
        return t;
      })
      .sort((a, b) => Date.parse(b.entryTime) - Date.parse(a.entryTime));

    return options.limit ? list.slice(0, options.limit) : list;
  }

  public getPayments(scope: DataScope = 'all', limit = 200): PaymentRecord[] {
    return this.state.payments
      .filter((p) => {
        if (scope === 'real' && p.isDemo) return false;
        if (scope === 'demo' && !p.isDemo) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt))
      .slice(0, limit);
  }

  // ---- Dashboard Analytics ----
  public getDashboardStats(scope: DataScope = 'all'): DashboardStats {
    const now = new Date();
    const vehicles = this.state.vehicles.filter((v) =>
      scope === 'real' ? !v.isDemo : scope === 'demo' ? v.isDemo : true
    );
    const txs = this.state.parkingTransactions.filter((t) =>
      scope === 'real' ? !t.isDemo : scope === 'demo' ? t.isDemo : true
    );
    const payments = this.state.payments.filter((p) =>
      scope === 'real' ? !p.isDemo : scope === 'demo' ? p.isDemo : true
    );

    const activeTxs = txs.filter((t) => t.status === 'active');
    const totalParkingSlots = this.state.parkingSlots.length;
    const occupiedParkingSlots = this.state.parkingSlots.filter((s) => s.status === 'occupied').length;
    const reservedParkingSlots = this.state.parkingSlots.filter((s) => s.status === 'reserved').length;
    const availableParkingSlots = this.state.parkingSlots.filter((s) => s.status === 'available').length;

    const totalEntriesToday = this.state.parkingEntries.filter(
      (e) => (scope === 'real' ? !e.isDemo : scope === 'demo' ? e.isDemo : true) && isSameDay(e.entryTime, now)
    ).length;
    const totalExitsToday = this.state.parkingExits.filter(
      (e) => (scope === 'real' ? !e.isDemo : scope === 'demo' ? e.isDemo : true) && isSameDay(e.exitTime, now)
    ).length;
    const todaysRevenue = payments
      .filter((p) => isSameDay(p.paidAt, now))
      .reduce((acc, p) => acc + p.amount, 0);
    const totalRevenueAllTime = payments.reduce((acc, p) => acc + p.amount, 0);

    // 14-day revenue & entry/exit trend
    const dailyRevenueSeries: DashboardStats['dailyRevenueSeries'] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dk = dateKey(d);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const rev = payments
        .filter((p) => dateKey(new Date(p.paidAt)) === dk)
        .reduce((s, p) => s + p.amount, 0);
      const entries = this.state.parkingEntries.filter(
        (e) => (scope === 'real' ? !e.isDemo : scope === 'demo' ? e.isDemo : true) && dateKey(new Date(e.entryTime)) === dk
      ).length;
      const exits = this.state.parkingExits.filter(
        (e) => (scope === 'real' ? !e.isDemo : scope === 'demo' ? e.isDemo : true) && dateKey(new Date(e.exitTime)) === dk
      ).length;
      dailyRevenueSeries.push({ date: dk, label, revenue: rev, entries, exits });
    }

    // Today's hourly entry/exit activity (8 blocks of 3 hours or 06:00 - 23:00)
    const entryExitHourlySeries: DashboardStats['entryExitHourlySeries'] = [];
    for (let h = 0; h < 24; h += 2) {
      const label = `${String(h).padStart(2, '0')}:00`;
      const entries = this.state.parkingEntries.filter((e) => {
        if (scope === 'real' && e.isDemo) return false;
        if (scope === 'demo' && !e.isDemo) return false;
        const ed = new Date(e.entryTime);
        return isSameDay(e.entryTime, now) && ed.getHours() >= h && ed.getHours() < h + 2;
      }).length;
      const exits = this.state.parkingExits.filter((e) => {
        if (scope === 'real' && e.isDemo) return false;
        if (scope === 'demo' && !e.isDemo) return false;
        const ed = new Date(e.exitTime);
        return isSameDay(e.exitTime, now) && ed.getHours() >= h && ed.getHours() < h + 2;
      }).length;
      entryExitHourlySeries.push({ hour: label, entries, exits });
    }

    const vehicleCategorySeries = VEHICLE_TYPES.map((type) => ({
      name: type,
      registered: vehicles.filter((v) => v.vehicleType === type).length,
      parked: activeTxs.filter((t) => t.vehicleType === type).length,
      revenue: payments.filter((p) => p.vehicleType === type).reduce((s, p) => s + p.amount, 0),
    }));

    return {
      totalRegisteredVehicles: vehicles.length,
      totalCars: vehicles.filter((v) => v.vehicleType === 'Car').length,
      totalBikes: vehicles.filter((v) => v.vehicleType === 'Bike').length,
      totalSuvs: vehicles.filter((v) => v.vehicleType === 'SUV').length,
      totalVans: vehicles.filter((v) => v.vehicleType === 'Van').length,
      totalParkingSlots,
      availableParkingSlots,
      occupiedParkingSlots,
      reservedParkingSlots,
      vehiclesCurrentlyInside: activeTxs.length,
      totalEntriesToday,
      totalExitsToday,
      todaysRevenue,
      totalRevenueAllTime,
      occupancyRate: totalParkingSlots > 0 ? Math.round((occupiedParkingSlots / totalParkingSlots) * 100) : 0,
      demoVehicleCount: this.state.vehicles.filter((v) => v.isDemo).length,
      realVehicleCount: this.state.vehicles.filter((v) => !v.isDemo).length,
      dailyRevenueSeries,
      entryExitHourlySeries,
      vehicleCategorySeries,
      slotOccupancySeries: [
        { name: 'Available', value: availableParkingSlots, status: 'available' },
        { name: 'Occupied', value: occupiedParkingSlots, status: 'occupied' },
        { name: 'Reserved', value: reservedParkingSlots, status: 'reserved' },
      ],
    };
  }

  // ---- Revenue Reports ----
  public getRevenueReport(period: 'daily' | 'weekly' | 'monthly', scope: DataScope = 'all', anchorDateStr?: string): RevenueReport {
    const anchor = anchorDateStr ? new Date(`${anchorDateStr}T12:00:00`) : new Date();
    const validAnchor = Number.isNaN(anchor.getTime()) ? new Date() : anchor;

    let start: Date;
    let end: Date;
    let dateLabel: string;

    if (period === 'daily') {
      start = new Date(validAnchor);
      start.setHours(0, 0, 0, 0);
      end = new Date(validAnchor);
      end.setHours(23, 59, 59, 999);
      dateLabel = validAnchor.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });
    } else if (period === 'weekly') {
      end = new Date(validAnchor);
      end.setHours(23, 59, 59, 999);
      start = new Date(validAnchor);
      start.setDate(validAnchor.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      dateLabel = `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    } else {
      end = new Date(validAnchor);
      end.setHours(23, 59, 59, 999);
      start = new Date(validAnchor);
      start.setDate(validAnchor.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      dateLabel = `Last 30 Days (${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})`;
    }

    const startMs = start.getTime();
    const endMs = end.getTime();

    const scopedFilter = (item: { isDemo: boolean }) =>
      scope === 'real' ? !item.isDemo : scope === 'demo' ? item.isDemo : true;

    const payments = this.state.payments
      .filter((p) => {
        if (!scopedFilter(p)) return false;
        const ms = Date.parse(p.paidAt);
        return ms >= startMs && ms <= endMs;
      })
      .sort((a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt));

    const transactions = this.getTransactions({ scope })
      .filter((t) => {
        const entryMs = Date.parse(t.entryTime);
        const exitMs = t.exitTime ? Date.parse(t.exitTime) : entryMs;
        return (entryMs >= startMs && entryMs <= endMs) || (exitMs >= startMs && exitMs <= endMs);
      });

    const totalEntries = this.state.parkingEntries.filter((e) => {
      if (!scopedFilter(e)) return false;
      const ms = Date.parse(e.entryTime);
      return ms >= startMs && ms <= endMs;
    }).length;

    const totalExits = this.state.parkingExits.filter((e) => {
      if (!scopedFilter(e)) return false;
      const ms = Date.parse(e.exitTime);
      return ms >= startMs && ms <= endMs;
    }).length;

    const currentlyParked = this.state.parkingTransactions.filter(
      (t) => scopedFilter(t) && t.status === 'active'
    ).length;

    const totalRevenue = payments.reduce((sum, p) => sum + p.amount, 0);
    const averageDurationMinutes = payments.length > 0
      ? Math.round(payments.reduce((s, p) => s + p.durationMinutes, 0) / payments.length)
      : 0;
    const averageFee = payments.length > 0 ? Math.round(totalRevenue / payments.length) : 0;

    const byVehicleType = VEHICLE_TYPES.map((vt) => {
      const vtPayments = payments.filter((p) => p.vehicleType === vt);
      const rev = vtPayments.reduce((s, p) => s + p.amount, 0);
      return {
        vehicleType: vt,
        count: vtPayments.length,
        revenue: rev,
        avgFee: vtPayments.length > 0 ? Math.round(rev / vtPayments.length) : 0,
      };
    });

    const chartSeries: RevenueReport['chartSeries'] = [];
    if (period === 'daily') {
      for (let h = 0; h < 24; h += 2) {
        const label = `${String(h).padStart(2, '0')}:00`;
        const bucket = payments.filter((p) => {
          const hr = new Date(p.paidAt).getHours();
          return hr >= h && hr < h + 2;
        });
        chartSeries.push({
          label,
          revenue: bucket.reduce((s, p) => s + p.amount, 0),
          transactions: bucket.length,
        });
      }
    } else {
      const days = period === 'weekly' ? 7 : 30;
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(end);
        d.setDate(end.getDate() - i);
        const dk = dateKey(d);
        const bucket = payments.filter((p) => dateKey(new Date(p.paidAt)) === dk);
        chartSeries.push({
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          revenue: bucket.reduce((s, p) => s + p.amount, 0),
          transactions: bucket.length,
        });
      }
    }

    return {
      period,
      scope,
      dateLabel,
      totalRevenue,
      totalEntries,
      totalExits,
      currentlyParked,
      averageDurationMinutes,
      averageFee,
      byVehicleType,
      chartSeries,
      transactions,
      payments,
    };
  }

  // ---- Demo Data Seeding & Reset ----
  public seedDemoData(targetVehicleCount = 42): { seededVehicles: number; seededTransactions: number } {
    // Clear existing demo records first while preserving real records untouched
    this.clearDemoData(false);

    const existingPlates = new Set(this.state.vehicles.map((v) => v.registrationNumber));
    const weightedTypes: VehicleType[] = [
      'Car', 'Car', 'Car', 'Car', 'Car',
      'Bike', 'Bike', 'Bike',
      'SUV', 'SUV',
      'Van',
    ];

    const demoVehicles: Vehicle[] = [];
    const now = Date.now();

    for (let i = 0; i < targetVehicleCount; i++) {
      const plate = generateRandomPlate(existingPlates);
      existingPlates.add(plate);
      const { ownerName, contactNumber } = generateRandomOwner();
      const vType = randomItem(weightedTypes);
      const createdAt = new Date(now - randomInt(5, 45) * 86400000).toISOString();
      const v: Vehicle = {
        id: crypto.randomUUID(),
        vehicleCode: this.nextVehicleCode(),
        registrationNumber: plate,
        ownerName,
        contactNumber,
        vehicleType: vType,
        model: randomItem(MODELS_BY_TYPE[vType]),
        color: randomItem(COLORS),
        isDemo: true,
        createdAt,
        updatedAt: createdAt,
      };
      this.state.vehicles.push(v);
      demoVehicles.push(v);
    }

    // Reserve 3 available slots for realism if none are reserved
    const currentlyReserved = this.state.parkingSlots.filter((s) => s.status === 'reserved').length;
    if (currentlyReserved < 3) {
      const reserveTargets = ['A-19', 'A-20', 'C-08'];
      const holders = ['Executive Guest', 'Staff Permit', 'Accessible Bay'];
      reserveTargets.forEach((slotNo, idx) => {
        const s = this.state.parkingSlots.find((sl) => sl.slotNumber === slotNo && sl.status === 'available');
        if (s) {
          s.status = 'reserved';
          s.reservedFor = holders[idx];
          s.updatedAt = new Date(now).toISOString();
        }
      });
    }

    // Generate 85 realistic completed transactions over the last 30 days (with higher density today & this week)
    let seededTxCount = 0;
    const methods: PaymentMethod[] = ['cash', 'cash', 'card', 'digital'];
    for (let i = 0; i < 85; i++) {
      const v = randomItem(demoVehicles);
      const rate = this.getRate(v.vehicleType);
      const dayOffset = i < 14 ? 0 : i < 36 ? randomInt(1, 6) : randomInt(7, 29);
      const exitDate = new Date(now - dayOffset * 86400000);
      if (dayOffset === 0) {
        const maxHour = Math.max(1, new Date(now).getHours());
        exitDate.setHours(randomInt(0, maxHour), randomInt(0, 55), 0, 0);
        if (exitDate.getTime() > now) exitDate.setTime(now - randomInt(5, 45) * 60000);
      } else {
        exitDate.setHours(randomInt(8, 22), randomInt(0, 59), 0, 0);
      }

      const durationMinutes = randomInt(35, 340);
      const entryDate = new Date(exitDate.getTime() - durationMinutes * 60000);
      const { totalAmount } = calculateFee(durationMinutes, rate);
      const slotPool = this.state.parkingSlots.filter((s) => s.vehicleType === v.vehicleType);
      const chosenSlot = randomItem(slotPool.length ? slotPool : this.state.parkingSlots);
      const method = randomItem(methods);

      const txId = crypto.randomUUID();
      const tx: ParkingTransaction = {
        id: txId,
        ticketCode: this.nextTicketCode(),
        vehicleId: v.id,
        registrationNumber: v.registrationNumber,
        ownerName: v.ownerName,
        vehicleType: v.vehicleType,
        model: v.model,
        slotId: chosenSlot.id,
        slotNumber: chosenSlot.slotNumber,
        entryTime: entryDate.toISOString(),
        exitTime: exitDate.toISOString(),
        durationMinutes,
        hourlyRate: rate.hourlyRate,
        totalAmount,
        status: 'completed',
        paymentStatus: 'paid',
        paymentMethod: method,
        isDemo: true,
        createdAt: entryDate.toISOString(),
      };

      this.state.parkingTransactions.push(tx);
      this.state.parkingEntries.push({
        id: crypto.randomUUID(),
        transactionId: txId,
        vehicleId: v.id,
        registrationNumber: v.registrationNumber,
        slotId: chosenSlot.id,
        slotNumber: chosenSlot.slotNumber,
        entryTime: entryDate.toISOString(),
        entryMethod: 'auto',
        notes: 'Demo historical record',
        isDemo: true,
      });
      this.state.parkingExits.push({
        id: crypto.randomUUID(),
        transactionId: txId,
        vehicleId: v.id,
        registrationNumber: v.registrationNumber,
        slotId: chosenSlot.id,
        slotNumber: chosenSlot.slotNumber,
        entryTime: entryDate.toISOString(),
        exitTime: exitDate.toISOString(),
        durationMinutes,
        hourlyRate: rate.hourlyRate,
        totalAmount,
        isDemo: true,
      });
      this.state.payments.push({
        id: crypto.randomUUID(),
        receiptNumber: this.nextReceiptNumber(),
        transactionId: txId,
        vehicleId: v.id,
        registrationNumber: v.registrationNumber,
        ownerName: v.ownerName,
        vehicleType: v.vehicleType,
        amount: totalAmount,
        hourlyRate: rate.hourlyRate,
        durationMinutes,
        paymentMethod: method,
        status: 'paid',
        paidAt: exitDate.toISOString(),
        isDemo: true,
      });
      seededTxCount += 1;
    }

    // Park 18 demo vehicles right now across available slots with realistic elapsed times
    const parkCount = Math.min(18, this.state.parkingSlots.filter((s) => s.status === 'available').length);
    const shuffledDemo = [...demoVehicles].sort(() => Math.random() - 0.5);
    let parkedSoFar = 0;
    for (const v of shuffledDemo) {
      if (parkedSoFar >= parkCount) break;
      const slot = this.findAvailableSlot(v.vehicleType, false);
      if (!slot) continue;
      const entryIso = new Date(now - randomInt(18, 280) * 60000).toISOString();
      this.recordEntry({
        registrationNumber: v.registrationNumber,
        slotId: slot.id,
        entryTime: entryIso,
        notes: 'Demo parked vehicle',
        isDemo: true,
      });
      parkedSoFar += 1;
      seededTxCount += 1;
    }

    this.persist();
    return { seededVehicles: demoVehicles.length, seededTransactions: seededTxCount };
  }

  public clearDemoData(shouldPersist = true): { removedVehicles: number } {
    const demoVehicleCount = this.state.vehicles.filter((v) => v.isDemo).length;
    const demoTxIds = new Set(this.state.parkingTransactions.filter((t) => t.isDemo).map((t) => t.id));

    // Free only slots occupied by demo transactions
    for (const slot of this.state.parkingSlots) {
      if (slot.currentTransactionId && demoTxIds.has(slot.currentTransactionId)) {
        slot.status = 'available';
        slot.currentVehicleId = null;
        slot.currentTransactionId = null;
        slot.isDemo = false;
        slot.updatedAt = new Date().toISOString();
      }
    }

    this.state.vehicles = this.state.vehicles.filter((v) => !v.isDemo);
    this.state.parkingTransactions = this.state.parkingTransactions.filter((t) => !t.isDemo);
    this.state.parkingEntries = this.state.parkingEntries.filter((e) => !e.isDemo);
    this.state.parkingExits = this.state.parkingExits.filter((e) => !e.isDemo);
    this.state.payments = this.state.payments.filter((p) => !p.isDemo);

    if (shouldPersist) {
      this.persist();
    }
    return { removedVehicles: demoVehicleCount };
  }

  // ---- Simulation Helper ----
  public getDemoVehiclesAvailableForEntry(): Vehicle[] {
    const activeIds = new Set(
      this.state.parkingTransactions.filter((t) => t.status === 'active').map((t) => t.vehicleId)
    );
    return this.state.vehicles.filter((v) => v.isDemo && !activeIds.has(v.id));
  }

  public getActiveDemoTransactions(): ParkingTransaction[] {
    return this.state.parkingTransactions.filter((t) => t.isDemo && t.status === 'active');
  }
}

export const parkingDb = new ParkingDatabase();
