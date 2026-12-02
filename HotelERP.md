# TÀI LIỆU NGHIỆP VỤ & THIẾT KẾ HỆ THỐNG HotelERP

> **Phiên bản:** 1.3 · **Phạm vi:** Khách sạn Long Hậu — 1 chi nhánh, ~20 phòng
> **Cấu trúc:** Phần I (nghiệp vụ) + Phần II (đặc tả & thiết kế kỹ thuật)
> **Quyết định phạm vi:** 1 PostgreSQL dùng chung · Website riêng (guest, không tài khoản) · Không OTA · Không giữ phòng tạm · 1 giá chung · Thanh toán online qua VNPay/MoMo · Swing dùng Hibernate repository

---

## Mục lục

1. [Mô tả bài toán](#1-mô-tả-bài-toán)
2. [Phân tích phần mềm](#2-phân-tích-phần-mềm)
3. [Use Case](#3-use-case)
4. [Phân hệ và Workflow hệ thống](#4-phân-hệ-và-workflow-hệ-thống)
5. [Thiết kế các thực thể nghiệp vụ](#5-thiết-kế-các-thực-thể-nghiệp-vụ)
6. [Quản lý tài chính và hóa đơn](#6-quản-lý-tài-chính-và-hóa-đơn)
7. [Nguyên tắc phát triển hệ thống](#7-nguyên-tắc-phát-triển-hệ-thống)
8. [Đặc tả yêu cầu phần mềm chi tiết](#8-đặc-tả-yêu-cầu-phần-mềm-chi-tiết)
9. [Mô hình hóa hệ thống](#9-mô-hình-hóa-hệ-thống)
10. [Thiết kế cơ sở dữ liệu](#10-thiết-kế-cơ-sở-dữ-liệu)
11. [Kiến trúc phần mềm](#11-kiến-trúc-phần-mềm)
12. [Đặc tả API](#12-đặc-tả-api)

---

## 1. Mô tả bài toán

### 1.1 Bối cảnh

Khách sạn Long Hậu quy mô nhỏ:

| Hạng mục | Thông tin |
|---|---|
| **Quy mô** | ~20 phòng, 1 chi nhánh |
| **Nhân sự** | 1–2 lễ tân, 1 nhân viên vệ sinh |
| **Kênh đặt** | Khách đến trực tiếp (walk-in). Tương lai tăng quy mô: tự chạy website |

### 1.2 Quy trình vận hành

1. Tiếp nhận yêu cầu.
2. Check phòng trống.
3. Báo giá.
4. Xác nhận đặt phòng.
5. Check-in.
6. Ghi dịch vụ phát sinh.
7. Lập hóa đơn check-out.
8. Thu tiền.
9. Check-out.
10. Dọn phòng.
11. Sẵn sàng đón khách mới.

> **Mục tiêu PMS:** Số hóa quy trình, giảm sai sót, quản lý phòng, khách, hóa đơn, thanh toán thời gian thực. Thiết kế đơn giản, tuân thủ best practices, dễ mở rộng.

---

## 2. Phân tích phần mềm

### 2.1 Mục tiêu hệ thống

Hỗ trợ vận hành hằng ngày:

- Quản lý phòng và trạng thái phòng.
- Quản lý khách hàng.
- Quản lý đặt phòng.
- Hỗ trợ check-in/check-out.
- Quản lý dịch vụ.
- Quản lý hóa đơn và thanh toán.
- Ghi log thao tác nhân viên.
- Website đặt phòng riêng (khách vãng lai, không tài khoản).
- Làm nền tảng tích hợp OTA sau này.

### 2.2 Vai trò hệ thống (Roles)

| Vai trò | Mô tả |
|---|---|
| **Lễ tân (Receptionist)** | Quản lý khách, tạo đặt phòng, gán phòng, check-in, check-out, ghi dịch vụ, lập hóa đơn, thu tiền. |
| **Nhân viên vệ sinh (Housekeeping)** | Xem danh sách phòng cần dọn, cập nhật trạng thái phòng đã dọn xong. |
| **Quản lý (Manager)** | Quản lý user, xem báo cáo, check log hệ thống, cấu hình giá phòng. |
| **Khách online (Guest)** | Đặt phòng trên website, không có tài khoản; chỉ dùng endpoint public. |

### 2.3 Yêu cầu chức năng (Functional Requirements)

| Mã | Nhóm | Mô tả |
|---|---|---|
| **FR-01** | User | Đăng nhập, đăng xuất, phân quyền role, quản lý tài khoản. |
| **FR-02** | Hotel | Xem, sửa thông tin khách sạn. |
| **FR-03** | Room Type | Tạo, sửa, ngừng loại phòng. Thuộc tính: *Tên, sức chứa, giá cơ bản*. |
| **FR-04** | Room | Tạo, sửa phòng. Theo dõi trạng thái: `AVAILABLE`, `OCCUPIED`, `CLEANING`, `MAINTENANCE` (lưu DB). `RESERVED` là trạng thái phái sinh từ reservation_room, không lưu trực tiếp vào DB. |
| **FR-05** | Customer | Tạo, sửa, tra cứu khách. Thuộc tính: *Họ tên, điện thoại, email, quốc tịch, passport*. |
| **FR-06** | Reservation | Tạo, sửa, hủy, tra cứu đặt phòng. Chỉ hủy khi chưa check-in; hoàn tiền theo §6.3. Thuộc tính: *Khách, ngày đến, ngày đi, số khách, nguồn đặt*. |
| **FR-07** | Assign Room | Gán phòng cho booking, check phòng trống, chặn overbooking. |
| **FR-08** | Check-In | Thực hiện check-in, lưu `actual_check_in`, đổi phòng sang `OCCUPIED`. |
| **FR-09** | In-house Guest | Khai báo danh sách người ở thực tế, passport, quốc tịch. |
| **FR-10** | Pricing | Cấu hình Pricing Rule tự động tính giá (cuối tuần, ngày lễ, ở dài ngày). |
| **FR-11** | Service | Tạo, sửa, dừng dịch vụ (giặt ủi, mini bar, spa). |
| **FR-12** | Service Usage | Ghi nhận dịch vụ khách dùng, tự động tính tiền. |
| **FR-13** | Invoice | Tạo hóa đơn có dòng chi tiết (`invoice_line`). Tổng = Tiền phòng + Tiền dịch vụ + Thuế VAT − Giảm giá. |
| **FR-14** | Payment | Ghi thanh toán, cho trả nhiều lần, theo dõi công nợ. |
| **FR-15** | Check-Out | Thực hiện check-out, lưu `actual_check_out`, đổi phòng sang `CLEANING`. |
| **FR-16** | Housekeeping | Xem danh sách cần dọn, xác nhận xong đổi `CLEANING` → `AVAILABLE`. |
| **FR-17** | Audit Log | Ghi vết hành động: tạo/sửa/xóa, check-in, check-out, thanh toán. |

### 2.4 Yêu cầu phi chức năng (Non-Functional Requirements)

| Mã | Nhóm | Mô tả |
|---|---|---|
| **NFR-01** | Perf | Phản hồi < 2s. Tìm booking < 3s. |
| **NFR-02** | Data Integrity | Chặn đặt trùng phòng. Chặn check-in phòng `OCCUPIED`. Chặn check-out khi chưa check-in. Chặn thu tiền âm. |
| **NFR-03** | Security | Hash mật khẩu. Bắt buộc login. Phân quyền role. |
| **NFR-04** | Scalability | Website đặt online dùng chung domain; sẵn sàng kết nối OTA sau này mà không sửa core. |
| **NFR-05** | Audit | Lưu log mọi thay đổi quan trọng. |
| **NFR-06** | Backup | Backup tự động định kỳ, có phương án khôi phục. |

### 2.5 Phạm vi MVP

Bao gồm các module lõi:

- Authentication
- Room Management
- Customer Management
- Reservation
- Check-in / Check-out
- Service Usage
- Invoice
- Payment
- Website booking (guest)
- Audit Log

### 2.6 Nguyên tắc thiết kế

1. **`Reservation` làm trung tâm** — mọi thứ liên kết vào đây.
2. **Tập trung vận hành thực tế tại quầy.**
3. **Không over-engineering** — giữ đơn giản, gọn nhẹ.

---

## 3. Use Case

### 3.1 Danh sách Use Case

| Mã | Tên | Actor |
|---|---|---|
| UC-01 | Quản lý khách hàng | Lễ tân |
| UC-02 | Đặt phòng | Lễ tân |
| UC-03 | Gán phòng | Lễ tân |
| UC-04 | Check-in | Lễ tân |
| UC-05 | Quản lý khách lưu trú | Lễ tân |
| UC-06 | Ghi nhận dịch vụ | Lễ tân |
| UC-07 | Lập hóa đơn | Lễ tân |
| UC-08 | Thanh toán | Lễ tân |
| UC-09 | Check-out | Lễ tân |
| UC-10 | Dọn phòng | Vệ sinh |
| UC-11 | Quản lý giá phòng | Quản lý |
| UC-12 | Xem nhật ký hệ thống | Quản lý |
| UC-13 | Hủy booking & hoàn tiền | Lễ tân / Quản lý |
| UC-14 | Đặt phòng online (guest) | Khách online |
| UC-15 | Thanh toán online qua cổng | Khách online |
| UC-16 | Quản lý user & role | Quản lý |

### 3.2 Chi tiết Use Case

#### UC-01 – Quản lý khách hàng

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Đã login |
| **Flow** | Mở màn hình khách → Nhập thông tin → Hệ thống validate → Lưu |
| **Result** | Tạo/sửa thành công hồ sơ `Customer` |

#### UC-02 – Đặt phòng

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Khách đã tồn tại (hoặc tạo mới). Có phòng trống hợp lệ. |
| **Flow** | Tìm khách → Nhập ngày đến/đi → Chọn loại phòng → Hệ thống check trống + tính giá → Xác nhận → Lưu. Walk-in có thể gán phòng ngay khi tạo booking (1 bước, gửi `room_id`) hoặc gán sau (2 bước, xem UC-03). |
| **Result** | Tạo `Reservation` mới. Walk-in và Web đều tạo thẳng `CONFIRMED`; `PENDING` chỉ dự phòng cho kênh cần xác nhận tay. |

#### UC-03 – Gán phòng

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Booking trạng thái hợp lệ |
| **Flow** | Mở booking → Xem phòng trống → Chọn phòng → Hệ thống check trùng → Tạo `Reservation Room` |
| **Result** | Booking liên kết số phòng thực tế. Sơ đồ phòng hiển thị `RESERVED` (trạng thái phái sinh từ `reservation_room`, không ghi vào `room.status`). |

#### UC-04 – Check-in

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Booking `CONFIRMED`, đã gán phòng |
| **Flow** | Tìm booking → Check thông tin khách + phòng → Bấm Check-in → Hệ thống ghi `actual_check_in` + đổi trạng thái |
| **Result** | `Reservation` → `CHECKED_IN`, `Room` → `OCCUPIED` |

#### UC-05 – Quản lý khách lưu trú

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Booking tồn tại |
| **Flow** | Mở booking → Thêm khách đi cùng → Nhập tên, passport, quốc tịch → Lưu |
| **Result** | Ghi nhận danh sách người ở thực tế (`Reservation Guest`) |

#### UC-06 – Ghi nhận dịch vụ

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Khách đang lưu trú (`IN HOUSE`) |
| **Flow** | Chọn phòng/booking → Chọn dịch vụ từ danh mục → Nhập số lượng → Hệ thống tính tiền → Lưu |
| **Result** | Tạo bản ghi `Service Usage` |

#### UC-07 – Lập hóa đơn

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Booking có phát sinh chi phí |
| **Flow** | Chọn booking → Hệ thống tự gom tiền phòng + tiền dịch vụ → Cộng thuế/giảm giá → Tạo `Invoice` |
| **Result** | Xuất hóa đơn tổng trạng thái chờ thu tiền |

#### UC-08 – Thanh toán

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Đã lập `Invoice` |
| **Flow** | Mở hóa đơn → Nhập số tiền thu thực tế → Chọn phương thức → Hệ thống lưu `Payment` + cập nhật công nợ |
| **Result** | Cập nhật số tiền đã thu, đổi trạng thái hóa đơn dựa trên số dư |

#### UC-09 – Check-out

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân |
| **Pre-condition** | Booking `CHECKED_IN`. Hóa đơn đã thu đủ (`PAID`). |
| **Flow** | Check công nợ hóa đơn (bằng 0) → Bấm Check-out → Hệ thống lưu `actual_check_out` + đổi trạng thái |
| **Result** | `Reservation` → `CHECKED_OUT`, `Room` → `CLEANING` |

#### UC-10 – Dọn phòng

| Thành phần | Nội dung |
|---|---|
| **Actor** | Vệ sinh |
| **Pre-condition** | Phòng hiển thị `CLEANING` |
| **Flow** | Xem danh sách phòng cần dọn → Dọn thực tế → Bấm hoàn thành dọn |
| **Result** | `Room` đổi từ `CLEANING` → `AVAILABLE` |

#### UC-11 – Quản lý giá phòng

| Thành phần | Nội dung |
|---|---|
| **Actor** | Quản lý |
| **Pre-condition** | Có sẵn `Room Type` |
| **Flow** | Tạo `Pricing Rule` → Chọn loại phòng → Cài khung thời gian → Chọn kiểu tăng/giảm (% hoặc số tiền) → Kích hoạt |
| **Result** | Lưu cấu hình luật giá tự động |

#### UC-12 – Xem nhật ký hệ thống

| Thành phần | Nội dung |
|---|---|
| **Actor** | Quản lý |
| **Pre-condition** | Có quyền admin/manager |
| **Flow** | Mở màn hình `Audit Log` → Chọn khoảng thời gian/nhân viên → Tra cứu → Xem chi tiết thay đổi dữ liệu |
| **Result** | Hiển thị toàn bộ lịch sử thao tác |

#### UC-13 – Hủy booking & hoàn tiền

| Thành phần | Nội dung |
|---|---|
| **Actor** | Lễ tân (hủy), Quản lý (duyệt hoàn tiền) |
| **Pre-condition** | Booking `PENDING`/`CONFIRMED`, chưa check-in (`actual_check_in IS NULL`) |
| **Flow** | Mở booking → Bấm Hủy → Nhập lý do → Hệ thống kiểm tra phòng chưa sử dụng → Giải phóng phòng → Nếu đã thu tiền, tạo refund cho phần chưa dùng |
| **Result** | `Reservation` → `CANCELLED`; toàn bộ `reservation_room` set `is_active = false`; hoàn tiền ghi `payment.type = REFUND` (amount âm) |

#### UC-14 – Đặt phòng online (guest)

| Thành phần | Nội dung |
|---|---|
| **Actor** | Khách online (không tài khoản) |
| **Pre-condition** | Còn phòng trống cho ngày yêu cầu |
| **Flow** | Chọn loại phòng + ngày trên website → Nhập tên, SĐT, email → Hệ thống tìm/tạo customer + tạo reservation `CONFIRMED` + gán phòng vật lý ngay + tạo invoice `UNPAID` |
| **Result** | Booking `CONFIRMED`, `booking_source = WEB`, invoice sẵn sàng để thanh toán online hoặc trả tại quầy |

#### UC-15 – Thanh toán online qua cổng

| Thành phần | Nội dung |
|---|---|
| **Actor** | Khách online |
| **Pre-condition** | Có invoice `UNPAID`/`PARTIAL` |
| **Flow** | Chọn cổng (VNPay/MoMo) → Hệ thống tạo payment `PENDING` + trả URL cổng → Khách thanh toán → Cổng gửi webhook → Hệ thống verify chữ ký + cập nhật payment `SUCCESS`/`FAILED` |
| **Result** | Payment `SUCCESS` → invoice `paid_amount` tăng. Webhook trùng không tạo giao dịch thứ hai. |

#### UC-16 – Quản lý user & role

| Thành phần | Nội dung |
|---|---|
| **Actor** | Quản lý |
| **Pre-condition** | Có quyền Manager |
| **Flow** | Tạo/sửa tài khoản nhân viên → Gán role (Receptionist, Housekeeping, Manager) |
| **Result** | User sẵn sàng đăng nhập với quyền tương ứng |

---

## 4. Phân hệ và Workflow hệ thống

### 4.1 Danh sách phân hệ (Modules)

| Mã | Phân hệ | Thực thể / Chức năng |
|---|---|---|
| **AUTH** | Xác thực & phân quyền | User, Role, Permission |
| **HOTEL** | Thông tin khách sạn | Hotel info |
| **ROOM** | Phòng | Room Type, Room |
| **CUSTOMER** | Khách hàng | Customer profile |
| **RESERVATION** | Đặt phòng | Reservation, Reservation Room, Reservation Guest |
| **PRICING** | Giá phòng | Pricing Rule |
| **SERVICE** | Dịch vụ | Service, Service Usage |
| **BILLING** | Hóa đơn & thanh toán | Invoice, Invoice Line, Payment |
| **SYSTEM** | Hệ thống | Audit Log (chạy ngầm, lưu vết tất cả các module) |

### 4.2 Sơ đồ phân hệ kiến trúc

```mermaid
flowchart LR
    ERP["HotelERP"]

    ERP --> AUTH["AUTH"]
    ERP --> HOTEL["HOTEL"]
    ERP --> ROOM["ROOM"]
    ERP --> CUSTOMER["CUSTOMER"]
    ERP --> RESERVATION["RESERVATION"]
    ERP --> PRICING["PRICING"]
    ERP --> SERVICE["SERVICE"]
    ERP --> BILLING["BILLING"]
    ERP --> SYSTEM["SYSTEM"]

    AUTH --> A1["User"]
    AUTH --> A2["Role"]
    AUTH --> A3["Permission"]

    HOTEL --> H1["Hotel Info"]

    ROOM --> R1["Room Type"]
    ROOM --> R2["Room"]

    CUSTOMER --> C1["Customer Profile"]

    RESERVATION --> RS1["Reservation"]
    RESERVATION --> RS2["Reservation Room"]
    RESERVATION --> RS3["Reservation Guest"]

    PRICING --> P1["Pricing Rule"]

    SERVICE --> S1["Service"]
    SERVICE --> S2["Service Usage"]

    BILLING --> B1["Invoice"]
    BILLING --> B3["Invoice Line"]
    BILLING --> B2["Payment"]

    SYSTEM --> SY1["Audit Log"]

    classDef module fill:#1f6feb,color:#ffffff,stroke:#0b3d91,stroke-width:1px;
    classDef entity fill:#eef4ff,color:#111111,stroke:#7aa7ff,stroke-width:1px;

    class ERP,AUTH,HOTEL,ROOM,CUSTOMER,RESERVATION,PRICING,SERVICE,BILLING,SYSTEM module;
    class A1,A2,A3,H1,R1,R2,C1,RS1,RS2,RS3,P1,S1,S2,B1,B2,B3,SY1 entity;
```

### 4.3 Sơ đồ Workflow đặt phòng tổng thể

```mermaid
flowchart TD
    A["Tạo đặt phòng"] --> B["Xác nhận đặt phòng<br/>(CONFIRMED)"]
    B --> C["Gán phòng thực tế"]
    C --> D["Thực hiện Check-in"]
    D -.->|"Cập nhật"| D1(["Room: OCCUPIED"])
    D --> E["Khách lưu trú<br/>(In House)"]
    E --> F["Khách sử dụng dịch vụ"]
    F -.->|"Tạo"| F1(["Service Usage"])
    F --> G["Lập hóa đơn tổng<br/>(Invoice)"]
    G --> H["Nhận thanh toán"]
    H -.->|"Cập nhật"| H1(["Invoice: PAID"])
    H --> I["Thực hiện Check-out"]
    I -.->|"Cập nhật"| I1(["Room: CLEANING"])
    I --> J["Nhân viên dọn phòng"]
    J -.->|"Cập nhật"| J1(["Room: AVAILABLE"])
    J --> K["Phòng sẵn sàng bán lại"]
```

---

## 5. Thiết kế các thực thể nghiệp vụ

### 5.1 Khách sạn & Loại phòng

| Thực thể | Thuộc tính |
|---|---|
| **Hotel** | Tên, mã định danh, địa chỉ, điện thoại, email, múi giờ (`Asia/Ho_Chi_Minh`), tiền tệ (`VND`), thuế GTGT phòng (`vat_percent`). |
| **Room Type** | Tên (Standard, Deluxe, Family, Suite), sức chứa, giá cơ bản (Base Rate). |
| **Room** | Gắn liền với một Room Type cụ thể. Ví dụ số phòng: 101, 102, 201... |

### 5.2 Sơ đồ vòng đời trạng thái phòng (Room Status Lifecycle)

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE

    AVAILABLE --> OCCUPIED: Khách đến / Check-in
    OCCUPIED --> CLEANING: Check-out
    CLEANING --> AVAILABLE: Dọn dẹp xong

    AVAILABLE --> MAINTENANCE: Bảo trì
    CLEANING --> MAINTENANCE: Bảo trì
    OCCUPIED --> MAINTENANCE: Sự cố đột xuất
    MAINTENANCE --> AVAILABLE: Hoàn tất bảo trì
```

> `RESERVED` **không phải** trạng thái lưu trong DB. Sơ đồ phòng hiển thị `RESERVED` khi `reservation_room` có bản ghi `is_active = true` cho ngày tương ứng.

| Trạng thái | Ý nghĩa |
|---|---|
| `AVAILABLE` | Sẵn sàng đón khách |
| `RESERVED` | Đã giữ chỗ *(phái sinh — UI tính từ reservation_room, không lưu trực tiếp vào DB)* |
| `OCCUPIED` | Đang có khách lưu trú |
| `CLEANING` | Đang dọn phòng |
| `MAINTENANCE` | Đang bảo trì |

### 5.3 Quy tắc giá (Pricing Rules)

Tính toán tự động:

> **Giá cuối cùng** = Giá cơ bản × (1 + Σ % điều chỉnh) + Σ điều chỉnh tiền mặt

Nhiều rule trùng ngày được **cộng dồn**. `priority` chỉ dùng để sắp xếp hiển thị, không quyết định rule nào thắng. Ví dụ: cuối tuần +20% và ở dài ngày −10% trên giá 1.000.000 → 1.100.000.

| Cơ chế rule | Điều kiện | Điều chỉnh |
|---|---|---|
| Cuối tuần | Thứ 6, Thứ 7 | +20% |
| Ngày lễ | Tết, Noel, Năm mới | +50% |
| Ở dài ngày | ≥ 5 đêm | −10% |

**Kiểu tăng giảm:** theo phần trăm (`%`) hoặc số tiền cố định (`VND`).

### 5.4 Sơ đồ vòng đời đặt phòng (Reservation Lifecycle)

```mermaid
stateDiagram-v2
    [*] --> PENDING: Tạo đặt (kênh cần xác nhận tay)
    [*] --> CONFIRMED: Walk-in / Web

    PENDING --> CONFIRMED: Xác nhận
    PENDING --> CANCELLED: Hủy đặt
    CONFIRMED --> CANCELLED: Khách hủy
    CONFIRMED --> CHECKED_IN: Khách đến
    CHECKED_IN --> CHECKED_OUT: Khách trả phòng

    CANCELLED --> [*]
    CHECKED_OUT --> [*]
```

| Trạng thái | Ý nghĩa |
|---|---|
| `PENDING` | Chờ xác nhận tay (dự phòng; walk-in và Web bỏ qua bước này) |
| `CONFIRMED` | Đã xác nhận |
| `CHECKED_IN` | Đang ở |
| `CHECKED_OUT` | Đã trả phòng (hoàn thành) |
| `CANCELLED` | Đã hủy |

### 5.5 Đổi phòng (Room Move)

Khi khách đổi phòng:

1. Đánh dấu các dòng `reservation_room` cũ của đêm bị ảnh hưởng `is_active = false`, giữ `superseded_by`.
2. Tạo `reservation_room` mới cho phòng mới.
3. `nightly_rate` của dòng mới = **giá của phòng mới** theo ngày (base price + pricing rule), **không giữ giá phòng cũ**.
4. Tính lại `reservation.total_room_amount` và hóa đơn (nếu đã lập) chỉ từ các dòng `is_active = true`.

---

## 6. Quản lý tài chính và hóa đơn

### 6.1 Lập hóa đơn (Invoice Processing)

Gom toàn bộ chi phí trong thời gian khách ở.

> **Tổng thanh toán** = Tạm tính (Phòng + Dịch vụ) + Thuế (VAT) − Giảm giá

**Ví dụ mẫu hóa đơn:**

| Khoản mục | Số tiền (VND) |
|---|---:|
| Tiền phòng | 3.000.000 |
| Mini Bar | 200.000 |
| Giặt ủi | 100.000 |
| **Tạm tính** | **3.300.000** |
| VAT phòng (8%) | 240.000 |
| VAT dịch vụ (10%) | 30.000 |
| **Tổng tiền** | **3.570.000** |

> VAT phòng: 8% đến 31/12/2026 (NĐ 174/2025/NĐ-CP), 10% từ 01/01/2027. VAT dịch vụ theo `service.tax_percent`. Hóa đơn in theo từng dòng `invoice_line` (mỗi đêm phòng / mỗi dịch vụ một dòng).

**Trạng thái hóa đơn:** `DRAFT`, `UNPAID`, `PARTIAL`, `PAID`, `VOID`.

| Trạng thái | Ý nghĩa |
|---|---|
| `DRAFT` | Nháp |
| `UNPAID` | Chưa thanh toán |
| `PARTIAL` | Thanh toán một phần |
| `PAID` | Đã thanh toán đủ |
| `VOID` | Hóa đơn bị hủy |

### 6.2 Xử lý thanh toán

| Trường hợp | Điều kiện | Trạng thái hóa đơn |
|---|---|---|
| Thanh toán một phần | Số tiền trả < Tổng hóa đơn | `PARTIAL` |
| Thanh toán đủ | Tổng tiền đã trả ≥ Tổng hóa đơn | `PAID` |

**Phương thức thanh toán:** Tiền mặt, Thẻ, Chuyển khoản, Ví điện tử, Cổng online (VNPay/MoMo).

**Trạng thái giao dịch:** `PENDING` (chờ webhook cổng), `SUCCESS`, `FAILED`, `REVERSED`. Chỉ `SUCCESS` mới cộng vào `invoice.paid_amount`.

### 6.3 Hủy booking và hoàn tiền

**Điều kiện hủy:** chỉ khi booking `PENDING`/`CONFIRMED` và **phòng chưa được sử dụng** (`actual_check_in IS NULL`). Booking đã `CHECKED_IN`/`CHECKED_OUT` không được hủy.

**Điều kiện hoàn tiền:** chỉ hoàn 100% tiền phòng và dịch vụ **chưa sử dụng**. Đêm đã ở và dịch vụ đã dùng không hoàn.

| Trường hợp | Xử lý |
|---|---|
| Chưa thu tiền | Hủy booking, không tạo refund |
| Đã thu tiền, chưa check-in | Tạo `payment.type = REFUND`, `amount` âm, `original_payment_id` trỏ giao dịch gốc |
| Đã check-in | Không cho hủy; xử lý như check-out/điều chỉnh hóa đơn |

`invoice.paid_amount = SUM(payment.amount) WHERE status = 'SUCCESS'` — refund âm tự trừ.

Hủy booking phải set `is_active = false` cho toàn bộ `reservation_room` để giải phóng phòng cho đêm đó.

---

## 7. Nguyên tắc phát triển hệ thống

### Không làm ở giai đoạn MVP (chống over-engineering)

- Workflow Engine
- Metadata Engine
- Custom Field Engine
- Dynamic Rule Engine
- Revenue Management Engine
- Loyalty System
- Channel Manager

### Module mở rộng sau này (Post-MVP)

- Phân hệ dọn phòng chuyên sâu
- Tích hợp API sàn OTA
- Bộ đồng bộ phòng (Channel Manager)
- POS

---

# PHẦN II — ĐẶC TẢ VÀ THIẾT KẾ HỆ THỐNG

> Tham chiếu kỹ thuật: `Database.dbml` v0.8 · `Database-constraints.sql` v1.2 · tài liệu này v1.3

## 8. Đặc tả yêu cầu phần mềm chi tiết

### 8.1 Mục đích và phạm vi

Chuyển các yêu cầu nghiệp vụ ở Phần I thành đặc tả **kiểm thử được**: mỗi yêu cầu có đầu vào, xử lý, đầu ra, quy tắc và tiêu chí chấp nhận.

| Hạng mục | Nội dung |
|---|---|
| Phạm vi | MVP 9 phân hệ, 1 chi nhánh, ~20 phòng, 1 PostgreSQL dùng chung cho 2 dự án |
| Người dùng | 1–2 lễ tân, 1 housekeeping, 1 quản lý; khách đặt web (guest, không tài khoản) |
| Kênh | Walk-in & phone; website riêng của khách sạn (không OTA) |
| Thanh toán | Tại quầy: tiền mặt/chuyển khoản/POS; online: cổng VNPay/MoMo |
| Ngoài phạm vi | Channel manager/OTA, loyalty, POS, hóa đơn điện tử |

**Định nghĩa:**

- **Room-night**: một dòng `reservation_room` cho một `room_id` + một `stay_date`.
- **Active row**: `reservation_room.is_active = true` hoặc `service_usage.status = 'ACTIVE'`.
- **Snapshot**: giá/thuế được chốt tại thời điểm ghi nhận, không đổi khi cấu hình thay đổi.
- **Void**: đánh dấu hủy bằng trạng thái, không xóa vật lý.
- **Idempotency**: khóa do client sinh, lưu cùng bản ghi và chặn trùng bằng UNIQUE ở DB; gửi lại cùng khóa trả bản ghi cũ.

### 8.2 Actor và ma trận quyền

| Chức năng | Lễ tân | Housekeeping | Quản lý |
|---|:---:|:---:|:---:|
| Đăng nhập / đổi mật khẩu | ✅ | ✅ | ✅ |
| Quản lý user / role | — | — | ✅ |
| Cấu hình khách sạn, thuế | — | — | ✅ |
| Room Type / Room | Xem | Xem | ✅ |
| Cập nhật trạng thái phòng | ✅ | ✅ (CLEANING → AVAILABLE) | ✅ |
| Customer | ✅ | — | ✅ |
| Reservation / Assign / Check-in / Check-out | ✅ | — | ✅ |
| Reservation Guest | ✅ | — | ✅ |
| Pricing Rule | Xem | — | ✅ |
| Service / Service Usage | ✅ | — | ✅ |
| Invoice / Payment / Refund | ✅ (refund cần duyệt) | — | ✅ |
| Housekeeping | Xem | ✅ | ✅ |
| Audit Log | — | — | ✅ |

> Khách đặt web không có tài khoản và không vào ma trận trên; chỉ dùng các endpoint public ở §12.3.

### 8.3 Yêu cầu chức năng chi tiết

| Mã | Chức năng | Đầu vào | Xử lý chính | Đầu ra | Quy tắc |
|---|---|---|---|---|---|
| FR-01.1 | Đăng nhập | username, password | Kiểm tra hash, tạo JWT | access/refresh token | NFR-03 |
| FR-01.2 | Quản lý user | user, role | CRUD, gán role | user | BR-20 |
| FR-02.1 | Cấu hình khách sạn | name, phone, vat_percent, timezone | Validate 0–100% | hotel | BR-09 |
| FR-03.1 | Quản lý loại phòng | code, name, capacity, base_price | CRUD, không xóa cứng | room_type | BR-09 |
| FR-04.1 | Quản lý phòng | room_number, floor, room_type | CRUD | room | BR-17, BR-23 |
| FR-04.2 | Đổi trạng thái phòng | room_id, status | Chỉ trạng thái hợp lệ | room | §8.6 |
| FR-05.1 | Quản lý khách | name, phone, passport | Tạo/sửa/tìm | customer | BR-22 |
| FR-06.1 | Tạo reservation | customer, dates, source | Check ngày, tính giá, tạo booking | reservation CONFIRMED | BR-01, BR-02, BR-08 |
| FR-06.2 | Sửa reservation | dates, guest count | Chỉ khi chưa check-in | reservation | BR-05 |
| FR-06.3 | Hủy reservation | reason | Check unused, giải phóng phòng | CANCELLED | BR-05, BR-06 |
| FR-06.4 | Đặt online (guest) | room_type, dates, tên/SĐT/email, Idempotency-Key | Check trống, tự gán phòng, tạo customer + booking CONFIRMED + invoice UNPAID | reservation + invoice | BR-01, BR-08, BR-24, BR-27 |
| FR-07.1 | Gán phòng | reservation_id, room_id, dates | Tạo room-night, chặn trùng | reservation_room | BR-01, BR-18 |
| FR-07.2 | Kiểm tra phòng trống | room_type, date range | Trả danh sách phòng | availability | BR-01 |
| FR-08.1 | Check-in | reservation_id | Check CONFIRMED + đã gán phòng | CHECKED_IN, room OCCUPIED | BR-03 |
| FR-09.1 | Khai báo khách lưu trú | name, passport, DOB, gender, room | Thêm/sửa guest | reservation_guest | FR-09 |
| FR-10.1 | Quản lý Pricing Rule | room_type, dates, adjustment | CRUD rule | pricing_rule | BR-08 |
| FR-10.2 | Báo giá | room_type, dates | Áp rule cộng dồn | nightly rates | BR-08 |
| FR-11.1 | Quản lý dịch vụ | code, name, price, tax | CRUD, ngừng dùng | service | BR-10 |
| FR-12.1 | Ghi nhận dịch vụ | reservation_id, service, qty | Snapshot giá/thuế | service_usage ACTIVE | BR-10, BR-15 |
| FR-12.2 | Void dịch vụ | usage_id, reason | Set VOID, không xóa | service_usage VOID | BR-15 |
| FR-13.1 | Lập/cập nhật hóa đơn | reservation_id, discount | Nếu đã có invoice active: tính lại lines từ snapshot; nếu chưa: tạo mới | invoice + invoice_line | BR-11, BR-12 |
| FR-13.2 | Void hóa đơn | invoice_id, reason | Chỉ khi chưa PAID hoặc có quyền | invoice VOID | BR-21 |
| FR-14.1 | Thu tiền | invoice_id, amount, method | Tạo payment, cập nhật công nợ | payment SUCCESS | BR-13, BR-14 |
| FR-14.2 | Hoàn tiền | payment_id, amount, reason | Tạo refund âm | payment REFUND | BR-06, BR-13 |
| FR-14.3 | Thanh toán online | invoice_id, gateway | Tạo payment PENDING + URL cổng | payment + redirect URL | BR-13, BR-25 |
| FR-14.4 | Webhook cổng thanh toán | gateway_txn_id, kết quả, chữ ký | Verify chữ ký, cập nhật idempotent | payment SUCCESS/FAILED | BR-25 |
| FR-15.1 | Check-out | reservation_id | Check CHECKED_IN + invoice PAID | CHECKED_OUT, room CLEANING | BR-04 |
| FR-16.1 | Dọn phòng | room_id | CLEANING → AVAILABLE | room | §8.6 |
| FR-17.1 | Ghi audit | actor, action, data | Ghi trong cùng transaction | audit_log | BR-16 |
| FR-17.2 | Tra audit | time, user, record | Lọc, phân trang | audit_log | NFR-01 |

### 8.4 Quy tắc nghiệp vụ

| Mã | Quy tắc | Điều kiện | Hậu quả nếu vi phạm | Tầng |
|---|---|---|---|---|
| BR-01 | Không overbooking | Cùng `room_id` + `stay_date`, `is_active = true` | Từ chối gán phòng | DB + App |
| BR-02 | Ngày hợp lệ | `check_out_date > check_in_date` | Từ chối tạo/sửa | DB + App |
| BR-03 | Check-in hợp lệ | Reservation `CONFIRMED`, có room-night active, `room.status = AVAILABLE` trong DB (RESERVED là phái sinh UI, không ảnh hưởng) | Từ chối check-in | App |
| BR-04 | Check-out hợp lệ | Reservation `CHECKED_IN`, invoice `PAID` | Từ chối check-out | App |
| BR-05 | Chỉ hủy khi chưa dùng phòng | `status IN (PENDING, CONFIRMED)` và `actual_check_in IS NULL` | Từ chối hủy | DB + App |
| BR-06 | Hoàn tiền chỉ phần chưa dùng | Booking chưa check-in; refund ≤ đã thu | Từ chối refund | App |
| BR-07 | Đổi phòng tính giá phòng mới | Dòng cũ `is_active = false`, dòng mới dùng giá phòng mới | Sai tiền phòng | App |
| BR-08 | Pricing cộng dồn | Base × (1 + Σ%) + Σ fixed | Sai giá | App |
| BR-09 | Thuế phòng snapshot | `nightly_rate × hotel.vat_percent` tại lúc gán | Sai thuế | App + DB |
| BR-10 | Thuế dịch vụ snapshot | `quantity × unit_price × service.tax_percent` | Sai thuế | App + DB |
| BR-11 | Công thức hóa đơn | `total = subtotal + tax − discount` | Sai tổng | DB + App |
| BR-12 | Một invoice active / reservation | `status <> VOID`; nếu đã có thì tính lại, không tạo bản thứ hai | Trùng hóa đơn | DB + App |
| BR-13 | Dấu tiền giao dịch | PAYMENT > 0, REFUND < 0 | Sai công nợ | DB |
| BR-14 | Công nợ | `paid_amount = SUM(amount) WHERE status = SUCCESS` | Sai công nợ | App |
| BR-15 | Void thay vì xóa | `service_usage.status = VOID` + lý do | Mất audit | App + DB |
| BR-16 | Audit append-only | Không UPDATE/DELETE `audit_log` | Mất dấu vết | DB |
| BR-17 | RESERVED là phái sinh | Không ghi `RESERVED` vào `room.status` | Sơ đồ phòng sai | App |
| BR-18 | Snapshot giá phòng | `nightly_rate` lưu tại lúc gán | Hóa đơn cũ đổi theo giá mới | App |
| BR-19 | Idempotency giao dịch | `payment.idempotency_key` / `reference_no` / `gateway_txn_id` duy nhất | Thu trùng | DB |
| BR-20 | Sinh mã tự động | Sequence global cho `customer.code`, `reservation.code`, `invoice_no`. Counter không reset theo tháng — ví dụ: RES26060001, RES26070002. | Trùng mã | DB |
| BR-21 | Void hóa đơn phải có lý do | `status = VOID` ⇒ `void_reason` | Không đối soát được | DB |
| BR-22 | Chống trùng khách (tùy chọn) | Unique SĐT/passport khi NOT NULL | Trùng hồ sơ | DB (tùy chọn) |
| BR-23 | Trạng thái phòng mặc định | `room.status = AVAILABLE` | NULL trạng thái | DB |
| BR-24 | Một giá cho mọi kênh | Walk-in và web dùng cùng `room_type.base_price` + pricing rule | Lệch giá | App |
| BR-25 | Webhook idempotent | `gateway_txn_id` duy nhất; PENDING không cộng `paid_amount` | Thu trùng / sai công nợ | DB + App |
| BR-26 | Web không giữ phòng tạm | Tạo booking là gán phòng vật lý ngay, status CONFIRMED | Overbooking / phòng treo | App |
| BR-27 | Idempotency tạo reservation | `reservation.idempotency_key` duy nhất khi NOT NULL | Tạo trùng booking | DB |

### 8.5 Quy tắc kiểm tra dữ liệu

| Trường | Quy tắc | Mã lỗi | Tầng |
|---|---|---|---|
| `username` | 3–50 ký tự, duy nhất | AUTH_001 | App + DB |
| `password` | ≥ 8 ký tự | AUTH_002 | App |
| `hotel.vat_percent` | 0–100 | TAX_001 | DB + App |
| `service.tax_percent` | 0–100 | TAX_002 | DB + App |
| `room.status` | AVAILABLE, OCCUPIED, CLEANING, MAINTENANCE | ROOM_002 | DB + App |
| `reservation.check_out_date` | > `check_in_date` | RES_001 | DB + App |
| `reservation.adult_count` | ≥ 1 | RES_005 | DB + App |
| `reservation.child_count` | ≥ 0 | RES_006 | DB + App |
| `reservation.status` | 5 giá trị hợp lệ | RES_002 | DB + App |
| `reservation.cancel_reason` | Bắt buộc khi CANCELLED | RES_003 | DB + App |
| `reservation_room.stay_date` | Trong `[check_in, check_out)` | RES_004 | App |
| `payment.amount` | PAYMENT > 0, REFUND < 0 | PAY_001 | DB + App |
| `payment.type` | PAYMENT, REFUND | PAY_002 | DB + App |
| `payment.refund_reason` | Bắt buộc khi REFUND | PAY_003 | DB + App |
| `payment.gateway` | Bắt buộc khi `payment_method = ONLINE_GATEWAY` | PAY_004 | DB + App |
| `payment.gateway_txn_id` | Duy nhất khi NOT NULL | PAY_005 | DB |
| `payment.status` | PENDING chỉ cho PAYMENT | PAY_006 | DB + App |
| `invoice.discount_amount` | ≥ 0 và ≤ subtotal + tax | INV_001 | DB + App |
| `service_usage.quantity` | > 0 | SVC_001 | DB + App |
| `service_usage.status` | ACTIVE, VOID | SVC_002 | DB + App |
| `service_usage.void_reason` | Bắt buộc khi VOID | SVC_003 | DB + App |
| `room_type.base_price` | > 0 | ROOM_001 | DB + App |
| `room_type.capacity` | > 0 | ROOM_003 | DB + App |
| `service.price` | > 0 | SVC_004 | DB + App |
| `reservation_room.nightly_rate` | ≥ 0 | ROOM_004 | DB + App |
| `reservation_room.tax_amount` | ≥ 0 | ROOM_005 | DB + App |
| `invoice_line.quantity` | > 0 | INV_002 | DB + App |
| `pricing_rule.end_date` | ≥ `start_date` | PRICE_001 | DB + App |
| `pricing_rule.min_nights` | ≥ 0, `max_nights` ≥ `min_nights` khi NOT NULL | PRICE_002 | DB + App |

### 8.6 Vòng đời trạng thái

**Reservation**

| Từ | Sự kiện | Đến | Điều kiện |
|---|---|---|---|
| PENDING | Xác nhận | CONFIRMED | — |
| PENDING | Hủy | CANCELLED | Chưa check-in |
| CONFIRMED | Hủy | CANCELLED | `actual_check_in IS NULL` |
| CONFIRMED | Check-in | CHECKED_IN | Đã gán phòng, phòng trống |
| CHECKED_IN | Check-out | CHECKED_OUT | Invoice PAID |

Không hợp lệ: `CANCELLED → *`, `CHECKED_OUT → *`, `CHECKED_IN → CANCELLED`.

**Room**

| Từ | Sự kiện | Đến |
|---|---|---|
| AVAILABLE | Check-in | OCCUPIED |
| OCCUPIED | Check-out | CLEANING |
| CLEANING | Dọn xong | AVAILABLE |
| AVAILABLE / CLEANING / OCCUPIED | Bảo trì | MAINTENANCE |
| MAINTENANCE | Hoàn tất | AVAILABLE |

`RESERVED` không nằm trong state machine của `room` — là view từ `reservation_room`.

**Invoice**

| Từ                       | Sự kiện           | Đến     | Điều kiện                                                                                                                  |
| ------------------------ | ----------------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| DRAFT                    | Phát hành         | UNPAID  | Có dòng mục. MVP: walk-in tạo thẳng `UNPAID`, web tạo `UNPAID` ngay; `DRAFT` dự phòng cho flow review trước khi phát hành. |
| UNPAID                   | Thu một phần      | PARTIAL | `0 < paid < total`                                                                                                         |
| UNPAID / PARTIAL         | Thu đủ            | PAID    | `paid >= total`                                                                                                            |
| PAID                     | Phát sinh phí mới | PARTIAL | `paid < total` mới                                                                                                         |
| DRAFT / UNPAID / PARTIAL | Void              | VOID    | Có lý do                                                                                                                   |
| PAID                     | Void              | VOID    | Chỉ Manager + đã hoàn tiền                                                                                                 |

**Payment**

| Từ | Sự kiện | Đến |
|---|---|---|
| — | Tạo giao dịch tại quầy thành công | SUCCESS |
| — | Tạo giao dịch online, chờ webhook | PENDING |
| PENDING | Webhook báo thành công | SUCCESS |
| PENDING | Webhook báo thất bại / hết hạn | FAILED |
| — | Giao dịch lỗi | FAILED |
| SUCCESS | Hoàn/hủy giao dịch | REVERSED |

Refund là **bản ghi mới** (`type = REFUND`), không sửa giao dịch gốc. `PENDING` không cộng vào `invoice.paid_amount`.

**Service Usage**

| Từ | Sự kiện | Đến |
|---|---|---|
| — | Ghi nhận | ACTIVE |
| ACTIVE | Nhập sai / không dùng | VOID |

### 8.7 Yêu cầu phi chức năng (đo được)

| Mã | Yêu cầu | Chỉ tiêu |
|---|---|---|
| NFR-01 | Hiệu năng | API thường < 500ms; tra cứu < 3s với 100k bản ghi |
| NFR-02 | Toàn vẹn | 100% giao dịch tài chính qua CHECK/unique; không âm tiền |
| NFR-03 | Bảo mật | Argon2/bcrypt; JWT hết hạn; RBAC; không lưu plaintext |
| NFR-04 | Mở rộng | Thêm kênh OTA không sửa domain core; API versioned |
| NFR-05 | Audit | Mọi thao tác ghi/sửa/xóa quan trọng có `audit_log` |
| NFR-06 | Backup | RPO ≤ 24h, RTO ≤ 4h; thử khôi phục hàng quý |
| NFR-07 | Khả dụng | Giờ hành chính 99%; bảo trì ngoài giờ |
| NFR-08 | Khả năng quan sát | Log có `request_id`, `user_id`; health check |

### 8.8 Giả định, ràng buộc, ngoài phạm vi

**Giả định**

- Một chi nhánh, một múi giờ `Asia/Ho_Chi_Minh`, không có DST.
- Tiền tệ VND; lưu `decimal(12,2)`, làm tròn đến đồng khi hiển thị.
- Walk-in chiếm đa số; website riêng của khách sạn cho phép khách vãng lai đặt không cần tài khoản; không tích hợp OTA.
- Walk-in và web dùng **cùng một giá**; không có rate plan theo kênh.
- Không giữ phòng tạm: booking web tạo `CONFIRMED` và gán phòng vật lý ngay; thanh toán online là tùy chọn, không phải điều kiện giữ phòng. Khách đặt web có thể trả tại quầy — booking vẫn `CONFIRMED` với invoice `UNPAID`.
- Walk-in thu tại quầy (tiền mặt/chuyển khoản/POS). Online thanh toán qua cổng **VNPay/MoMo**, xác nhận bằng webhook có chữ ký.
- Hai dự án dùng chung **một PostgreSQL**, một bộ migration SQL; dữ liệu và audit dùng chung.

**Ràng buộc**

- Không xóa cứng dữ liệu tài chính; dùng VOID/REVERSED.
- Không đổi giá/thuế của giao dịch đã ghi; chỉ áp cho bản ghi mới.
- Mọi thay đổi trạng thái phải qua application service, không sửa DB trực tiếp.

**Ngoài phạm vi MVP**

- Hóa đơn điện tử, kê khai thuế tự động.
- Quản lý kho, nhà hàng, POS.
- Loyalty, voucher, channel manager/OTA.
- Tài khoản khách hàng, ví điện tử, lịch sử đặt online.

### 8.9 Tiêu chí chấp nhận

```gherkin
Feature: Walk-in booking

  Scenario: Lễ tân tạo booking walk-in
    Given khách chưa có hồ sơ và còn phòng Standard trống ngày 05/06
    When lễ tân tạo khách, chọn Standard 05/06–07/06
    Then reservation được tạo với status CONFIRMED
    And booking_source = WALK_IN
    And hệ thống trả về báo giá 2 đêm

  Scenario: Chặn overbooking
    Given phòng 101 đã có reservation_room active ngày 05/06
    When lễ tân gán phòng 101 cho booking khác ngày 05/06
    Then hệ thống từ chối với lỗi ROOM_ALREADY_BOOKED

Feature: Check-in / Check-out

  Scenario: Check-in hợp lệ
    Given reservation CONFIRMED đã gán phòng 101
    And phòng 101 đang AVAILABLE
    When lễ tân check-in
    Then reservation -> CHECKED_IN
    And actual_check_in được ghi
    And room 101 -> OCCUPIED

  Scenario: Chặn check-out khi chưa thanh toán
    Given reservation CHECKED_IN và invoice chưa PAID
    When lễ tân check-out
    Then hệ thống từ chối với lỗi INVOICE_NOT_PAID

Feature: Dịch vụ và hóa đơn

  Scenario: Ghi dịch vụ và lập hóa đơn
    Given khách đang CHECKED_IN
    When lễ tân ghi 2 suất cơm và 3 chai nước
    Then service_usage có 2 dòng ACTIVE
    And mỗi dòng lưu unit_price và tax_amount snapshot
    When lễ tân lập hóa đơn
    Then invoice.subtotal = tổng tiền chưa thuế
    And invoice.tax_amount = tổng thuế từng dòng
    And invoice.total_amount = subtotal + tax - discount

  Scenario: Void dịch vụ nhập sai
    Given một service_usage ACTIVE
    When lễ tân void kèm lý do
    Then service_usage.status = VOID
    And dòng đó không còn trong hóa đơn mới

Feature: Hủy và hoàn tiền

  Scenario: Hủy booking chưa dùng phòng
    Given reservation CONFIRMED, actual_check_in IS NULL
    And đã thu 500.000
    When lễ tân hủy và quản lý duyệt hoàn 500.000
    Then reservation -> CANCELLED
    And toàn bộ reservation_room is_active = false
    And payment REFUND amount = -500.000
    And invoice.paid_amount = 0

  Scenario: Không cho hủy sau check-in
    Given reservation CHECKED_IN
    When lễ tân hủy booking
    Then hệ thống từ chối với lỗi RESERVATION_ALREADY_CHECKED_IN

Feature: Đổi phòng

  Scenario: Đổi phòng tính giá phòng mới
    Given booking đang ở phòng Standard giá 800.000/đêm
    When lễ tân đổi sang Deluxe giá 1.200.000/đêm cho 2 đêm còn lại
    Then dòng Standard cũ is_active = false
    And dòng Deluxe mới nightly_rate = 1.200.000
    And total_room_amount tính lại chỉ từ dòng active

Feature: Đặt online và thanh toán cổng

  Scenario: Khách vãng lai đặt phòng trên website
    Given còn phòng Standard trống ngày 05/06
    When khách nhập tên, SĐT, email và chọn Standard 05/06–07/06
    Then hệ thống tạo customer, reservation CONFIRMED, gán phòng vật lý ngay
    And booking_source = WEB
    And invoice được tạo với status UNPAID
    And giá bằng đúng giá walk-in cùng ngày

  Scenario: Thanh toán online thành công
    Given invoice UNPAID của booking web
    When khách chọn VNPay và hệ thống tạo payment PENDING
    And cổng gửi webhook thành công với gateway_txn_id
    Then payment -> SUCCESS
    And invoice.paid_amount tăng đúng số tiền
    And gửi lại cùng webhook không tạo payment thứ hai

  Scenario: Webhook thất bại
    Given payment đang PENDING
    When cổng gửi webhook thất bại
    Then payment -> FAILED
    And invoice.paid_amount không đổi
    And booking vẫn CONFIRMED để khách trả tại khách sạn
```

---

## 9. Mô hình hóa hệ thống

### 9.1 Sơ đồ ngữ cảnh

```mermaid
flowchart LR
    LT["Lễ tân"] --> PMS["HotelERP"]
    HK["Housekeeping"] --> PMS
    QL["Quản lý"] --> PMS
    KH["Khách online (guest)"] --> WEB["Website khách sạn"]
    WEB --> PMS

    PMS --> DB[("PostgreSQL dùng chung")]
    PMS <--> PAY["VNPay / MoMo"]
    PMS -. "Post-MVP" .-> OTA["OTA / Channel Manager"]
    PMS -. "Post-MVP" .-> EINV["Hóa đơn điện tử"]

    classDef core fill:#1f6feb,color:#fff,stroke:#0b3d91;
    class PMS core;
```

### 9.2 Phân rã miền (bounded contexts)

| Module | Trách nhiệm | Thực thể chính | Phụ thuộc |
|---|---|---|---|
| AUTH | Đăng nhập, phân quyền | user, role, permission | — |
| HOTEL | Cấu hình khách sạn, thuế | hotel | — |
| ROOM | Kho phòng, trạng thái vật lý | room_type, room | HOTEL |
| CUSTOMER | Hồ sơ khách | customer | — |
| RESERVATION | Đặt phòng, gán phòng, lưu trú | reservation, reservation_room, reservation_guest | CUSTOMER, ROOM, PRICING |
| PRICING | Giá động | pricing_rule | ROOM |
| SERVICE | Danh mục và sử dụng dịch vụ | service, service_usage | RESERVATION |
| BILLING | Hóa đơn, thanh toán, hoàn tiền | invoice, invoice_line, payment | RESERVATION, SERVICE, HOTEL |
| SYSTEM | Audit, cấu hình hệ thống | audit_log | tất cả |
| WEB | Kênh đặt online cho khách vãng lai (public API), không tài khoản | reservation, customer, invoice, payment | RESERVATION, BILLING, PRICING |

**Quy tắc phụ thuộc:** BILLING được đọc RESERVATION/SERVICE; RESERVATION không được gọi ngược BILLING. Giao tiếp qua application service, không join chéo tùy tiện.

### 9.3 Mô hình thực thể (ERD)

> **Lưu ý:** ERD dưới đây là bản rút gọn, chỉ hiển thị các cột nghiệp vụ chính. Schema đầy đủ (bao gồm `created_at`, `updated_at`, `created_by`, `active`, v.v.) xem `Database.dbml` v0.8. Constraints và indexes xem `Database-constraints.sql` v1.2.

```mermaid
erDiagram
    HOTEL ||--o{ ROOM_TYPE : "có"
    HOTEL ||--o{ ROOM : "có"
    ROOM_TYPE ||--o{ ROOM : "phân loại"
    ROOM_TYPE ||--o{ PRICING_RULE : "áp dụng"

    CUSTOMER ||--o{ RESERVATION : "đặt"
    RESERVATION ||--o{ RESERVATION_ROOM : "gồm"
    RESERVATION ||--o{ RESERVATION_GUEST : "có"
    ROOM ||--o{ RESERVATION_ROOM : "được gán"
    ROOM ||--o{ RESERVATION_GUEST : "ở"

    RESERVATION ||--o{ SERVICE_USAGE : "phát sinh"
    SERVICE ||--o{ SERVICE_USAGE : "được dùng"
    ROOM ||--o{ SERVICE_USAGE : "tại phòng"

    RESERVATION ||--o{ INVOICE : "xuất"
    INVOICE ||--o{ INVOICE_LINE : "chi tiết"
    INVOICE ||--o{ PAYMENT : "thu/hoàn"

    USER ||--o{ RESERVATION : "tạo"
    USER ||--o{ INVOICE : "lập"
    USER ||--o{ PAYMENT : "thu"
    USER ||--o{ AUDIT_LOG : "thao tác"

    HOTEL {
      uuid id PK
      string code
      decimal vat_percent
      string timezone
    }
    ROOM_TYPE {
      uuid id PK
      uuid hotel_id FK
      string code
      decimal base_price
    }
    ROOM {
      uuid id PK
      uuid room_type_id FK
      string room_number
      string status
    }
    CUSTOMER {
      uuid id PK
      string code
      string full_name
      string phone
      string passport_no
    }
    RESERVATION {
      uuid id PK
      uuid customer_id FK
      string status
      string booking_source
      date check_in_date
      date check_out_date
      timestamp actual_check_in
      timestamp actual_check_out
      int adult_count
      int child_count
      decimal total_room_amount
      decimal total_service_amount
      decimal total_amount
      text special_request
      timestamp cancelled_at
      text cancel_reason
      string idempotency_key
    }
    RESERVATION_ROOM {
      uuid id PK
      uuid reservation_id FK
      uuid room_id FK
      date stay_date
      decimal nightly_rate
      boolean is_active
      uuid superseded_by FK
    }
    RESERVATION_GUEST {
      uuid id PK
      uuid reservation_id FK
      uuid room_id FK
      string full_name
      string passport_no
    }
    PRICING_RULE {
      uuid id PK
      uuid room_type_id FK
      string adjustment_type
      decimal adjustment_value
    }
    SERVICE {
      uuid id PK
      string code
      decimal price
      decimal tax_percent
    }
    SERVICE_USAGE {
      uuid id PK
      uuid reservation_id FK
      uuid service_id FK
      uuid room_id FK
      decimal quantity
      decimal unit_price
      decimal tax_amount
      decimal total_amount
      string status
      text void_reason
    }
    INVOICE {
      uuid id PK
      uuid reservation_id FK
      string invoice_no
      string status
      decimal subtotal
      decimal tax_amount
      decimal discount_amount
      decimal paid_amount
      decimal total_amount
      text void_reason
    }
    INVOICE_LINE {
      uuid id PK
      uuid invoice_id FK
      string line_type
      decimal total_amount
    }
    PAYMENT {
      uuid id PK
      uuid invoice_id FK
      string type
      string payment_method
      decimal amount
      string status
      string gateway
      string gateway_txn_id
      uuid original_payment_id FK
    }
    AUDIT_LOG {
      uuid id PK
      string record_type
      uuid record_id
      string action
      timestamp changed_at
    }
```

> `user_role`, `role_permission` là bảng nối của AUTH, lược khỏi ERD cho gọn.
> `payment.original_payment_id` tự tham chiếu `payment.id` (refund trỏ giao dịch gốc).

### 9.4 Biểu đồ tuần tự

**Walk-in booking**

```mermaid
sequenceDiagram
    actor LT as Lễ tân
    participant API
    participant RES as ReservationService
    participant PR as PricingService
    participant DB

    LT->>API: POST /reservations
    API->>RES: create(dto)
    RES->>PR: quote(room_type, dates)
    PR-->>RES: nightly rates
    RES->>DB: check availability
    DB-->>RES: phòng trống
    RES->>DB: INSERT reservation + reservation_room
    DB-->>RES: ok
    RES-->>API: reservation
    API-->>LT: 201 Created
```

**Check-in**

```mermaid
sequenceDiagram
    actor LT as Lễ tân
    participant API
    participant RS as ReservationService
    participant DB

    LT->>API: POST /reservations/{id}/check-in
    API->>RS: checkIn(id)
    RS->>DB: load reservation + active room-nights
    RS->>RS: status CONFIRMED? phòng AVAILABLE?
    RS->>DB: UPDATE reservation, room, audit_log
    DB-->>RS: ok
    RS-->>API: CHECKED_IN
    API-->>LT: 200 OK
```

**Ghi dịch vụ → lập hóa đơn**

```mermaid
sequenceDiagram
    actor LT as Lễ tân
    participant API
    participant SS as ServiceUsageService
    participant BS as BillingService
    participant DB

    LT->>API: POST /reservations/{id}/services
    API->>SS: addUsage()
    SS->>DB: snapshot service price + tax
    DB-->>SS: service_usage ACTIVE
    LT->>API: POST /reservations/{id}/invoice
    API->>BS: createInvoice()
    BS->>DB: load active room-nights + active usages
    BS->>BS: subtotal, tax, discount, total
    BS->>DB: INSERT invoice + invoice_line
    DB-->>BS: ok
    API-->>LT: 201 invoice
```

**Thu tiền**

```mermaid
sequenceDiagram
    actor LT as Lễ tân
    participant API
    participant PS as PaymentService
    participant DB

    LT->>API: POST /invoices/{id}/payments
    API->>PS: pay(invoice, amount)
    PS->>DB: check invoice not VOID
    PS->>DB: INSERT payment SUCCESS
    PS->>DB: UPDATE invoice paid_amount/status
    DB-->>PS: ok
    API-->>LT: 201 payment
```

**Hủy và hoàn tiền**

```mermaid
sequenceDiagram
    actor LT as Lễ tân
    actor QL as Quản lý
    participant API
    participant CS as CancellationService
    participant DB

    LT->>API: POST /reservations/{id}/cancel
    API->>CS: cancel(reason)
    CS->>DB: check actual_check_in IS NULL
    CS->>DB: UPDATE reservation CANCELLED
    CS->>DB: UPDATE reservation_room is_active=false
    CS->>DB: INSERT audit_log
    QL->>API: POST /payments/{id}/refund
    API->>CS: refund(amount, reason)
    CS->>DB: INSERT payment REFUND (amount < 0)
    CS->>DB: UPDATE invoice paid_amount
    API-->>QL: 201 refund
```

**Đổi phòng**

```mermaid
sequenceDiagram
    actor LT as Lễ tân
    participant API
    participant RS as ReservationService
    participant DB

    LT->>API: POST /reservations/{id}/move-room
    API->>RS: moveRoom(oldRoom, newRoom, dates)
    RS->>DB: UPDATE old reservation_room is_active=false
    RS->>DB: INSERT new reservation_room (giá phòng mới)
    RS->>DB: UPDATE reservation totals
    RS->>DB: INSERT audit_log
    API-->>LT: 200 reservation
```

**Đặt online + thanh toán cổng**

```mermaid
sequenceDiagram
    actor KH as Khách online
    participant WEB as Website
    participant API
    participant RES as ReservationService
    participant BIL as BillingService
    participant GW as VNPay/MoMo
    participant DB

    KH->>WEB: chọn phòng + ngày, nhập tên/SĐT/email
    WEB->>API: POST /public/reservations
    API->>RES: createOnline(dto)
    RES->>DB: tìm/tạo customer, gán phòng vật lý, INSERT reservation CONFIRMED
    RES->>BIL: createInvoice(reservation)
    BIL->>DB: INSERT invoice UNPAID
    API-->>WEB: reservation + invoice
    KH->>API: POST /public/invoices/{id}/gateway
    API->>BIL: initGatewayPayment(invoice, VNPAY)
    BIL->>DB: INSERT payment PENDING (gateway_txn_id)
    BIL->>GW: tạo URL thanh toán
    GW-->>KH: trang thanh toán
    GW->>API: POST /webhooks/payments/vnpay (có chữ ký)
    API->>BIL: handleWebhook(payload)
    BIL->>DB: UPDATE payment SUCCESS + invoice.paid_amount
    API-->>GW: 200 OK
```

### 9.5 Sơ đồ hoạt động (walk-in)

```mermaid
flowchart TD
    A["Khách đến"] --> B["Tìm/tạo customer"]
    B --> C["Chọn ngày + loại phòng"]
    C --> D{"Còn phòng?"}
    D -- Không --> E["Báo hết phòng"]
    D -- Có --> F["Báo giá"]
    F --> G["Tạo reservation CONFIRMED"]
    G --> H["Gán phòng"]
    H --> I["Check-in"]
    I --> J["Lưu trú + dịch vụ"]
    J --> K["Lập hóa đơn"]
    K --> L{"Đã thanh toán?"}
    L -- Chưa --> M["Thu tiền"]
    M --> L
    L -- Rồi --> N["Check-out"]
    N --> O["Room CLEANING"]
    O --> P["Dọn xong AVAILABLE"]
```

### 9.6 Luồng dữ liệu / sự kiện

| Sự kiện | Phát ra từ | Tiêu thụ | Dữ liệu |
|---|---|---|---|
| `reservation.created` | Reservation | Audit, Billing (dự phòng) | reservation_id |
| `reservation.cancelled` | Reservation | Audit | reservation_id, reason |
| `room.assigned` | Reservation | Audit, Housekeeping view | room_id, dates |
| `guest.checked_in` | Reservation | Audit | reservation_id, time |
| `service_usage.created` | Service | Billing | usage_id |
| `service_usage.voided` | Service | Billing | usage_id |
| `invoice.issued` | Billing | Audit | invoice_id |
| `payment.succeeded` | Billing | Audit | payment_id |
| `payment.pending` | Billing | Audit | payment_id, gateway |
| `payment.failed` | Billing | Audit | payment_id, gateway_txn_id |
| `online_booking.created` | WEB | Audit, Billing | reservation_id |
| `refund.succeeded` | Billing | Audit | payment_id |
| `guest.checked_out` | Reservation | Housekeeping | room_id |

MVP có thể gọi trực tiếp trong cùng transaction; bảng sự kiện là hợp đồng để tách module sau này.

---

## 10. Thiết kế cơ sở dữ liệu

### 10.1 Nguyên tắc

1. **PostgreSQL 14+** (máy dev đang dùng 14.24), UUID làm khóa chính.
2. **Snapshot** giá và thuế tại thời điểm ghi nhận (`reservation_room.nightly_rate/tax_amount`, `service_usage.unit_price/tax_amount`).
3. **Không xóa cứng** dữ liệu tài chính; dùng `is_active`, `VOID`, `REVERSED`.
4. **Ràng buộc rẻ đặt ở DB**, quy tắc nghiệp vụ phức tạp ở app.
5. **Audit append-only** bằng RULE + quyền DB.

Tham chiếu đầy đủ: `Database.dbml` v0.8 và `Database-constraints.sql` v1.2.

### 10.2 Danh mục bảng

| # | Bảng | Mục đích | Unique / khóa | Ghi chú |
|---|---|---|---|---|
| 1 | `user` | Tài khoản nhân viên | `username` | `active` |
| 2 | `role` | Vai trò | `code` | — |
| 3 | `permission` | Quyền chi tiết | `code` | — |
| 4 | `user_role` | N–N user–role | PK(user_id, role_id) | cascade |
| 5 | `role_permission` | N–N role–permission | PK(role_id, permission_id) | cascade |
| 6 | `hotel` | Cấu hình khách sạn | `code` | `vat_percent`, `timezone` |
| 7 | `room_type` | Loại phòng | (hotel_id, code) | `base_price` |
| 8 | `room` | Phòng vật lý | (hotel_id, room_number) | `status` default AVAILABLE |
| 9 | `customer` | Hồ sơ khách | `code`; unique phone/passport tùy chọn | — |
| 10 | `reservation` | Booking | `code`; partial unique `idempotency_key` | `cancelled_at`, `cancel_reason` |
| 11 | `reservation_room` | Room-night | partial unique (room_id, stay_date) WHERE is_active | `superseded_by` unique |
| 12 | `reservation_guest` | Khách lưu trú | — | `room_id`, DOB, gender |
| 13 | `pricing_rule` | Rule giá | — | `room_type_id` nullable |
| 14 | `service` | Danh mục dịch vụ | `code` | `tax_percent` |
| 15 | `service_usage` | Lần dùng dịch vụ | — | `status` ACTIVE/VOID |
| 16 | `invoice` | Hóa đơn | `invoice_no`; partial unique reservation WHERE status <> VOID | snapshot tổng |
| 17 | `invoice_line` | Dòng hóa đơn | — | `reference_id` polymorphic |
| 18 | `payment` | Thu/hoàn tiền | partial unique reference_no, idempotency_key, gateway_txn_id | `type` PAYMENT/REFUND; `status` PENDING/SUCCESS/FAILED/REVERSED; `gateway` |
| 19 | `audit_log` | Nhật ký | — | append-only |

### 10.3 Kiểu dữ liệu và quy ước

| Quy ước | Giá trị |
|---|---|
| Khóa chính | `uuid` |
| Thời gian | `timestamptz` (lưu UTC, hiển thị `Asia/Ho_Chi_Minh`) |
| Ngày nghiệp vụ | `date` (check_in, check_out, stay_date) |
| Tiền | `decimal(12,2)` — VND |
| Tỷ lệ | `decimal(5,2)` — 0..100 |
| Trạng thái | `varchar` + CHECK (không dùng native enum để dễ thêm giá trị) |
| Đặt tên | snake_case, bảng số nhiều |
| Xóa | mềm bằng `is_active`/`status`, không DELETE |
| Snapshot | giá/thuế lưu tại thời điểm giao dịch |

### 10.4 Quan hệ chính

- `hotel 1—n room_type 1—n room`
- `customer 1—n reservation`
- `reservation 1—n reservation_room n—1 room`
- `reservation 1—n reservation_guest`
- `reservation 1—n service_usage n—1 service`
- `reservation 1—n invoice 1—n invoice_line`
- `invoice 1—n payment`; `payment 1—n payment` (refund trỏ gốc)
- `user 1—n audit_log`

### 10.5 Ràng buộc DB và App

| Ràng buộc | DB | App | Ghi chú |
|---|:---:|:---:|---|
| FK, NOT NULL | ✅ | — | DBML |
| Unique mã (code, invoice_no) | ✅ | — | sequence |
| Overbooking room-night | ✅ | ✅ | partial unique + báo lỗi thân thiện |
| Một invoice active / reservation | ✅ | ✅ | partial unique |
| Thu trùng payment | ✅ | ✅ | reference/idempotency |
| Tạo trùng reservation | ✅ | ✅ | `idempotency_key` unique; 23505 → trả bản cũ |
| Webhook trùng giao dịch cổng | ✅ | ✅ | gateway_txn_id unique |
| PENDING cộng nhầm công nợ | ✅ | ✅ | paid_amount chỉ SUM SUCCESS |
| Số tiền âm, quantity ≤ 0 | ✅ | ✅ | CHECK + validate |
| Ngày ngược | ✅ | ✅ | CHECK + validate |
| Status enum | ✅ | ✅ | CHECK |
| Công thức tổng nội bảng | ✅ | ✅ | CHECK |
| Chuyển trạng thái hợp lệ | — | ✅ | state machine |
| Check-out khi chưa PAID | — | ✅ | UC-09 |
| Hủy khi đã check-in | ✅ | ✅ | CHECK + service |
| Hoàn tiền ≤ đã thu | — | ✅ | service |
| Pricing cộng dồn | — | ✅ | PricingService |
| Sinh invoice_line | — | ✅ | BillingService |
| Audit nội dung thay đổi | — | ✅ | interceptor |

### 10.6 Chiến lược index

| Index | Mục đích |
|---|---|
| `reservation_room(room_id, stay_date) WHERE is_active` | chống overbooking |
| `reservation(customer_id)`, `(check_in_date)`, `(status)`, `(idempotency_key) WHERE NOT NULL` | tra cứu booking / chống trùng |
| `service_usage(reservation_id)`, `(room_id)` | lập hóa đơn |
| `invoice(reservation_id)`, `(status)` | công nợ |
| `payment(invoice_id)`, `(original_payment_id)`, `(gateway_txn_id) WHERE NOT NULL`, `(gateway, status)` | đối soát |
| `audit_log(changed_at)`, `(changed_by)`, `(record_type, record_id)` | UC-12 |
| `room(status)` | sơ đồ phòng |
| `customer(phone)`, `(passport_no)` | FR-05 |

### 10.7 Migration và seed

**Thứ tự migration**

1. AUTH: user, role, permission, user_role, role_permission.
2. HOTEL: hotel.
3. ROOM: room_type, room.
4. CUSTOMER: customer.
5. RESERVATION: reservation, reservation_room, reservation_guest.
6. PRICING: pricing_rule.
7. SERVICE: service, service_usage.
8. BILLING: invoice, invoice_line, payment.
9. SYSTEM: audit_log.
10. `Database-constraints.sql` (index, CHECK, RULE, sequence).
11. Seed.

**Seed tối thiểu**

- 1 hotel (Long Hậu), `vat_percent` hiện hành.
- 3–4 room_type, 20 room.
- 3 role + 1 user manager.
- 5–10 service kèm `tax_percent`.
- 1 pricing rule mẫu (cuối tuần).

### 10.8 Backup và lưu trữ

- `pg_dump` hằng ngày + WAL archiving nếu có.
- Giữ backup 30 ngày; backup tháng 12 tháng.
- RPO ≤ 24h, RTO ≤ 4h.
- Thử restore mỗi quý.
- Không backup kèm mật khẩu plaintext.

### 10.9 Hạn chế đã biết

| Hạn chế | Ảnh hưởng | Hướng xử lý |
|---|---|---|
| Chưa có bảng thuế theo thời điểm | Đổi 8% → 10% phải UPDATE tay | Thêm `tax_rate(effective_from, percent)` khi cần |
| Chưa có bảng refund policy | Chính sách hardcode/§6.3 | Thêm `cancellation_policy` nếu quản lý muốn tự sửa |
| Thuế phòng chỉ 1 mức toàn khách sạn | Không khác theo room_type | Thêm `room_type.tax_percent` |
| `invoice_line.reference_id` polymorphic | Không FK | App kiểm tra `line_type` |
| Chưa có e-invoice | Xuất PDF/print | Tích hợp sau |
| Chưa có mapping OTA | Chưa đồng bộ kênh | Post-MVP |
| Web tự gán phòng vật lý | Không bán được kiểu “chọn loại, gán sau” | Nếu cần, thêm khóa theo `room_type_id` + ngày |
| Webhook không lưu payload gốc | Khó đối soát khi tranh chấp | Thêm bảng `gateway_event` khi có khiếu nại |
| Hoàn tiền online chưa tự động | Phải hoàn trên cổng rồi ghi REFUND tay | Tích hợp refund API của cổng sau |

---

## 11. Kiến trúc phần mềm

### 11.1 Phong cách kiến trúc

**Modular monolith** theo module nghiệp vụ, chia lớp:

```
HTTP Controller → Application Service → Domain → Repository → PostgreSQL
```

Lý do: 20 phòng, 1–2 lễ tân; microservice là over-engineering. Module hóa để sau này tách BILLING/SYSTEM nếu cần.

### 11.2 Sơ đồ container (C4 mức 2)

```mermaid
flowchart LR
    U["Người dùng"] --> WEB["Web SPA<br/>React + TS"]
    WEB --> API["API<br/>REST /api/v1"]
    API --> AUTH["Auth / RBAC"]
    API --> APP["Application Services"]
    APP --> DB[("PostgreSQL 14+")]
    APP --> AUD["Audit"]
    API --> OBS["Log / Metrics"]
    DB --> BK["Backup hằng ngày"]

    classDef core fill:#1f6feb,color:#fff,stroke:#0b3d91;
    class API,APP,DB core;
```

### 11.3 Phân rã module và phụ thuộc

| Module | Application service | Phụ thuộc được phép |
|---|---|---|
| AUTH | AuthService, UserService | — |
| HOTEL | HotelService | — |
| ROOM | RoomTypeService, RoomService | HOTEL |
| CUSTOMER | CustomerService | — |
| RESERVATION | ReservationService, AvailabilityService | CUSTOMER, ROOM, PRICING |
| PRICING | PricingService | ROOM |
| SERVICE | ServiceCatalogService, ServiceUsageService | RESERVATION |
| BILLING | InvoiceService, PaymentService, RefundService | RESERVATION, SERVICE, HOTEL |
| SYSTEM | AuditService | đọc tất cả |

**Cấm:** BILLING sửa trực tiếp `reservation_room`; RESERVATION gọi BILLING; module đọc bảng của module khác bằng SQL thô.

### 11.4 Ràng buộc công nghệ và hồ sơ triển khai

Tài liệu này **không chọn framework**. Schema PostgreSQL và hợp đồng API là trung lập; mỗi dự án tự chọn stack.

| Hồ sơ | Backend | Frontend | Phạm vi |
|---|---|---|---|
| A — Walk-in + Online | Laravel (PHP) | React | đặt tại quầy + website đặt online (guest), thanh toán VNPay/MoMo |
| B — Walk-in nội bộ | Spring Boot (Java) + Hibernate | Swing | Swing gọi thẳng repository Hibernate; Spring Boot API chỉ dùng cho e2e test |

**Ràng buộc chung:**

- **Một PostgreSQL dùng chung** cho cả hai dự án; cùng schema, cùng dữ liệu, cùng audit.
- PostgreSQL 14+ (máy dev 14.24); schema lấy từ `Database.dbml` + `Database-constraints.sql`.
- Migration viết bằng **SQL thuần**, không để ORM tự sinh schema — cả Laravel và Spring Boot/Hibernate chạy cùng một bộ.
- API theo §12; Laravel implement đầy đủ. Spring Boot chỉ cần phần API phục vụ e2e test.
- Swing **không gọi REST**: dùng chung entity + repository Hibernate với Spring Boot, nối trực tiếp PostgreSQL.
- Auth dùng JWT hoặc session tùy dự án; không đổi schema.
- Không dùng tính năng DB riêng của framework; chỉ dùng PostgreSQL standard.

### 11.5 Cấu trúc mã nguồn theo lớp

Mỗi dự án giữ cùng phân lớp, tên thư mục theo framework:

```
UI/HTTP → Application Service → Domain → Repository → PostgreSQL
```

| Lớp | Laravel | Spring Boot + Swing |
|---|---|---|
| UI | React | Swing |
| HTTP | `app/Http/Controllers` | `controller/` (chỉ e2e test) |
| Application | `app/Services` | `service/` |
| Domain | `app/Domain` | `domain/` |
| Repository | `app/Repositories` | `repository/` (Hibernate) |
| Entity | Eloquent model | `entity/` (JPA) dùng chung cho Swing |
| Migration | `database/migrations` (SQL) | `src/main/resources/db/migration` (Flyway) |
| Test | Pest/PHPUnit | JUnit + Testcontainers |

> Dùng chung một bộ migration SQL; không để Eloquent/JPA tự sinh schema. Swing gọi `service/` + `repository/` trực tiếp, không qua `controller/`.

### 11.6 Luồng xử lý request

1. **Request ID** + log.
2. **Auth guard** (JWT) → user.
3. **RBAC guard** theo permission.
4. **Validation** DTO.
5. **Application service** mở transaction.
6. **Domain rules** + repository.
7. **Audit** ghi trong cùng transaction.
8. **Commit** → response envelope.
9. **Error filter** chuẩn hóa lỗi.

### 11.7 Ranh giới transaction

| Nghiệp vụ | Ghi trong một transaction |
|---|---|
| Tạo reservation | reservation + reservation_room + audit |
| Gán phòng | reservation_room + audit |
| Check-in | reservation + room + audit |
| Ghi dịch vụ | service_usage + audit |
| Void dịch vụ | service_usage + audit |
| Lập hóa đơn | invoice + invoice_line + audit |
| Thu tiền | payment + invoice + audit |
| Hoàn tiền | payment REFUND + invoice + audit |
| Hủy booking | reservation + reservation_room + audit |
| Đổi phòng | reservation_room cũ/mới + reservation totals + audit |
| Đặt online | customer + reservation + reservation_room + invoice UNPAID + audit |
| Tạo giao dịch cổng | payment PENDING + audit |
| Webhook cổng | payment SUCCESS/FAILED + invoice.paid_amount + audit |

### 11.8 Đồng thời và khóa

- **Overbooking**: dựa vào partial unique; bắt lỗi `23505`, trả `409 ROOM_ALREADY_BOOKED`.
- **Đặt web**: chọn phòng trống rồi INSERT; nếu đua gây `23505`, thử phòng khác tối đa 3 lần.
- **Thanh toán**: `SELECT ... FOR UPDATE` trên invoice trước khi cập nhật `paid_amount`.
- **Idempotency**: UNIQUE trên `reservation.idempotency_key`, `payment.idempotency_key`, `payment.reference_no`, `payment.gateway_txn_id`; gặp `23505` thì rollback rồi SELECT bản ghi cũ theo khóa — không INSERT lần hai.
- **Webhook cổng**: unique `gateway_txn_id`; khóa payment `FOR UPDATE`, kiểm tra chữ ký, bỏ qua nếu đã SUCCESS/FAILED.
- **Optimistic lock**: dùng `updated_at` hoặc thêm `version int` nếu cần.
- **Retry**: chỉ retry lỗi serialization/deadlock, tối đa 3 lần.

### 11.9 Audit

- Ghi `record_type`, `record_id`, `action`, `old_data`, `new_data`, `changed_by`, `ip_address`, `user_agent`.
- Thực hiện trong application service, cùng transaction.
- DB RULE chặn UPDATE/DELETE; role app chỉ có INSERT.
- Không ghi mật khẩu/token vào `old_data/new_data`.

### 11.10 Xử lý lỗi

```json
{
  "code": "ROOM_ALREADY_BOOKED",
  "message": "Phòng 101 đã được đặt cho đêm 05/06.",
  "details": { "room_id": "...", "stay_date": "2026-06-05" },
  "trace_id": "req-..."
}
```

| HTTP | Khi nào |
|---|---|
| 400 | Dữ liệu sai định dạng |
| 401 | Chưa đăng nhập / token hết hạn |
| 403 | Không đủ quyền |
| 404 | Không tìm thấy |
| 409 | Xung đột nghiệp vụ (overbooking, trùng thanh toán) |
| 422 | Vi phạm quy tắc nghiệp vụ |
| 500 | Lỗi không mong đợi |

### 11.11 Bảo mật

- Argon2id (hoặc bcrypt cost ≥ 12).
- JWT ngắn hạn + refresh token xoay vòng.
- RBAC theo permission, kiểm tra ở server.
- Rate limit login (5 lần/phút/IP); endpoint public đặt phòng giới hạn theo IP.
- Webhook cổng: bắt buộc verify HMAC/checksum, không tin payload thô.
- Validate toàn bộ input; parameterized query/ORM.
- CORS: domain nội bộ + domain website chính thức.
- Secret qua env/secret manager, không commit.
- HTTPS bắt buộc.

### 11.12 Cấu hình

| Biến | Ví dụ |
|---|---|
| `DATABASE_URL` | `postgres://...` |
| `JWT_SECRET` | chuỗi ngẫu nhiên ≥ 32 ký tự |
| `JWT_ACCESS_TTL` | `15m` |
| `JWT_REFRESH_TTL` | `7d` |
| `TZ` | `Asia/Ho_Chi_Minh` |
| `DEFAULT_VAT_PERCENT` | `8` |
| `VNPAY_TMN_CODE` / `VNPAY_HASH_SECRET` | sandbox/prod |
| `MOMO_PARTNER_CODE` / `MOMO_ACCESS_KEY` / `MOMO_SECRET_KEY` | sandbox/prod |
| `PUBLIC_BASE_URL` | domain website |
| `LOG_LEVEL` | `info` |

### 11.13 Quan sát

- Log JSON có `request_id`, `user_id`, `module`, `duration_ms`.
- `/health` kiểm tra app + DB.
- Metrics: request count, latency, lỗi 4xx/5xx, booking count.
- Cảnh báo: DB down, tỷ lệ lỗi > 5%, backup fail.

### 11.14 Triển khai

```mermaid
flowchart LR
    NET["Internet / LAN"] --> CADDY["Caddy (TLS)"]
    CADDY --> WEB["web (static)"]
    CADDY --> API["api"]
    API --> PG[("postgres")]
    PG --> VOL[("volume")]
    CRON["backup cron"] --> PG
```

- Docker Compose: `web`, `api`, `postgres`, `caddy`.
- Volume cho PostgreSQL; backup ra ngoài.
- Zero-downtime: không cần cho MVP; bảo trì ngoài giờ.

### 11.15 Quyết định kiến trúc (ADR)

| ADR | Quyết định | Lý do |
|---|---|---|
| ADR-01 | Modular monolith | 20 phòng, tránh over-engineering |
| ADR-02 | Ràng buộc tài chính ở DB | chống sai tiền khi có client thứ hai |
| ADR-03 | Snapshot giá/thuế | hóa đơn cũ không đổi |
| ADR-04 | Void thay vì xóa | audit + đối soát |
| ADR-05 | Audit append-only | NFR-05 |
| ADR-06 | Refund bằng payment âm | ít bảng, dễ đối soát |
| ADR-07 | Chưa có policy engine | MVP chỉ 1 chính sách |

---

## 12. Đặc tả API

### 12.1 Quy ước chung

| Hạng mục | Quy ước |
|---|---|
| Base URL | `/api/v1` |
| Định dạng | JSON UTF-8 |
| Xác thực | `Authorization: Bearer <access_token>`; endpoint `/public/*` và webhook không cần token |
| ID | UUID |
| Ngày | `YYYY-MM-DD` |
| Thời gian | ISO 8601 có offset, ví dụ `2026-06-05T14:30:00+07:00` |
| Tiền | number (VND), 2 chữ số thập phân |
| Phân trang | `page` (1-based), `page_size` (mặc định 20, max 100) |
| Sắp xếp | `sort=-created_at` |
| Lọc | query params, ví dụ `?status=CONFIRMED&check_in=2026-06-05` |
| Idempotency | header `Idempotency-Key`; bắt buộc cho `/public/reservations`, tạo payment và giao dịch cổng |
| Version | URL `/v1`; breaking change → `/v2` |

**Response đơn:**

```json
{ "id": "...", "status": "CONFIRMED", "...": "..." }
```

**Response danh sách:**

```json
{
  "items": [],
  "page": 1,
  "page_size": 20,
  "total": 0
}
```

### 12.2 Mã lỗi

| Mã | HTTP | Ý nghĩa |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Dữ liệu sai định dạng |
| `AUTH_INVALID_CREDENTIALS` | 401 | Sai tài khoản/mật khẩu |
| `AUTH_TOKEN_EXPIRED` | 401 | Token hết hạn |
| `FORBIDDEN` | 403 | Không đủ quyền |
| `NOT_FOUND` | 404 | Không tìm thấy |
| `ROOM_ALREADY_BOOKED` | 409 | Trùng room-night |
| `ROOM_NOT_AVAILABLE` | 409 | Phòng không ở trạng thái phù hợp |
| `RESERVATION_INVALID_STATE` | 422 | Sai chuyển trạng thái |
| `RESERVATION_ALREADY_CHECKED_IN` | 422 | Không được hủy sau check-in |
| `RESERVATION_DATE_INVALID` | 422 | Ngày đi ≤ ngày đến |
| `INVOICE_DUPLICATE` | 409 | Đã có invoice active, không tạo mới (dùng tính lại) |
| `INVOICE_NOT_PAID` | 422 | Check-out khi chưa thanh toán |
| `PAYMENT_DUPLICATE` | 409 | Trùng reference/idempotency |
| `PAYMENT_AMOUNT_INVALID` | 422 | Sai dấu/số tiền |
| `PAYMENT_PENDING` | 409 | Giao dịch cổng đang chờ webhook |
| `GATEWAY_UNAVAILABLE` | 502 | Cổng thanh toán không phản hồi |
| `GATEWAY_WEBHOOK_INVALID` | 400 | Sai chữ ký / payload webhook |
| `REFUND_NOT_ALLOWED` | 422 | Không đủ điều kiện hoàn |
| `INTERNAL_ERROR` | 500 | Lỗi không mong đợi |

### 12.3 Danh mục endpoint

#### PUBLIC / WEB (không cần đăng nhập)

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/public/room-types` | public | Loại phòng + giá công khai |
| GET | `/public/availability` | public | Phòng trống theo ngày |
| POST | `/public/reservations` | public | Đặt online (guest); tự gán phòng, tạo invoice UNPAID |
| GET | `/public/reservations/{code}?phone=...` | public | Tra booking bằng mã + SĐT (phone là query param bắt buộc) |
| POST | `/public/reservations/{code}/cancel` | public | Khách tự hủy khi chưa dùng phòng (body gửi `phone` + `reason`) |
| POST | `/public/invoices/{id}/gateway` | public | Tạo payment PENDING + URL VNPay/MoMo |
| POST | `/webhooks/payments/{provider}` | public (chữ ký) | Nhận kết quả từ cổng |

> `POST /public/reservations` trả kèm `invoice_id` để client gọi bước thanh toán. Không có tài khoản, không có refresh token cho khách.

#### AUTH

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| POST | `/auth/login` | public | Đăng nhập |
| POST | `/auth/refresh` | public | Lấy access token mới |
| POST | `/auth/logout` | đã đăng nhập | Thu hồi refresh token |
| GET | `/auth/me` | đã đăng nhập | Thông tin user hiện tại |
| GET | `/users` | MANAGER | Danh sách user |
| POST | `/users` | MANAGER | Tạo user |
| PATCH | `/users/{id}` | MANAGER | Sửa user/role |
| GET | `/roles` | MANAGER | Danh sách role |

#### HOTEL / ROOM

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/hotel` | đã đăng nhập | Thông tin khách sạn |
| PUT | `/hotel` | MANAGER | Cập nhật cấu hình/thuế |
| GET | `/room-types` | đã đăng nhập | Danh sách loại phòng |
| POST | `/room-types` | MANAGER | Tạo loại phòng |
| PATCH | `/room-types/{id}` | MANAGER | Sửa/ngừng loại phòng |
| GET | `/rooms` | đã đăng nhập | Danh sách phòng + trạng thái |
| POST | `/rooms` | MANAGER | Tạo phòng |
| PATCH | `/rooms/{id}` | MANAGER | Sửa phòng |
| PATCH | `/rooms/{id}/status` | Lễ tân/Manager | Đổi trạng thái vật lý |
| GET | `/rooms/availability` | Lễ tân | Phòng trống theo ngày |
| GET | `/housekeeping/rooms` | Housekeeping | Danh sách cần dọn |
| POST | `/rooms/{id}/cleaning/complete` | Housekeeping | CLEANING → AVAILABLE |

#### CUSTOMER

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/customers` | Lễ tân | Tìm theo tên/SĐT/passport |
| POST | `/customers` | Lễ tân | Tạo khách |
| GET | `/customers/{id}` | Lễ tân | Chi tiết |
| PATCH | `/customers/{id}` | Lễ tân | Sửa |

#### RESERVATION

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/reservations` | Lễ tân | Danh sách/lọc |
| POST | `/reservations` | Lễ tân | Tạo booking (walk-in/phone) |
| GET | `/reservations/{id}` | Lễ tân | Chi tiết + room-nights + guests |
| PATCH | `/reservations/{id}` | Lễ tân | Sửa khi chưa check-in |
| POST | `/reservations/{id}/cancel` | Lễ tân | Hủy booking |
| POST | `/reservations/{id}/assign-room` | Lễ tân | Gán phòng |
| POST | `/reservations/{id}/check-in` | Lễ tân | Check-in |
| POST | `/reservations/{id}/check-out` | Lễ tân | Check-out |
| POST | `/reservations/{id}/move-room` | Lễ tân | Đổi phòng |
| GET | `/reservations/{id}/guests` | Lễ tân | Khách lưu trú |
| POST | `/reservations/{id}/guests` | Lễ tân | Thêm khách lưu trú |
| GET | `/reservations/{id}/services` | Lễ tân | Dịch vụ đã dùng |
| POST | `/reservations/{id}/services` | Lễ tân | Ghi dịch vụ |
| POST | `/service-usages/{id}/void` | Lễ tân | Void dịch vụ |

#### PRICING / SERVICE

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/pricing-rules` | Manager/Lễ tân xem | Danh sách rule |
| POST | `/pricing-rules` | MANAGER | Tạo rule |
| PATCH | `/pricing-rules/{id}` | MANAGER | Sửa/ngừng rule |
| GET | `/pricing/quote` | Lễ tân | Báo giá theo ngày |
| GET | `/services` | Lễ tân | Danh mục dịch vụ |
| POST | `/services` | MANAGER | Tạo dịch vụ |
| PATCH | `/services/{id}` | MANAGER | Sửa/ngừng dịch vụ |

#### BILLING

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| POST | `/reservations/{id}/invoice` | Lễ tân | Lập hoặc tính lại hóa đơn active |
| GET | `/invoices` | Lễ tân | Danh sách/công nợ |
| GET | `/invoices/{id}` | Lễ tân | Chi tiết + lines + payments |
| POST | `/invoices/{id}/void` | Manager | Void hóa đơn |
| POST | `/invoices/{id}/payments` | Lễ tân | Thu tiền |
| GET | `/invoices/{id}/payments` | Lễ tân | Lịch sử thu/hoàn |
| POST | `/payments/{id}/refund` | Manager | Hoàn tiền |

#### SYSTEM

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/audit-logs` | MANAGER | Tra audit |
| GET | `/health` | public | Health check |

### 12.4 Ví dụ request/response

**Đặt online (guest)**

```http
POST /api/v1/public/reservations
Idempotency-Key: 3c9e...
Content-Type: application/json

{
  "room_type_id": "...",
  "check_in_date": "2026-06-05",
  "check_out_date": "2026-06-07",
  "adult_count": 2,
  "child_count": 0,
  "full_name": "Trần B",
  "phone": "0901234567",
  "email": "b@example.com",
  "special_request": "Tầng cao"
}
```

```json
{
  "code": "RES26060002",
  "status": "CONFIRMED",
  "booking_source": "WEB",
  "total_amount": 1600000,
  "invoice_id": "...",
  "invoice_status": "UNPAID",
  "room_nights": [
    { "stay_date": "2026-06-05", "room_number": "102", "nightly_rate": 800000 }
  ]
}
```

**Tạo giao dịch cổng thanh toán**

```http
POST /api/v1/public/invoices/{id}/gateway
Idempotency-Key: 5d1f...
Content-Type: application/json

{ "gateway": "VNPAY" }
```

```json
{
  "payment_id": "...",
  "status": "PENDING",
  "gateway": "VNPAY",
  "payment_url": "https://sandbox.vnpayment.vn/..."
}
```

**Webhook cổng**

```http
POST /api/v1/webhooks/payments/vnpay
X-Signature: <hmac>

{
  "gateway_txn_id": "VNP-123456",
  "order_ref": "INV-2026-00001",
  "amount": 1600000,
  "status": "SUCCESS"
}
```

```json
{ "received": true }
```

**Đăng nhập**

```http
POST /api/v1/auth/login
Content-Type: application/json

{ "username": "letan01", "password": "********" }
```

```json
{
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "expires_in": 900,
  "user": { "id": "...", "full_name": "Nguyễn A", "roles": ["RECEPTIONIST"] }
}
```

**Tạo booking walk-in**

```http
POST /api/v1/reservations
Authorization: Bearer <token>
Idempotency-Key: 7f1c2e3a-...
Content-Type: application/json

{
  "customer_id": "...",
  "booking_source": "WALK_IN",
  "check_in_date": "2026-06-05",
  "check_out_date": "2026-06-07",
  "adult_count": 2,
  "child_count": 0,
  "room_type_id": "...",
  "room_id": "..."
}
```

```json
{
  "id": "...",
  "code": "RES26060001",
  "status": "CONFIRMED",
  "total_room_amount": 1600000,
  "room_nights": [
    { "stay_date": "2026-06-05", "nightly_rate": 800000, "tax_amount": 64000 },
    { "stay_date": "2026-06-06", "nightly_rate": 800000, "tax_amount": 64000 }
  ]
}
```

**Báo giá**

```http
GET /api/v1/pricing/quote?room_type_id=...&check_in=2026-06-05&check_out=2026-06-07
```

```json
{
  "nights": [
    { "date": "2026-06-05", "base_price": 800000, "adjustments": [], "final_price": 800000 },
    { "date": "2026-06-06", "base_price": 800000, "adjustments": [{ "name": "Cuối tuần", "percent": 20 }], "final_price": 960000 }
  ],
  "total_before_tax": 1760000
}
```

**Check-in**

```http
POST /api/v1/reservations/{id}/check-in
Authorization: Bearer <token>
```

```json
{
  "id": "...",
  "status": "CHECKED_IN",
  "actual_check_in": "2026-06-05T14:30:00+07:00",
  "rooms": [{ "room_id": "...", "room_number": "101", "status": "OCCUPIED" }]
}
```

**Ghi dịch vụ**

```http
POST /api/v1/reservations/{id}/services
Content-Type: application/json

{ "service_id": "...", "room_id": "...", "quantity": 2 }
```

```json
{
  "id": "...",
  "service_id": "...",
  "quantity": 2,
  "unit_price": 40000,
  "tax_amount": 8000,
  "total_amount": 88000,
  "status": "ACTIVE"
}
```

**Lập hóa đơn**

```http
POST /api/v1/reservations/{id}/invoice
Content-Type: application/json

{ "discount_amount": 0 }
```

```json
{
  "id": "...",
  "invoice_no": "INV-2026-00001",
  "status": "UNPAID",
  "subtotal": 3300000,
  "tax_amount": 270000,
  "discount_amount": 0,
  "paid_amount": 0,
  "total_amount": 3570000,
  "lines": [
    { "line_type": "ROOM", "description": "Phòng 101 - 05/06/2026", "quantity": 1, "unit_price": 800000, "tax_amount": 64000, "total_amount": 864000 },
    { "line_type": "SERVICE", "description": "Suất cơm", "quantity": 2, "unit_price": 40000, "tax_amount": 8000, "total_amount": 88000 }
  ]
}
```

**Thu tiền**

```http
POST /api/v1/invoices/{id}/payments
Idempotency-Key: 9a2b...
Content-Type: application/json

{ "amount": 1000000, "payment_method": "CASH", "reference_no": null }
```

```json
{
  "id": "...",
  "invoice_id": "...",
  "type": "PAYMENT",
  "amount": 1000000,
  "status": "SUCCESS",
  "invoice": { "paid_amount": 1000000, "status": "PARTIAL" }
}
```

**Hủy booking + hoàn tiền**

```http
POST /api/v1/reservations/{id}/cancel
Content-Type: application/json

{ "reason": "Khách đổi kế hoạch" }
```

```json
{
  "id": "...",
  "status": "CANCELLED",
  "cancelled_at": "2026-06-04T10:00:00+07:00",
  "released_room_nights": 2
}
```

```http
POST /api/v1/payments/{id}/refund
Content-Type: application/json

{ "amount": 1000000, "reason": "Hủy trước khi sử dụng phòng" }
```

```json
{
  "id": "...",
  "type": "REFUND",
  "amount": -1000000,
  "status": "SUCCESS",
  "original_payment_id": "...",
  "invoice": { "paid_amount": 0, "status": "UNPAID" }
}
```

**Đổi phòng**

```http
POST /api/v1/reservations/{id}/move-room
Content-Type: application/json

{ "from_room_id": "...", "to_room_id": "...", "from_date": "2026-06-06", "to_date": "2026-06-07" }
```

```json
{
  "id": "...",
  "room_nights": [
    { "stay_date": "2026-06-05", "room_id": "...", "nightly_rate": 800000, "is_active": true },
    { "stay_date": "2026-06-06", "room_id": "...", "nightly_rate": 1200000, "is_active": true }
  ],
  "total_room_amount": 2000000
}
```

**Lỗi**

```json
{
  "code": "ROOM_ALREADY_BOOKED",
  "message": "Phòng 101 đã được đặt cho đêm 05/06.",
  "details": { "room_id": "...", "stay_date": "2026-06-05" },
  "trace_id": "req-7f1c"
}
```

### 12.5 Phân trang, lọc, sắp xếp

| Tham số | Ví dụ | Ghi chú |
|---|---|---|
| `page` | `1` | 1-based |
| `page_size` | `20` | max 100 |
| `sort` | `-created_at` | dấu `-` = giảm dần |
| `q` | `Nguyễn` | tìm text |
| `status` | `CONFIRMED` | lọc trạng thái |
| `from` / `to` | `2026-06-01` | khoảng ngày |

### 12.6 Idempotency

Cơ chế duy nhất: **UNIQUE constraint ở DB**. Không dùng bảng idempotency riêng, không cache, không TTL.

| Thao tác | Khóa gửi lên | Cột / DB object | Khi trùng |
|---|---|---|---|
| Tạo reservation (web) | `Idempotency-Key` | `reservation.idempotency_key` + `uq_reservation_idempotency` | rollback, SELECT reservation cũ, trả 200/201 |
| Thu/hoàn tiền | `Idempotency-Key` | `payment.idempotency_key` + `uq_payment_idempotency` | trả payment cũ |
| Tạo giao dịch cổng | `Idempotency-Key` | `payment.idempotency_key` | trả payment PENDING cũ |
| Chứng từ ngân hàng/POS | `reference_no` | `uq_payment_reference` | `409 PAYMENT_DUPLICATE` |
| Webhook cổng | `gateway_txn_id` | `uq_payment_gateway_txn` + `FOR UPDATE` | `200`, không đổi dữ liệu |

Quy tắc:

- `POST /public/reservations` **bắt buộc** gửi key; walk-in để `NULL`.
- Khóa nằm cùng bản ghi, không TTL và không dọn riêng: retry sau bao lâu vẫn trả đúng bản ghi cũ.
- Cùng key nhưng payload khác vẫn trả bản ghi cũ; muốn tạo mới phải dùng key mới.
- Reservation tạo trong một transaction (customer + reservation + room-night + invoice); gặp `23505` phải rollback toàn bộ rồi mới SELECT bản cũ.

### 12.7 OpenAPI

- Sinh `openapi.yaml` từ decorator/DTO, commit vào repo.
- Swagger UI ở `/docs` (chỉ bật ở môi trường dev/staging).
- Mỗi endpoint có: summary, request schema, response schema, mã lỗi.
- CI kiểm tra `openapi.yaml` khớp với code (spectral lint + diff).
- Laravel là nguồn sinh chính; Spring Boot chỉ cần đủ endpoint e2e test, dùng cùng `openapi.yaml` làm hợp đồng.

---





