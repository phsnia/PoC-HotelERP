# Audit Log — PMS PoC

> Cập nhật: 2026-12-05T03:50+07:00  
> Phạm vi: Hourly booking + Nightly booking + Pricing

## Lịch sử

| Thời gian | Người | Nội dung |
|-----------|-------|----------|
| 2026-12-05 03:40 | phsnia + Claude | Tạo audit ban đầu: hourly/nightly feature, 13 e2e test pass, 12 items tracked |
| 2026-12-05 03:50 | phsnia + Claude | Audit pricing vs tài liệu: 1 bug (quoteSql FIXED), 2 missing logic (min_nights, hourly cap), 3 nice-to-have |
| 2026-12-05 03:55 | phsnia + Claude | Fix #13 (quoteSql FIXED→FIXED_AMOUNT), #14 (min_nights filter), #15 (hourly cap + pricing rule). Bonus: fix quote-benchmark test field mismatch. All tests pass. |
| 2026-12-05 04:00 | phsnia + Claude | Tách domain model: `ReservationModel` (hourly pricing), refactor `PricingService.calcNightlyRate` dùng `NightlyRateCalculator` (xoá duplicate). 29/29 tests pass. |
| 2026-12-05 04:10 | phsnia + Claude | Rename `NightlyRateCalculator` → `PricingModel`, gom `quote()` vào model. Xoá `nightly-rate-calculator.ts`. Thêm 9 unit test cho PricingModel. 38/38 tests pass. |
| 2026-12-05 04:20 | phsnia + Claude | Xoá `quote-sql` (pure SQL endpoint + method + e2e test). Chỉ giữ quote qua PricingModel. 29/29 tests pass. |

---

## Trạng thái hiện tại

13/13 e2e test PASS. Cả 2 luồng hourly + nightly chạy đúng happy path.  
Code build OK, Swagger docs có description tiếng Việt cho toàn bộ 56 endpoint.

---

## Đã implement đúng tài liệu

| Rule | Mô tả | Nơi implement |
|------|--------|---------------|
| FR-18 | Hourly booking: giá thang bậc, cap ở giá đêm | `reservation.service.ts` create + recalcHourlyRate |
| BR-29 | HOURLY ⇒ check_in = check_out | `reservation.service.ts:37` |
| BR-30 | Cap ở giá đêm | `reservation.service.ts:307` |
| BR-31 | Giá thang bậc: block_price + extra × (giờ − block_hours) | `reservation.service.ts:304-305` |
| BR-32 | Quay vòng phòng (CLEANING → AVAILABLE) | check-out → CLEANING → completeClean → AVAILABLE |
| RES_007 | booking_type enum NIGHTLY/HOURLY | DTO @IsIn + DB column |
| DB | Constraint ck_reservation_dates cho phép cùng ngày khi HOURLY | `Database-constraints.sql:82` |
| BR-08 | Pricing cộng dồn: Base × (1 + Σ%) + Σ fixed | `NightlyRateCalculator.calc:55` |
| BR-09 | Thuế snapshot: nightly_rate × vat_percent tại lúc gán | `reservation.service.ts` create |
| BR-18 | Snapshot giá phòng lúc gán (không đổi khi config đổi) | `reservation_room.nightly_rate` |
| BR-24 | Một giá cho mọi kênh (walk-in = web) | Cùng base_price + rule |
| FR-10 | CRUD pricing rule (4 endpoint) | `pricing.controller.ts` |
| FR-10.2 | Báo giá (quote) | `pricing-quote.controller.ts` |
| §5.3 | DOW columns (cuối tuần/ngày lễ) + PERCENTAGE/FIXED_AMOUNT | `pricing_rule` table + DTO |
| PRICE_001 | `end_date >= start_date` | DB constraint |
| PRICE_002 | `min_nights >= 0, max_nights >= min_nights` | DB constraint |

---

## Chưa implement — cần làm sau

### P1 — Nên làm trước production

| # | Rule | Mô tả | File cần sửa | Ghi chú |
|---|------|--------|---------------|---------|
| 1 | **BR-28** | Hourly chỉ trước 21h — từ chối tạo booking giờ sau 21:00 timezone KS | `reservation.service.ts` create() | Thêm 1 check `new Date().getHours() >= 21` → BadRequest. Cần lấy timezone từ hotel config. |
| 2 | **ROOM_008** | `hourly_block_hours` range 1–4 | `Database-constraints.sql`, `create-room-type.dto.ts` | Thêm DB CHECK + DTO @Max(4). Hiện chỉ có @Min(1). |
| ~~13~~ | ~~Bug~~ | ~~`quoteSql` dùng `'FIXED'` thay vì `'FIXED_AMOUNT'`~~ | `pricing.service.ts` | **DONE** — sửa 2 chỗ `'FIXED'` → `'FIXED_AMOUNT'` trong CTE. |
| ~~14~~ | ~~Missing~~ | ~~`min_nights`/`max_nights` không filter khi tính giá~~ | `nightly-rate-calculator.ts`, `pricing.service.ts` | **DONE** — thêm min/max vào PricingRuleRow + filter trong calc(), loadRules truyền totalNights, quoteSql thêm WHERE. |

### P2 — Nice to have

| # | Mô tả | File cần sửa | Ghi chú |
|---|--------|---------------|---------|
| 3 | Hourly recalc khi invoice đã PAID: checkout recalc rate nhưng invoice PAID không bị update → mismatch nếu giờ thực > block | `reservation.service.ts` recalcHourlyRate | Option A: recalc TRƯỚC khi check invoice PAID. Option B: tạo invoice phụ trội. Option C: giữ nguyên (lễ tân tính tay — OK cho KS nhỏ). |
| 4 | `regenerateInvoice()` không có hourly-specific description | `reservation.service.ts` regenerateInvoice | Invoice line ghi "Phòng X — Y giờ" thay vì format nightly. |
| 5 | Hourly availability: không phân biệt với nightly trong query availability | `room.service.ts` findAvailability | Phòng đang hourly vẫn block cả ngày trong availability check. Chấp nhận được cho KS nhỏ. |
| 6 | ROOM_006/007: validate hourly_block_price > 0 và hourly_extra_price > 0 khi NOT NULL | `Database-constraints.sql`, DTO | Hiện chỉ @Min(0) → cho phép giá = 0. |
| ~~15~~ | ~~Hourly cap so với base_price thuần, không tính pricing rule~~ | `reservation.service.ts` recalcHourlyRate | **DONE** — cap giờ dùng `calcNightlyRate()` (base_price + pricing rule) thay vì `base_price` thuần. |
| 16 | DTO pricing rule: `end_date` không validate `>= start_date` ở App | `create-pricing-rule.dto.ts` | Chỉ có DB constraint → lỗi 500 thay vì 400. |
| 17 | DTO pricing rule: `min_nights` thiếu `@Min(0)` | `create-pricing-rule.dto.ts` | Cho phép âm qua App → DB constraint chặn → 500 thay vì 400. |
| 18 | `adjustment_value` cho phép âm cho FIXED_AMOUNT | DTO + DB | Giảm giá cố định = âm VND? Tài liệu không rõ. Có thể OK. |

### P3 — Test gaps (không block ship)

| # | Mô tả | Ghi chú |
|---|--------|---------|
| 7 | Test recalc giá thang bậc thực tế (giờ > block_hours) | Cần mock time hoặc unit test trực tiếp recalcHourlyRate với giờ giả lập |
| 8 | Test cap ở giá đêm (tổng hourly >= base_price) | Tương tự — cần giả lập nhiều giờ |
| 9 | Test quay vòng cùng phòng: hourly → dọn → nightly cùng ngày cùng phòng | Hiện test dùng 2 phòng khác nhau |
| 10 | Test BR-28 cutoff 21h | Chờ implement #1 trước |

---

## API endpoint còn thiếu (từ audit trước)

| # | Endpoint | Mức độ |
|---|----------|--------|
| 11 | `PATCH /reservations/{id}` — sửa reservation (ngày, ghi chú) | Major |
| 12 | `GET /roles` — danh sách role | Minor |

---

## Ghi chú kỹ thuật

- DB migration thủ công: cột mới đã ALTER TABLE trên DB dev, file `migrate.sql` + `Database-constraints.sql` đã cập nhật nhưng chưa có migration versioning.
- Seed data: `seed.sql` có giá hourly cho 4 room type (STD 150k/50k, DLX 200k/70k, FAM 300k/100k, SUI 400k/150k).
- pg type parser OID 1700 (numeric) trả number, không phải string — cẩn thận khi so sánh.
