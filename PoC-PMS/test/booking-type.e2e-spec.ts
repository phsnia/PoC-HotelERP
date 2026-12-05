import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module.js';

const ROOM_201 = '00000000-0000-0000-0005-000000000201'; // STD
const ROOM_202 = '00000000-0000-0000-0005-000000000202'; // STD
const CUSTOMER_1 = '00000000-0000-0000-0006-000000000001';

let app: INestApplication<App>;
let pool: Pool;
let token: string;

const today = () => new Date().toISOString().split('T')[0]!;
const dayAfter = (n: number) => {
  const d = new Date(); d.setDate(d.getDate() + n);
  return d.toISOString().split('T')[0]!;
};
const api = () => request(app.getHttpServer());

const cleanReservation = async (id: string) => {
  await pool.query(`DELETE FROM payment WHERE invoice_id IN (SELECT id FROM invoice WHERE reservation_id = $1)`, [id]);
  await pool.query(`DELETE FROM invoice_line WHERE invoice_id IN (SELECT id FROM invoice WHERE reservation_id = $1)`, [id]);
  await pool.query(`DELETE FROM invoice WHERE reservation_id = $1`, [id]);
  await pool.query(`DELETE FROM service_usage WHERE reservation_id = $1`, [id]);
  await pool.query(`DELETE FROM reservation_room WHERE reservation_id = $1`, [id]);
  await pool.query(`DELETE FROM reservation WHERE id = $1`, [id]);
};

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = mod.createNestApplication();
  app.setGlobalPrefix('api/v1', { exclude: ['/health'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();

  pool = new Pool({ connectionString: process.env['DATABASE_URL'], client_encoding: 'UTF8' } as any);
  await pool.query(`UPDATE room SET status = 'AVAILABLE' WHERE id IN ($1, $2)`, [ROOM_201, ROOM_202]);

  const res = await api().post('/api/v1/auth/login').send({ username: 'admin', password: 'Admin@123' });
  token = res.body.access_token;
});

afterAll(async () => {
  await pool.query(`UPDATE room SET status = 'AVAILABLE' WHERE id IN ($1, $2)`, [ROOM_201, ROOM_202]);
  await pool.end();
  await app.close();
});

// ═══════════════════════════════════════════════════════════
// Luồng 1: Đặt phòng theo GIỜ (HOURLY)
// ═══════════════════════════════════════════════════════════
describe('Hourly booking flow', () => {
  let resId: string;
  let invoiceId: string;

  afterAll(async () => {
    if (resId) await cleanReservation(resId);
  });

  it('tạo booking HOURLY — check_in = check_out cùng ngày', async () => {
    const res = await api()
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customer_id: CUSTOMER_1,
        room_id: ROOM_201,
        booking_type: 'HOURLY',
        check_in_date: today(),
        check_out_date: today(),
        booking_source: 'WALK_IN',
      })
      .expect(201);

    expect(res.body.booking_type).toBe('HOURLY');
    expect(res.body.status).toBe('CONFIRMED');
    expect(res.body.check_in_date).toBe(res.body.check_out_date);
    // Initial rate = hourly_block_price of STD (150000)
    expect(Number(res.body.total_room_amount)).toBe(150000);
    // 1 reservation_room row (not per-night)
    expect(res.body.room_nights).toHaveLength(1);
    expect(res.body.invoices).toHaveLength(1);

    resId = res.body.id;
    invoiceId = res.body.invoices[0].id;
  });

  it('check-in', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${resId}/check-in`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('CHECKED_IN');
    expect(res.body.actual_check_in).toBeDefined();
  });

  it('phòng chuyển OCCUPIED', async () => {
    const res = await api()
      .get(`/api/v1/rooms/${ROOM_201}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.status).toBe('OCCUPIED');
  });

  it('thanh toán invoice (block price)', async () => {
    const inv = await api()
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const total = Number(inv.body.total_amount);
    expect(total).toBeGreaterThan(0);

    await api()
      .post(`/api/v1/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ payment_method: 'CASH', amount: total })
      .expect(201);
  });

  it('check-out — recalc hourly rate, phòng → CLEANING', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${resId}/check-out`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('CHECKED_OUT');
    expect(res.body.actual_check_out).toBeDefined();
    // Rate recalculated — still within block hours so stays 150000
    expect(Number(res.body.total_room_amount)).toBeLessThanOrEqual(150000);

    const room = await api()
      .get(`/api/v1/rooms/${ROOM_201}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(room.body.status).toBe('CLEANING');
  });

  it('dọn phòng xong → AVAILABLE', async () => {
    await api()
      .post(`/api/v1/rooms/${ROOM_201}/cleaning/complete`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
  });
});

// ═══════════════════════════════════════════════════════════
// Luồng 2: Đặt phòng QUA ĐÊM (NIGHTLY) — default
// ═══════════════════════════════════════════════════════════
describe('Nightly booking flow', () => {
  let resId: string;
  let invoiceId: string;

  afterAll(async () => {
    if (resId) await cleanReservation(resId);
  });

  it('tạo booking NIGHTLY 2 đêm (default booking_type)', async () => {
    const res = await api()
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customer_id: CUSTOMER_1,
        room_id: ROOM_202,
        check_in_date: today(),
        check_out_date: dayAfter(2),
        booking_source: 'WALK_IN',
      })
      .expect(201);

    expect(res.body.booking_type).toBe('NIGHTLY');
    expect(res.body.status).toBe('CONFIRMED');
    // 2 nights → 2 reservation_room rows
    expect(res.body.room_nights).toHaveLength(2);
    // STD base_price=800000 × 2 nights (no pricing rules active → default rate)
    expect(Number(res.body.total_room_amount)).toBeGreaterThan(0);
    expect(res.body.invoices).toHaveLength(1);

    resId = res.body.id;
    invoiceId = res.body.invoices[0].id;
  });

  it('check-in', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${resId}/check-in`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('CHECKED_IN');
  });

  it('thanh toán full', async () => {
    const inv = await api()
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await api()
      .post(`/api/v1/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ payment_method: 'CARD', amount: Number(inv.body.total_amount), reference_no: 'TXN-TEST-001' })
      .expect(201);
  });

  it('check-out', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${resId}/check-out`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('CHECKED_OUT');
    expect(res.body.actual_check_out).toBeDefined();
  });

  it('dọn phòng xong', async () => {
    await api()
      .post(`/api/v1/rooms/${ROOM_202}/cleaning/complete`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
  });
});

// ═══════════════════════════════════════════════════════════
// Edge cases
// ═══════════════════════════════════════════════════════════
describe('Booking type validation', () => {
  it('HOURLY phải check_in = check_out', async () => {
    const res = await api()
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customer_id: CUSTOMER_1,
        room_id: ROOM_201,
        booking_type: 'HOURLY',
        check_in_date: today(),
        check_out_date: dayAfter(1),
        booking_source: 'WALK_IN',
      });

    // Should fail — hourly must have same date
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('NIGHTLY phải check_out > check_in', async () => {
    const res = await api()
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customer_id: CUSTOMER_1,
        room_id: ROOM_201,
        check_in_date: today(),
        check_out_date: today(),
        booking_source: 'WALK_IN',
      });

    // Should fail — nightly needs check_out > check_in
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
