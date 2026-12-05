-- =====================================================
-- PMS Database Migration
-- Based on Database.dbml v0.8
-- PostgreSQL 14+  |  Run BEFORE Database-constraints.sql
-- =====================================================

BEGIN;

-- ─── AUTH ─────────────────────────────────────────────────────────────────────

CREATE TABLE "user" (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  username      varchar(50)  NOT NULL UNIQUE,
  password_hash text         NOT NULL,
  full_name     varchar(100) NOT NULL,
  email         varchar(100),
  phone         varchar(20),
  active        boolean      NOT NULL DEFAULT true,
  created_at    timestamptz  NOT NULL DEFAULT now(),
  updated_at    timestamptz
);

CREATE TABLE role (
  id   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  name varchar(100) NOT NULL
);

CREATE TABLE permission (
  id   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(50) NOT NULL UNIQUE,
  name varchar(100) NOT NULL
);

CREATE TABLE user_role (
  user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES role(id)   ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE role_permission (
  role_id       uuid NOT NULL REFERENCES role(id)       ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permission(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- ─── HOTEL ────────────────────────────────────────────────────────────────────

CREATE TABLE hotel (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  code          varchar(20)  NOT NULL UNIQUE,
  name          varchar(150) NOT NULL,
  phone         varchar(20),
  email         varchar(100),
  address       text,
  timezone      varchar(50)  NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  currency_code varchar(10)  NOT NULL DEFAULT 'VND',
  vat_percent   decimal(5,2) NOT NULL DEFAULT 8.00,
  created_at    timestamptz  NOT NULL DEFAULT now(),
  updated_at    timestamptz
);

-- ─── ROOM ─────────────────────────────────────────────────────────────────────

CREATE TABLE room_type (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id   uuid          NOT NULL REFERENCES hotel(id),
  code       varchar(20)   NOT NULL,
  name       varchar(100)  NOT NULL,
  capacity   int           NOT NULL,
  base_price          decimal(12,2) NOT NULL,
  hourly_block_hours  int           NOT NULL DEFAULT 2,
  hourly_block_price  decimal(12,2),
  hourly_extra_price  decimal(12,2),
  active     boolean       NOT NULL DEFAULT true,
  created_at timestamptz   NOT NULL DEFAULT now(),
  updated_at timestamptz,
  created_by uuid          REFERENCES "user"(id),
  UNIQUE (hotel_id, code)
);

CREATE TABLE room (
  id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id          uuid         NOT NULL REFERENCES hotel(id),
  room_type_id      uuid         NOT NULL REFERENCES room_type(id),
  room_number       varchar(20)  NOT NULL,
  floor             int,
  status            varchar(30)  NOT NULL DEFAULT 'AVAILABLE',
  max_occupancy     int,
  maintenance_note  text,
  maintenance_until timestamptz,
  active            boolean      NOT NULL DEFAULT true,
  created_at        timestamptz  NOT NULL DEFAULT now(),
  updated_at        timestamptz,
  created_by        uuid         REFERENCES "user"(id),
  UNIQUE (hotel_id, room_number)
);

-- ─── CUSTOMER ─────────────────────────────────────────────────────────────────

CREATE TABLE customer (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  code          varchar(30)  NOT NULL UNIQUE,
  full_name     varchar(100) NOT NULL,
  phone         varchar(20),
  email         varchar(100),
  address       text,
  nationality   varchar(50),
  passport_no   varchar(50),
  date_of_birth date,
  created_at    timestamptz  NOT NULL DEFAULT now(),
  updated_at    timestamptz
);

-- ─── RESERVATION ──────────────────────────────────────────────────────────────

CREATE TABLE reservation (
  id                   uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  code                 varchar(30)   NOT NULL UNIQUE,
  idempotency_key      varchar(100),
  hotel_id             uuid          NOT NULL REFERENCES hotel(id),
  customer_id          uuid          NOT NULL REFERENCES customer(id),
  booking_type         varchar(10)   NOT NULL DEFAULT 'NIGHTLY',
  status               varchar(30)   NOT NULL DEFAULT 'CONFIRMED',
  booking_source       varchar(30)   NOT NULL DEFAULT 'WALK_IN',
  check_in_date        date          NOT NULL,
  check_out_date       date          NOT NULL,
  actual_check_in      timestamptz,
  actual_check_out     timestamptz,
  adult_count          int           NOT NULL DEFAULT 1,
  child_count          int           NOT NULL DEFAULT 0,
  total_room_amount    decimal(12,2) NOT NULL DEFAULT 0,
  total_service_amount decimal(12,2) NOT NULL DEFAULT 0,
  total_amount         decimal(12,2) NOT NULL DEFAULT 0,
  special_request      text,
  notes                text,
  cancelled_at         timestamptz,
  cancel_reason        text,
  created_at           timestamptz   NOT NULL DEFAULT now(),
  updated_at           timestamptz,
  created_by           uuid          REFERENCES "user"(id)
);

CREATE TABLE reservation_room (
  id             uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid          NOT NULL REFERENCES reservation(id) ON DELETE CASCADE,
  room_type_id   uuid          NOT NULL REFERENCES room_type(id),
  room_id        uuid          REFERENCES room(id),
  stay_date      date          NOT NULL,
  nightly_rate   decimal(12,2) NOT NULL,
  tax_amount     decimal(12,2) NOT NULL DEFAULT 0,
  is_active      boolean       NOT NULL DEFAULT true,
  superseded_by  uuid          REFERENCES reservation_room(id)
  -- UNIQUE(superseded_by) is in Database-constraints.sql
);

CREATE TABLE reservation_guest (
  id             uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid         NOT NULL REFERENCES reservation(id) ON DELETE CASCADE,
  room_id        uuid         REFERENCES room(id),
  full_name      varchar(100) NOT NULL,
  passport_no    varchar(50),
  nationality    varchar(50),
  date_of_birth  date,
  gender         varchar(10),
  created_at     timestamptz  NOT NULL DEFAULT now()
);

-- ─── PRICING ──────────────────────────────────────────────────────────────────

CREATE TABLE pricing_rule (
  id               uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id         uuid          NOT NULL REFERENCES hotel(id),
  room_type_id     uuid          REFERENCES room_type(id),
  name             varchar(150)  NOT NULL,
  description      text,
  priority         int           NOT NULL DEFAULT 0,
  active           boolean       NOT NULL DEFAULT true,
  start_date       date          NOT NULL,
  end_date         date          NOT NULL,
  apply_mon        boolean       NOT NULL DEFAULT false,
  apply_tue        boolean       NOT NULL DEFAULT false,
  apply_wed        boolean       NOT NULL DEFAULT false,
  apply_thu        boolean       NOT NULL DEFAULT false,
  apply_fri        boolean       NOT NULL DEFAULT false,
  apply_sat        boolean       NOT NULL DEFAULT false,
  apply_sun        boolean       NOT NULL DEFAULT false,
  min_nights       int           NOT NULL DEFAULT 0,
  max_nights       int,
  adjustment_type  varchar(30)   NOT NULL,
  adjustment_value decimal(12,2) NOT NULL,
  created_at       timestamptz   NOT NULL DEFAULT now(),
  updated_at       timestamptz,
  created_by       uuid          REFERENCES "user"(id)
);

-- ─── SERVICE ──────────────────────────────────────────────────────────────────

CREATE TABLE service (
  id          uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  code        varchar(20)   NOT NULL UNIQUE,
  name        varchar(100)  NOT NULL,
  price       decimal(12,2) NOT NULL,
  tax_percent decimal(5,2)  NOT NULL DEFAULT 0,
  active      boolean       NOT NULL DEFAULT true,
  created_at  timestamptz   NOT NULL DEFAULT now(),
  updated_at  timestamptz,
  created_by  uuid          REFERENCES "user"(id)
);

CREATE TABLE service_usage (
  id             uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid          NOT NULL REFERENCES reservation(id),
  room_id        uuid          REFERENCES room(id),
  service_id     uuid          NOT NULL REFERENCES service(id),
  quantity       decimal(10,2) NOT NULL,
  unit_price     decimal(12,2) NOT NULL,
  tax_amount     decimal(12,2) NOT NULL DEFAULT 0,
  total_amount   decimal(12,2) NOT NULL,
  status         varchar(20)   NOT NULL DEFAULT 'ACTIVE',
  void_reason    text,
  voided_at      timestamptz,
  voided_by      uuid          REFERENCES "user"(id),
  created_at     timestamptz   NOT NULL DEFAULT now(),
  created_by     uuid          REFERENCES "user"(id)
);

-- ─── BILLING ──────────────────────────────────────────────────────────────────

CREATE TABLE invoice (
  id              uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id  uuid          NOT NULL REFERENCES reservation(id),
  invoice_no      varchar(50)   NOT NULL UNIQUE,
  status          varchar(30)   NOT NULL DEFAULT 'UNPAID',
  invoice_date    timestamptz   NOT NULL DEFAULT now(),
  due_date        date,
  subtotal        decimal(12,2) NOT NULL DEFAULT 0,
  tax_amount      decimal(12,2) NOT NULL DEFAULT 0,
  discount_amount decimal(12,2) NOT NULL DEFAULT 0,
  paid_amount     decimal(12,2) NOT NULL DEFAULT 0,
  total_amount    decimal(12,2) NOT NULL DEFAULT 0,
  void_reason     text,
  voided_at       timestamptz,
  voided_by       uuid          REFERENCES "user"(id),
  created_at      timestamptz   NOT NULL DEFAULT now(),
  updated_at      timestamptz,
  created_by      uuid          REFERENCES "user"(id)
);

CREATE TABLE invoice_line (
  id           uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id   uuid          NOT NULL REFERENCES invoice(id) ON DELETE CASCADE,
  line_type    varchar(20)   NOT NULL,
  description  varchar(255)  NOT NULL,
  reference_id uuid,
  quantity     decimal(10,2) NOT NULL DEFAULT 1,
  unit_price   decimal(12,2) NOT NULL,
  tax_amount   decimal(12,2) NOT NULL DEFAULT 0,
  total_amount decimal(12,2) NOT NULL,
  sort_order   int           NOT NULL DEFAULT 0,
  created_at   timestamptz   NOT NULL DEFAULT now(),
  created_by   uuid          REFERENCES "user"(id)
);

CREATE TABLE payment (
  id                  uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id          uuid          NOT NULL REFERENCES invoice(id),
  type                varchar(20)   NOT NULL DEFAULT 'PAYMENT',
  payment_method      varchar(30)   NOT NULL,
  amount              decimal(12,2) NOT NULL,
  status              varchar(30)   NOT NULL DEFAULT 'SUCCESS',
  gateway             varchar(20),
  gateway_txn_id      varchar(100),
  reference_no        varchar(100),
  idempotency_key     varchar(100),
  original_payment_id uuid          REFERENCES payment(id),
  refund_reason       text,
  payment_date        timestamptz   NOT NULL DEFAULT now(),
  created_at          timestamptz   NOT NULL DEFAULT now(),
  updated_at          timestamptz,
  created_by          uuid          REFERENCES "user"(id)
);

-- ─── SYSTEM ───────────────────────────────────────────────────────────────────

CREATE TABLE audit_log (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  record_type varchar(50) NOT NULL,
  record_id   uuid        NOT NULL,
  action      varchar(20) NOT NULL,
  old_data    jsonb,
  new_data    jsonb,
  changed_by  uuid        NOT NULL REFERENCES "user"(id),
  ip_address  varchar(45),
  user_agent  text,
  changed_at  timestamptz NOT NULL DEFAULT now()
);

COMMIT;
