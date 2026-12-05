import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module.js';

const ROOM_102 = '00000000-0000-0000-0005-000000000102'; // STD, AVAILABLE
const ROOM_103 = '00000000-0000-0000-0005-000000000103'; // STD, AVAILABLE (for move-room)
const CUSTOMER_1 = '00000000-0000-0000-0006-000000000001'; // Nguyễn Văn An
const SERVICE_BREAKFAST = '00000000-0000-0000-000a-000000000001';

let app: INestApplication<App>;
let pool: Pool;
let token: string;
let reservationId: string;
let invoiceId: string;
let serviceUsageId: string;

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = mod.createNestApplication();
  app.setGlobalPrefix('api/v1', { exclude: ['/health'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();

  pool = new Pool({ connectionString: process.env['DATABASE_URL'], client_encoding: 'UTF8' } as any);
  // Ensure test rooms are AVAILABLE
  await pool.query(`UPDATE room SET status = 'AVAILABLE' WHERE id IN ($1, $2)`, [ROOM_102, ROOM_103]);
});

afterAll(async () => {
  // Cleanup: remove test reservation and restore room status
  if (reservationId) {
    await pool.query(`DELETE FROM payment WHERE invoice_id IN (SELECT id FROM invoice WHERE reservation_id = $1)`, [reservationId]);
    await pool.query(`DELETE FROM invoice WHERE reservation_id = $1`, [reservationId]);
    await pool.query(`DELETE FROM service_usage WHERE reservation_id = $1`, [reservationId]);
    await pool.query(`DELETE FROM reservation_room WHERE reservation_id = $1`, [reservationId]);
    await pool.query(`DELETE FROM reservation WHERE id = $1`, [reservationId]);
  }
  await pool.query(`UPDATE room SET status = 'AVAILABLE' WHERE id IN ($1, $2)`, [ROOM_102, ROOM_103]);
  await pool.end();
  await app.close();
});

const api = () => request(app.getHttpServer());
const tomorrow = () => {
  const d = new Date(); d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0]!;
};
const dayAfter = (days: number) => {
  const d = new Date(); d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0]!;
};

describe('Reservation Lifecycle (e2e)', () => {

  // ─── 1. Login ──────────────────────────────────────────────
  it('POST /auth/login → get access token', async () => {
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123' })
      .expect(200);

    expect(res.body.access_token).toBeDefined();
    expect(res.body.user.roles).toContain('MANAGER');
    token = res.body.access_token;
  });

  // ─── 2. GET /auth/me ──────────────────────────────────────
  it('GET /auth/me → current user info', async () => {
    const res = await api()
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.username).toBe('admin');
    expect(res.body.roles).toContain('MANAGER');
  });

  // ─── 3. Create reservation ────────────────────────────────
  it('POST /reservations → create a 2-night reservation', async () => {
    const res = await api()
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customer_id: CUSTOMER_1,
        room_id: ROOM_102,
        check_in_date: tomorrow(),
        check_out_date: dayAfter(3),
        adult_count: 2,
      })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.status).toBe('CONFIRMED');
    expect(res.body.rooms.length).toBe(2); // 2 nights
    expect(res.body.invoices.length).toBe(1);
    expect(res.body.invoices[0].status).toBe('UNPAID');

    reservationId = res.body.id;
    invoiceId = res.body.invoices[0].id;
  });

  // ─── 4. List reservations (paginated) ─────────────────────
  it('GET /reservations → paginated response', async () => {
    const res = await api()
      .get('/api/v1/reservations?page=1&page_size=5')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.items).toBeInstanceOf(Array);
    expect(res.body.page).toBe(1);
    expect(res.body.page_size).toBe(5);
    expect(typeof res.body.total).toBe('number');
  });

  // ─── 5. Get reservation detail ────────────────────────────
  it('GET /reservations/:id → full detail with rooms, services, invoices', async () => {
    const res = await api()
      .get(`/api/v1/reservations/${reservationId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.rooms).toBeInstanceOf(Array);
    expect(res.body.services).toBeInstanceOf(Array);
    expect(res.body.invoices).toBeInstanceOf(Array);
    expect(Number(res.body.total_room_amount)).toBeGreaterThan(0);
  });

  // ─── 6. Add service usage ─────────────────────────────────
  it('POST /reservations/:id/services → add breakfast', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${reservationId}/services`)
      .set('Authorization', `Bearer ${token}`)
      .send({ service_id: SERVICE_BREAKFAST, quantity: 2 })
      .expect(201);

    expect(res.body.id).toBeDefined();
    serviceUsageId = res.body.id;
    expect(Number(res.body.quantity)).toBe(2);
  });

  // ─── 7. Void service usage ────────────────────────────────
  it('POST /service-usages/:id/void → void the breakfast', async () => {
    const res = await api()
      .post(`/api/v1/reservations/service-usages/${serviceUsageId!}/void`)
      .set('Authorization', `Bearer ${token}`)
      .send({ void_reason: 'Wrong item added' })
      .expect(201);

    expect(res.body.deleted).toBe(true);
  });

  // ─── 8. Add service again (for final total) ───────────────
  it('POST /reservations/:id/services → add breakfast again', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${reservationId}/services`)
      .set('Authorization', `Bearer ${token}`)
      .send({ service_id: SERVICE_BREAKFAST, quantity: 1 })
      .expect(201);

    serviceUsageId = res.body.id;
  });

  // ─── 9. Check-in ──────────────────────────────────────────
  it('POST /reservations/:id/check-in → status CHECKED_IN, room OCCUPIED', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${reservationId}/check-in`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('CHECKED_IN');

    // Verify room is now OCCUPIED
    const roomRes = await api()
      .get(`/api/v1/rooms/${ROOM_102}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(roomRes.body.status).toBe('OCCUPIED');
  });

  // ─── 10. Move room ────────────────────────────────────────
  it('POST /reservations/:id/move-room → switch to room 103', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${reservationId}/move-room`)
      .set('Authorization', `Bearer ${token}`)
      .send({ room_id: ROOM_103 })
      .expect(201);

    expect(res.body.rooms.some((r: any) => r.room_id === ROOM_103)).toBe(true);

    // Old room freed
    const oldRoom = await api()
      .get(`/api/v1/rooms/${ROOM_102}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(oldRoom.body.status).toBe('AVAILABLE');

    // New room occupied
    const newRoom = await api()
      .get(`/api/v1/rooms/${ROOM_103}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(newRoom.body.status).toBe('OCCUPIED');
  });

  // ─── 11. Record payment ───────────────────────────────────
  it('POST /invoices/:id/payments → pay the invoice', async () => {
    // First get invoice total
    const inv = await api()
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const res = await api()
      .post(`/api/v1/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        payment_method: 'CASH',
        amount: parseFloat(inv.body.total_amount),
      })
      .expect(201);

    expect(res.body.status).toBe('PAID');
  });

  // ─── 12. Check-out ────────────────────────────────────────
  it('POST /reservations/:id/check-out → status CHECKED_OUT, room CLEANING', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${reservationId}/check-out`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('CHECKED_OUT');

    // Room 103 should be CLEANING now
    const roomRes = await api()
      .get(`/api/v1/rooms/${ROOM_103}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(roomRes.body.status).toBe('CLEANING');
  });

  // ─── 13. Complete cleaning ────────────────────────────────
  it('POST /rooms/:id/cleaning/complete → room back to AVAILABLE', async () => {
    const res = await api()
      .post(`/api/v1/rooms/${ROOM_103}/cleaning/complete`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('AVAILABLE');
  });

  // ─── 14. Cancel flow (separate reservation) ──────────────
  describe('Cancel flow', () => {
    let cancelResId: string;

    it('create + cancel reservation', async () => {
      // Create
      const create = await api()
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${token}`)
        .send({
          customer_id: CUSTOMER_1,
          room_id: ROOM_102,
          check_in_date: dayAfter(10),
          check_out_date: dayAfter(12),
        })
        .expect(201);
      cancelResId = create.body.id;

      // Cancel
      const cancel = await api()
        .post(`/api/v1/reservations/${cancelResId}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ cancel_reason: 'Guest changed plans' })
        .expect(201);

      expect(cancel.body.status).toBe('CANCELLED');
      expect(cancel.body.cancel_reason).toBe('Guest changed plans');
    });

    afterAll(async () => {
      if (cancelResId) {
        await pool.query(`DELETE FROM invoice WHERE reservation_id = $1`, [cancelResId]);
        await pool.query(`DELETE FROM reservation_room WHERE reservation_id = $1`, [cancelResId]);
        await pool.query(`DELETE FROM reservation WHERE id = $1`, [cancelResId]);
        await pool.query(`UPDATE room SET status = 'AVAILABLE' WHERE id = $1`, [ROOM_102]);
      }
    });
  });

  // ─── 15. Error cases ──────────────────────────────────────
  describe('Error cases', () => {
    it('check-in on CHECKED_OUT reservation → 400', async () => {
      await api()
        .post(`/api/v1/reservations/${reservationId}/check-in`)
        .set('Authorization', `Bearer ${token}`)
        .expect(400);
    });

    it('cancel on CHECKED_OUT reservation → 400', async () => {
      await api()
        .post(`/api/v1/reservations/${reservationId}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ cancel_reason: 'too late' })
        .expect(400);
    });

    it('unauthenticated request → 401', async () => {
      await api().get('/api/v1/reservations').expect(401);
    });

    it('cancel without reason → 400 (validation)', async () => {
      // Create a fresh reservation to test validation
      const create = await api()
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${token}`)
        .send({
          customer_id: CUSTOMER_1,
          room_id: ROOM_102,
          check_in_date: dayAfter(20),
          check_out_date: dayAfter(21),
        })
        .expect(201);

      await api()
        .post(`/api/v1/reservations/${create.body.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({}) // empty body — cancel_reason is required
        .expect(400);

      // cleanup
      await pool.query(`DELETE FROM invoice WHERE reservation_id = $1`, [create.body.id]);
      await pool.query(`DELETE FROM reservation_room WHERE reservation_id = $1`, [create.body.id]);
      await pool.query(`DELETE FROM reservation WHERE id = $1`, [create.body.id]);
      await pool.query(`UPDATE room SET status = 'AVAILABLE' WHERE id = $1`, [ROOM_102]);
    });
  });
});
