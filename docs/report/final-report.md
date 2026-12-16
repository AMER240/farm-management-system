# Çiftlik Otomasyonu — Proje Raporu

**Ders:** Yazılım Tasarımı ve Mimarisi  
**Proje:** Farm Management System  
**Ekip:** 5 öğrenci | **Planlanan süre:** 8 hafta  
**Rapor tarihi:** 16 Aralık 2026  
**Durum:** Geliştirme ve FE-08 doğrulaması tamamlanmıştır. Akademik değerlendirme ve nihai sürümün yayımlanması beklenmektedir.
**İncelenen uygulama sürümü:** develop, `c378744bb3bcdbbb8d0fdd075223365a4447f95c`  
**Depo:** https://github.com/AMER240/farm-management-system

> Üniversite, öğretim elemanı, öğrenci adları ve numaraları teslim öncesinde ekip tarafından doğrulanıp kapak sayfasına eklenmelidir. Bu rapor kaynak kodu ve doğrulanmış GitHub kayıtlarını temel alır; tamamlanmamış kabul çalışmaları başarı olarak sunulmaz.

## 1. Özet ve giriş

Çiftliklerde hayvanların, sağlık geçmişinin, hayvansal üretimin, ekim ve hasat faaliyetlerinin, stokların ve çalışan görevlerinin farklı ortamlarda tutulması veri tutarsızlığına ve operasyonların izlenmesinde güçlüklere neden olabilir. Bu proje, tek bir çiftliğin günlük faaliyetlerini rol tabanlı erişimle yönetebilen bir web uygulaması geliştirmeyi amaçlamaktadır.

Sistem Next.js ve React tabanlı kullanıcı arayüzü, NestJS tabanlı modüler monolit sunucu, Prisma ve PostgreSQL veri katmanından oluşmaktadır. Nesne yönelimli tasarım, katmanlı mimari, Strategy ve Template Method desenleri, seçili repository sözleşmeleri ve bağımlılık enjeksiyonu ile desteklenmektedir. Tasarımda veri bütünlüğü, bakım kolaylığı ve sınırlı geliştirme süresine uygun sadelik önceliklidir.

Sunucu tarafındaki 10 ve kullanıcı arayüzündeki 8 geliştirme işi tamamlanmıştır. FE-08 değişiklikleri, 42 numaralı çekme isteği (PR #42) ile `develop` dalına birleştirilmiştir. Kalite güvencesi (QA) raporu, birleştirme öncesinde 579 otomatik testin geçtiğini ve gerçek API ile Chromium üzerinde doğrulama yapıldığını belgelemektedir. Birleştirme sonrasında sunucu tarafının sürekli entegrasyon süreci (Backend CI) de başarıyla tamamlanmıştır.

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

Oklar NestJS modüllerinin içe aktarma ilişkilerini gösterir. ProductionService, AnimalsService aracılığıyla ortak hayvan kilidini kullanır. ReportsModule hayvan ve üretim rapor kaynaklarını bağlar; ReportsRepository diğer tabloları doğrudan toplulaştırır. Bu nedenle modüller tamamen bağımsız veri sahipliği sağlamaz.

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

Arayüzde Next.js App Router, React, TypeScript ve Tailwind kullanılır. Ortak API istemcisi erişim belirtecini isteklere ekler, sorgu parametrelerini oluşturur ve hata yanıtlarını işler. Erişim belirteci yalnızca tarayıcı belleğinde tutulduğu için sayfa yenilendiğinde yeniden oturum açmak gerekir. `AuthGate` ve role göre düzenlenen menüler kullanıcıyı yönlendirir. Her istekte erişim yetkisini sunucu denetler.

`JwtAuthGuard` belirteci doğrular ve etkin hesabın güncel rolünü veritabanından okur. `RolesGuard` bu rolü istenen işlemin yetki koşullarıyla karşılaştırır. Tanımlanmamış istek alanları reddedilir. Oturum açma denemeleri IP adresine göre sınırlandırılır. Parolalar Argon2id ile özetlenir ve özetler profil yanıtlarına eklenmez. Üretim ortamında TLS, ters vekil sunucu ve yedekleme ayarları ayrıca doğrulanmalıdır.

## 4. Mimari tasarım kararları

| ADR | Karar | Alternatif ve sonuç |
|---|---|---|
| ADR-01 | Modüler monolit | Mikroservis yerine basit dağıtım; ortak süreç |
| ADR-02 | Pragmatik katmanlar ve seçili portlar | Katı Clean Architecture yerine gerekli soyutlama; bazı somut bağımlılıklar |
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

**Problem:** Ürünlere özgü tür, birim ve miktar kuralları service içinde tekrarlanabilir.

**Çözüm:** ProductionStrategy sözleşmesi, BaseProductionStrategy, MilkProductionStrategy, EggProductionStrategy ve ProductType anahtarlı ProductionStrategyRegistry.

Gerçek `ProductionService.create` çağrılarından seçilmiş satırlar:

```typescript
const strategy = this.strategies.forProduct(dto.productType);
// Hayvan kilidi içindeki callback:
strategy.validate(animal.type, quantity, dto.unit);
```

Kayıt sınıfı, ürün türüne karşılık gelen stratejiyi seçer. `ProductionService` hayvanın durumunu ve kayıt tarihini ayrıca denetler. Böylece servis, süt ve yumurta için ayrı doğrulama dalları içermez. Yeni bir ürün eklenirse tür tanımları, veritabanı kısıtları, strateji kaydı, API ve arayüz birlikte gözden geçirilmelidir. İki ürün için bir `switch` ifadesi daha kısa olsa da ayrı stratejiler, ürüne özgü davranışların bağımsız olarak sınanmasını sağlar.

### 8.2 Strategy — görev durumları

`TaskTransitionStrategy.allowedTargets` geçerli durumdan ulaşılabilecek durumları döndürür. `TaskTransitionPolicy`, kullanıcının güncel rolüne göre strateji seçer. `WorkerTransitionStrategy` yalnızca ileri geçişlere izin verir. `ManagerTransitionStrategy` ayrıca bir görevi önceki durumuna döndürmeye veya yeniden açmaya izin verir.

| Mevcut durum | WORKER | ADMIN/MANAGER |
|---|---|---|
| TODO | IN_PROGRESS | IN_PROGRESS |
| IN_PROGRESS | DONE | DONE, TODO |
| DONE | Yok | TODO, IN_PROGRESS |

Aynı duruma tekrar geçiş reddedilir. Yetki ve görev sahipliği ayrıca kontrol edilir. Statik rol haritası yeni rol eklenince değişir; bu tüm sistemin değişime kapalı olduğu anlamına gelmez.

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

Bu örnek, kimlik ve yetki denetimi ile istek doğrulamasından sonraki adımları gösterir. Stok çıkışında güncelleme ancak bakiye yeterliyse yapılır. Hareket kaydı oluşturulamazsa bakiye değişikliği de geri alınır. Benzer biçimde ilk hasatta ekim durumunun güncellenmesi ve hasat kaydının eklenmesi tek işlemde tamamlanır. Sağlık ve üretim kayıtlarındaki değişiklikler aynı hayvan satırının kilitlenmesiyle sıralanır.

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

[FE-08 QA raporu](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md), 8606c8d061e996fd4ad963f4c582341a081411fa sürümünde aşağıdaki sonuçları kaydeder:

| Test grubu | Başarılı | Başarısız |
|---|---:|---:|
| Backend birim testleri (15 test grubu) | 260 | 0 |
| PostgreSQL entegrasyon testleri (6 test grubu) | 124 | 0 |
| Frontend testleri (21 dosya) | 195 | 0 |
| **Toplam** | **579** | **0** |

QA raporuna göre bağımlılık kurulumu, Prisma şema doğrulaması, istemci üretimi, veritabanı geçişleri, kod denetimleri ve her iki uygulamanın derlenmesi başarıyla tamamlanmıştır. Arayüzde tür denetimi de yapılmıştır. Örnek veriler iki kez yüklendiğinde 12 modeldeki kayıt sayıları değişmemiştir. Bu karşılaştırma, her alanın aynı kaldığını kanıtlamaz. Üretim derlemesinde `/ui-kit` için yapılan bağımsız HTTP 404 kontrolü 579 teste dâhil değildir.

[PR Backend CI](https://github.com/AMER240/farm-management-system/actions/runs/49857197170) ve [birleştirme sonrasında `c378744` için Backend CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487) başarıyla tamamlanmıştır. CI sonuçları GitHub üzerinden doğrulanmıştır; bu dokümantasyon güncellemesinde testler yeniden çalıştırılmamıştır. Test sayıları QA raporundaki `8606c8d` sürümüne aittir. Birleştirme sonrasındaki iş akışı yalnızca sunucu tarafını doğrulamıştır.

### 12.2 Gerçek API ve tarayıcı doğrulaması

Ayrı bir PostgreSQL veritabanına örnek veriler yüklenmiş, NestJS sunucusu ve Next.js üretim derlemesi `NEXT_PUBLIC_API_MOCKS=false` ayarıyla çalıştırılmıştır. Üç rolün yetkileri gerçek API üzerinden sınanmıştır. Playwright ve Chromium ile 1440, 375 ve 390 piksel genişliklerde incelenen yedi görünümde yatay sayfa taşması gözlenmemiştir. Klavyeyle gezinme, oturum açma alanlarının etiketleri, mobil menü ve Türkçe doğrulama iletileri de örnek akışlarda kontrol edilmiştir.

Bazı CRUD ve negatif senaryolar tarayıcı yerine API ve entegrasyon testleriyle doğrulanmıştır. Fiziksel mobil cihaz, diğer tarayıcılar, kapsamlı ekran okuyucu denetimi ve yük/stres testi yapılmamıştır.

### 12.3 Regresyon bulguları

| Önem | Bulgu | Çözüm |
|---|---|---|
| Yüksek | Yeniden atama sırasında önceki görevli durumu değiştirebilir veya yorum ekleyebilir | Aynı işlem içinde görev satırı kilitlenerek güncel atama denetlenir |
| Orta | Arşivlenmiş stok lowStock=true sonucuna girebilir | Liste ve uyarılarda ortak aktif stok koşulu |
| Orta | Tarla doğrulaması başarısızken hasat butonları açık kalabilir | Aktif tarla doğrulanmadan hasat ekleme kapalı |
| Düşük | Üretim derlemesinde `/ui-kit` HTTP 200 döndürüyordu | Yönlendirme kuralı düzeltildi ve HTTP 404 doğrulandı |

Dört bulgu yeniden üretilmiş ve düzeltilmiştir. Beş otomatik regresyon vakası ve bağımsız UI-kit kontrolü eklenmiştir. Şema ve bağımlılıklar değişmemiştir. QA sonucu: READY WITH MINOR LIMITATIONS. PR #42 `develop` dalına birleştirilmiş, FE-08 (#17) kapatılmıştır.

Teslim ekran görüntüleri ve canlı demo provası henüz tamamlanmamıştır. Gerçek uygulama görüntüleri rol, senaryo ve sürüm bilgileriyle eklenmelidir.

## 13. Proje yönetimi ve ekip katkıları

Beş kişilik ekipte AMER240 proje sahibi ve Scrum Master olarak planlama, mimari, dokümantasyon ve PR inceleme sorumluluğunu üstlenmiştir. reyyandemir07 ve Eyyup-mese kullanıcı arayüzünün geliştirilmesinden, YASHDEV42 ve NurullahG-123 sunucu tarafının geliştirilmesinden sorumludur. Bunlar görev dağılımıdır; bireysel katkı miktarları veya çalışma saatleri hakkında çıkarım yapılmamıştır.

İşler GitHub Issues ve Projects üzerinden izlenir. `main` kararlı sürümler, `develop` ise geliştirme çalışmalarının bütünleştirilmesi için kullanılır. Özellikler ve belgeler sırasıyla `feature/*` ve `docs/*` dallarında hazırlanır. Değişiklikler çekme istekleri üzerinden incelenir.

16 Aralık 2026 kontrolü: BE-01–10 kapalı (10/10), FE-01–08 kapalı (8/8). Toplam 18/18 geliştirme işi kapalıdır (%100). PR #42 `develop` dalına birleştirilmiş ve 17 numaralı iş tamamlanmıştır. Bu oran görev kapanışını gösterir; kusursuzluk, test kapsamı veya akademik not anlamına gelmez.

## 14. Kısıtlar ve gelecek çalışmalar

FE-08 öncesinde arşivlenmiş stok kalemleri düşük stok listesine girebiliyor, görev yeniden atanırken önceki görevli durum değişikliği yapabiliyor veya yorum ekleyebiliyordu. Her iki hata da yeniden üretilmiş ve regresyon testleriyle doğrulanan düzeltmeler uygulanmıştır. Tarla bilgisi doğrulanamadığında hasat ekleme seçeneği artık gösterilmemektedir. Üretim derlemesinde `/ui-kit` isteğinin HTTP 404 döndürdüğü ayrıca doğrulanmıştır.

Gelecekte görev listesi ile raporların gecikme ölçütünü aynı biçimde uyguladığını doğrulayan karşılaştırmalı testler genişletilebilir. Üretim ortamında dağıtım, TLS ve yedekleme doğrulanmamıştır. Tarayıcı, erişilebilirlik ve yük testlerinin kapsamı Bölüm 12.2’de açıklanmıştır.

## 15. Sonuç, değerlendirme ve kaynakça

Proje, modüler monolit ve pragmatik katmanlı mimari ile çiftlik operasyonlarının ortak bir ilişkisel modelde yönetilmesini sağlar. Strategy ve Template Method gerçek değişken iş kurallarına uygulanmış; repository sözleşmeleri ve DI seçili sınırları güçlendirmiştir. UML modelleri kaynak koduyla ilişkilendirilmiştir. FE-08 tamamlanmış, 579 otomatik testin başarılı olduğu raporlanmış ve birleştirme sonrası Backend CI başarılı olmuştur. Akademik doküman incelemesi, ekran görüntüleri, sunum ve `main` dalında nihai sürümün yayımlanması ayrıca tamamlanmalıdır.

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

Teknik ekler ayrı çekme isteklerinde hazırlanmıştır. Aşağıdaki bağlantılar, bu rapor için incelenen ve düzeltilen sürümlere sabitlenmiştir.

| Ek | Belge | İnceleme |
|---|---|---|
| A1 | [System Analysis](https://github.com/AMER240/farm-management-system/blob/7ed57137e62a1525634c4162c78b352afca42439/docs/requirements/system-analysis.md) | #27 |
| A2 | [System Architecture](https://github.com/AMER240/farm-management-system/blob/3f7609799e6b39169f8b4f56168fc2da6a091472/docs/architecture/system-architecture.md) | #35 |
| A3 | [Design Decisions](https://github.com/AMER240/farm-management-system/blob/3f7609799e6b39169f8b4f56168fc2da6a091472/docs/architecture/design-decisions.md) | #35 |
| A4 | [Database Design](https://github.com/AMER240/farm-management-system/blob/f2148aa856eaa4e1ea2d9c8fa8f042a640d50c95/docs/architecture/database-design.md) | #36 |
| A5 | [ERD](https://github.com/AMER240/farm-management-system/blob/f2148aa856eaa4e1ea2d9c8fa8f042a640d50c95/docs/diagrams/erd/er-diagram.md) | #36 |
| A6 | [Use Case](https://github.com/AMER240/farm-management-system/tree/e899342bdd0e9e1dac1daa1b64751fb2dd387c78/docs/diagrams/use-case) | #37 |
| A7 | [Class Diagrams](https://github.com/AMER240/farm-management-system/tree/32d9988b3c0feabb98e1d11619aebe2c3301c1ca/docs/diagrams/class) | #38 |
| A8 | [Design Patterns](https://github.com/AMER240/farm-management-system/blob/e7afbe93bbbf244e0dd00ae411e66c9f282ffecd/docs/design-patterns/patterns.md) | #39 |
| A9 | [OOP & SOLID](https://github.com/AMER240/farm-management-system/blob/e7afbe93bbbf244e0dd00ae411e66c9f282ffecd/docs/architecture/oop-solid.md) | #39 |
| A10 | [Sequence Diagrams](https://github.com/AMER240/farm-management-system/blob/853cd6258f1dbbcd0cc7766a9feef2e6216f87e2/docs/diagrams/sequence/sequence-diagrams.md) | #40 |

Birincil kaynaklar: [backend kaynak kodu](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/src), [frontend kaynak kodu](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/frontend/src), [Prisma şeması ve migration](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/prisma), [CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487), [geliştirme işleri](https://github.com/AMER240/farm-management-system/issues?q=is%3Aissue).

### 15.3 Teslim öncesi kontrol

- [ ] Kapak bilgileri ve varsa öğretim elemanının özel biçim kuralları doğrulandı.
- [x] FE-08 tamamlandı ve gerçek API kabul kanıtı eklendi.
- [ ] Son sürüm SHA, test sonuçları ve ekran görüntüleri güncellendi.
- [x] Mermaid ve PlantUML kaynakları yerel olarak SVG biçiminde oluşturuldu ve yerleşimleri incelendi.
- [ ] Son teslim biçiminde yazı boyutları ve sayfa yerleşimi kontrol edildi.
- [ ] Teknik ekler gözden geçirildi; bağlantılar teslim sürümüne sabitlendi.
- [ ] Türkçe dil kontrolü, sunum ve canlı demo provası tamamlandı.
- [ ] Proje sahibi PR'ları inceleyip birleştirme onayını ayrıca verdi.

**Rapor durumu:** Türkçe içerik taslağı hazırlanmıştır. Nihai teslim ve savunma kabulü yukarıdaki doğrulamalar tamamlandıktan sonra yapılmalıdır.
