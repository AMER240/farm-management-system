# Release notes draft — v1.0.0

> Draft only. This file prepares release text; it does not create a Git tag or publish a GitHub Release.

## Türkçe

### Çiftlik Yönetim ve Otomasyon Sistemi · İlk kararlı ders sürümü

Tek bir çiftliğin hayvancılık ve bitkisel üretim süreçlerini rol tabanlı erişimle bir araya getiren web uygulamasının ilk kararlı ders sürümü.

**Öne çıkan işlevler**
- ADMIN, MANAGER ve WORKER rolleriyle kimlik doğrulama ve sunucu taraflı RBAC.
- Kullanıcı yönetimi; hayvan, sağlık ve süt/yumurta üretim kayıtları.
- Tarla, ürün, ekim ve hasat yönetimi; birden çok hasat geçmişinin korunması.
- Envanter, stok giriş/çıkış hareketleri, düşük stok uyarıları ve yetersiz bakiye kontrolü.
- Çalışan görev atama, görev sahipliği, yorumlar ve role göre durum geçişleri.
- Arşivleme/geri yükleme, gösterge paneli ve operasyonel raporlar.
- 375px mobil görünümde temel responsive kontroller.

**Teknik yapı**
- Frontend: Next.js, React, TypeScript.
- Backend: NestJS, TypeScript, Modular Monolith.
- Data: Prisma ORM ve PostgreSQL.
- Kalite: Jest, Vitest, PostgreSQL integration tests ve GitHub Actions Backend CI.

**Doğrulama kanıtları**
- 21 Aralık yerel otomatik tekrar çalıştırması: 260 backend + 195 frontend = **455/455 test geçti**.
- Aynı yerel çalıştırmada backend/frontend lint ve build, frontend typecheck başarılı.
- Proje sahibinin gerçek API üzerinden yaptığı manuel kabul testi: **26/26 kontrol geçti**.
- main commit 4d8ec8b783542f1c5284dd3cd344832cb9aeec46 üzerindeki Backend CI Run [#50671160392](https://github.com/AMER240/farm-management-system/actions/runs/50671160392) başarılı.
- 16 Aralık FE-08 QA kaydındaki 579/579 sonucu tarihsel ve ayrı bir çalıştırmadır; 455 yerel testin içine entegrasyon testleri dahil değildir.

**Bilinen sınırlar**
- Bu sürüm ders projesidir; production deployment, TLS ve yedekleme doğrulanmamıştır.
- Fiziksel mobil cihaz, kapsamlı Safari/Firefox, ekran okuyucu sertifikasyonu ve yük/stres testleri yapılmamıştır.
- Bağımlılık denetiminde görülen Prisma CLI geçişli paket uyarıları [release checklist](release-checklist.md) içinde kayıtlıdır.

Kaynak commit: main @ 4d8ec8b783542f1c5284dd3cd344832cb9aeec46.

## English

### Farm Management System · First stable course release

The first stable course release of a web application that brings livestock and crop operations for a single farm into one role-based system.

**Highlights**
- Authentication and server-enforced RBAC for ADMIN, MANAGER and WORKER.
- User administration; animal, health, milk and egg production records.
- Field, crop, planting and harvest management with preserved harvest history.
- Inventory, stock IN/OUT movements, low-stock alerts and insufficient-balance protection.
- Employee task assignment, ownership checks, comments and role-specific status transitions.
- Archive/restore, dashboard and operational reports.
- Core responsive checks at a 375px viewport.

**Technology**
- Frontend: Next.js, React and TypeScript.
- Backend: NestJS and TypeScript using a Modular Monolith.
- Data: Prisma ORM and PostgreSQL.
- Quality: Jest, Vitest, PostgreSQL integration tests and GitHub Actions Backend CI.

**Verification**
- Local automated rerun on 21 December: 260 backend + 195 frontend = **455/455 tests passed**.
- Backend/frontend lint and builds, plus frontend typecheck, passed in the same local run.
- Project-owner manual acceptance: **26/26 checks passed** against the real API.
- Backend CI passed on main commit 4d8ec8b783542f1c5284dd3cd344832cb9aeec46, Run [#50671160392](https://github.com/AMER240/farm-management-system/actions/runs/50671160392).
- The 579/579 FE-08 result dated 16 December is a separate historical run; the 455 local tests do not include integration tests.

**Known limitations**
- This is a course project; production deployment, TLS and backup have not been verified.
- No physical-device, full Safari/Firefox, screen-reader certification or load/stress testing was performed.
- Transitive Prisma CLI dependency advisories are documented in the [release checklist](release-checklist.md).

Source commit: main @ 4d8ec8b783542f1c5284dd3cd344832cb9aeec46.
