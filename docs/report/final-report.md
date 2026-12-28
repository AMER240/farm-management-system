# Çiftlik Yönetim ve Otomasyon Sistemi

<p align="center"><strong>Fırat Üniversitesi</strong><br>Teknoloji Fakültesi<br>Yazılım Mühendisliği Bölümü</p>

<p align="center"><strong>Yazılım Tasarımı ve Mimarisi</strong><br>Güz Dönemi 2026–2027<br>Öğretim elemanı: Doç. Dr. Bihter DAŞ</p>

<p align="center"><strong>Proje Ekibi</strong><br>Amir Şeyh Hadir — 240541606<br>Yahya Chanat — 230543601<br>Nurullah Günay — 240541046<br>Reyyan Demir — 235542014<br>Eyyüp Meşe — 240541150</p>

<p align="center" style="break-after: page"><strong>Teslim tarihi:</strong> ____________________</p>

**Rapor tarihi:** 21 Aralık 2026 · [Proje deposu](https://github.com/AMER240/farm-management-system)<br>**Uygulama kaynak sürümü:** `712b84dd9a10ea6164caa4bb15cf9debef546576`<br>**Teslim belgeleri ve görsellerin sürümü:** `90e580d2287192d303517a7a6d42509c197c503c`<br>**Kararlı ana dal sürümü:** PR #47 · `main` @ `4d8ec8b783542f1c5284dd3cd344832cb9aeec46`

## 1. Özet ve giriş

Çiftliklerde hayvanların, sağlık geçmişinin, hayvansal üretimin, ekim ve hasat faaliyetlerinin, stokların ve çalışan görevlerinin farklı ortamlarda tutulması veri tutarsızlığına ve operasyonların izlenmesinde güçlüklere neden olabilir. Bu proje, tek bir çiftliğin günlük faaliyetlerini rol tabanlı erişimle yönetebilen bir web uygulaması geliştirmeyi amaçlamaktadır.

Sistem Next.js ve React tabanlı kullanıcı arayüzü, NestJS tabanlı modüler monolit sunucu, Prisma ve PostgreSQL veri katmanından oluşmaktadır. Nesne yönelimli tasarım, katmanlı mimari, Strategy, Template Method, Factory Method, Decorator, State ve Observer desenleri, seçili repository sözleşmeleri ve bağımlılık enjeksiyonu ile desteklenmektedir. Tasarımda veri bütünlüğü, bakım kolaylığı ve sınırlı geliştirme süresine uygun sadelik önceliklidir.

Ekip, sekiz haftalık proje kapsamında sunucu tarafında 10/10, kullanıcı arayüzünde 8/8 olmak üzere 18/18 geliştirme işini tamamladı. PR #42 ile FE-08 entegrasyonu ve PR #43 ile teslim görselleri ile Türkçe gösterim kılavuzu `develop` dalına alındı. CODEOWNERS eşitlemesi PR #46 ile `develop` dalına, son bütünleşik uygulama ise PR #47 ile korumalı `main` dalına birleştirildi. FE-08 kalite güvencesi (QA) çalışmasında 579 otomatik test geçti; 21 Aralık yerel tekrar testleri ve `main` üzerindeki son Backend CI sonuçları Bölüm 12’de ayrı ayrı açıklanmıştır.

**Anahtar kelimeler:** Çiftlik otomasyonu, modüler monolit, katmanlı mimari, UML, Strategy, SOLID, PostgreSQL.

## 2. Gereksinim analizi

### 2.1 Amaç ve kapsam

Tek çiftlik kurulumu için hayvancılık, bitkisel üretim, stok, kullanıcı ve görev yönetimi ile operasyonel raporlama bir araya getirilmiştir. Muhasebe, bordro, e-ticaret, IoT, yapay zekâ ile teşhis, yerel mobil uygulama, çoklu çiftlik ve çoklu depo yönetimi kapsam dışıdır. Genel Recent Activities ekranı da V1 kabul ölçütü değildir. Hasat ve hayvansal üretim otomatik stok hareketi oluşturmaz.

### 2.2 Aktörler

`ADMIN` kullanıcı hesaplarını yönetir ve `MANAGER` yetkilerinin tamamına sahiptir. `MANAGER` çiftlik işlemlerini ve görevleri yönetebilir, raporları görüntüleyebilir ve görev atamak için etkin kullanıcıların sınırlı bilgilerine erişebilir. Hesapları yönetemez. `WORKER` işletme kayıtlarını ve hayvan bazındaki üretim özetlerini okuyabilir. Yalnızca kendisine atanmış görevleri görebilir, bu görevlerin durumunu izin verilen yönde ilerletebilir ve yorum ekleyebilir. Gösterge paneline ve toplu raporlara erişemez. Bu kuralları sunucu uygular.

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
| NFR-04 | Kullanılabilirlik | Türkçe arayüz; farklı ekran genişliklerinde ve temel erişilebilirlik senaryolarında doğrulama |
| NFR-05 | Güvenilirlik ve test edilebilirlik | Birim/entegrasyon testleri, CI, hata durumları |
| NFR-06 | Dokümantasyon | API sözleşmeleri, UML, mimari kararlar ve kurulum |

### 2.5 Onaylanan alan kararları

- D-01: Hayvanın SOLD veya DECEASED durumu terminaldir; bağımsız hayvan arşivleme/geri alma işlemi yoktur.
- D-02: Hatalı üretim kaydı yetkili kullanıcı tarafından kalıcı silinebilir; sağlık kaydı ise geri alınabilir şekilde arşivlenir.
- D-03 kapsamında ilk hasat, ekim döngüsünü `HARVESTED` durumuna geçirir. Tarla arşivlenmemişse ve aynı tarlada daha sonra oluşturulmuş, iptal edilmemiş başka bir ekim yoksa bu döngüye yeni hasatlar eklenebilir. İptal edilmiş bir ekime hasat eklenemez.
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

**Mimari seçimin gerekçesi**

Beş kişilik ekibin sekiz haftalık geliştirme süresinde, stok bakiyesinin güncellenmesi ve hareket kaydının oluşturulması gibi birbiriyle ilişkili işlemlerin aynı veritabanı işlemi içinde yürütülmesi öncelikliydi. Modüler monolit, dağıtık işlem koordinasyonu gerektirmeden bu bütünlüğü sağlar. Bunun karşılığında modüller aynı sürece ve ortak veritabanına bağımlıdır. Bir modülün bağımsız olarak dağıtılması veya ölçeklendirilmesi mümkün değildir.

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

Oklar başlıca modül bağımlılıklarını gösterir. Ortak altyapı tek kutuda özetlenmiştir. ProductionService, AnimalsService aracılığıyla ortak hayvan kilidini kullanır. ReportsModule hayvan ve üretim rapor kaynaklarını bağlar; ReportsRepository diğer tabloları doğrudan toplulaştırır. Bu nedenle modüller tamamen bağımsız veri sahipliği sağlamaz.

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

Denetleyici (Controller), HTTP sözleşmesini ve erişim için gereken rolleri tanımlar. Uygulama servisi (Service) iş akışını yönetir. Alan sınıfları ile politikalar iş kurallarını, veri erişim sınıfları (Repository) ise sorgu ve yazma işlemlerini kapsüller. Eşleme işlevleri (Mapper) verileri API yanıtına dönüştürür. Uygulama servisi, alan mantığını ve veri erişimini ayrı ayrı çağırabilir.

Örneğin `InventoryService`, birim kurallarını `StockPolicy` ile denetler ve stok hareketini `InventoryRepository` aracılığıyla kaydeder. Veritabanı işleminin sınırlarını `PrismaService` üzerinden yönetir. `AuthService` ve `JwtAuthGuard` doğrudan Prisma kullanır. Bazı alan sınıfları Prisma türlerine ve NestJS istisnalarına bağımlıdır. Bu bağımlılıklar, katmanlar arasındaki ayrımın nerede sınırlı kaldığını gösterir.

### 3.4 Frontend ve güvenlik

Arayüzde Next.js App Router, React, TypeScript ve Tailwind kullanılır. Ortak API istemcisi erişim belirtecini isteklere ekler, sorgu parametrelerini oluşturur ve hata yanıtlarını işler. Erişim belirteci yalnızca tarayıcı belleğinde tutulduğu için sayfa yenilendiğinde yeniden oturum açmak gerekir. `AuthGate` ve role göre düzenlenen menüler kullanıcıyı yönlendirir. Korumalı isteklerde erişim yetkisini sunucu denetler.

`JwtAuthGuard` belirteci doğrular ve etkin hesabın güncel rolünü veritabanından okur. `RolesGuard` bu rolü istenen işlemin yetki koşullarıyla karşılaştırır. Tanımlanmamış istek alanları reddedilir. Oturum açma denemeleri IP adresine göre sınırlandırılır. Parolalar Argon2id ile özetlenir ve özetler profil yanıtlarına eklenmez. Üretim ortamında TLS, ters vekil sunucu ve yedekleme ayarları ayrıca doğrulanmalıdır.

## 4. Mimari tasarım kararları

| ADR | Karar | Alternatif ve sonuç |
|---|---|---|
| ADR-01 | Modüler monolit | Mikroservis yerine basit dağıtım; ortak süreç |
| ADR-02 | Katmanlar ve seçili portlar | Katı Clean Architecture yerine gerekli soyutlama; bazı somut bağımlılıklar |
| ADR-03 | REST/JSON, JWT ve RBAC | GraphQL veya oturum alternatifi; her korumalı istekte güncel hesap sorgusu |
| ADR-04 | PostgreSQL ve Prisma | Belge deposu yerine ilişkisel tutarlılık; SQL migration ve kilit bilgisi gerekir |
| ADR-05 | Alana özel kayıt yaşam döngüsü | Genel silme yerine geçmişi koruma; arşiv kuralları kaynak bazında değişir |
| ADR-06 | Davranış değişimi için Strategy | Tekrarlanan koşullar yerine küçük stratejiler; kayıt ve ek sınıflar gerekir |
| ADR-07 | Ortak veritabanında rapor toplulaştırma | Ayrı analitik altyapı yerine basit sorgular; şema bağımlılığı |
| ADR-08 | Ayrı frontend ve ortak API katmanı | Tek sunucu şablonu veya micro-frontend yerine seçilen React yapısı; entegrasyon testi gerekir |

Kararlar mevcut uygulamayı açıklayan inceleme kayıtlarıdır; geçmişte yapılmış toplantılara ilişkin doğrulanmamış iddia değildir. Ayrıntılar [A2–A3].

## 5. Veritabanı tasarımı ve ER diyagramı

Prisma şeması 12 uygulama tablosu, 96 skaler sütun, 11 zorunlu yabancı anahtar ve 12 enum içerir. Dört SQL geçiş dosyası incelenmiştir. Her tabloda UUID birincil anahtar vardır. Rapora özel kalıcı tablo yoktur.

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

Her yabancı anahtar, ilgili kaydı tam olarak bir üst kayda bağlar. Üst kaydın ise hiç alt kaydı olmayabilir veya birden çok alt kaydı olabilir. Örneğin bir tarlada zaman içinde birden çok ekim yapılabilir. Kısmi benzersiz indeks, yalnızca `PLANTED` veya `GROWING` durumundaki ekimleri kapsar. Böylece aynı tarlada aynı anda en fazla bir etkin ekim bulunabilir.

Miktarlar Decimal olarak tutulur. Hayvansal üretimde MILK/LITER ve EGGS/PIECE kullanılır. Süt inek, koyun ve keçiden; yumurta tavuktan kaydedilir. Yumurta ve PIECE stok miktarları tam sayı olmalıdır. Hasat KG, tarla alanı hektardır. Veritabanı CHECK kısıtları ve uygulama doğrulaması birbirini tamamlar; tüm iş kuralları SQL CHECK değildir.

InventoryItem.currentQuantity ve StockMovement.balanceAfter bilinçli veri tekrarlarıdır. Hızlı bakiye kontrolü ve geçmiş sonuçların korunması için tutulur; bakiye ve hareket aynı veritabanı işleminde yazılır. Bu nedenle şemanın tamamının koşulsuz 3NF olduğu iddia edilmez.

`HealthRecord`, `Field`, `CropType` ve `InventoryItem` kayıtlarında `archivedAt` alanına zaman damgası yazılması kaydı arşivler. Alanın yeniden `null` yapılması kaydı geri yükler. Hayvanlarda `SOLD` ve `DECEASED` durumları geri alınamaz. Kullanıcı hesaplarında ise `isActive` kullanılır. Ek A4 ve A5, sütunları, türleri, 13 `CHECK` kısıtını ve birincil anahtarlar dışındaki 31 indeksi gösterir.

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
 usecase "Oturum açma ve profil" as L
 usecase "İşletme kayıtlarını görüntüleme" as R
 usecase "Kullanıcıları yönetme" as U
 usecase "Çiftlik işlemlerini yönetme" as O
 usecase "Tüm görevleri yönetme" as T
 usecase "Raporları görüntüleme" as P
 usecase "Atanan görevleri yürütme" as X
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

Ek A6, 40 kullanıcı hedefini dört PlantUML görünümünde gösterir. Dokuz örnek senaryo için önkoşullar, başarı akışı ve alternatif sonuçlar açıklanmıştır. Her hedef ilgili gereksinim ve API işlemiyle eşleştirilmiştir. Geçerli oturum, korumalı işlemlerin önkoşuludur. Bu nedenle her işlemden oturum açmaya bir `«include»` ilişkisi çizilmemiştir. Arşivleme ve geri yükleme ayrı kullanıcı hedefleridir.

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

Genelleme, bir alt sınıfın üst sınıftan kalıtım almasını gösterir. Gerçekleştirme ilişkisi bir arayüz sözleşmesinin uygulanmasını, ilişkilendirme saklanan bir nesne başvurusunu, bağımlılık ise geçici kullanımı gösterir. Bağımlılık enjeksiyonu tek başına bileşim anlamına gelmez. Hayvan türleri numaralandırılmış bir türle tanımlandığı için modelde `Cow` veya `Chicken` gibi alt sınıflar yer almaz.

## 8. Tasarım desenleri (Design Patterns)

### 8.1 Strategy — hayvansal üretim

**Problem:** Süt miktarı kesirli olabilirken yumurta adedi tam sayı olmalıdır. Ürün seçimini ve tüm doğrulama kurallarını serviste toplamak, her yeni kuralda kayıt akışını değiştirmeyi gerektirir.

**Çözüm:** `ProductionStrategyRegistry`, `ProductType` anahtarını kullanarak `MilkProductionStrategy` veya `EggProductionStrategy` nesnesini döndürür. Servis her ikisini de `ProductionStrategy` sözleşmesi üzerinden çağırır.

Gerçek `ProductionService.create` çağrılarından seçilmiş satırlar:

```typescript
const strategy = this.strategies.forProduct(dto.productType);
// Hayvan kilidi içindeki callback:
strategy.validate(animal.type, quantity, dto.unit);
```

Hayvan bazında özet alınırken veritabanı kayıtları ürün ve birime göre gruplar. Servis her grubu ilgili stratejinin `aggregate` metoduna iletir. `ProductionService` hayvanın durumunu ve kayıt tarihini ayrıca denetler. Böylece servis, süt ve yumurta için ayrı doğrulama dalları içermez. Yeni bir ürün eklenirse tür tanımları, veritabanı kısıtları, strateji kaydı, API ve arayüz birlikte gözden geçirilmelidir. İki ürün için bir `switch` ifadesi daha kısa olsa da ayrı stratejiler, ürüne özgü davranışların bağımsız olarak sınanmasını sağlar.

### 8.2 Strategy — görev durumları

`TaskTransitionStrategy.allowedTargets` geçerli durumdan ulaşılabilecek durumları döndürür. `TaskTransitionPolicy`, kullanıcının güncel rolüne göre strateji seçer. `WorkerTransitionStrategy` yalnızca ileri geçişlere izin verir. `ManagerTransitionStrategy` ayrıca bir görevi önceki durumuna döndürmeye veya yeniden açmaya izin verir.

| Mevcut durum | WORKER | ADMIN/MANAGER |
|---|---|---|
| TODO | IN_PROGRESS | IN_PROGRESS |
| IN_PROGRESS | DONE | DONE, TODO |
| DONE | Yok | TODO, IN_PROGRESS |

Örneğin `DONE` durumundaki bir görevi çalışan yeniden açamaz. Yönetici aynı görevi `TODO` veya `IN_PROGRESS` durumuna alabilir. Görev satırı kilitlendikten sonra erişim denetlenir. Strateji yalnızca hedef durumun geçerliliğini belirler. Aynı duruma geçiş reddedilir. Yeni bir rol eklendiğinde statik rol eşlemesi de gözden geçirilmelidir.

### 8.3 Template Method — ortak doğrulama

`BaseProductionStrategy.validate` önce birimi, ardından hayvan türünü ve miktarın pozitif olup olmadığını denetler. Son adımda çağrılan `validateQuantity` yöntemi ürüne özgü doğrulama için ayrılmıştır. `EggProductionStrategy` bu yöntemi aşağıdaki gibi özelleştirir.

```typescript
protected override validateQuantity(quantity: Prisma.Decimal): void {
  if (!quantity.isInteger()) {
    throw new BadRequestException('quantity must be a whole number of eggs');
  }
}
```

`MilkProductionStrategy` ek bir tam sayı denetimi yapmaz. Strategy, ürüne göre hangi nesnenin kullanılacağını belirler. Template Method ise ortak doğrulama sırasını ve alt sınıfların özelleştirebileceği adımı tanımlar. TypeScript, alt sınıfların `validate` yöntemini değiştirmesini engellemez. Bu sıranın korunması bir tasarım kararıdır.

### 8.4 Repository ve seçili Ports & Adapters

`AnimalsService` ile `HealthRecordsService`, veri erişim işlemlerini sırasıyla `AnimalsRepository` ve `HealthRecordsRepository` sözleşmeleri üzerinden yürütür. TypeScript arayüzleri çalışma zamanında bulunmadığından `AnimalsModule`, bağımlılıkları aşağıdaki belirteçlerle bağlar.

```typescript
{ provide: ANIMALS_REPOSITORY, useClass: PrismaAnimalsRepository },
{ provide: HEALTH_RECORDS_REPOSITORY, useClass: PrismaHealthRecordsRepository },
```

Bu ayrım, servis testlerinde veri erişimini bir test nesnesiyle değiştirmeyi kolaylaştırır. Buna karşılık `InventoryService` somut `InventoryRepository` sınıfını kullanır ve işlemi `PrismaService` üzerinden başlatır. Repository kullanımı tek başına ORM bağımsızlığı sağlamaz.

Raporlamada port, `ReportsService` tarafından gereken toplulaştırma işlemlerini tanımlar. `ReportsModule`, `ANIMAL_REPORT_SOURCE` için `useExisting` ile `AnimalsModule` tarafından sunulan `PrismaAnimalReportSource` örneğini kullanır. `ProductionModule` ise `PRODUCTION_REPORT_SOURCE` için `PrismaProductionReportSource` nesnesini Bölüm 8.6’daki dekoratörle sararak sunar. Bu iki uyarlayıcı sayesinde servis, hayvan ve üretim sorgularının ayrıntılarını bilmez. `ReportsRepository` diğer tabloları doğrudan sorguladığından Ports & Adapters yalnızca bu iki sınırda uygulanır.

### 8.5 Factory Method — rapor dışa aktarma

**Problem:** Hasat, üretim ve çalışan görev raporları CSV veya HTML dosyası olarak indirilebilir. Dışa aktarma adımları iki biçimde de aynıdır, ancak dosyayı yazan nesne farklıdır. Yazıcı nesne çıktıyı biriktirdiği için her indirmede yeniden oluşturulmalıdır.

**Çözüm:** Soyut `ReportExporter` sınıfının `export` yöntemi ortak adımları yürütür ve yazıcıyı `createWriter` fabrika yöntemiyle elde eder. Hangi yazıcının oluşturulacağına `CsvReportExporter` ve `HtmlReportExporter` alt sınıfları karar verir.

```mermaid
classDiagram
 class ReportExporter {
   <<abstract>>
   +export(table) ExportedReport
   #createWriter() ReportWriter*
 }
 class ReportWriter {
   <<interface>>
   +begin(title, columns)
   +row(cells)
   +end() string
 }
 ReportExporter <|-- CsvReportExporter
 ReportExporter <|-- HtmlReportExporter
 ReportWriter <|.. CsvReportWriter
 ReportWriter <|.. HtmlReportWriter
 ReportExporter ..> ReportWriter
 CsvReportExporter ..> CsvReportWriter : oluşturur
 HtmlReportExporter ..> HtmlReportWriter : oluşturur
```

`export` hiçbir somut yazıcı sınıfını bilmez. CSV yazıcısı tırnak işaretlerini ve elektronik tablolarda formül olarak çalışabilecek hücreleri, HTML yazıcısı özel karakterleri güvenli hale getirir. Yeni bir biçim için bir yazıcı, bir alt sınıf ve kayıt tablosunda bir satır eklenir. İki biçim için `switch` daha kısa olurdu. Buna karşılık ortak adımlar ile biçime özgü kurallar aynı yerde toplanırdı.

### 8.6 Decorator — yavaş rapor sorguları

**Problem:** Üretim raporları her gün büyüyen bir tabloyu toplulaştırır. Yavaş sorgular, Prisma uyarlayıcısına veya `ReportsService` sınıfına ölçüm kodu eklenmeden günlüğe yazılmalıdır.

**Çözüm:** `SlowQueryLoggingProductionReportSource`, sardığı nesneyle aynı `ProductionReportSource` arayüzünü uygular. Çağrıyı içteki nesneye iletir, süreyi ölçer ve 500 ms veya üzerinde uyarı yazar. Sonuç ve hatalar değişmeden döner.

```typescript
provide: PRODUCTION_REPORT_SOURCE,
inject: [PrismaProductionReportSource],
useFactory: (source: PrismaProductionReportSource) =>
  new SlowQueryLoggingProductionReportSource(source),
```

`ReportsService` yalnızca arayüze bağlı olduğundan değiştirilmemiştir. Yalnızca üretim kaynağı ölçülür.

**TypeScript dekoratörleri farklı bir kavramdır.** `@Auth(...)` gibi ifadeler sınıf tanımlanırken bir kez çalışan bir dil özelliğidir. GoF Decorator ise çalışma zamanında aynı arayüzle başka bir nesneyi saran bir nesnedir. Projede iki özel dekoratör eklenmiştir:

| Dekoratör | Görev |
|---|---|
| `@Auth(...roller)` | Rol kuralını, Swagger güvenlik tanımını ve 401/403 yanıtlarını tek yerde birleştirir. Denetimi global guard'lar yapar. |
| `@ConflictOnUnique(mesaj)` | Veritabanındaki benzersizlik ihlalini okunabilir bir 409 yanıtına dönüştürür. Dokuz yinelenen `try/catch` bloğunun yerini almıştır. |

### 8.7 State — ekim döngüsü

**Problem:** Bir ekim kaydında izin verilen işlemler kaydın durumuna bağlıdır. Hangi duruma geçilebileceği, tarihlerin düzenlenip düzenlenemeyeceği ve hasat eklenip eklenemeyeceği daha önce ayrı yöntemlerde ve servis içindeki koşullarda denetleniyordu.

**Çözüm:** Her durum bir sınıftır ve kendi kurallarını bilir. `PlantingCycle` geçerli durum nesnesini tutar, istekleri ona iletir ve durumun döndürdüğü yeni nesneye geçer.

```mermaid
stateDiagram-v2
 [*] --> PLANTED
 PLANTED --> GROWING
 PLANTED --> CANCELLED
 GROWING --> CANCELLED
 PLANTED --> HARVESTED : ilk hasat
 GROWING --> HARVESTED : ilk hasat
 HARVESTED --> HARVESTED : ek hasat
```

```typescript
const cycle = new PlantingCycle(planting.status);
cycle.recordHarvest(await this.plantings.hasNextPlanting(tx, planting));
```

Kurallar ve HTTP yanıtları değişmemiştir. Yeni durum, tarla kilidi altında servis tarafından kaydedilir. Görevlerdeki Strategy deseninde algoritmayı kullanıcının rolü belirler. State deseninde ise bir sonraki durumu geçerli durum nesnesi belirler.

### 8.8 Observer — stok değişiklikleri

**Problem:** Asgari miktara düşen bir ürün yalnızca stok sayfası veya gösterge paneli açıldığında görülüyordu. Bu tepkiyi `InventoryService` içine yazmak, stok işlemini gelecekteki her bildirimden de sorumlu kılardı.

**Çözüm:** `InventoryService`, stok hareketi veritabanına kaydedildikten sonra değişikliği `StockChangeSubject` nesnesine bildirir. Bu nesne, kendisine abone olan tüm `StockObserver` nesnelerini çağırır. `LowStockObserver`, ürün asgari miktara düştüğünde sunucu günlüğüne uyarı, yeniden üzerine çıktığında bilgi yazar.

Geri alınan hareketler bildirilmez. Bir gözlemcideki hata stok hareketini bozmaz ve diğer gözlemcileri engellemez. E-posta bildirimi eklemek için yeni bir gözlemci sınıfı ve `InventoryModule` içinde bir abonelik satırı yeterlidir. Bildirimler bellekte iletilir, kalıcı değildir. Düşük stok listesinin kaynağı veritabanıdır.

### 8.9 Diğer tasarım teknikleri

Eşleme işlevleri tarih ve miktarları API yanıt biçimine dönüştürür. Kullanıcı sorgularında seçilen alanlar parola özetini dışarıda bırakır. NestJS bağımlılık enjeksiyonu, kurucu parametrelerini ve belirteçleri yapılandırılmış sağlayıcılarla eşler.

Projede uygulanan GoF desenleri Strategy, Template Method, Factory Method, Decorator, State ve Observer’dır. `forProduct` önceden oluşturulan nesneler arasından seçim yapar. Repository ve portlar veri erişimi ile modüller arasındaki bağımlılıkları düzenleyen mimari tekniklerdir. Ayrıntılı kod, UML ve alternatifler Ek A8’de yer alır.

## 9. Nesne yönelimli programlama ve SOLID

`Animal` sınıfının kurucusu ve iç durumunu taşıyan `props` alanı yalnızca sınıf içinden erişilebilirdir. `changeStatus` ve `updateDetails` değişiklikleri alan kurallarına göre denetler. Bu kapsülleme, tarih nesnelerinin derin kopyalanmasını garanti etmez. Arayüzler soyutlamaya, `BaseProductionStrategy` alt sınıfları kalıtıma ve seçilen stratejinin ortak sözleşme üzerinden çağrılması çok biçimliliğe örnektir.

| İlke | Kanıt | Sınır |
|---|---|---|
| SRP | Controller/service/policy/repository ayrımı | Büyüyen orkestrasyon servisleri izlenmeli |
| OCP | Ürün ve rol stratejileri | Registry, şema ve rol tanımları değişebilir |
| LSP | Ortak strateji sözleşmeleri ve test örnekleri | Farklı ürün kuralları sözleşme dahilindedir; tam ispat değildir |
| ISP | Dar rapor kaynakları ve ProducingAnimal | Gereksiz interface parçalama yapılmamalı |
| DIP | Hayvan/sağlık repository tokenları, rapor portları | Somut repository ve Prisma bağımlılıkları sürer |

**DRY:** Üretim doğrulaması, tarih ve ondalık sayı işlemleri, sayfalama ve arşivleme için ortak işlevler kullanılır. Görev listesi ile raporlardaki gecikme kuralları farklı sorgularda yer aldığından aynı verilerle karşılaştırılmalıdır. Düşük stok listesi ve uyarılar ise aynı sorgu koşulunu kullanır.

**KISS ve YAGNI:** Tek bir sunucu uygulaması ve ortak ilişkisel veritabanı, tek çiftlik için belirlenen gereksinimleri karşılar. Bu kapsamda dağıtık servisler, genel amaçlı bir kural motoru veya çoklu çiftlik altyapısı eklenmemiştir.

**Düşük bağımlılık ve yüksek iç tutarlılık:** Rapor servisi, hayvan ve üretim modüllerinin yalnızca gerekli toplulaştırma işlemlerini sunan arayüzlerini kullanır. Görev geçiş kurallarının tek bir politikada toplanması, aynı amaçla değişen kodun bir arada kalmasını sağlar. Ortak veritabanı şeması ve modüller arası sorgular bağımlılığı tümüyle ortadan kaldırmaz. Bu değerlendirme nitelikseldir.

Ek A9, bu ilkeleri kaynak dosyaları ve uygulamanın sınırlılıklarıyla birlikte değerlendirir.

## 10. Sıralama diyagramları (Sequence Diagrams)

Ek A10’da 11 senaryo grubu için 12 sıralama diyagramı yer alır. Her grup ilgili API işlemi, kullanım senaryosu ve gereksinimle eşleştirilmiştir. SD-08a görev durumunun değiştirilmesini, SD-08b ise yorum eklenmesini gösterir. İki akış da aynı görev satırını kilitler. Yalnızca durum değişikliğinde geçiş kuralları uygulanır.

Örnek stok hareketi:

```mermaid
sequenceDiagram
 actor M as MANAGER
 participant C as InventoryController
 participant S as InventoryService
 participant R as InventoryRepository
 participant DB as PostgreSQL
 M->>C: POST /api/v1/inventory/movements
 C->>S: createMovement(dto,user)
 S->>DB: Prisma ile işlem başlat
 S->>R: lockItem(tx,id)
 R->>DB: SELECT FOR UPDATE
 S->>S: ArchivePolicy and StockPolicy
 S->>R: applyToBalance
 R->>DB: Girişte artır, çıkışta bakiye yeterliyse azalt
 alt Yetersiz stok
  S->>DB: ROLLBACK
  S-->>M: HTTP 409
 else Bakiye güncellendi
  S->>R: createMovement
  R->>DB: Hareketi kaydet
  alt Kayıt başarısız
   S->>DB: ROLLBACK
  else Kayıt başarılı
   S->>DB: COMMIT
   S-->>C: DTO
   C-->>M: 201
  end
 end
```

Diyagramdaki HTTP 409 oku, yetersiz stok istisnasının NestJS tarafından istemci yanıtına dönüştürülmesini özetler. Bu örnek, kimlik ve yetki denetimi ile istek doğrulamasından sonraki adımları gösterir. Stok çıkışında güncelleme ancak bakiye yeterliyse yapılır. Hareket kaydı oluşturulamazsa bakiye değişikliği de geri alınır. Benzer biçimde ilk hasatta ekim durumunun güncellenmesi ve hasat kaydının eklenmesi tek işlemde tamamlanır. Sağlık ve üretim kayıtlarındaki değişiklikler aynı hayvan satırının kilitlenmesiyle sıralanır.

Görevlerde `TasksRepository.withLockedTask`, işlem içinde `SELECT … FOR UPDATE` ile güncel satırı okur. Servis, kilidi bırakmadan önce kullanıcının göreve erişim yetkisini denetler ve izin verilen değişikliği kaydeder. Yeniden atama önce tamamlanmışsa önceki görevlinin isteği HTTP 403 ile reddedilir. PostgreSQL regresyon testlerinde hem görev durumunun değişmediği hem de yetkisiz yorum eklenmediği doğrulanmıştır.

Gösterge panelinde bağımsız sorgular `Promise.all` ile paralel başlatılır. Bu nedenle bütün göstergelerin veritabanının aynı andaki durumunu yansıtacağı garanti edilmez. Çalışan raporu tarih aralığından bağımsızdır. Tüm etkin kullanıcılar ile kendisine görev atanmış etkin olmayan kullanıcılar rapora alınır. Açık görev sayısı, toplam görev sayısından tamamlananların çıkarılmasıyla elde edilir. Yalnızca son tarihi UTC’ye göre bugünden önce olan açık görevler gecikmiş sayılır. Son tarihi bulunmayan görevler bu sayıya girmez.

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

[FE-08 QA raporu](../delivery/fe-08-qa-report.md) ile [PR #42](https://github.com/AMER240/farm-management-system/pull/42) kayıtlarına göre 16 Aralık 2026 tarihli doğrulama sonuçları, birleştirme öncesindeki `8606c8d061e996fd4ad963f4c582341a081411fa` sürümüne aittir.

| Test grubu | Geçen / Toplam | Başarısız |
|---|---:|---:|
| Backend birim testleri (15 test grubu) | 260/260 | 0 |
| PostgreSQL entegrasyon testleri (6 test grubu) | 124/124 | 0 |
| Frontend testleri (21 dosya) | 195/195 | 0 |
| **Toplam** | **579/579** | **0** |

QA raporuna göre bağımlılık kurulumu, Prisma şema doğrulaması, istemci üretimi, veritabanı geçişleri, kod denetimleri ve her iki uygulamanın derlenmesi başarıyla tamamlanmıştır. Arayüzde tür denetimi de yapılmıştır. Örnek veriler iki kez yüklendiğinde 12 modeldeki kayıt sayıları değişmemiştir. Bu karşılaştırma, her alanın aynı kaldığını kanıtlamaz. Üretim derlemesinde `/ui-kit` için yapılan bağımsız HTTP 404 kontrolü 579 teste dâhil değildir.

**Birleştirme sonrası doğrulama.** PR #42 birleştirildikten sonra `develop` dalındaki `c378744` sürümünde [Backend CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487) başarıyla tamamlandı. Bu iş akışı yalnızca sunucu tarafını kapsadı.

**Yerel tekrar doğrulaması · 21 Aralık 2026.** Proje sahibi Windows PowerShell ortamında backend için `npm run lint`, `npm run build` ve `npm test -- --runInBand`; frontend için `npm run typecheck`, `npm run lint`, `npm test` ve `npm run build` komutlarını çalıştırdı. Backend tarafında 15 Jest test grubu içinde 260/260, frontend tarafında 21 Vitest dosyasında 195/195 test geçti. Böylece bu yerel çalıştırmada **455/455 birim ve bileşen testi** başarılı oldu; lint, typecheck ve üretim derlemeleri de tamamlandı. Sağlanan terminal çıktısında `npm run test:int` bulunmadığından 124 PostgreSQL entegrasyon testi bu 455 sayısına eklenmemiştir. Ayrıntı: [21 Aralık yerel doğrulama kaydı](../delivery/local-verification-2026-12-21.md).

**Kararlı sürüm CI doğrulaması.** `main` dalındaki `4d8ec8b783542f1c5284dd3cd344832cb9aeec46` commit'i üzerinde [Backend CI Run #50671160392](https://github.com/AMER240/farm-management-system/actions/runs/50671160392) başarılı tamamlandı. Prisma doğrulama/istemci üretimi, lint, build, birim testleri, boş veritabanı geçişleri, idempotent seed, API smoke testi ve PostgreSQL entegrasyon adımları geçti. Bu CI kanıtı yerel PowerShell çalıştırmasından ayrıdır.

### 12.2 Gerçek API ve tarayıcı doğrulaması

Ayrı bir PostgreSQL veritabanına örnek veriler yüklenmiş, NestJS sunucusu ve Next.js üretim derlemesi `NEXT_PUBLIC_API_MOCKS=false` ayarıyla çalıştırılmıştır. Üç rolün yetkileri gerçek API üzerinden sınanmıştır. Playwright ve Chromium ile 1440, 375 ve 390 piksel genişliklerde incelenen yedi görünümde yatay sayfa taşması gözlenmemiştir. Klavyeyle gezinme, oturum açma alanlarının etiketleri, mobil menü ve Türkçe doğrulama iletileri de örnek akışlarda kontrol edilmiştir.

Bazı kayıt işlemleri ve hata senaryoları yalnızca API ve entegrasyon testlerinde sınandı. Fiziksel mobil cihaz testi, kapsamlı Safari ve Firefox testleri ile yük ve stres testleri yapılmadı. Klavye kontrolleri sınırlıydı. Ekran okuyucu uyumluluğu için sertifikasyon alınmadı.

**Proje sahibinin manuel kabul testi · 21 Aralık 2026.** Gerçek uygulama üzerinde ADMIN, MANAGER ve WORKER hesapları; kullanıcı yönetimi ve rol sınırları; hayvan, sağlık ve üretim; tarla, ekim ve hasat; stok giriş/çıkışı ve yetersiz bakiye reddi; görev atama, sahiplik, yorum ve durum geçişleri; arşivleme/geri yükleme ile 375 piksel responsive görünüm kontrol edildi. Proje sahibi, tanımladığı 26 senaryonun tamamının geçtiğini bildirdi (**26/26**). Bu sonuç kullanıcı tarafından bildirilen manuel kabul kanıtıdır; otomatik test sayısına dahil değildir.

### 12.3 Regresyon bulguları

| Önem | Bulgu | Çözüm |
|---|---|---|
| Yüksek | Yeniden atama sırasında önceki görevli durumu değiştirebilir veya yorum ekleyebilir | Aynı işlem içinde görev satırı kilitlenerek güncel atama denetlenir |
| Orta | Arşivlenmiş stok lowStock=true sonucuna girebilir | Liste ve uyarılarda ortak aktif stok koşulu |
| Orta | Tarla doğrulaması başarısızken hasat butonları açık kalabilir | Aktif tarla doğrulanmadan hasat ekleme kapalı |
| Düşük | Üretim derlemesinde `/ui-kit` HTTP 200 döndürüyordu | Yönlendirme kuralı düzeltildi ve HTTP 404 doğrulandı |

Dört bulgu yeniden üretilmiş ve düzeltilmiştir. Beş otomatik regresyon vakası ve bağımsız UI-kit kontrolü eklenmiştir. Şema ve bağımlılıklar değişmemiştir. QA sonucu: READY WITH MINOR LIMITATIONS. PR #42 `develop` dalına birleştirilmiş, FE-08 (#17) kapatılmıştır.

### 12.4 Teslim kanıtları ve gösterim hazırlığı

[PR #43](https://github.com/AMER240/farm-management-system/pull/43) ile `712b84d` uygulama sürümüne ait görseller ve gösterim belgeleri eklendi. Çekim sırasında yerel PostgreSQL, NestJS ve gerçek API’ye bağlı Next.js üretim derlemesi kullanıldı.

| Kanıt | Kapsam |
|---|---|
| [22 özgün PNG](../delivery/screenshot-index.md) | Chromium’da 20 masaüstü (1440 × 900) ve 2 dar ekran (390 × 844) görüntüsü. Dizin her görüntüyü rol ve rapor bölümüyle eşleştirir. |
| [45 SVG](../delivery/diagrams/README.md) | 5 mimari, 4 ER, 4 kullanım senaryosu, 8 sınıf, 5 desen ve 12 sıralama görünümü ile bu rapordaki 7 özet şekil. |
| [Türkçe gösterim kılavuzu](../delivery/demo-guide-tr.md) | Altı dakikalık akış, üç rol, kurulum ve aksaklık planı. |
| [Teslim doğrulama kaydı](../delivery/delivery-assets-report.md) | Çekim koşulları, kullanıcı akışları, PNG ve SVG denetimleri. |

Örnek verilerle [müdür dört görevi](../delivery/screenshots/15-manager-tasks.png), [çalışan kendisine atanmış üç görevi](../delivery/screenshots/16-worker-tasks.png) gördü. Çekim sonrası kontrolde 80 kg stoktan 81 kg çıkış istendiğinde form uyarı verdi. Ardından 25 kg giriş kaydedildi ve bakiye 105 kg oldu. Bu gözlem arayüz davranışını gösterir. Eşzamanlılık ve işlem geri alma kuralları için Bölüm 10’daki akışlar ve FE-08 entegrasyon testleri esas alınır.

Kılavuz hazırlandı ve tarayıcı görüntüleri çekildi. Tekil akış kontrolleri dışında ekibin baştan sona canlı sunum provası ve sözlü savunması henüz doğrulanmadı.

## 13. Proje yönetimi ve ekip katkıları

Beş kişilik ekipte AMER240 proje sahibi ve Scrum Master olarak planlama, mimari, dokümantasyon ve PR inceleme sorumluluğunu üstlenmiştir. reyyandemir07 ve Eyyup-mese kullanıcı arayüzünün geliştirilmesinden, YASHDEV42 ve NurullahG-123 sunucu tarafının geliştirilmesinden sorumludur. Bunlar görev dağılımıdır; bireysel katkı miktarları veya çalışma saatleri hakkında çıkarım yapılmamıştır.

İşler GitHub Issues ve Projects üzerinden izlenir. `main` kararlı sürümler, `develop` ise geliştirme çalışmalarının bütünleştirilmesi için kullanılır. Özellikler ve belgeler sırasıyla `feature/*` ve `docs/*` dallarında hazırlanır. Değişiklikler çekme istekleri üzerinden incelenir.

20 Aralık 2026 itibarıyla GitHub’da BE-01–BE-10 (10/10) ve FE-01–FE-08 (8/8) kapalıdır. Toplam 18/18 geliştirme işi tamamlanmıştır. PR #42, FE-08’i (iş #17) bütünleştirmiştir. Sistem analizi (PR #27), Türkçe rapor (PR #41) ve teslim belgeleri (PR #43) de `develop` dalına alınmıştır. Belge çalışmaları geliştirme işlerinin sayısına eklenmemiştir.

## 14. Kısıtlar ve gelecek çalışmalar

Gelecekte görev listesi ile raporların gecikme ölçütünü aynı biçimde uyguladığını doğrulayan karşılaştırmalı testler genişletilebilir. Üretim ortamında dağıtım, TLS ve yedekleme doğrulanmamıştır. Tarayıcı, erişilebilirlik ve yük testlerinin kapsamı Bölüm 12.2’de açıklanmıştır.

## 15. Sonuç, değerlendirme ve kaynakça

Modüler monolit, stok hareketi ve ilk hasat gibi birden fazla kaydı etkileyen işlemleri tek veritabanı işlemi içinde tutar. Ürün ve rol kuralları Strategy ile ayrılırken Template Method üretim doğrulamasının ortak adımlarını korur. Raporlama portları ve seçili repository sözleşmeleri bağımlılıkları sınırlar. Ortak şema ve doğrudan Prisma kullanımı bu ayrımın sınırlarını belirler. Geliştirme işleri ve görsel teslim paketi tamamlanmıştır. Canlı prova ve sözlü savunma beklenmektedir.

### 15.1 Ders değerlendirme ölçütleriyle izlenebilirlik

| Ölçüt | Ağırlık | Rapor bölümü / kanıt |
|---|---:|---|
| Gereksinim analizi | %5 | 2, A1 |
| Mimari ve tasarım desenleri | %45 | 3–4, 8, A2/A3/A8 |
| UML sınıf diyagramı | %10 | 7, A7 |
| UML use case diyagramı | %5 | 6, A6 |
| SOLID, DRY, KISS, YAGNI, coupling/cohesion | %15 | 9, A9 |
| İşlevsellik ve kod kalitesi | %5 | 11–12, CI ve FE-08 kabulü |
| Dokümantasyon | %5 | A1–A15, API ve kurulum belgeleri |
| Sunum ve savunma | %10 | A14 hazır, canlı prova ve sözlü savunma bekleniyor |

### 15.2 Kaynakça ve teknik ekler

Bağlantılar, raporla aynı depo sürümündeki dosyaları açar. A12 ve A13, görselleri açıklamaları ve kaynaklarıyla eşleştirir.

| Ek | Belge | İlgili bölüm |
|---|---|---|
| A1 | [Sistem analizi](../requirements/system-analysis.md) | 2 |
| A2 | [Sistem mimarisi](../architecture/system-architecture.md) | 3 |
| A3 | [Mimari kararlar](../architecture/design-decisions.md) | 4 |
| A4 | [Veritabanı tasarımı](../architecture/database-design.md) | 5 |
| A5 | [Varlık-ilişki diyagramı](../diagrams/erd/er-diagram.md) | 5 |
| A6 | [Kullanım senaryoları](../diagrams/use-case/use-case-diagram.md) | 6 |
| A7 | [Sınıf diyagramları](../diagrams/class/class-diagram.md) | 7 |
| A8 | [Tasarım desenleri](../design-patterns/patterns.md) | 8 |
| A9 | [Nesne yönelimli tasarım ve SOLID](../architecture/oop-solid.md) | 9 |
| A10 | [Sıralama diyagramları](../diagrams/sequence/sequence-diagrams.md) | 10 |
| A11 | [FE-08 kalite güvencesi](../delivery/fe-08-qa-report.md) | 12.1–12.3 |
| A12 | [Ekran görüntüleri dizini](../delivery/screenshot-index.md) | 12.4 |
| A13 | [SVG diyagramları ve düzenlenebilir kaynaklar](../delivery/diagrams/README.md) | 3, 5–8, 10 |
| A14 | [Altı dakikalık Türkçe gösterim kılavuzu](../delivery/demo-guide-tr.md) | 12.4, 15.3 |
| A15 | [Teslim doğrulama raporu](../delivery/delivery-assets-report.md) | 12.4 |

**Uygulama kaynakları.** [Sunucu modülleri](../../backend/src/app.module.ts), [istemci API katmanı](../../frontend/src/lib/api/client.ts), [Prisma şeması](../../backend/prisma/schema.prisma), [üretim stratejileri](../../backend/src/production/domain/production-strategy.ts), [görev geçişleri](../../backend/src/tasks/domain/task-transition.strategy.ts), [rapor kaynaklarının bağlanması](../../backend/src/reports/reports.module.ts) ve [stok işlemi](../../backend/src/inventory/inventory.service.ts).

### 15.3 Teslim öncesi kontrol

- [x] Kapak, ekip bilgileri ve iki kaynak sürümü eklendi.
- [x] FE-08 sonuçları ve birleştirme sonrası Backend CI ayrı kaydedildi.
- [x] Ekran görüntüleri, diyagramlar, dizinler ve gösterim kılavuzu hazırlandı.
- [ ] Nihai PDF’de sayfa düzeni ve şekillerin okunabilirliği kontrol edilecek.
- [ ] Sunum bilgisayarında ekipçe altı dakikalık canlı prova yapılacak.
- [ ] Sözlü savunma gerçekleştirilecek.
