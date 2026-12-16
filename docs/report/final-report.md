# Çiftlik Otomasyonu — Proje Raporu

**Ders:** Yazılım Tasarımı ve Mimarisi  
**Proje:** Farm Management System  
**Ekip:** 5 öğrenci | **Planlanan süre:** 8 hafta  
**Rapor tarihi:** 16 Aralık 2026  
**Durum:** Son teslim öncesi inceleme taslağı; geliştirme ve FE-08 tamamlandı, akademik inceleme ve final release bekleniyor.  
**İncelenen uygulama sürümü:** develop, `c378744bb3bcdbbb8d0fdd075223365a4447f95c`  
**Depo:** https://github.com/AMER240/farm-management-system

> Üniversite, öğretim elemanı, öğrenci adları ve numaraları teslim öncesinde ekip tarafından doğrulanıp kapak sayfasına eklenmelidir. Bu rapor kaynak kodu ve doğrulanmış GitHub kayıtlarını temel alır; tamamlanmamış kabul çalışmaları başarı olarak sunulmaz.

## 1. Özet ve giriş

Çiftliklerde hayvanların, sağlık geçmişinin, hayvansal üretimin, ekim ve hasat faaliyetlerinin, stokların ve çalışan görevlerinin farklı ortamlarda tutulması veri tutarsızlığına ve operasyonların izlenmesinde güçlüklere neden olabilir. Bu proje, tek bir çiftliğin günlük faaliyetlerini rol tabanlı erişimle yönetebilen bir web uygulaması geliştirmeyi amaçlamaktadır.

Sistem Next.js ve React tabanlı kullanıcı arayüzü, NestJS tabanlı modüler monolit sunucu, Prisma ve PostgreSQL veri katmanından oluşmaktadır. Nesne yönelimli tasarım, katmanlı mimari, Strategy ve Template Method desenleri, seçili repository sözleşmeleri ve bağımlılık enjeksiyonu ile desteklenmektedir. Tasarımda veri bütünlüğü, bakım kolaylığı ve sınırlı geliştirme süresine uygun sadelik önceliklidir.

On backend ve sekiz frontend geliştirme işinin tamamı kapalıdır (18/18). FE-08 PR #42 develop dalına birleştirildi. QA raporunda 579 otomatik testin başarılı olduğu, gerçek API ve Chromium doğrulamasının yapıldığı belirtilmiştir. Birleştirme sonrasında Backend CI da başarıyla tamamlanmıştır.

**Anahtar kelimeler:** Çiftlik otomasyonu, modüler monolit, katmanlı mimari, UML, Strategy, SOLID, PostgreSQL.

## 2. Gereksinim analizi

### 2.1 Amaç ve kapsam

Tek çiftlik kurulumu için hayvancılık, bitkisel üretim, stok, kullanıcı ve görev yönetimi ile operasyonel raporlama bir araya getirilmiştir. Muhasebe, bordro, e-ticaret, IoT, yapay zekâ ile teşhis, yerel mobil uygulama, çoklu çiftlik ve çoklu depo yönetimi kapsam dışıdır. Genel Recent Activities ekranı da V1 kabul ölçütü değildir. Hasat ve hayvansal üretim otomatik stok hareketi oluşturmaz.

### 2.2 Aktörler

ADMIN kullanıcı yönetimi dahil tüm yetkili işlemleri yapar. MANAGER çiftlik operasyonlarını, görevleri ve raporları yönetir; genel kullanıcı yönetimi yetkisi yoktur. WORKER operasyonel kayıtları okuyabilir, yalnız kendisine atanmış görevleri görüntüleyebilir, izin verilen ileri durum geçişlerini gerçekleştirebilir ve kendi görevlerine yorum ekleyebilir. Toplu yönetim raporlarına erişemez. Yetkiler sunucuda uygulanır.

### 2.3 Fonksiyonel gereksinimler

| Kimlik | Gereksinim | Temel kabul ölçütü |
|---|---|---|
| FR-01 | Kimlik doğrulama ve erişim | Etkin hesap, geçerli JWT, güncel rol kontrolü |
| FR-02 | Kullanıcı yönetimi | ADMIN yönetimi, son etkin ADMIN korunur |
| FR-03 | Hayvan yönetimi | Benzersiz küpe numarası, geçerli yaşam döngüsü |
| FR-04 | Hayvan sağlığı | Geçmiş korunur, kayıt arşivlenebilir ve geri alınabilir |
| FR-05 | Hayvansal üretim | Tür, ürün, birim, miktar ve tarih doğrulaması |
| FR-06 | Tarla ve ürün kataloğu | Arşivlenen kaynaklarla yeni işlem kısıtları |
| FR-07 | Ekim ve hasat | Tarla başına en çok bir etkin ekim, atomik ilk hasat |
| FR-08 | Stok | Negatif olmayan bakiye ve atomik hareket kaydı |
| FR-09 | Çalışan görevleri | Atama, sahiplik, durum geçişi, yorum |
| FR-10 | Gösterge paneli ve raporlar | Doğru rol, birim, tarih aralığı ve çalışan sayımları |

### 2.4 Fonksiyonel olmayan gereksinimler

| Kimlik | Nitelik | Tasarım/Doğrulama |
|---|---|---|
| NFR-01 | Güvenlik | JWT, RBAC, DTO doğrulama, hız sınırlama |
| NFR-02 | Veri bütünlüğü | FK, UNIQUE, CHECK, transaction ve kilitler |
| NFR-03 | Bakım kolaylığı | Modüller, politikalar, desenler ve ayrılmış sorumluluklar |
| NFR-04 | Kullanılabilirlik | Türkçe arayüz; FE-08 kapsamında responsive ve temel erişilebilirlik doğrulaması |
| NFR-05 | Güvenilirlik ve test edilebilirlik | Birim/entegrasyon testleri, CI, hata durumları |
| NFR-06 | Dokümantasyon | API sözleşmeleri, UML, mimari kararlar ve kurulum |

### 2.5 Onaylanan alan kararları

- D-01: Hayvanın SOLD veya DECEASED durumu terminaldir; bağımsız hayvan arşivleme/geri alma işlemi yoktur.
- D-02: Hatalı üretim kaydı yetkili kullanıcı tarafından kalıcı silinebilir; sağlık kaydı ise geri alınabilir şekilde arşivlenir.
- D-03: İlk hasat ekimi HARVESTED yapar. Sonraki hasatlar yeni ekim sınırına kadar, ilgili alan kuralları kapsamında kabul edilir.
- D-04: Üretim ve hasat raporları tarih aralıklıdır; çalışan ve stok göstergeleri güncel durumu yansıtır. Hasat günlük KG toplamıdır, ürün türüne göre rapor değildir.

Ayrıntılı gereksinimler ve kabul matrisi [A1] ekindedir.

## 3. Yazılım mimarisi

### 3.1 Mimari stil

Backend, **Modular Monolith (Modüler Monolit)** ve pragmatik **Layered Architecture (Katmanlı Mimari)** kullanır. Tek NestJS uygulaması sekiz iş modülünü birleştirir. Next.js ayrı bir istemci uygulamasıdır; iş mikroservisi değildir. PostgreSQL ortak ilişkisel veri deposudur.

```mermaid
flowchart TB
 U["ADMIN / MANAGER / WORKER"] --> F["Next.js / React"]
 F <-->|REST JSON / JWT| B["NestJS Modular Monolith"]
 B <-->|Prisma / SQL| D[("PostgreSQL")]
```

**Neden mikroservis değil?** Beş kişilik ekip, sekiz haftalık süre, birbirine bağlı kayıtlar ve yerel transaction ihtiyacı nedeniyle dağıtık servislerin işletim ve tutarlılık maliyeti gereksizdir. Modüler monolit, tek süreçte işlevsel sınırlar ve daha basit entegrasyon sağlar. Bunun karşılığında modüller bağımsız dağıtılamaz; ortak veritabanı ve süreç bir bağımlılık oluşturur.

### 3.2 Modüller ve işlevleri

| Modül | Sorumluluk |
|---|---|
| AuthModule | Giriş, profil, kimlik doğrulama |
| UsersModule | Hesap ve rol yönetimi, atanabilir kullanıcılar |
| AnimalsModule | Hayvan ve sağlık yaşam döngüsü |
| ProductionModule | Ürün bazlı doğrulama ve üretim |
| CropsModule | Tarla, ürün türü, ekim ve hasat |
| InventoryModule | Stok kataloğu ve hareketler |
| TasksModule | Görev atama, durum ve yorumlar |
| ReportsModule | Gösterge paneli ve raporlar |

AppModule bu iş modüllerini ve ortak yapılandırma, Prisma ve guard altyapısını birleştirir. Hayvan sağlığı AnimalsModule kapsamındadır; HealthController ise uygulama sağlık kontrolüdür.

```mermaid
flowchart TB
 APP[AppModule] --> AUTH[AuthModule]
 APP --> USERS[UsersModule]
 APP --> AN[AnimalsModule]
 APP --> PR[ProductionModule]
 APP --> CR[CropsModule]
 APP --> IN[InventoryModule]
 APP --> TA[TasksModule]
 APP --> RE[ReportsModule]
 APP --> SH[Config / Prisma / Auth guards]
 PR --> AN
 RE --> AN
 RE --> PR
```

Oklar Nest modül importlarını özetler. ProductionService, AnimalsService aracılığıyla ortak hayvan kilidini kullanır. ReportsModule hayvan ve üretim rapor kaynaklarını bağlar; ReportsRepository diğer tabloları doğrudan toplulaştırır. Bu nedenle modüller tamamen bağımsız veri sahipliği sağlamaz.

### 3.3 Katmanlar

```mermaid
flowchart TB
 H[HTTP / Guards / Validation] --> C[Controller]
 C --> S[Application Service]
 S --> P[Domain / Policy / Strategy]
 S --> R[Repository]
 R --> O[PrismaService]
 O --> D[("PostgreSQL")]
 S --> M[Response mapper]
 S -. Transaction coordination .-> O
```

Controller HTTP sözleşmesini ve yetki metaverisini tanımlar. Service iş akışını koordine eder. Domain sınıfları ve politikalar iş kurallarını ifade eder. Repository veri sorgularını ve yazma işlemlerini kapsüller. Mapper API yanıtlarını biçimlendirir. Bu, domain katmanının repository çağırdığı zorunlu bir zincir değildir; service iki tarafı koordine eder.

Örnek: InventoryService, StockPolicy ile birim kuralını denetler ve InventoryRepository ile stok hareketini kaydeder. Transaction sınırını PrismaService üzerinden yönetir. AuthService ve JwtAuthGuard doğrudan Prisma kullanır. Bazı domain sınıfları Prisma enum/Decimal ve Nest istisnalarına bağımlıdır. Bu sebeple mimari katı Clean Architecture veya tamamen hexagonal mimari olarak adlandırılmamalıdır.

### 3.4 Frontend ve güvenlik

Next.js App Router, React, TypeScript ve Tailwind kullanılır. Ortak API istemcisi bearer token, JSON, sorgu parametreleri ve hata biçimlendirmesini merkezileştirir. SessionProvider tokenı tarayıcı belleğinde tutar; sayfa yenilemesinde yeniden giriş gerekebilir. AuthGate ve rol tabanlı navigasyon kullanılabilirliği artırır, fakat güvenlik sınırı backend'dir. Üretimde gerçek API kullanılmalı; geliştirme/test mock'ları kabul kanıtı değildir.

Global JwtAuthGuard JWT'yi doğrular ve etkin hesabın güncel rolünü veritabanından okur. RolesGuard gerekli rolü kontrol eder. DTO doğrulaması whitelist ve forbidNonWhitelisted ile uygulanır. Giriş hız sınırlamasına tabidir. Helmet, CORS ve ortam yapılandırması ek koruma sağlar. Parola hash'i API profilinde dönmez. Üretim TLS, yedekleme ve barındırma doğrulaması ayrıca gereklidir.

## 4. Mimari tasarım kararları

| ADR | Karar | Alternatif ve sonuç |
|---|---|---|
| 01 | Modüler monolit | Mikroservis yerine basit dağıtım; ortak süreç |
| 02 | Pragmatik katmanlar ve seçili portlar | Katı Clean Architecture yerine gerekli soyutlama; bazı somut bağımlılıklar |
| 03 | REST/JSON, JWT ve RBAC | GraphQL veya oturum alternatifi; her korumalı istekte güncel hesap sorgusu |
| 04 | PostgreSQL ve Prisma | Belge deposu yerine ilişkisel tutarlılık; SQL migration ve kilit bilgisi gerekir |
| 05 | Alana özel kayıt yaşam döngüsü | Genel silme yerine geçmişi koruma; arşiv kuralları kaynak bazında değişir |
| 06 | Davranış değişimi için Strategy | Tekrarlanan koşullar yerine küçük stratejiler; kayıt ve ek sınıflar gerekir |
| 07 | Ortak veritabanında rapor toplulaştırma | Ayrı analitik altyapı yerine basit sorgular; şema bağımlılığı |
| 08 | Ayrı frontend ve ortak API katmanı | Tek sunucu şablonu veya micro-frontend yerine seçilen React yapısı; entegrasyon testi gerekir |

Kararlar mevcut uygulamayı açıklayan inceleme kayıtlarıdır; geçmişte yapılmış toplantılara ilişkin doğrulanmamış iddia değildir. Ayrıntılar [A2–A3].

## 5. Veritabanı tasarımı ve ER diyagramı

Prisma şeması 12 uygulama tablosu, 96 skaler sütun, 11 zorunlu yabancı anahtar ve 12 enum içerir. Dört SQL migration incelenmiştir. Her tabloda UUID birincil anahtar vardır. Rapora özel kalıcı tablo yoktur.

```mermaid
erDiagram
 Animal ||..o{ HealthRecord : animalId
 Animal ||..o{ ProductionRecord : animalId
 Field ||..o{ Planting : fieldId
 CropType ||..o{ Planting : cropTypeId
 Planting ||..o{ Harvest : plantingId
 InventoryItem ||..o{ StockMovement : itemId
 User ||..o{ StockMovement : createdById
 User ||..o{ Task : assignedToId
 User ||..o{ Task : createdById
 Task ||..o{ TaskComment : taskId
 User ||..o{ TaskComment : userId
```

İlişkiler bir ebeveyne karşı sıfır veya daha fazla çocuk kaydıdır. Tarla geçmişte birden fazla ekime sahip olabilir; PLANTED/GROWING için kısmi benzersiz indeks aynı anda yalnız bir etkin ekimi garanti eder. Bu bir bire bir ER ilişkisi değildir.

Miktarlar Decimal olarak tutulur. Hayvansal üretimde MILK/LITER ve EGGS/PIECE kullanılır. Süt inek, koyun ve keçiden; yumurta tavuktan kaydedilir. Yumurta ve PIECE stok miktarları tam sayı olmalıdır. Hasat KG, tarla alanı hektardır. Veritabanı CHECK kısıtları ve uygulama doğrulaması birbirini tamamlar; tüm iş kuralları SQL CHECK değildir.

InventoryItem.currentQuantity ve StockMovement.balanceAfter bilinçli veri tekrarlarıdır. Hızlı bakiye kontrolü ve geçmiş sonuçların korunması için tutulur; bakiye ve hareket aynı transaction içinde yazılır. Bu nedenle şemanın tamamının koşulsuz 3NF olduğu iddia edilmez.

HealthRecord, Field, CropType ve InventoryItem nullable archivedAt ile arşivlenir. Hayvanın SOLD/DECEASED terminal durumları ve kullanıcının isActive alanı farklı yaşam döngüleridir. Arşivleme ilişkileri korur, ilgili yeni işlemleri engeller. Ayrıntılı sütunlar, enumlar, 13 CHECK ve 31 açık PK dışı indeks [A4–A5] eklerindedir.

## 6. Kullanım senaryosu diyagramı (Use Case)

Üç gerçek rol vardır. Farm User soyut aktörü ortak erişimi gösterir; yeni veritabanı rolü değildir. ADMIN, MANAGER yeteneklerini kapsar. WORKER görev sahipliği açısından farklıdır.

```plantuml
@startuml
left to right direction
actor "Farm User" as F <<abstract>>
actor ADMIN as A
actor MANAGER as M
actor WORKER as W
F <|-- M
F <|-- W
M <|-- A
rectangle "Farm Management System" {
 usecase "Sign in / profile" as L
 usecase "Read operational records" as R
 usecase "Manage users" as U
 usecase "Manage farm operations" as O
 usecase "Manage all tasks" as T
 usecase "View reports" as P
 usecase "Perform own tasks" as X
}
F -- L
F -- R
A -- U
M -- O
M -- T
M -- P
W -- X
@enduml
```

Bu şekil özet görünümüdür. Tam UML modeli 40 kullanıcı hedefi, dört PlantUML kaynak görünümü, sekiz ayrıntılı senaryo ve FR/API izlenebilirliği içerir [A6]. Giriş her işlemin include ilişkisi değildir; geçerli oturum korumalı işlem önkoşuludur. Archive ve Restore bağımsız hedeflerdir. Sırf notasyon göstermek için include veya extend ilişkisi eklenmemiştir.

## 7. Sınıf diyagramları (Class Diagram)

Sınıf diyagramı, ERD'den farklı olarak nesnelerin davranışını, niteliklerini ve bağımlılıklarını gösterir. Genel görünüm ve yedi modül görünümü gerçek TypeScript sınıfları ve interface'lere dayanır [A7]. Örnek üretim sınıfları:

```mermaid
classDiagram
 class ProductionStrategy {
   <<interface>>
   +supports(animalType) boolean
   +validate(animalType, quantity, unit)
   +aggregate(quantities)
 }
 class BaseProductionStrategy {
   <<abstract>>
   +validate(animalType, quantity, unit)
   #validateQuantity(quantity)
 }
 class MilkProductionStrategy
 class EggProductionStrategy {
   #validateQuantity(quantity)
 }
 class ProductionStrategyRegistry
 class ProductionService
 BaseProductionStrategy ..|> ProductionStrategy
 MilkProductionStrategy --|> BaseProductionStrategy
 EggProductionStrategy --|> BaseProductionStrategy
 ProductionStrategyRegistry --> ProductionStrategy
 ProductionService --> ProductionStrategyRegistry
 ProductionService ..> ProductionStrategy
```

Generalization, extends ilişkisini; Realization, interface sözleşmesini; Association, tutulan bağımlılık referansını; Dependency, geçici kullanımı gösterir. DI tek başına UML Composition değildir. Hayvan türleri enum olduğundan Cow/Chicken gibi gerçekte bulunmayan alt sınıflar çizilmemiştir. Prisma modelleri domain sınıflarıyla karıştırılmamıştır. Uzun imzalar okunabilirlik için kısaltılmıştır.

## 8. Tasarım desenleri (Design Patterns)

### 8.1 Strategy — hayvansal üretim

**Problem:** Ürünlere özgü tür, birim ve miktar kuralları service içinde tekrarlanabilir.

**Çözüm:** ProductionStrategy sözleşmesi, BaseProductionStrategy, MilkProductionStrategy, EggProductionStrategy ve ProductType anahtarlı ProductionStrategyRegistry.

Gerçek ProductionService.create çağrılarından seçilmiş satırlar:

```typescript
const strategy = this.strategies.forProduct(dto.productType);
// Hayvan kilidi içindeki callback:
strategy.validate(animal.type, quantity, dto.unit);
```

Registry doğru nesneyi seçer. Service ayrıca hayvan durumunu ve kayıt tarihini kontrol eder. Milk ve Egg uygulamalarının farklı sonuç üretmesi sözleşmeye uygundur. Yeni ürün eklemek service içindeki ürün koşullarını artırmadan mümkün olabilir; fakat enum, veritabanı kısıtı, registry, API ve arayüz yine incelenmelidir. İki ürün için switch daha kısa olabilirdi; stratejiler anlamlı davranış farkını ve test ayrımını sağlar.

### 8.2 Strategy — görev durumları

TaskTransitionStrategy.allowedTargets ortak sözleşmedir. WorkerTransitionStrategy ileri geçişleri, ManagerTransitionStrategy ileri geçişleri ve yeniden açmayı tanımlar. TaskTransitionPolicy role göre seçer.

| Mevcut durum | WORKER | ADMIN/MANAGER |
|---|---|---|
| TODO | IN_PROGRESS | IN_PROGRESS |
| IN_PROGRESS | DONE | DONE, TODO |
| DONE | Yok | TODO, IN_PROGRESS |

Aynı duruma tekrar geçiş reddedilir. Yetki ve görev sahipliği ayrıca kontrol edilir. Statik rol haritası yeni rol eklenince değişir; bu tüm sistemin değişime kapalı olduğu anlamına gelmez.

### 8.3 Template Method — ortak doğrulama

BaseProductionStrategy.validate algoritma sırasını belirler: birim, tür, pozitif miktar, ardından validateQuantity hook'u. EggProductionStrategy hook'u özelleştirir:

```typescript
protected override validateQuantity(quantity: Prisma.Decimal): void {
  if (!quantity.isInteger()) {
    throw new BadRequestException('quantity must be a whole number of eggs');
  }
}
```

MilkProductionStrategy varsayılan hook'u kullanır. Strategy hangi nesnenin seçileceğini, Template Method ise ortak algoritma adımlarının nasıl özelleştirileceğini açıklar. TypeScript yöntemi final yapmaz; algoritmanın korunması tasarım sözleşmesidir.

### 8.4 Repository ve seçili Ports & Adapters

AnimalsRepository ve HealthRecordsRepository interface'leri Prisma uygulamalarından ayrılır. AnimalsModule gerçek bağlama örneği:

```typescript
{ provide: ANIMALS_REPOSITORY, useClass: PrismaAnimalsRepository },
{ provide: HEALTH_RECORDS_REPOSITORY, useClass: PrismaHealthRecordsRepository },
```

AnimalsService soyut sözleşmeyi tüketir. Diğer modüllerde somut repository'ler de bulunur. Auth ve bazı transaction işlemleri doğrudan PrismaService kullanır. Dolayısıyla tüm uygulama ORM bağımsız değildir.

ReportsService, AnimalReportSource ve ProductionReportSource ile sınırlı toplulaştırma sözleşmelerine bağımlıdır. Prisma adapter'ları üretimde, boş/fake kaynaklar testlerde kullanılır. ReportsRepository diğer ortak tabloları sorguladığı için tamamen hexagonal yapı değildir.

### 8.5 Diğer tasarım teknikleri

Mapper fonksiyonları API DTO'larını üretir ve tarih/miktar biçimini düzenler. Kullanıcı projeksiyonu parola hash'ini dışarıda bırakır. NestJS DI, constructor ve token bağlamalarını yönetir. Guard zinciri Chain of Responsibility benzeri davranış gösterir; özel GoF handler zinciri yazıldığı iddia edilmez.

Factory provider veya registry lookup GoF Factory Method kanıtı değildir. Enum durum tablosu State deseni değildir. Observer, Singleton, Abstract Factory gibi desenler doğrulanmış özel uygulama olmadan rapora eklenmemiştir. Bu rapor iki açık GoF deseni (Strategy, Template Method), Strategy'nin iki kullanım alanı ve ek mimari teknikleri ayırır. Ayrıntılı kod, UML ve alternatifler [A8].

## 9. Nesne yönelimli programlama ve SOLID

Animal sınıfının private props ve private constructor kullanması, changeStatus ve updateDetails üzerinden kurallı değişiklik yapması Encapsulation örneğidir. Snapshot ve Date referansları derin kopya değildir; tam immutability iddiası yoktur. Interface'ler Abstraction, BaseProductionStrategy alt sınıfları Inheritance, seçilen stratejinin ortak sözleşmeyle kullanılması Polymorphism örneğidir.

| İlke | Kanıt | Sınır |
|---|---|---|
| SRP | Controller/service/policy/repository ayrımı | Büyüyen orkestrasyon servisleri izlenmeli |
| OCP | Ürün ve rol stratejileri | Registry, şema ve rol tanımları değişebilir |
| LSP | Ortak strateji sözleşmeleri ve test örnekleri | Farklı ürün kuralları sözleşme dahilindedir; tam ispat değildir |
| ISP | Dar rapor kaynakları ve ProducingAnimal | Gereksiz interface parçalama yapılmamalı |
| DIP | Hayvan/sağlık repository tokenları, rapor portları | Somut repository ve Prisma bağımlılıkları sürer |

**DRY:** Ortak üretim doğrulaması, tarih/decimal, sayfalama ve arşiv yardımcıları paylaşılır. Overdue ve low-stock ölçütlerinin farklı sorgularda tekrarı tutarlılık testi gerektirir.

**KISS ve YAGNI:** Tek backend, ortak ilişkisel veri deposu ve seçili soyutlama tercih edilir. Dağıtık servis, genel kural motoru veya çoklu çiftlik ihtiyacı yoktur.

**Low Coupling ve High Cohesion:** Dar portlar, modül sınırları ve ilgili domain kuralları bağımlılıkları azaltır; ortak şema ve çapraz modül erişimi tamamen ortadan kalkmaz. Sayısal coupling/cohesion metriği ölçülmemiştir.

Değerlendirme [A9] ile desteklenmektedir. Sırf SOLID tablosunu iyileştirmek için geç aşamada kapsamlı refactoring önerilmez.

## 10. Sıralama diyagramları (Sequence Diagrams)

On bir senaryo [A10] içinde API, use case ve FR kimlikleriyle izlenebilir: giriş, guard akışı, hayvan kaydı, üretim, ekim, hasat, stok, görev durumu, sağlık arşiv/geri alma, dashboard ve çalışan raporu.

Örnek stok hareketi:

```mermaid
sequenceDiagram
 actor M as Manager
 participant C as InventoryController
 participant S as InventoryService
 participant R as InventoryRepository
 participant DB as PostgreSQL
 M->>C: POST inventory/movements
 C->>S: createMovement(dto,user)
 S->>DB: BEGIN via Prisma
 S->>R: lockItem(tx,id)
 R->>DB: SELECT FOR UPDATE
 S->>S: ArchivePolicy and StockPolicy
 S->>R: applyToBalance
 R->>DB: Conditional balance update
 alt Insufficient stock
  S->>DB: ROLLBACK
  S-->>M: 409 via HTTP
 else Balance updated
  S->>R: createMovement
  R->>DB: INSERT movement
  alt Write fails
   S->>DB: ROLLBACK
  else Success
   S->>DB: COMMIT
   S-->>C: DTO
   C-->>M: 201
  end
 end
```

Bu özet akışta guard ve DTO doğrulaması önkoşuldur. Yetkisiz, eksik veya arşivli kaynaklar ayrıntılı eklerde gösterilir. Üretim ve sağlık kayıtları ortak hayvan kilidi kullanır. Ekim/hasat işlemleri tarla kilidi ve transaction kullanır. İlk hasatta durum güncellemesi ve hasat kaydı beraber tamamlanır. Görev durum güncellemesi ve yorum ekleme, TasksRepository.withLockedTask ile açılan transaction içinde SELECT FOR UPDATE satır kilidi altında gerçekleştirilir. Service güncel sahipliği ve durum güncellemesi için geçiş kuralını kilit altında doğrular. Yeniden atama önce tamamlanmışsa eski görevli 403 ile reddedilir. PostgreSQL regresyon testleri yetkisiz veri değişikliğinin oluşmadığını doğrulamıştır.

Dashboard bağımsız toplulaştırma sorgularını Promise.all ile başlatır; tek atomik rapor snapshot'ı garantisi verilmez. Çalışan raporunda tarih aralığı uygulanmaz. alt, opt ve par parçaları alternatif, koşullu ve paralel akışları gösterir.

## 11. Gerçekleştirim ve teknolojiler

| Teknoloji | Kullanım |
|---|---|
| TypeScript | Tipli uygulama kodu ve sözleşmeler |
| NestJS | Modüller, HTTP controller, DI, guard |
| Next.js / React | Tarayıcı arayüzü ve App Router |
| Tailwind | Ortak arayüz stilleri |
| Prisma | Veri erişimi, migration, transaction |
| PostgreSQL | İlişkisel kayıt ve bütünlük |
| GitHub | Issues, PR, branch koruma ve CI |

Yerel geliştirme iki Node uygulaması ve Compose ile PostgreSQL kullanır. Compose tüm üretim sistemini kapsayan bir dağıtım değildir. Kurulum komutları için [backend README](../../backend/README.md), [frontend README](../../frontend/README.md) ve [API belgeleri](../api/README.md) esas alınmalıdır. Frontend README ve teslim kontrol listesi FE-08 kapsamında güncellenmiştir.

## 12. Test ve kalite güvencesi

### 12.1 Otomatik testler ve CI

[FE-08 QA raporu](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md), 8606c8d061e996fd4ad963f4c582341a081411fa commit'i üzerinde aşağıdaki sonuçları kaydeder:

| Test grubu | Başarılı | Başarısız |
|---|---:|---:|
| Backend birim testleri (15 suite) | 260 | 0 |
| PostgreSQL entegrasyon testleri (6 suite) | 124 | 0 |
| Frontend testleri (21 dosya) | 195 | 0 |
| **Toplam** | **579** | **0** |

Backend npm ci, Prisma validate/generate, migration, iki kez seed, lint ve build; frontend npm ci, typecheck, lint ve production build başarılı olarak raporlanmıştır. Seed idempotency 12 modelin sayımlarıyla doğrulanmıştır. Production UI-kit HTTP 404 kontrolü de başarılıdır; bu bağımsız kontrol 579 test toplamına eklenmemiştir.

[PR Backend CI](https://github.com/AMER240/farm-management-system/actions/runs/49857197170) ve [birleştirme sonrası develop Backend CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487) başarıyla tamamlanmıştır. CI sonuçları GitHub üzerinden doğrulanmıştır; bu dokümantasyon güncellemesinde testler yeniden çalıştırılmamıştır. Test sayıları QA raporundaki feature head'e aittir, birleştirme sonrası CI için ayrı test sayısı iddia edilmemektedir.

### 12.2 Gerçek API ve tarayıcı doğrulaması

İzole PostgreSQL, seed edilmiş NestJS ve production Next.js uygulaması NEXT_PUBLIC_API_MOCKS=false ile çalıştırılmıştır. QA raporuna göre ADMIN, MANAGER ve WORKER rollerinin kimlik doğrulama, kullanıcı, hayvan, sağlık, üretim, tarla, ekim/hasat, stok, görev ve rapor iş akışları gerçek API üzerinden doğrulanmıştır. Chromium/Playwright ile 1440, 375 ve 390 piksel görünüm boyutları denenmiş; yedi görünümde yatay sayfa taşması görülmemiştir. Klavye, giriş etiketi, mobil navigasyon, Türkçe doğrulama ve yetki kontrolleri raporlanmıştır.

Bazı CRUD ve negatif senaryolar tarayıcı yerine API ve entegrasyon testleriyle doğrulanmıştır. Fiziksel mobil cihaz, diğer tarayıcılar, kapsamlı ekran okuyucu denetimi ve yük/stres testi yapılmamıştır.

### 12.3 Regresyon bulguları

| Önem | Bulgu | Çözüm |
|---|---|---|
| Yüksek | Yeniden atama sırasında eski WORKER durum değiştirebilir veya yorum ekleyebilir | Transaction ve Task satır kilidi; güncel sahiplik kontrolü |
| Orta | Arşivlenmiş stok lowStock=true sonucuna girebilir | Liste ve uyarılarda ortak aktif stok koşulu |
| Orta | Tarla doğrulaması başarısızken hasat butonları açık kalabilir | Aktif tarla doğrulanmadan hasat ekleme kapalı |
| Düşük | Production /ui-kit HTTP 200 döndürür | Production routing düzeltmesi ve HTTP 404 kontrolü |

Dört bulgu yeniden üretilmiş ve düzeltilmiştir. Beş otomatik regresyon vakası ve bağımsız UI-kit kontrolü eklenmiştir. Şema ve bağımlılıklar değişmemiştir. QA sonucu: READY WITH MINOR LIMITATIONS. PR #42 develop dalına birleştirilmiş, FE-08 (#17) kapatılmıştır.

Teslim ekran görüntüleri ve canlı demo provası henüz tamamlanmamıştır. Gerçek uygulama görüntüleri rol, senaryo ve sürüm bilgileriyle eklenmelidir.

## 13. Proje yönetimi ve ekip katkıları

Beş kişilik ekipte AMER240 proje sahibi ve Scrum Master olarak planlama, mimari, dokümantasyon ve PR inceleme sorumluluğunu üstlenmiştir. reyyandemir07 ve Eyyup-mese frontend; YASHDEV42 ve NurullahG-123 backend sorumluluklarına sahiptir. Bunlar görev dağılımıdır; bireysel katkı miktarları veya çalışma saatleri hakkında çıkarım yapılmamıştır.

GitHub Issues ve Projects ile işler izlenir. main stabil sürüm, develop entegrasyon, feature/* ve docs/* çalışma dallarıdır. Korunan dallara doğrudan commit yerine PR ve inceleme uygulanır. Resmî sprint takvimi iddia edilmemektedir.

16 Aralık 2026 kontrolü: BE-01–10 kapalı (10/10), FE-01–08 kapalı (8/8). Toplam 18/18 geliştirme işi kapalıdır (%100). PR #42 onaylanarak develop dalına birleştirilmiş ve Issue #17 tamamlandı olarak kapatılmıştır. Bu oran görev kapanışını gösterir; kusursuzluk, test kapsamı veya akademik not anlamına gelmez.

## 14. Kısıtlar ve gelecek çalışmalar

FE-08 kapsamında arşivli stokların lowStock filtresi ve görev yeniden atamasıyla worker durum/yorum değişiklikleri arasındaki yarış koşulu yeniden üretilmiş, düzeltilmiş ve regresyon testleriyle doğrulanmıştır. Hasat butonlarının fail-closed davranışı ve production UI-kit HTTP 404 sonucu da düzeltilmiştir. Bu bulgular artık açık hata olarak değerlendirilmez.

Overdue kurallarının sorgular arası eşitliği için parity testleri, ihtiyaç halinde Animal tarihleri için defensive copy ve gerekçeli port çıkarımı değerlendirilebilir. Üretim dağıtımı, TLS, yedekleme ve yük/stres ölçümleri doğrulanmış değildir. Chromium dışındaki tarayıcılar, fiziksel mobil cihazlar ve kapsamlı erişilebilirlik denetimi test edilmemiştir. Bazı CRUD ve negatif senaryolar tarayıcı yerine gerçek API ve PostgreSQL üzerinden doğrulanmıştır. Yeni modüller mevcut teslim kapsamına dahil edilmez.

## 15. Sonuç, değerlendirme ve kaynakça

Proje, modüler monolit ve pragmatik katmanlı mimari ile çiftlik operasyonlarının ortak bir ilişkisel modelde yönetilmesini sağlar. Strategy ve Template Method gerçek değişken iş kurallarına uygulanmış; repository sözleşmeleri ve DI seçili sınırları güçlendirmiştir. UML modelleri kaynak koduyla ilişkilendirilmiştir. FE-08 tamamlanmış, 579 otomatik testin başarılı olduğu raporlanmış ve birleştirme sonrası Backend CI başarılı olmuştur. Akademik doküman incelemesi, ekran görüntüleri, sunum ve main dalına final release ayrıca tamamlanmalıdır.

### 15.1 Ders değerlendirme ölçütleriyle izlenebilirlik

| Ölçüt | Ağırlık | Rapor bölümü / kanıt |
|---|---:|---|
| Gereksinim analizi | %5 | 2, A1 |
| Mimari ve tasarım desenleri | %45 | 3–4, 8, A2/A3/A8 |
| UML sınıf diyagramı | %10 | 7, A7 |
| UML use case diyagramı | %5 | 6, A6 |
| SOLID, DRY, KISS, YAGNI, coupling/cohesion | %15 | 9, A9 |
| İşlevsellik ve kod kalitesi | %5 | 11–12, CI ve FE-08 kabulü |
| Dokümantasyon | %5 | A1–A10, API ve kurulum belgeleri |
| Sunum ve savunma | %10 | Ayrı sunum hazırlığı ve demo, henüz tamamlanmadı |

### 15.2 Kaynakça ve teknik ekler

Aşağıdaki teknik ekler ayrı PR'larda hazırlanmıştır; henüz develop'a dahil değildir. Bağlantılar raporun dayandığı inceleme kopyalarına yönelir.

| Ek | Belge | İnceleme |
|---|---|---|
| A1 | [System Analysis](https://github.com/AMER240/farm-management-system/blob/bc75e00ef1329cddcb0e098723738e15113715ed/docs/requirements/system-analysis.md) | #27 |
| A2 | [System Architecture](https://github.com/AMER240/farm-management-system/blob/bedfa6bac56b3d67bbd058b548997ea7e37fc5fc/docs/architecture/system-architecture.md) | #35 |
| A3 | [Design Decisions](https://github.com/AMER240/farm-management-system/blob/bedfa6bac56b3d67bbd058b548997ea7e37fc5fc/docs/architecture/design-decisions.md) | #35 |
| A4 | [Database Design](https://github.com/AMER240/farm-management-system/blob/522cdb08077be7273b887e78d35e6ecec5f5a110/docs/architecture/database-design.md) | #36 |
| A5 | [ERD](https://github.com/AMER240/farm-management-system/blob/522cdb08077be7273b887e78d35e6ecec5f5a110/docs/diagrams/erd/er-diagram.md) | #36 |
| A6 | [Use Case](https://github.com/AMER240/farm-management-system/tree/ff0190121d23587f024d18e2da2b61849466395b/docs/diagrams/use-case) | #37 |
| A7 | [Class Diagrams](https://github.com/AMER240/farm-management-system/tree/a903f5f94909565f5242d14e6e9c51a730349a47/docs/diagrams/class) | #38 |
| A8 | [Design Patterns](https://github.com/AMER240/farm-management-system/blob/33e0697f4b4195bb95fe8f5b8be8baac3a9b5b53/docs/design-patterns/patterns.md) | #39 |
| A9 | [OOP & SOLID](https://github.com/AMER240/farm-management-system/blob/33e0697f4b4195bb95fe8f5b8be8baac3a9b5b53/docs/architecture/oop-solid.md) | #39 |
| A10 | [Sequence Diagrams](https://github.com/AMER240/farm-management-system/blob/efa60ace0296029c65853ea3f9211164e0276139/docs/diagrams/sequence/sequence-diagrams.md) | #40 |

Birincil kaynaklar: [backend kaynak kodu](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/src), [frontend kaynak kodu](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/frontend/src), [Prisma şeması ve migration](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/prisma), [CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487), [geliştirme işleri](https://github.com/AMER240/farm-management-system/issues?q=is%3Aissue).

### 15.3 Teslim öncesi kontrol

- [ ] Kapak bilgileri ve varsa öğretim elemanının özel biçim kuralları doğrulandı.
- [x] FE-08 tamamlandı ve gerçek API kabul kanıtı eklendi.
- [ ] Son sürüm SHA, test sonuçları ve ekran görüntüleri güncellendi.
- [ ] Mermaid ve PlantUML görünümleri render edilip okunabilirliği kontrol edildi.
- [ ] Teknik ekler gözden geçirildi; bağlantılar teslim sürümüne sabitlendi.
- [ ] Türkçe dil kontrolü, sunum ve canlı demo provası tamamlandı.
- [ ] Proje sahibi PR'ları inceleyip birleştirme onayını ayrıca verdi.

**Rapor durumu:** Türkçe içerik taslağı hazırlanmıştır. Nihai teslim ve savunma kabulü yukarıdaki doğrulamalar tamamlandıktan sonra yapılmalıdır.
