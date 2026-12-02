# Cogniti Biblio — Adım Adım Geliştirme Planı

**Durum:** Planlama (kullanıcı onayı bekliyor)  
**Tarih:** 1 Aralık 2026  
**Görünen Marka Adı:** **Biblio** *(tek sabit kaynaktan yönetilir: `lib/kutuphane/marka.ts`)*  
**Teknik Adlandırma:** `kutuphane_*` tabloları, `lib/kutuphane/`, `/kutuphane` rotası *(marka adı ileride değişse bile kod ve veritabanında eski marka izi oluşmaz)*  
**İlk Pilot İçerik:** **Solunum Sistemi** *(tam uçtan uca kurulum + doğrulama sonrası diğer sistemler aynı altyapıdan sırayla eklenir)*

---

## 1. Onaylanan Ürün ve Mimari Kararlar

| Başlık | Karar |
| --- | --- |
| **Görünen ad / teknik ad** | Ekranda **Biblio**, kod ve DB’de **`kutuphane_*`** |
| **İçerik girişi** | Tüm sistem, anatomi noktası, hastalık, tedavi, görsel, ses ve soru girişleri yalnız **Cogniti Admin** tarafından yapılır (`firma_admin` erişemez). |
| **Erişim kuralı** | **Firma bazında açılıp kapatılır** (`firmalar.kutuphane_aktif`, varsayılan `false`). **Eczanem müşterileri (`musteri`) hiçbir koşulda erişemez.** |
| **Kimler görür?** | • **Cogniti Admin:** Her zaman (yönetim + kullanıcı önizlemesi).<br>• **Firma iç rolleri** (`kullanicilar`): Kendi firmasında `aktif = true` ve `kutuphane_aktif = true` ise.<br>• **E-Club üyeleri** (`eclub_kisiler` — eczacı ve eczane teknisyenleri): Aktif bağlı oldukları firmalardan en az birinde `aktif = true`, `eclub_aktif = true` ve `kutuphane_aktif = true` ise. |
| **Kullanıcı giriş noktası** | Üst gezinme çubuğunda (`PanelNavbar`) **Biblio** kulakçığı (`BOLIS` / `Viva` deseniyle aynı, masaüstü + mobil menü). |
| **Puan / Takip / Rapor** | Şimdilik tamamen **serbest başvuru kütüphanesi**; puan, kota, lig veya görüntülenme sayacı eklenmez. |
| **Görsel kaynağı** | **Blausen Medical Gallery (`CC BY 3.0 / 4.0`)** 3D-render görsellerinin İngilizce etiketleri temizlenmiş sürümleri + Cogniti’nin Türkçe dinamik tıklanabilir katmanı. Kaynak atfı her sistem/hastalık kaydında saklanır ve ekranda gösterilir. |
| **Türkçe seslendirme** | Mevcut **ElevenLabs** entegrasyonu (`ELEVENLABS_API_KEY` `.env.local`’de tanımlı) üzerinden **Mia** sesiyle Admin’den tek tıkla MP3 üretilip **Bunny CDN**’de (`kutuphane/sesler/...`) saklanır; ek olarak manuel MP3 yükleme de desteklenir. Son kullanıcı ElevenLabs’i hiç çağırmaz, hazır MP3’ü Bunny CDN’den dinler. |
| **Güvenlik / RLS standardı** | Oluşturulacak tüm `kutuphane_*` tablolarında ilk günden `ENABLE ROW LEVEL SECURITY` + `REVOKE ALL FROM PUBLIC, anon, authenticated` + `GRANT SELECT, INSERT, UPDATE, DELETE TO service_role` uygulanır. Tarayıcıdan doğrudan DB/Storage erişimi yapılmaz. |
| **Video ayrımı (gelecek notu)** | Şimdilik yalnızca 2D görsel + MP3 ses vardır. İleride video eklenirse mevcut zorunlu kural gereği yalnız **Bunny Stream (36 karakterlik ham GUID)** üzerinden ayrı yönetilir. |

---

## 2. Veritabanı Şeması (Adım 1 SQL Kapsamı)

Kullanıcı tarafından Supabase SQL Editor’da çalıştırılacak tek, idempotent kurulum dosyası (`scripts/sql/cogniti_kutuphane_kurulum.sql`):

1. **`public.firmalar` eki**
   - `kutuphane_aktif boolean NOT NULL DEFAULT false`
2. **`public.kutuphane_sistemler`**
   - `sistem_id uuid PK`, `slug text UNIQUE`, `ad text`, `alt_baslik text`, `ikon text`, `sira integer`, `durum text CHECK (durum IN ('taslak','yayinda','arsiv'))`
   - `ozet_metin text`, `anatomi_gorsel_yolu text`, `anatomi_gorsel_genislik integer`, `anatomi_gorsel_yukseklik integer`, `gorsel_kaynak_atfi text`
   - `ozet_ses_yolu text`, `model_3d_yolu text` *(Aşama 2 3D hazırlığı — şimdilik `NULL`)*
   - `created_at`, `updated_at`
3. **`public.kutuphane_anatomi_noktalari`**
   - `nokta_id uuid PK`, `sistem_id uuid FK -> kutuphane_sistemler ON DELETE CASCADE`
   - `etiket text`, `alt_etiket text`, `x_orani numeric(5,2)` (`0–100`), `y_orani numeric(5,2)` (`0–100`), `etiket_tarafi text CHECK (etiket_tarafi IN ('sol','sag'))`
   - `aciklama text`, `ses_yolu text`, `yakin_plan_gorsel_yolu text`, `sira integer`
4. **`public.kutuphane_hastaliklar`**
   - `hastalik_id uuid PK`, `sistem_id uuid FK -> kutuphane_sistemler ON DELETE CASCADE`
   - `slug text`, `ad text`, `kisa_tanim text`, `sira integer`, `durum text CHECK (durum IN ('taslak','yayinda'))`
   - `fizyopatoloji_maddeleri jsonb` (`string[]`), `belirti_maddeleri jsonb` (`string[]`)
   - `tedavi_secenekleri jsonb` (`[{ ad, rol_etiketi, aciklama }]`)
   - `pratik_notlar jsonb` (`{ ortak: string[], eczane: string[], saha: string[] }`)
   - `mekanizma_gorsel_yolu text`, `mekanizma_kaynak_atfi text`
   - `hastalik_ses_yolu text`, `tedavi_ses_yolu text`
   - `UNIQUE (sistem_id, slug)`
5. **`public.kutuphane_sorular`**
   - `soru_id uuid PK`, `sistem_id uuid FK -> kutuphane_sistemler ON DELETE CASCADE`, `hastalik_id uuid NULL FK -> kutuphane_hastaliklar ON DELETE SET NULL`
   - `soru_metni text`, `secenekler jsonb` (`string[]`), `dogru_index integer`, `aciklama text`, `sira integer`

---

## 3. Adım Adım Geliştirme Fazları

Her adım tamamlandığında tip kontrolü (`npm run typecheck:build`), lint ve hedefli testlerle doğrulanıp onayına sunulacaktır.

### Adım 1 — Veritabanı, Yetki ve Firma Anahtarı Omurgası
- `scripts/sql/cogniti_kutuphane_kurulum.sql` hazırlanır (4 tablo + `firmalar.kutuphane_aktif` + tam RLS kilidi). *Canlı veritabanında sen çalıştırırsın.*
- `lib/firma/kolonlar.ts` (`FIRMA_KOLONLARI`) ve `lib/eclub/kisiErisim.ts` içine `kutuphane_aktif` eklenir.
- `lib/kutuphane/marka.ts` (`BIBLIO_AD = "Biblio"`) ve `lib/kutuphane/erisim.ts` (sunucu erişim denetleyicisi: `admin` her zaman, iç kullanıcı kendi firmasında `kutuphane_aktif`, E-Club kişisi en az 1 aktif bağlı firmada `kutuphane_aktif`, `musteri` kesinlikle kapalı) yazılır.
- `proxy.ts` içinde `/kutuphane` ve `/kutuphane/api/*` koruması eklenir (`musteri` → `/eczanem`, kapalı firma → başlangıç sayfası / `403`).
- Admin Firma Ayarları ekranına (`FirmaAyarlari.tsx` ve ilgili Admin firma API’si) **Biblio (`kutuphane_aktif`)** aç/kapa anahtarı eklenir.
- `PanelNavbar.tsx` ve `app/(panel)/layout.tsx` (ayrıca E-Club paneli kulakçık akışı) içine **Biblio** kulakçığı eklenir (yalnız yetkili kullanıcılarda görünür).

### Adım 2 — Medya Depolama + ElevenLabs (Mia) Seslendirme Servisi
- `lib/kutuphane/medya.ts`: Mevcut Bunny Learning Storage (`lib/ogrenmeAraci/bunnyStorage.ts`) üzerine `kutuphane/gorseller/...` ve `kutuphane/sesler/...` için yükleme, silme ve imzalı/CDN okuma URL üretimi.
- `lib/kutuphane/elevenlabs.ts`: `ELEVENLABS_API_KEY` kullanarak **Mia** sesiyle Türkçe MP3 üreten sunucu yardımcısı (yalnız Admin API’lerinden çağrılır; Vercel Production ortam değişkeninde `ELEVENLABS_API_KEY` + seçili `Mia` Voice ID doğrulaması yapılır).
- Admin medya API uçları (`/admin/api/kutuphane/gorsel`, `/admin/api/kutuphane/ses`, `/admin/api/kutuphane/ses-uret`):
  - Görsel yükleme (JPG/PNG/WebP bayt doğrulaması + boyut sınırı).
  - Manuel MP3 yükleme **veya** tek tıkla *"Mia ile Seslendir"* → ElevenLabs’ten MP3 üret → Bunny CDN’e kaydet → yolunu dön.

### Adım 3 — Admin Biblio Yönetim Paneli (`/admin` → Biblio)
- `/admin` sol menüsüne (Cogniti genel yönetimi altına) **Biblio** sekmesi eklenir (`firma_admin` göremez).
- Admin API uçları: `/admin/api/kutuphane/sistemler`, `/admin/api/kutuphane/noktalar`, `/admin/api/kutuphane/hastaliklar`, `/admin/api/kutuphane/sorular`.
- Admin arayüzü:
  - **Sistemler listesi:** Ekle / düzenle / sırala / `Taslak ↔ Yayında` anahtarı / sil (Cogniti ortak modal teyidiyle).
  - **İnteraktif Nokta Editörü:** Yüklenen anatomi görselinin üstüne tek tıkla nokta yerleştirme (`x_orani / y_orani` otomatik dolar), Türkçe etiket, açıklama, sol/sağ etiket tarafı ve tek tıkla *"Mia ile Seslendir"* + dinleme önizlemesi.
  - **Hastalıklar & Tedavi Editörü:** Fizyopatoloji, belirtiler, marka bağımsız ilaç sınıfları, rol pratik notları (*Ortak / Eczane / UTT*), mekanizma görseli, hastalık/tedavi sesleri (*Mia ile Seslendir* + manuel MP3).
  - **Mini Pekiştirme Soruları Editörü:** Sistem/hastalık soruları ekleme ve düzenleme.

### Adım 4 — Kullanıcı Biblio Ekranı (`/kutuphane`)
- Salt okunur sunucu API’leri: `GET /kutuphane/api/sistemler` ve `GET /kutuphane/api/sistemler/[slug]` (yalnız `durum = 'yayinda'` kayıtları döner; Admin için `?onizleme=1` ile taslak önizleme desteği).
- Onayladığın 2D demo yerleşiminin Cogniti’nin çift tema (`mavi` / `yesil`) ve responsive (`1440 px` masaüstü + `390 px` mobil) standartlarıyla gerçek veriye bağlanması:
  - Sol sistem listesi + arama,
  - Orta sahne: 1. Tıklanabilir Türkçe 2D Anatomi (`Etiket: Açık/Kapalı` + yakın plan kutusu), 2. Hastalık & Tedavi Görsel/Mekanizma sekmesi, 3. Mini Pekiştirme Soruları,
  - Hazır Bunny CDN MP3 çalan **Mia Türkçe Ses Oynatıcısı** (`0.85x / 1.0x / 1.15x` hız kontrolü + metin senkronu),
  - Sağ panel: Temel Hastalıklar, Fizyopatoloji, Belirtiler, Marka Bağımsız İlaç Sınıfları, **Ortak / Eczane / UTT** pratik not lensi (kullanıcının rolüne göre varsayılan lens otomatik seçilir: E-Club → *Eczane*, UTT/BM/TM → *UTT*, diğerleri → *Ortak*),
  - Görsel kaynak atfı (`Blausen Medical Gallery, CC BY 3.0`) ve tıbbi bilgilendirme notu.

### Adım 5 — Pilot Sistem: **Solunum Sistemi** İçerik Hazırlığı ve Canlı Doğrulama
- Blausen Solunum Sistemi görsellerinin (genel solunum anatomisi + normal/inflamasyonlu hava yolu) İngilizce etiketleri temizlenmiş sürümleri hazırlanıp Admin’den yüklenir.
- Solunum Sistemi’nin 5 anatomi noktası (*Üst Solunum Yolu, Trakea, Bronşlar & Bronşiyoller, Alveoller, Diyafram*), temel hastalıkları (*Astım, KOAH, Alerjik Rinit* + istersen *Pnömoni / Akut Bronşit*), marka bağımsız tedavi grupları, eczane/saha pratik notları ve pekiştirme soruları girilir.
- Tüm metinler Admin’de **Mia (ElevenLabs)** ile seslendirilip Bunny CDN’e kaydedilir.
- **Uçtan uca doğrulama:**
  - `kutuphane_aktif = false` firmada Biblio gizli ve `/kutuphane` engelli,
  - `kutuphane_aktif = true` firmada UTT / BM / Yönetici / E-Club eczacı & teknisyen erişimi açık,
  - Eczanem `musteri` hesabında Biblio gizli ve `/kutuphane` kesinlikle kapalı,
  - Masaüstü + mobil görünüm ve Mia ses oynatıcısı canlı doğrulama.

### Adım 6 — Seri Büyüme (Sonraki Sistemler)
- Solunum Sistemi canlıda onaylandıktan sonra **Kardiyovasküler, Sindirim, Sinir, Endokrin, Kas-İskelet, Üriner, Bağışıklık, Deri ve Üreme** sistemleri sıfır yeni yazılım geliştirmesi gerektirmeden doğrudan Admin → Biblio panelinden sırayla hazırlanıp yayına alınır.

---

## 4. Başlamadan Önce Küçük Teknik Doğrulama Notu
- Yerel `.env.local`’de `ELEVENLABS_API_KEY` tanımlı görünüyor. **Adım 2**’ye geldiğimizde:
  1. Hesabındaki **Mia** sesinin tam `voice_id` değerini (veya ElevenLabs ses listesinden doğrulanmış adını) ve
  2. Vercel Production ortam değişkenlerinde de `ELEVENLABS_API_KEY`’in tanımlı olup olmadığını birlikte teyit edeceğiz.
