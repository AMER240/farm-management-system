# Akademik teslim · Görsel kanıt ve doğrulama kaydı

Kaynak sürüm [`712b84dd9a10ea6164caa4bb15cf9debef546576`](https://github.com/AMER240/farm-management-system/commit/712b84dd9a10ea6164caa4bb15cf9debef546576) · `develop`

| Teslim öğesi | Kapsam | Kullanım |
|---|---|---|
| [Ekran görüntüleri dizini](screenshot-index.md) | 22 özgün PNG · 1.520.505 bayt | Şekil başlığı, rol, rapor bölümü ve slayt önerisi |
| [SVG dizini](diagrams/README.md) | 45 dışa aktarım · 1.903.048 bayt | Her şekilden düzenlenebilir kaynağa bağlantı |
| [Canlı gösterim kılavuzu](demo-guide-tr.md) | 6 dakika · 3 rol | Kurulum, adım adım anlatım ve aksaklık planı |

## Çalışan uygulama

Çekim ortamında Node.js 24.22.3 ve mevcut bağımlılıklar kullanıldı. Yerel PostgreSQL 16.16 için boş ve yalıtılmış bir küme başlatıldı. Prisma istemcisi üretildi, dört geçiş uygulandı ve örnek veri yüklendi. NestJS derlendi ve derlenmiş sunucu başlatıldı. `/health` yanıtı `ok`, `/docs-json` yanıt kodu 200 oldu. Next.js 16.5.1, `NEXT_PUBLIC_API_MOCKS=false` ve yerel `/api/v1` adresiyle üretim modunda derlendi ve başlatıldı. Üretimde `/ui-kit` için 404 denetimi geçti.

Kılavuz yeni bir kurulum için depo belgelerindeki Node.js 22 ve Compose dosyasındaki PostgreSQL 18 yolunu tarif eder. Bu çekimde PostgreSQL doğrudan çalıştırıldı. Compose kurulumu ve [FE-08 otomatik testleri](fe-08-qa-report.md) bu teslim sırasında yeniden çalıştırılmadı.

## Çekim ve prova

- Playwright Core 1.66.0 ile Chromium 156 kullanıldı. Türkçe arayüz, İstanbul saat dilimi ve 1× piksel ölçeği seçildi. 20 masaüstü karesi 1440 × 900, iki dar ekran karesi 390 × 844 boyutundadır. Dar ekranlar tarayıcı görünüm alanını gösterir. Fiziksel telefon denemesi yapılmadı.
- Her çekimde ağ etkinliğinin durması, yazı tiplerinin hazır olması ve yükleme göstergelerinin kalkması beklendi. İlgili içerik kontrol edildi. Çekimlerde HTTP veya tarayıcı konsolu hatası gözlenmedi. Uzun sayfalarda ilgili bölüme kaydırıldı. PNG dosyalarına sonradan müdahale edilmedi.
- Giriş formu boşken kaydedildi. Kullanıcı ve rapor tablolarındaki adlar ve yerel e-posta adresleri örnek hesaplara aittir. Tarihler örnek verinin yüklendiği güne göre değişir. Çekimde 30 günlük aralık 17.11.2026–16.12.2026 idi.
- Yetki farkının görülebilmesi için örnek müdür hesabıyla gerçek API üzerinden müdüre bir sipariş görevi eklendi. Müdür dört görevi, çalışan kendisine atanmış üç görevi gördü. Çalışan menüsünde rapor bağlantısının bulunmadığı kontrol edildi.
- Sarıkız’ın aşı kaydı arşivlendi, arşiv filtresiyle görüntülendi ve geri yüklendi. Aktif listedeki kaydı tekrar kontrol edildi.
- Çekim sonrasında çalışan sulama görevini tamamladı. Çalışan ekranında yeniden açma işlemi bulunmadığı doğrulandı. Müdür görevi yeniden açtı. Envanterde 80 kg bakiyeden 81 kg çıkış denemesi form uyarısı verdi. Ardından 25 kg giriş kaydedildi ve hareket açıklaması ile 105 kg bakiye doğrulandı. Bunlar kullanıcı akışı kontrolleridir. Eşzamanlılık ve sunucu tarafı geri alma senaryoları bu provada sınanmadı.

## Diyagramlar ve kalite denetimi

27 Mermaid ve 18 PlantUML kaynağı, ilişkiler ve kaynak metinler korunarak Mermaid 12.4.1 ve PlantUML 1.2025.10 ile SVG'ye aktarıldı. Dağılım 5 mimari, 4 ER, 4 kullanım senaryosu, 8 sınıf, 5 tasarım deseni, 12 sıralama ve 7 rapor şeklidir. Rapor içindeki kısa sürümler sayıya dahildir.

Sunumda [sistem bağlamı](diagrams/architecture/01-system-context.svg), [modüller](diagrams/architecture/02-module-dependencies.svg), [veritabanı](diagrams/erd/01-overview.svg), [kullanım senaryoları](diagrams/use-case/overview.svg) ve [sınıflar](diagrams/class/overview.svg) ile başlayın. Kalabalık görünümler için dizindeki alan bazlı ayrıntıları açın. [Üretim stratejisini](diagrams/patterns/01-production-strategy.svg) [üretim akışıyla](diagrams/sequence/sd-04-production.svg), [rol stratejisini](diagrams/patterns/02-task-transition-strategy.svg) ise [durum](diagrams/sequence/sd-08a-status-lock.svg) ve [yorum](diagrams/sequence/sd-08b-comment-lock.svg) akışlarıyla eşleştirin. [Stok işleminde](diagrams/sequence/sd-07-inventory.svg) bakiye ve hareketin aynı işlemde yazıldığı bölümü büyütün.

22 PNG'nin tamamı açılıp çözümlendi. Boyutlar, farklı piksel içerikleri ve dizin eşleşmeleri doğrulandı. EXIF veya metin alanı bulunmadı. Tüm SVG'ler XML olarak ayrıştırıldı ve Chromium'da görüntülendi. Görünüm alanı ve metin kutusu denetimlerinde taşma veya belirgin etiket çakışması saptanmadı. Sunum yazılımının yazı tipi seçimi farklı olabilir. Sunumdan önce büyük şekilleri hedef bilgisayarda açın.
