export type VehicleType = 'Car' | 'Bike' | 'SUV' | 'Van';

export type SlotStatus = 'available' | 'occupied' | 'reserved';

export type DataScope = 'all' | 'real' | 'demo';

export type PaymentMethod = 'cash' | 'card' | 'digital';

export type BillingMode = 'pro_rata' | 'hourly_ceiling';

export interface Administrator {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'operator';
  passwordHash: string;
  createdAt: string;
}

export interface SafeAdministrator {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'operator';
  createdAt: string;
}

export interface RateSetting {
  vehicleType: VehicleType;
  hourlyRate: number;
  minimumChargeHours: number;
  billingMode: BillingMode;
  updatedAt: string;
}

export interface ParkingSlot {
  id: string;
  slotNumber: string;
  zone: string;
  floor: string;
  vehicleType: VehicleType;
  status: SlotStatus;
  currentVehicleId: string | null;
  currentTransactionId: string | null;
  reservedFor: string | null;
  isDemo: boolean;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  vehicleCode: string;
  registrationNumber: string;
  ownerName: string;
  contactNumber: string;
  vehicleType: VehicleType;
  model: string;
  color: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ParkingEntry {
  id: string;
  transactionId: string;
  vehicleId: string;
  registrationNumber: string;
  slotId: string;
  slotNumber: string;
  entryTime: string;
  entryMethod: 'auto' | 'manual';
  notes: string;
  isDemo: boolean;
}

export interface ParkingExit {
  id: string;
  transactionId: string;
  vehicleId: string;
  registrationNumber: string;
  slotId: string;
  slotNumber: string;
  entryTime: string;
  exitTime: string;
  durationMinutes: number;
  hourlyRate: number;
  totalAmount: number;
  isDemo: boolean;
}

export interface ParkingTransaction {
  id: string;
  ticketCode: string;
  vehicleId: string;
  registrationNumber: string;
  ownerName: string;
  vehicleType: VehicleType;
  model: string;
  slotId: string;
  slotNumber: string;
  entryTime: string;
  exitTime: string | null;
  durationMinutes: number;
  hourlyRate: number;
  totalAmount: number;
  status: 'active' | 'completed';
  paymentStatus: 'pending' | 'paid';
  paymentMethod: PaymentMethod | null;
  isDemo: boolean;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  receiptNumber: string;
  transactionId: string;
  vehicleId: string;
  registrationNumber: string;
  ownerName: string;
  vehicleType: VehicleType;
  amount: number;
  hourlyRate: number;
  durationMinutes: number;
  paymentMethod: PaymentMethod;
  status: 'paid' | 'refunded';
  paidAt: string;
  isDemo: boolean;
}

export interface SimulationEvent {
  id: string;
  type: 'entry' | 'exit';
  registrationNumber: string;
  vehicleType: VehicleType;
  slotNumber: string;
  amount?: number;
  durationMinutes?: number;
  timestamp: string;
  message: string;
}

export interface SimulationStatus {
  running: boolean;
  intervalMs: number;
  eventsGenerated: number;
  lastEventAt: string | null;
  recentEvents: SimulationEvent[];
}

export interface DashboardStats {
  totalRegisteredVehicles: number;
  totalCars: number;
  totalBikes: number;
  totalSuvs: number;
  totalVans: number;
  totalParkingSlots: number;
  availableParkingSlots: number;
  occupiedParkingSlots: number;
  reservedParkingSlots: number;
  vehiclesCurrentlyInside: number;
  totalEntriesToday: number;
  totalExitsToday: number;
  todaysRevenue: number;
  totalRevenueAllTime: number;
  occupancyRate: number;
  demoVehicleCount: number;
  realVehicleCount: number;
  dailyRevenueSeries: Array<{
    date: string;
    label: string;
    revenue: number;
    entries: number;
    exits: number;
  }>;
  entryExitHourlySeries: Array<{
    hour: string;
    entries: number;
    exits: number;
  }>;
  vehicleCategorySeries: Array<{
    name: VehicleType;
    registered: number;
    parked: number;
    revenue: number;
  }>;
  slotOccupancySeries: Array<{
    name: string;
    value: number;
    status: SlotStatus;
  }>;
}

export interface RevenueReport {
  period: 'daily' | 'weekly' | 'monthly';
  scope: DataScope;
  dateLabel: string;
  totalRevenue: number;
  totalEntries: number;
  totalExits: number;
  currentlyParked: number;
  averageDurationMinutes: number;
  averageFee: number;
  byVehicleType: Array<{
    vehicleType: VehicleType;
    count: number;
    revenue: number;
    avgFee: number;
  }>;
  chartSeries: Array<{
    label: string;
    revenue: number;
    transactions: number;
  }>;
  transactions: ParkingTransaction[];
  payments: PaymentRecord[];
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  passcodeConfigured: boolean;
  adminCount: number;
}
