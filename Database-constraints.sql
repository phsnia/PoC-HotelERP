-- =====================================================
-- HotelERP — Constraints, indexes & sequences
-- Version: 1.2 (2026-12-03)
-- Apply AFTER creating tables from Database.dbml v0.8.
-- PostgreSQL 14+.
--
-- DBML cannot express: partial unique indexes, CHECK,
-- append-only rules, FK performance indexes, sequences.
-- This file is the source of truth for those.
-- =====================================================

BEGIN;

-- -----------------------------------------------------
-- 1. Inventory: chống overbooking nhưng vẫn bán lại được
--    phòng đã hủy / đã đổi (C-02)
-- -----------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_room_stay_active
  ON reservation_room (room_id, stay_date)
  WHERE is_active = true AND room_id IS NOT NULL;

-- Mỗi bản ghi cũ chỉ được thay thế bởi đúng 1 bản ghi mới (H-05)
ALTER TABLE reservation_room
  ADD CONSTRAINT uq_reservation_room_superseded UNIQUE (superseded_by);

-- -----------------------------------------------------
-- 2. Reservation/Billing: chống trùng booking, hóa đơn, thu tiền (H-04)
-- -----------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoice_active_reservation
  ON invoice (reservation_id)
  WHERE status <> 'VOID';

CREATE UNIQUE INDEX IF NOT EXISTS uq_reservation_idempotency
  ON reservation (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_reference
  ON payment (reference_no)
  WHERE reference_no IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_idempotency
  ON payment (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_gateway_txn
  ON payment (gateway_txn_id)
  WHERE gateway_txn_id IS NOT NULL;

-- -----------------------------------------------------
-- 3. CHECK miền giá trị (H-02)
-- -----------------------------------------------------
ALTER TABLE payment
  ADD CONSTRAINT ck_payment_type CHECK (type IN ('PAYMENT','REFUND')),
  ADD CONSTRAINT ck_payment_amount_sign CHECK (
    (type = 'PAYMENT' AND amount > 0)
    OR (type = 'REFUND' AND amount < 0)
  ),
  ADD CONSTRAINT ck_payment_refund_fields CHECK (
    type <> 'REFUND'
    OR (refund_reason IS NOT NULL AND original_payment_id IS NOT NULL)
  );

ALTER TABLE service_usage
  ADD CONSTRAINT ck_service_usage_quantity_positive CHECK (quantity > 0);

ALTER TABLE invoice
  ADD CONSTRAINT ck_invoice_amounts_non_negative CHECK (
    subtotal >= 0 AND tax_amount >= 0 AND discount_amount >= 0
    AND paid_amount >= 0 AND total_amount >= 0
  ),
  ADD CONSTRAINT ck_invoice_discount_le_total CHECK (
    discount_amount <= subtotal + tax_amount
  ),
  ADD CONSTRAINT ck_invoice_total_formula CHECK (
    total_amount = subtotal + tax_amount - discount_amount
  ),
  ADD CONSTRAINT ck_invoice_void_reason CHECK (
    status <> 'VOID' OR void_reason IS NOT NULL
  );

ALTER TABLE reservation
  ADD CONSTRAINT ck_reservation_dates CHECK (
    (booking_type = 'HOURLY' AND check_out_date = check_in_date)
    OR (booking_type <> 'HOURLY' AND check_out_date > check_in_date)
  ),
  ADD CONSTRAINT ck_reservation_counts CHECK (adult_count >= 1 AND child_count >= 0),
  ADD CONSTRAINT ck_reservation_total_formula CHECK (
    total_amount = total_room_amount + total_service_amount
  ),
  ADD CONSTRAINT ck_reservation_cancel_reason CHECK (
    status <> 'CANCELLED' OR cancel_reason IS NOT NULL
  ),
  ADD CONSTRAINT ck_reservation_cancel_unused CHECK (
    status <> 'CANCELLED' OR actual_check_in IS NULL
  );

ALTER TABLE service_usage
  ADD CONSTRAINT ck_service_usage_total_formula CHECK (
    total_amount = (quantity * unit_price) + tax_amount
  );

ALTER TABLE invoice_line
  ADD CONSTRAINT ck_invoice_line_total_formula CHECK (
    total_amount = (quantity * unit_price) + tax_amount
  );

ALTER TABLE hotel
  ADD CONSTRAINT ck_hotel_vat CHECK (vat_percent >= 0 AND vat_percent <= 100);

ALTER TABLE room_type
  ADD CONSTRAINT ck_room_type_base_price CHECK (base_price > 0),
  ADD CONSTRAINT ck_room_type_capacity CHECK (capacity > 0);

ALTER TABLE reservation_room
  ADD CONSTRAINT ck_reservation_room_rate CHECK (nightly_rate >= 0 AND tax_amount >= 0);

ALTER TABLE service
  ADD CONSTRAINT ck_service_price CHECK (price > 0),
  ADD CONSTRAINT ck_service_tax CHECK (tax_percent >= 0 AND tax_percent <= 100);

ALTER TABLE pricing_rule
  ADD CONSTRAINT ck_pricing_dates CHECK (end_date >= start_date),
  ADD CONSTRAINT ck_pricing_nights CHECK (
    min_nights >= 0 AND (max_nights IS NULL OR max_nights >= min_nights)
  );

-- -----------------------------------------------------
-- 4. CHECK trạng thái / enum (H-02)
-- -----------------------------------------------------
ALTER TABLE reservation
  ADD CONSTRAINT ck_reservation_status CHECK (
    status IN ('PENDING','CONFIRMED','CHECKED_IN','CHECKED_OUT','CANCELLED')
  ),
  ADD CONSTRAINT ck_reservation_source CHECK (
    booking_source IN ('WALK_IN','PHONE','WEB','OTA')
  );

ALTER TABLE room
  ADD CONSTRAINT ck_room_status CHECK (
    status IN ('AVAILABLE','OCCUPIED','CLEANING','MAINTENANCE')
  );

ALTER TABLE invoice
  ADD CONSTRAINT ck_invoice_status CHECK (
    status IN ('DRAFT','UNPAID','PARTIAL','PAID','VOID')
  );

ALTER TABLE payment
  ADD CONSTRAINT ck_payment_status CHECK (
    status IN ('PENDING','SUCCESS','FAILED','REVERSED')
  ),
  ADD CONSTRAINT ck_payment_method CHECK (
    payment_method IN ('CASH','CARD','BANK_TRANSFER','E_WALLET','ONLINE_GATEWAY')
  ),
  ADD CONSTRAINT ck_payment_gateway_fields CHECK (
    payment_method <> 'ONLINE_GATEWAY'
    OR gateway IS NOT NULL
  ),
  ADD CONSTRAINT ck_payment_pending_type CHECK (
    status <> 'PENDING' OR type = 'PAYMENT'
  );

ALTER TABLE service_usage
  ADD CONSTRAINT ck_service_usage_status CHECK (status IN ('ACTIVE','VOID')),
  ADD CONSTRAINT ck_service_usage_void_reason CHECK (
    status <> 'VOID' OR void_reason IS NOT NULL
  );

ALTER TABLE pricing_rule
  ADD CONSTRAINT ck_pricing_adjustment_type CHECK (
    adjustment_type IN ('PERCENTAGE','FIXED_AMOUNT')
  );

ALTER TABLE invoice_line
  ADD CONSTRAINT ck_invoice_line_type CHECK (line_type IN ('ROOM','SERVICE')),
  ADD CONSTRAINT ck_invoice_line_quantity CHECK (quantity > 0);

ALTER TABLE reservation_guest
  ADD CONSTRAINT ck_guest_gender CHECK (
    gender IS NULL OR gender IN ('MALE','FEMALE','OTHER')
  );

ALTER TABLE audit_log
  ADD CONSTRAINT ck_audit_action CHECK (
    action IN ('INSERT','UPDATE','DELETE','CHECKIN','CHECKOUT','PAYMENT','REFUND','VOID')
  );

-- -----------------------------------------------------
-- 5. audit_log append-only (M-06 / NFR-05)
--    RULE chặn mọi UPDATE/DELETE. Nên REVOKE quyền ở
--    tầng role của app; superuser vẫn bypass được.
-- -----------------------------------------------------
CREATE RULE audit_log_no_update AS
  ON UPDATE TO audit_log DO INSTEAD NOTHING;

CREATE RULE audit_log_no_delete AS
  ON DELETE TO audit_log DO INSTEAD NOTHING;

-- Ví dụ (đổi tên role theo môi trường):
-- REVOKE UPDATE, DELETE ON audit_log FROM hotel_app;

-- -----------------------------------------------------
-- 6. Index hiệu năng (M-02). PostgreSQL không tự index FK.
-- -----------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_reservation_customer    ON reservation (customer_id);
CREATE INDEX IF NOT EXISTS ix_reservation_check_in    ON reservation (check_in_date);
CREATE INDEX IF NOT EXISTS ix_reservation_status      ON reservation (status);
CREATE INDEX IF NOT EXISTS ix_reservation_hotel       ON reservation (hotel_id);

CREATE INDEX IF NOT EXISTS ix_reservation_room_res    ON reservation_room (reservation_id);
CREATE INDEX IF NOT EXISTS ix_reservation_guest_res   ON reservation_guest (reservation_id);

CREATE INDEX IF NOT EXISTS ix_service_usage_res       ON service_usage (reservation_id);
CREATE INDEX IF NOT EXISTS ix_service_usage_room      ON service_usage (room_id);
CREATE INDEX IF NOT EXISTS ix_service_usage_service   ON service_usage (service_id);

CREATE INDEX IF NOT EXISTS ix_invoice_reservation     ON invoice (reservation_id);
CREATE INDEX IF NOT EXISTS ix_invoice_status          ON invoice (status);
CREATE INDEX IF NOT EXISTS ix_payment_invoice         ON payment (invoice_id);
CREATE INDEX IF NOT EXISTS ix_payment_original        ON payment (original_payment_id);
CREATE INDEX IF NOT EXISTS ix_payment_gateway         ON payment (gateway, status);
CREATE INDEX IF NOT EXISTS ix_invoice_line_invoice    ON invoice_line (invoice_id);

CREATE INDEX IF NOT EXISTS ix_audit_changed_at        ON audit_log (changed_at);
CREATE INDEX IF NOT EXISTS ix_audit_changed_by        ON audit_log (changed_by);
CREATE INDEX IF NOT EXISTS ix_audit_record            ON audit_log (record_type, record_id);

CREATE INDEX IF NOT EXISTS ix_room_status             ON room (status);
CREATE INDEX IF NOT EXISTS ix_room_hotel              ON room (hotel_id);
CREATE INDEX IF NOT EXISTS ix_room_type_hotel         ON room_type (hotel_id);
CREATE INDEX IF NOT EXISTS ix_pricing_rule_hotel      ON pricing_rule (hotel_id);
CREATE INDEX IF NOT EXISTS ix_pricing_rule_room_type  ON pricing_rule (room_type_id);

-- TÙY CHỌN nghiệp vụ: chặn trùng SĐT/passport (L-05).
-- Bỏ 2 index này nếu khách sạn cho phép nhiều hồ sơ dùng chung SĐT.
CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_phone
  ON customer (phone) WHERE phone IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_passport
  ON customer (passport_no) WHERE passport_no IS NOT NULL;

-- -----------------------------------------------------
-- 7. Sinh mã tự động (L-07)
-- -----------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS seq_customer_code    START 1;
CREATE SEQUENCE IF NOT EXISTS seq_reservation_code START 1;
CREATE SEQUENCE IF NOT EXISTS seq_invoice_no       START 1;

ALTER TABLE customer
  ALTER COLUMN code SET DEFAULT
    ('CUS' || lpad(nextval('seq_customer_code')::text, 6, '0'));

ALTER TABLE reservation
  ALTER COLUMN code SET DEFAULT
    ('RES' || to_char(now(), 'YYMM') || lpad(nextval('seq_reservation_code')::text, 4, '0'));

ALTER TABLE invoice
  ALTER COLUMN invoice_no SET DEFAULT
    ('INV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('seq_invoice_no')::text, 5, '0'));

COMMIT;

-- =====================================================
-- Ghi chú vận hành
-- 1. paid_amount = SUM(payment.amount) WHERE status = 'SUCCESS'.
--    PENDING/FAILED/REVERSED không cộng. Refund ghi amount âm
--    (type = 'REFUND') nên tự trừ.
-- 2. Chỉ được hủy booking khi actual_check_in IS NULL (phòng chưa
--    được sử dụng) — DB chặn bằng ck_reservation_cancel_unused.
-- 3. reservation.total_room_amount / invoice.subtotal
--    PHẢI lọc reservation_room.is_active = true và
--    service_usage.status = 'ACTIVE' khi tính lại.
-- 4. reservation_room: khi hủy booking hoặc đổi phòng,
--    set is_active = false cho toàn bộ đêm liên quan
--    TRƯỚC khi insert bản ghi mới.
-- 5. Invoice active (status <> VOID) được TÍNH LẠI tại chỗ;
--    không tạo invoice thứ hai cho cùng reservation.
-- 6. Idempotency dựa hoàn toàn vào UNIQUE của DB:
--    reservation(idempotency_key), payment(idempotency_key),
--    payment(gateway_txn_id). Gặp 23505 thì rollback rồi
--    SELECT bản ghi cũ theo key — không INSERT lần hai.
-- =====================================================
