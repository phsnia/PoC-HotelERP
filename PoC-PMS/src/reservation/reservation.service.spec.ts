import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IPricingService } from '../pricing/pricing.interface.js';
import type { IPrismaService } from '../prisma/db.interface.js';
import { ReservationService } from './reservation.service.js';

// ---- minimal mocks typed via interfaces ----
const mockQuery = vi.fn();
const prisma = { pool: { query: mockQuery } } as unknown as IPrismaService;
const pricing: IPricingService = { calcNightlyRate: vi.fn(), loadRules: vi.fn() };

// Fake rows returned by findById's 4 queries
const fakeReservation = {
  id: 'r1', customer_id: 'c1', full_name: 'A', phone: '0', code: 'C001', status: 'CONFIRMED',
};

describe('ReservationService', () => {
  let svc: ReservationService;

  beforeEach(() => {
    vi.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    svc = new ReservationService(prisma as any, pricing as any);
  });

  // ---- cancel ----
  describe('cancel', () => {
    it('sets reservation_room.is_active = false', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ status: 'CONFIRMED' }] }) // SELECT status
        .mockResolvedValue({ rows: [fakeReservation] });            // UPDATE + findById queries

      await svc.cancel('r1', { cancel_reason: 'Guest cancelled' });

      const sqls = mockQuery.mock.calls.map((c) => c[0] as string);
      expect(sqls.some(s => /reservation_room/.test(s) && /is_active = false/.test(s))).toBe(true);
    });

    it('throws BadRequest when status is not CONFIRMED or PENDING', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ status: 'CHECKED_IN' }] });
      await expect(svc.cancel('r1', { cancel_reason: 'x' })).rejects.toThrow(BadRequestException);
    });

    it('throws NotFound when reservation missing', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });
      await expect(svc.cancel('r1', { cancel_reason: 'x' })).rejects.toThrow(NotFoundException);
    });
  });

  // ---- checkIn ----
  describe('checkIn', () => {
    it('throws when no rooms assigned', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ status: 'CONFIRMED' }] })
        .mockResolvedValueOnce({ rows: [] }); // empty room list
      await expect(svc.checkIn('r1')).rejects.toThrow(BadRequestException);
    });

    it('throws when a room is not AVAILABLE', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ status: 'CONFIRMED' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'room1', status: 'MAINTENANCE' }] });
      await expect(svc.checkIn('r1')).rejects.toThrow(BadRequestException);
    });

    it('proceeds and marks CHECKED_IN when rooms are AVAILABLE', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ status: 'CONFIRMED' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'room1', status: 'AVAILABLE' }] })
        .mockResolvedValue({ rows: [fakeReservation] });

      await svc.checkIn('r1');

      const sqls = mockQuery.mock.calls.map((c) => c[0] as string);
      expect(sqls.some(s => /CHECKED_IN/.test(s))).toBe(true);
    });
  });

  // ---- deleteServiceUsage ----
  describe('deleteServiceUsage', () => {
    it('passes void_reason to SQL', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ reservation_id: 'r1' }] }) // UPDATE service_usage
        .mockResolvedValue({ rows: [] });                             // UPDATE reservation

      await svc.deleteServiceUsage('su1', 'user1', 'Wrong item');

      const [sql, params] = mockQuery.mock.calls[0] as unknown as [string, unknown[]];
      expect(sql).toMatch(/void_reason/);
      expect(params).toContain('Wrong item');
    });

    it('throws NotFound when usage does not exist or already voided', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });
      await expect(svc.deleteServiceUsage('su1', 'user1', 'x')).rejects.toThrow(NotFoundException);
    });
  });
});
