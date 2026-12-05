# Cách tính giá — Khách sạn Long Hậu

> Toàn bộ luồng tài chính: giá phòng → dịch vụ → hóa đơn → thanh toán → hoàn tiền
> Phiên bản 1.0 · 05/12/2026

---

## Mục lục

1. [Giá phòng theo đêm](#1-giá-phòng-theo-đêm)
2. [Dịch vụ phát sinh](#2-dịch-vụ-phát-sinh)
3. [Hóa đơn (Invoice)](#3-hóa-đơn-invoice)
4. [Thanh toán & công nợ](#4-thanh-toán--công-nợ)
5. [Hoàn tiền & hủy booking](#5-hoàn-tiền--hủy-booking)
6. [Đổi phòng](#6-đổi-phòng)
7. [Ví dụ tổng hợp](#7-ví-dụ-tổng-hợp)
8. [Tham chiếu kỹ thuật](#8-tham-chiếu-kỹ-thuật)

---

## 1. Giá phòng theo đêm

Mỗi đêm khách ở là một dòng riêng (`reservation_room`). Giá được **chốt (snapshot)** lúc gán phòng — thay đổi giá hay luật giá sau đó không ảnh hưởng booking cũ.

### Công thức

> **Giá 1 đêm:**
> `nightly_rate = base_price × (1 + Σ % điều chỉnh / 100) + Σ điều chỉnh cố định`

> **Thuế phòng (VAT):**
> `tax_amount = nightly_rate × vat_percent / 100`
>
> VAT phòng: 8% đến 31/12/2026, 10% từ 01/01/2027

### Luật giá (Pricing Rule)

Nhiều luật khớp cùng một đêm được **cộng dồn**, không loại trừ nhau.

| Luật | Điều kiện | Kiểu | Giá trị |
|---|---|---|---:|
| Phụ thu cuối tuần | Thứ 6, Thứ 7 | % | +20% |
| Phụ thu ngày lễ | Tết, Noel, Năm mới | % | +50% |
| Giảm ở dài ngày | ≥ 5 đêm | % | −10% |

Mỗi luật kiểm tra 6 điều kiện: **active**, nằm trong **khoảng ngày** của luật, đúng **thứ trong tuần**, đúng **loại phòng** (hoặc áp tất cả), và số đêm nằm trong khoảng **min_nights – max_nights**.

### Ví dụ: Standard King 800.000₫/đêm, 5 đêm Thứ 4→Thứ 2, VAT 8%

| Đêm | Thứ | Luật khớp | Σ % | Giá đêm | Thuế |
|---|---|---|---|---:|---:|
| 1 | Thứ 4 | Dài ngày −10% | −10% | 720.000 | 57.600 |
| 2 | Thứ 5 | Dài ngày −10% | −10% | 720.000 | 57.600 |
| 3 | Thứ 6 | Cuối tuần +20%, Dài ngày −10% | +10% | 880.000 | 70.400 |
| 4 | Thứ 7 | Cuối tuần +20%, Dài ngày −10% | +10% | 880.000 | 70.400 |
| 5 | CN | Dài ngày −10% | −10% | 720.000 | 57.600 |
| **Tổng** | | | | **3.920.000** | **313.600** |

> **Walk-in = Web = cùng giá.** Không có rate plan riêng theo kênh.

---

## 2. Dịch vụ phát sinh

Mỗi lần ghi dịch vụ, giá và thuế được **snapshot** từ bảng `service` tại thời điểm ghi.

> **Chi phí dịch vụ:**
> `total = (quantity × unit_price) + tax_amount`
> `tax_amount = quantity × unit_price × service.tax_percent / 100`

**Ví dụ: 2 bữa sáng (80.000₫, VAT 10%)**

| Dịch vụ | Số lượng | Đơn giá | Thuế | Thành tiền |
|---|---:|---:|---:|---:|
| Bữa sáng | 2 | 80.000 | 16.000 | 176.000 |

Dịch vụ nhập sai → **Void** (đánh dấu, không xóa). Dòng VOID không tính vào hóa đơn.

---

## 3. Hóa đơn (Invoice)

Mỗi booking có **tối đa 1 invoice active** (không phải VOID). Lập lại = tính lại tại chỗ, không tạo bản thứ hai.

> **Tổng hóa đơn:**
> `total_amount = subtotal + tax_amount − discount_amount`

| Thành phần | Nguồn |
|---|---|
| `subtotal` | SUM(nightly_rate) của reservation_room active + SUM(quantity × unit_price) của service_usage active |
| `tax_amount` | SUM(tax_amount) phòng + SUM(tax_amount) dịch vụ |
| `discount_amount` | Giảm giá do lễ tân nhập (≥ 0, ≤ subtotal + tax) |

### Chi tiết dòng (Invoice Line)

Mỗi đêm phòng và mỗi lần dùng dịch vụ → 1 dòng:

**Dòng phòng:**
- `line_type = 'ROOM'`
- `unit_price` = nightly_rate
- `quantity` = 1
- `tax_amount` = thuế đêm đó

**Dòng dịch vụ:**
- `line_type = 'SERVICE'`
- `unit_price` = giá dịch vụ snapshot
- `quantity` = số lượng
- `tax_amount` = thuế dịch vụ

### Trạng thái hóa đơn

| Trạng thái | Ý nghĩa | Chuyển sang |
|---|---|---|
| DRAFT | Nháp (dự phòng) | UNPAID |
| UNPAID | Chưa thu tiền | PARTIAL, PAID, VOID |
| PARTIAL | Thu một phần | PAID, VOID |
| PAID | Đã thu đủ | PARTIAL (phát sinh thêm), VOID |
| VOID | Hủy hóa đơn | — |

---

## 4. Thanh toán & công nợ

Khách có thể trả **nhiều lần**. Mỗi lần thu → 1 bản ghi `payment`.

> **Công nợ:**
> `paid_amount = SUM(payment.amount) WHERE status = 'SUCCESS'`
>
> PENDING và FAILED không cộng. Refund (amount âm) tự trừ.

| Phương thức | Status khi tạo | Ghi chú |
|---|---|---|
| Tiền mặt / Chuyển khoản / POS | SUCCESS | Cộng ngay vào paid_amount |
| Cổng online (VNPay / MoMo) | PENDING | Chờ webhook → SUCCESS / FAILED |

> **Chống thu trùng:** `idempotency_key`, `reference_no`, `gateway_txn_id` đều UNIQUE. Gửi lại cùng key → trả bản ghi cũ, không tạo giao dịch mới.

### Quy tắc check-out

Chỉ cho check-out khi invoice đã **PAID** (paid_amount ≥ total_amount). Chưa trả đủ → hệ thống từ chối.

---

## 5. Hoàn tiền & hủy booking

### Điều kiện hủy

- Booking PENDING hoặc CONFIRMED
- Chưa check-in (`actual_check_in IS NULL`)
- Đã check-in → **không được hủy**

### Khi hủy

1. Giải phóng phòng: tất cả `reservation_room` → `is_active = false`
2. Reservation → CANCELLED (ghi lý do + thời gian)
3. Nếu đã thu tiền: tạo `payment` mới với `type = REFUND`, `amount < 0`

> **Hoàn tiền:**
> `payment.type = 'REFUND'` · `amount = −(số tiền hoàn)` · `original_payment_id` trỏ giao dịch gốc
>
> Refund âm → `paid_amount` giảm tự động (vì SUM tính cả số âm).

### Ví dụ: Hủy booking đã thu 500.000₫

| Giao dịch | Type | Amount | Status |
|---|---|---:|---|
| Thu ban đầu | PAYMENT | +500.000 | SUCCESS |
| Hoàn tiền | REFUND | −500.000 | SUCCESS |
| **paid_amount** | | **0** | |

---

## 6. Đổi phòng

Đổi phòng = **tính giá phòng mới**, không giữ giá phòng cũ.

1. Các dòng `reservation_room` cũ (đêm bị ảnh hưởng) → `is_active = false`, lưu `superseded_by`
2. Tạo dòng mới cho phòng mới, `nightly_rate` tính theo `base_price` phòng mới + pricing rule
3. Tính lại `total_room_amount` từ tất cả dòng active
4. Cập nhật invoice (subtotal, tax, total) nếu đã lập
5. Nếu đang ở (CHECKED_IN): phòng cũ → AVAILABLE, phòng mới → OCCUPIED

### Ví dụ: Đổi từ Standard (800.000₫) sang Deluxe (1.200.000₫), 2 đêm còn lại

| Đêm | Phòng cũ | Giá cũ | Phòng mới | Giá mới |
|---|---|---:|---|---:|
| Đêm 3 | 101 (STD) | ~~800.000~~ | 206 (DLX) | 1.200.000 |
| Đêm 4 | 101 (STD) | ~~800.000~~ | 206 (DLX) | 1.200.000 |
| **Chênh lệch 2 đêm** | | | | **+800.000** |

---

## 7. Ví dụ tổng hợp

Khách đặt Standard King, ở 3 đêm (Thứ 5 → Chủ nhật), dùng 2 bữa sáng, giảm giá 50.000₫.

### Tiền phòng

| Đêm | Thứ | Luật | Giá đêm | VAT 8% |
|---|---|---|---:|---:|
| 05/06 | Thứ 5 | — | 800.000 | 64.000 |
| 06/06 | Thứ 6 | Cuối tuần +20% | 960.000 | 76.800 |
| 07/06 | Thứ 7 | Cuối tuần +20% | 960.000 | 76.800 |
| **Tổng phòng** | | | **2.720.000** | **217.600** |

### Dịch vụ

| Dịch vụ | SL | Đơn giá | VAT 10% | Thành tiền |
|---|---:|---:|---:|---:|
| Bữa sáng | 2 | 80.000 | 16.000 | 176.000 |
| **Tổng dịch vụ** | | | | **176.000** |

### Hóa đơn

| Khoản mục | Số tiền (VND) |
|---|---:|
| Subtotal (phòng + dịch vụ trước thuế) | 2.880.000 |
| Thuế phòng (8%) | 217.600 |
| Thuế dịch vụ (10%) | 16.000 |
| Giảm giá | −50.000 |
| **Tổng thanh toán** | **3.063.600** |

> total = 2.880.000 + 217.600 + 16.000 − 50.000 = 3.063.600

---

## 8. Tham chiếu kỹ thuật

### Cấu trúc dữ liệu

```
reservation_room   → snapshot nightly_rate + tax_amount (1 row / đêm)
service_usage      → snapshot unit_price + tax_amount (1 row / lần dùng)
invoice            → subtotal + tax_amount − discount = total_amount
invoice_line       → 1 row per room-night + 1 row per service_usage
payment            → PAYMENT (amount > 0) | REFUND (amount < 0)
```

### File code chính

| File | Chức năng |
|---|---|
| `pricing/nightly-rate-calculator.ts` | Value Object — tính giá đêm in-memory, không query DB |
| `pricing/pricing.service.ts` | `loadRules()` 1 query → `NightlyRateCalculator`; `quote()` báo giá; `quoteSql()` pure SQL |
| `reservation/reservation.service.ts` | `create()` tạo booking + snapshot giá; `changeRoom()` đổi phòng + tính lại |
| `billing/billing.service.ts` | Invoice, payment, refund, webhook cổng |

### Luồng tính giá khi tạo booking

```
1. Load room + room_type + hotel         → 1 query
2. PricingService.loadRules()             → 1 query (tất cả rule active)
3. NightlyRateCalculator.calc() × N đêm  → 0 query (in-memory)
4. INSERT reservation                     → 1 query
5. INSERT reservation_room × N đêm       → N query
6. INSERT invoice UNPAID                  → 1 query
─────────────────────────────────────────
Tổng: 4 + N query (không N+1 cho pricing)
```

### DB Constraints liên quan

| Constraint | Mục đích |
|---|---|
| `uq_room_stay_active` | Chống overbooking (room_id + stay_date WHERE is_active) |
| `uq_invoice_active_reservation` | 1 invoice active / booking |
| `ck_invoice_total_formula` | total = subtotal + tax − discount |
| `ck_payment_amount_sign` | PAYMENT > 0, REFUND < 0 |
| `ck_reservation_cancel_unused` | Chỉ hủy khi chưa check-in |
| `uq_payment_gateway_txn` | Webhook idempotent |

### Quy tắc snapshot

> Giá, thuế, đơn giá dịch vụ được **chốt tại lúc ghi** vào `reservation_room` / `service_usage`. Thay đổi `room_type.base_price`, `hotel.vat_percent` hay `service.price` sau đó **chỉ ảnh hưởng booking mới**, không đổi booking cũ.
