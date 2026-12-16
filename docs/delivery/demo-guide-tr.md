# Çiftlik Yönetim Sistemi · Altı dakikalık canlı gösterim

[Ekran dizini](screenshot-index.md) · [Diyagramlar](diagrams/README.md) · [Çekim ve doğrulama kaydı](delivery-assets-report.md)

**Açılış cümlesi** — “Bir çiftlikte aynı kayıt, çalışanın işini, müdürün kararını ve rapordaki toplamı nasıl etkiler? Bunu Sarıkız’ın sütü, buğday tohumu ve sulama görevi üzerinden göstereceğim.”

## Sunumdan önce

Depoyu yerel bir gösterim kopyasında açın. Node.js 22, npm ve Docker Compose eklentisi gerekir. Aşağıdaki Bash komutlarını sunumdan önce çalıştırın. Projeksiyonda terminal, geliştirici araçları, parola yöneticisi veya ağ trafiği göstermeyin.

### 1. Ayrı veritabanı ve API

Proje kökünde başlayın. Başka ortamlardan aktarılmış bağlantı değişkeni bulunmayan yeni bir kabuk kullanın. İlk kurulumda dosyayı yalnızca yoksa oluşturun.

```bash
cd backend
umask 077
test -e .env || cp .env.example .env
```

Devam etmeden önce yerel `.env` dosyasını özel bir ekranda düzenleyin. Dosyayı Git'e eklemeyin. Üretim verisi veya gerçek kullanıcı hesabı kullanmayın.

| Değişken | Gösterim ayarı |
|---|---|
| `DATABASE_URL` | Zorunlu. Örnekteki yerel Compose bağlantısını kullanın. Sunucunun `127.0.0.1`, portun `55432`, veritabanının `farm_management` olduğunu doğrulayın. |
| `POSTGRES_PORT` | `55432`. Port doluysa iki ayarda da aynı boş portu seçin. |
| `JWT_SECRET` | Zorunlu. Parola yöneticisiyle en az 32 rastgele bayttan oluşan ayrı bir imzalama anahtarı üretin. |
| `SEED_DEMO_PASSWORD` | İlk veri yüklemesinde zorunlu. Yalnız bu gösterim için güçlü ve geçici bir parola belirleyin. |
| `JWT_EXPIRES_IN`, `PORT` | Yerel varsayılanlar `1d` ve `3000`. |
| `CORS_ORIGIN` | `http://localhost:3001` kullanın. Sona eğik çizgi eklemeyin. |
| `TRUST_PROXY`, `LOGIN_RATE_LIMIT` | Doğrudan yerel bağlantı için `false` ve IP başına dakikada `10` giriş denemesi. |

Compose proje adı ayrı bir veri birimi sağlar. İlk gösterim için daha önce kullanılmamış bir proje adı seçin. Bağlantı hedefini doğruladıktan sonra aynı terminalde çalıştırın.

```bash
docker compose -p farm-academic-demo up -d --wait db
npm ci
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run build
npm run start:prod
```

### 2. Üretim arayüzü

İkinci terminali proje kökünde açın. Genel API adresini ve taklit veri seçimini **derlemeden önce** ayarlayın. Bu iki değişken tarayıcıya gönderilir. Gizli değerleri `NEXT_PUBLIC_` ile tanımlamayın.

```bash
cd frontend
npm ci
export NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
export NEXT_PUBLIC_API_MOCKS=false
npm run build
npm run start -- -H 127.0.0.1
```

Üçüncü terminalde proje kökünden kontrol edin.

```bash
curl -fsS http://localhost:3000/health
node frontend/scripts/check-ui-kit.mjs
```

Sağlık yanıtında `status` değeri `ok` olmalı. İkinci komut üretim arayüzünde `/ui-kit` yolunun 404 döndüğünü doğrular ve başarılı olunca sessizce biter. [Giriş sayfasını](http://localhost:3001/login) açın. [Swagger](http://localhost:3000/docs) yalnızca sözleşmeyi incelemek için hazır bulunsun.

### 3. Rolleri ve örnekleri hazırlayın

Üç ayrı tarayıcı profilinde, paylaşım kapalıyken oturum açın. Parolayı yalnızca yerel parola yöneticisinden alın. Uygulama belirteci bellekte tutar. Sayfayı yenilemek yerine menü bağlantılarını kullanın.

| Örnek hesap | Rol | Açık bırakılacak ekran ve yetki |
|---|---|---|
| `admin@farm.local` | Yönetici · ADMIN | Kullanıcılar. Hesap ve rol yönetimi yalnızca bu role açıktır. |
| `manager@farm.local` | Müdür · MANAGER | Gösterge paneli. Çiftlik kayıtlarını ve tüm görevleri yönetir, raporları görür. |
| `worker@farm.local` | Çalışan · WORKER | Görevler. Kendi görevlerini ilerletir ve yorumlar. Çiftlik kayıtlarını okuyabilir. |

İlk yüklemede üç görev de çalışana atanır. [15 ve 16 numaralı görsellerdeki](screenshot-index.md) farkı oluşturmak için müdür olarak **Görevler → Görev ekle** ile “Buğday tohumu siparişini planla” görevini bir kez ekleyin. Demo Manager’a atayın, yüksek öncelik seçin ve teslim tarihini boş bırakın. Açıklama olarak “Mevcut stok ve asgari miktarı karşılaştırarak tedarik planını güncelle.” yazın. Çalışan oturumunu bu işlemden sonra açın.

## Altı dakikalık akış

| Süre | Uygulamada yapılacak işlem | Anlatılacak sonuç |
|---|---|---|
| 00:00–00:40 | Yönetici profilinde **Kullanıcılar** ekranını gösterin. Müdür profiline geçin. | Üç rolü tanıtın. Müdürün menüsünde kullanıcı yönetimi yoktur. API her istekte güncel kullanıcıyı denetler. |
| 00:40–01:30 | **Gösterge paneli → Hayvanlar → TR-0001 → Üretim** yolunu izleyin. Ardından TR-0100 kaydını açın. | Sarıkız’ın sütü litreyle ve kesirli kaydedilebilir. Tavuğun yumurtası pozitif tam adet olmalıdır. [Üretim stratejisi](diagrams/patterns/01-production-strategy.svg) ürüne göre seçilir. Ortak doğrulama sırası birim, tür ve miktardır. |
| 01:30–02:15 | TR-0001 → **Sağlık** sekmesinde aşı kaydını arşivleyin. **Arşiv durumu → Arşivlenenler** altında aynı kaydı geri yükleyin. **Aktif** filtreye dönün. | Kayıt geçmişi korunur. Yalnızca sağlık kaydını seçin. Hayvanın kendisini son duruma geçirmeyin. |
| 02:15–02:50 | **Ekimler → South Field** ayrıntısındaki hasadı açın. **Raporlar → Son 30 gün** ile karşılaştırın. | 5.400,5 kg mısır hasadını bulun. 129 litre süt ile 10 adet yumurtanın neden ayrı toplandığını açıklayın. |
| 02:50–04:00 | **Envanter → Wheat seed → Stok girişi** formunda türü **Çıkış** yapıp 81 kg girin. Uyarıdan sonra **Giriş** seçin, 25 kg ve “Sunum için tedarik” nedenini girip bir kez kaydedin. | Başlangıçta 80 kg bulunan ürün 100 kg eşiğinin altındadır. Form 81 kg çıkışı engeller. Girişten sonra 105 kg bakiyeyi, kapanan uyarıyı ve yeni hareket satırını gösterin. |
| 04:00–05:15 | Müdürün dört göreviyle çalışanın üç görevini karşılaştırın. Çalışan olarak **Check North Field irrigation** ayrıntısında yorumu gösterin ve görevi tamamlayın. | Sipariş görevi yalnızca müdürün panosunda görünür. Çalışan kendi görevini ileri taşır. Tamamlanan görevi yeniden açamaz. |
| 05:15–06:00 | Müdür olarak **Raporlar → Çalışan görevleri** bölümünü yeniden açın. Sonra **Görevler** üzerinden sulama görevini **Devam ediyor olarak yeniden aç** ile geri alın. | Tamamlanan toplamı önce 1’den 2’ye çıkar. Yeniden açınca 1’e döner. Bu sayım üretim tarih aralığından bağımsızdır. [Rol stratejisini](diagrams/patterns/02-task-transition-strategy.svg) gösterin. |

**Teknik soruya kısa yanıt** — Stok uyarısı formda oluşur. Sunucu da ürün satırını kilitler, bakiyeyi koşullu günceller ve hareketi aynı işlemde yazar. Hata olursa ikisi birlikte geri alınır. [Stok akışı](diagrams/sequence/sd-07-inventory.svg) bu sınırı gösterir. Görev yeniden atanırken [durum değişikliği](diagrams/sequence/sd-08a-status-lock.svg) ve [yorum ekleme](diagrams/sequence/sd-08b-comment-lock.svg) kilit altında güncel atamayı denetler. Yalnız durum işlemi geçiş stratejisini çağırır. Tek tarayıcıdaki gösterim eşzamanlılık testi yerine geçmez.

## Aksaklık ve tekrar planı

- **Veritabanı veya API açılmıyor.** `backend` içinde `docker compose -p farm-academic-demo ps` ile sağlığı kontrol edin. Yerel port eşleşmesini doğrulayın ve `npx prisma migrate status` çalıştırın. Gerekirse doğrulanmış gösterim hedefinde `npm run prisma:deploy` çalıştırıp API'yi yeniden başlatın.
- **Arayüz veri alamıyor.** Önce sağlık adresini sınayın. CORS adresini ve API yolundaki `/api/v1` ekini kontrol edin. Genel ortam değişkeni değiştiyse arayüzü tekrar derleyip başlatın. Taklit veriye geçmeyin.
- **Oturum veya izin sorunu.** 401 için paylaşımı durdurup tekrar giriş yapın. 403 için rol ve atamayı kontrol edin. 429 için bir dakika bekleyin. Giriş sınırını devre dışı bırakmayın.
- **409 veya bağlantı kesintisi.** İlgili listeye geri dönüp son durumu kontrol edin. Hareket geçmişine bakmadan aynı girişi tekrarlamayın. Aşı kaydı görünmüyorsa arşiv filtresini kontrol edin.
- **Prova sonrası.** Görevi yeniden açın ve aşı kaydının aktif olduğunu doğrulayın. 25 kg girişi dengelemek için gerekçeli 25 kg çıkış kaydedebilirsiniz. İki hareket de geçmişte kalır. Birebir ilk durum gerekiyorsa mevcut gösterimi durdurun ve boş bir Compose proje adıyla kurulumu tekrarlayın. Tarihler yükleme gününe bağlıdır. Seed komutunu tekrarlamak geçmişi sıfırlamaz veya mevcut parolayı değiştirmez. Entegrasyon testleri tabloları temizlediği için gösterim veritabanını kullanmayın.
- **Canlı gösterim sürdürülemiyor.** Önceden indirilmiş 03, 07, 06, 20, 13, 15, 16 ve 19 numaralı görüntüleri bu sırayla açın. Bunların önceki oturumdan alınmış ekran görüntüleri olduğunu belirtin. Stok ve görev diyagramlarıyla akışı tamamlayın.

Kapanışta üç profilden de çıkış yapın. İki sunucuyu Ctrl+C ile durdurun. `backend` dizininde `docker compose -p farm-academic-demo stop db` çalıştırın. Farklı proje adı kullandıysanız komutlarda aynı adı koruyun.
