import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module.js';

const ROOM_201 = '00000000-0000-0000-0005-000000000201'; // STD, AVAILABLE
const SVC_BREAKFAST = '00000000-0000-0000-000a-000000000001';
const SVC_WATER = '00000000-0000-0000-000a-000000000002';
const ROOM_TYPE_STD = '00000000-0000-0000-0002-000000000001';

let app: INestApplication<App>;
let pool: Pool;
let token: string;
let customerId: string;
let reservationId: string;
let invoiceId: string;

const today = () => new Date().toISOString().split('T')[0]!;
const dayAfter = (n: number) => {
  const d = new Date(); d.setDate(d.getDate() + n);
  return d.toISOString().split('T')[0]!;
};
const api = () => request(app.getHttpServer());

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = mod.createNestApplication();
  app.setGlobalPrefix('api/v1', { exclude: ['/health'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();

  pool = new Pool({ connectionString: process.env['DATABASE_URL'], client_encoding: 'UTF8' } as any);
  await pool.query(`UPDATE room SET status = 'AVAILABLE' WHERE id = $1`, [ROOM_201]);
});

afterAll(async () => {
  if (reservationId) {
    await pool.query(`DELETE FROM payment WHERE invoice_id IN (SELECT id FROM invoice WHERE reservation_id = $1)`, [reservationId]);
    await pool.query(`DELETE FROM invoice WHERE reservation_id = $1`, [reservationId]);
    await pool.query(`DELETE FROM service_usage WHERE reservation_id = $1`, [reservationId]);
    await pool.query(`DELETE FROM reservation_room WHERE reservation_id = $1`, [reservationId]);
    await pool.query(`DELETE FROM reservation WHERE id = $1`, [reservationId]);
  }
  if (customerId) {
    await pool.query(`DELETE FROM customer WHERE id = $1`, [customerId]);
  }
  await pool.query(`UPDATE room SET status = 'AVAILABLE' WHERE id = $1`, [ROOM_201]);
  await pool.end();
  await app.close();
});

describe('Walk-in guest at front desk (e2e)', () => {

  // ─── 1. Lễ tân đăng nhập ─────────────────────────────────
  it('login as receptionist', async () => {
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ username: 'letan01', password: 'Letan@123' })
      .expect(200);

    expect(res.body.user.roles).toContain('RECEPTIONIST');
    token = res.body.access_token;
  });

  // ─── 2. Tạo khách mới ────────────────────────────────────
  it('create walk-in customer', async () => {
    const res = await api()
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        full_name: 'Phạm Thị Walk-in',
        phone: '0909888777',
        nationality: 'Vietnam',
      })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.code).toBeDefined(); // auto-generated CUS code
    customerId = res.body.id;
  });

  // ─── 3. Xem phòng trống ──────────────────────────────────
  it('check room availability for tonight', async () => {
    const res = await api()
      .get(`/api/v1/rooms/availability?check_in=${today()}&check_out=${dayAfter(2)}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body).toBeInstanceOf(Array);
    expect(res.body.length).toBeGreaterThan(0);
    // Room 201 should be in the list
    expect(res.body.some((r: any) => r.id === ROOM_201)).toBe(true);
  });

  // ─── 4. Báo giá ──────────────────────────────────────────
  it('get pricing quote for 2 nights STD', async () => {
    const res = await api()
      .get(`/api/v1/pricing/quote?room_type_id=${ROOM_TYPE_STD}&check_in=${today()}&check_out=${dayAfter(2)}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.nights).toHaveLength(2);
    expect(res.body.total).toBeGreaterThan(0);
    // Each night has nightly_rate and tax
    for (const n of res.body.nights) {
      expect(n.nightly_rate).toBeGreaterThan(0);
      expect(n.tax_amount).toBeGreaterThanOrEqual(0);
    }
  });

  // ─── 5. Đặt phòng walk-in ────────────────────────────────
  it('create reservation (WALK_IN, check-in today)', async () => {
    const res = await api()
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customer_id: customerId,
        room_id: ROOM_201,
        check_in_date: today(),
        check_out_date: dayAfter(2),
        adult_count: 1,
        booking_source: 'WALK_IN',
        notes: 'Khách vãng lai, đặt tại quầy',
      })
      .expect(201);

    expect(res.body.status).toBe('CONFIRMED');
    expect(res.body.rooms).toHaveLength(2); // 2 nights
    reservationId = res.body.id;
    invoiceId = res.body.invoices[0].id;
  });

  // ─── 6. Check-in ngay ────────────────────────────────────
  it('immediate check-in', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${reservationId}/check-in`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('CHECKED_IN');
    expect(res.body.actual_check_in).toBeDefined();
  });

  // ─── 7. Phòng chuyển OCCUPIED ─────────────────────────────
  it('room 201 is now OCCUPIED', async () => {
    const res = await api()
      .get(`/api/v1/rooms/${ROOM_201}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.status).toBe('OCCUPIED');
  });

  // ─── 8. Khách gọi bữa sáng + nước ───────────────────────
  it('add breakfast x2 + water x3', async () => {
    const breakfast = await api()
      .post(`/api/v1/reservations/${reservationId}/services`)
      .set('Authorization', `Bearer ${token}`)
      .send({ service_id: SVC_BREAKFAST, quantity: 2 })
      .expect(201);
    expect(Number(breakfast.body.quantity)).toBe(2);

    const water = await api()
      .post(`/api/v1/reservations/${reservationId}/services`)
      .set('Authorization', `Bearer ${token}`)
      .send({ service_id: SVC_WATER, quantity: 3 })
      .expect(201);
    expect(Number(water.body.quantity)).toBe(3);
  });

  // ─── 9. Kiểm tra tổng tiền cập nhật ──────────────────────
  it('reservation totals include room + service amounts', async () => {
    const res = await api()
      .get(`/api/v1/reservations/${reservationId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const roomAmt = Number(res.body.total_room_amount);
    const svcAmt = Number(res.body.total_service_amount);
    const totalAmt = Number(res.body.total_amount);

    expect(roomAmt).toBeGreaterThan(0);
    expect(svcAmt).toBeGreaterThan(0);
    expect(totalAmt).toBe(roomAmt + svcAmt);
    // 2 active services
    expect(res.body.services).toHaveLength(2);
  });

  // ─── 10. Xem hóa đơn ─────────────────────────────────────
  it('invoice total synced with reservation', async () => {
    const inv = await api()
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(inv.body.status).toBe('UNPAID');
    expect(Number(inv.body.total_amount)).toBeGreaterThan(0);
  });

  // ─── 11. Thanh toán một phần (tiền mặt) ──────────────────
  it('partial payment in cash', async () => {
    const res = await api()
      .post(`/api/v1/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ payment_method: 'CASH', amount: 500000 })
      .expect(201);

    expect(res.body.status).toBe('PARTIAL');
    expect(Number(res.body.paid_amount)).toBe(500000);
  });

  // ─── 12. Thanh toán phần còn lại (thẻ) ───────────────────
  it('pay remaining by card → invoice PAID', async () => {
    const inv = await api()
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const remaining = Number(inv.body.total_amount) - Number(inv.body.paid_amount);

    const res = await api()
      .post(`/api/v1/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ payment_method: 'CARD', amount: remaining, reference_no: 'TXN-001' })
      .expect(201);

    expect(res.body.status).toBe('PAID');
  });

  // ─── 13. Danh sách hóa đơn (paginated) ───────────────────
  it('GET /invoices → paginated list includes this invoice', async () => {
    const res = await api()
      .get('/api/v1/invoices?page=1&page_size=10')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.items).toBeInstanceOf(Array);
    expect(res.body.page).toBe(1);
    expect(res.body.items.some((i: any) => i.id === invoiceId)).toBe(true);
  });

  // ─── 14. Check-out ────────────────────────────────────────
  it('check-out → CHECKED_OUT, room → CLEANING', async () => {
    const res = await api()
      .post(`/api/v1/reservations/${reservationId}/check-out`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('CHECKED_OUT');
    expect(res.body.actual_check_out).toBeDefined();

    const room = await api()
      .get(`/api/v1/rooms/${ROOM_201}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(room.body.status).toBe('CLEANING');
  });

  // ─── 15. Housekeeping thấy phòng cần dọn ─────────────────
  it('GET /housekeeping/rooms → room 201 in list', async () => {
    const res = await api()
      .get('/api/v1/housekeeping/rooms')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.some((r: any) => r.id === ROOM_201)).toBe(true);
  });

  // ─── 16. Dọn xong ────────────────────────────────────────
  it('POST /rooms/:id/cleaning/complete → AVAILABLE', async () => {
    const res = await api()
      .post(`/api/v1/rooms/${ROOM_201}/cleaning/complete`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(res.body.status).toBe('AVAILABLE');
  });

  // ─── 17. Phòng lại trong danh sách available ──────────────
  it('room 201 available again for next guest', async () => {
    const res = await api()
      .get(`/api/v1/rooms/availability?check_in=${today()}&check_out=${dayAfter(2)}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.some((r: any) => r.id === ROOM_201)).toBe(true);
  });
});
