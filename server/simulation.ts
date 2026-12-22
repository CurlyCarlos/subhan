import crypto from 'node:crypto';
import type { PaymentMethod, SimulationEvent, SimulationStatus } from '../shared/types.ts';
import { parkingDb } from './db.ts';

class ParkingSimulation {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private intervalMs = 3500;
  private eventsGenerated = 0;
  private lastEventAt: string | null = null;
  private recentEvents: SimulationEvent[] = [];

  public getStatus(): SimulationStatus {
    return {
      running: this.running,
      intervalMs: this.intervalMs,
      eventsGenerated: this.eventsGenerated,
      lastEventAt: this.lastEventAt,
      recentEvents: this.recentEvents.slice(0, 12),
    };
  }

  public start(intervalMs?: number): SimulationStatus {
    if (intervalMs && Number.isFinite(intervalMs)) {
      this.intervalMs = Math.max(1500, Math.min(15000, Math.round(intervalMs)));
    }
    if (this.running) {
      return this.getStatus();
    }
    // Ensure there are demo vehicles to simulate with
    if (parkingDb.getVehicles('demo').length === 0) {
      parkingDb.seedDemoData(40);
    }
    this.running = true;
    this.timer = setInterval(() => {
      this.tick();
    }, this.intervalMs);
    // Run one tick quickly so the operator immediately sees live movement
    this.tick();
    return this.getStatus();
  }

  public stop(): SimulationStatus {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    return this.getStatus();
  }

  private pushEvent(event: SimulationEvent): void {
    this.eventsGenerated += 1;
    this.lastEventAt = event.timestamp;
    this.recentEvents = [event, ...this.recentEvents].slice(0, 20);
  }

  public tick(): SimulationEvent | null {
    try {
      const slots = parkingDb.getSlots();
      const totalCapacity = slots.length;
      const occupiedCount = slots.filter((s) => s.status === 'occupied').length;
      const availableCount = slots.filter((s) => s.status === 'available').length;
      const activeDemo = parkingDb.getActiveDemoTransactions();
      const readyDemo = parkingDb.getDemoVehiclesAvailableForEntry();
      const occupancyRatio = totalCapacity > 0 ? occupiedCount / totalCapacity : 0;

      // Determine action while never exceeding capacity or starving facility
      let action: 'entry' | 'exit';
      if (availableCount === 0 || readyDemo.length === 0) {
        action = 'exit';
      } else if (activeDemo.length === 0) {
        action = 'entry';
      } else if (occupancyRatio >= 0.78) {
        action = Math.random() < 0.75 ? 'exit' : 'entry';
      } else if (occupancyRatio <= 0.25) {
        action = Math.random() < 0.75 ? 'entry' : 'exit';
      } else {
        action = Math.random() < 0.52 ? 'entry' : 'exit';
      }

      if (action === 'entry' && readyDemo.length > 0 && availableCount > 0) {
        const chosenVehicle = readyDemo[Math.floor(Math.random() * readyDemo.length)];
        const exactSlot = parkingDb.findAvailableSlot(chosenVehicle.vehicleType, false);
        const fallbackSlot = exactSlot ?? parkingDb.findAvailableSlot(chosenVehicle.vehicleType, true);
        if (!fallbackSlot) return null;
        const result = parkingDb.recordEntry({
          registrationNumber: chosenVehicle.registrationNumber,
          slotId: fallbackSlot.id,
          notes: 'Automated live simulation entry',
          isDemo: true,
        });
        const ev: SimulationEvent = {
          id: crypto.randomUUID(),
          type: 'entry',
          registrationNumber: result.transaction.registrationNumber,
          vehicleType: result.transaction.vehicleType,
          slotNumber: result.slot.slotNumber,
          timestamp: new Date().toISOString(),
          message: `${result.transaction.registrationNumber} (${result.transaction.vehicleType}) entered slot ${result.slot.slotNumber}`,
        };
        this.pushEvent(ev);
        return ev;
      }

      if (activeDemo.length > 0) {
        const chosenTx = activeDemo[Math.floor(Math.random() * activeDemo.length)];
        const methods: PaymentMethod[] = ['cash', 'card', 'digital'];
        const method = methods[Math.floor(Math.random() * methods.length)];
        const result = parkingDb.recordExit({
          registrationNumber: chosenTx.registrationNumber,
          paymentMethod: method,
        });
        const ev: SimulationEvent = {
          id: crypto.randomUUID(),
          type: 'exit',
          registrationNumber: result.transaction.registrationNumber,
          vehicleType: result.transaction.vehicleType,
          slotNumber: result.transaction.slotNumber,
          amount: result.payment.amount,
          durationMinutes: result.exit.durationMinutes,
          timestamp: new Date().toISOString(),
          message: `${result.transaction.registrationNumber} exited ${result.transaction.slotNumber} · Rs. ${result.payment.amount.toLocaleString()} paid`,
        };
        this.pushEvent(ev);
        return ev;
      }

      return null;
    } catch (error) {
      console.error('Simulation tick skipped:', error instanceof Error ? error.message : error);
      return null;
    }
  }
}

export const simulation = new ParkingSimulation();
