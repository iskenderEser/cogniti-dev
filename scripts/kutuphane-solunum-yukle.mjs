// Yerel çalıştırma:
// node --env-file=.env.local scripts/kutuphane-solunum-yukle.mjs [mekanizmaGorselYolu]
//
// Solunum Sistemi pilot içeriğini (9 anatomi noktası, 7 temel hastalık, 10 pekiştirme sorusu,
// Blausen/Servier görselleri ve ElevenLabs Mia Türkçe MP3 kayıtları) idempotent olarak yükler.

import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { elevenlabsOkumaMetniBicimle } from "../lib/kutuphane/medyaDogrulama.ts";

const MIA_VOICE_ID = process.env.ELEVENLABS_BIBLIO_VOICE_ID?.trim() || "PdYVUd1CAGSXsTvZZTNn";
const ELEVEN_MODEL = process.env.ELEVENLABS_BIBLIO_MODEL_ID?.trim() || "eleven_multilingual_v2";
const ANATOMI_GORSEL =
  "/Users/iskendereser/.gemini/antigravity/brain/a2e69a62-dc80-491b-a1f7-56c4f7e20816/respiratory_system_unlabeled_1796144071923.jpg";
const ALVEOL_GORSEL = "/tmp/servier_poumon07.png";
const MEKANIZMA_GORSEL = process.argv[2] || "/tmp/blausen_asthma_tr.png";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY?.trim();
const BUNNY_ZONE = process.env.BUNNY_LEARNING_STORAGE_ZONE;
const BUNNY_KEY = process.env.BUNNY_LEARNING_STORAGE_ACCESS_KEY;
const BUNNY_HOST = process.env.BUNNY_LEARNING_STORAGE_HOST || "storage.bunnycdn.com";

if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("Supabase env değişkenleri eksik.");
if (!BUNNY_ZONE || !BUNNY_KEY) throw new Error("Bunny Learning Storage env değişkenleri eksik.");
if (!ELEVEN_KEY) throw new Error("ELEVENLABS_API_KEY eksik.");

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function bunnyYukle(dosyaYolu, mimeType, bytes) {
  const checksum = createHash("sha256").update(bytes).digest("hex");
  const kodluYol = dosyaYolu.split("/").map(encodeURIComponent).join("/");
  const url = `https://${BUNNY_HOST}/${encodeURIComponent(BUNNY_ZONE)}/${kodluYol}`;
  const res = await fetch(url, {
    method: "PUT",
    headers: { AccessKey: BUNNY_KEY, "Content-Type": mimeType, Checksum: checksum },
    body: Buffer.from(bytes),
  });
  if (!res.ok) {
    throw new Error(`Bunny yükleme hatası (${res.status}): ${dosyaYolu}`);
  }
  return dosyaYolu;
}

async function gorselYukle(yerelYol, kapsam) {
  if (!existsSync(yerelYol)) {
    throw new Error(`Görsel bulunamadı: ${yerelYol}`);
  }
  const bytes = new Uint8Array(readFileSync(yerelYol));
  const uzanti = yerelYol.toLowerCase().endsWith(".png") ? "png" : "jpg";
  const mime = uzanti === "png" ? "image/png" : "image/jpeg";
  const hedef = `kutuphane/gorseller/${kapsam}/${randomUUID()}.${uzanti}`;
  await bunnyYukle(hedef, mime, bytes);
  return hedef;
}

async function bunnySil(dosyaYolu) {
  if (!dosyaYolu) return;
  const kodluYol = dosyaYolu.split("/").map(encodeURIComponent).join("/");
  const url = `https://${BUNNY_HOST}/${encodeURIComponent(BUNNY_ZONE)}/${kodluYol}`;
  await fetch(url, { method: "DELETE", headers: { AccessKey: BUNNY_KEY } }).catch(() => {});
}

async function miaSesUretVeYukle(metin, kapsam, etiket) {
  const temiz = elevenlabsOkumaMetniBicimle(metin);
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(MIA_VOICE_ID)}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": ELEVEN_KEY,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: temiz,
        model_id: ELEVEN_MODEL,
        language_code: "tr",
        voice_settings: {
          stability: 0.55,
          similarity_boost: 0.78,
          style: 0.15,
          use_speaker_boost: true,
        },
      }),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`ElevenLabs hatası (${etiket}, HTTP ${res.status}): ${errText.slice(0, 200)}`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const hedef = `kutuphane/sesler/${kapsam}/${randomUUID()}.mp3`;
  await bunnyYukle(hedef, "audio/mpeg", bytes);
  console.log(`  ✓ Mia MP3 hazır: ${etiket} (${Math.round(bytes.byteLength / 1024)} KB)`);
  return hedef;
}

const SOLUNUM_SISTEMI = {
  slug: "solunum-sistemi",
  ad: "Solunum Sistemi",
  alt_baslik: "Üst ve alt hava yolları, alveoler gaz değişimi, temel solunum hastalıkları ve marka bağımsız tedavi sınıfları",
  ikon: "wind",
  sira: 1,
  durum: "yayinda",
  ozet_metin:
    "Solunum sistemi, dış ortamdan alınan oksijeni kana ulaştıran ve metabolizma sonucu oluşan karbondioksiti vücuttan uzaklaştıran hayati sistemdir. Anatomik olarak burun boşluğu, sinüsler, farinks ve larinksten oluşan üst solunum yolları ile trakea, bronşlar, bronşiyoller ve alveollerden oluşan alt solunum yolları olarak ikiye ayrılır. Soluk alma sürecinde diyafram ve kaburgalar arası kaslar göğüs kafesini genişleterek havanın akciğerlere çekilmesini sağlar. Havayolu mukozasındaki mukosiliyer temizlik sistemi ise partikül ve mikroorganizmalara karşı ilk savunma hattını oluşturur.",
  gorsel_kaynak_atfi: "Blausen Medical Gallery (CC BY 3.0) · Türkçe etkileşimli etiketleme: Cogniti",
  anatomi_gorsel_genislik: 1200,
  anatomi_gorsel_yukseklik: 896,
};

const NOKTALAR = [
  {
    sira: 1,
    etiket: "Burun Boşluğu ve Sinüsler",
    alt_etiket: "Üst solunum yolu · Filtreleme ve nemlendirme",
    x_orani: 58.5,
    y_orani: 20.5,
    etiket_tarafi: "sag",
    aciklama:
      "Solunan havanın ilk giriş kapısıdır. Burun mukozası ve konkalar havayı ısıtır, nemlendirir ve iri partikülleri filtreler. Paranazal sinüsler (maksiller, frontal, etmoid, sfenoid) burun boşluğuna açılan hava dolu boşluklardır. Alerjik rinit ve akut rinosinüzitte mukozal ödem, akıntı ve sinüs drenaj bozukluğu doğrudan bu bölgede gelişir; intranazal spreylerin doğru açı ve teknikle uygulanması klinik yanıtı belirler.",
  },
  {
    sira: 2,
    etiket: "Farinks (Yutak)",
    alt_etiket: "Üst solunum yolu · Hava ve sindirim ortak geçidi",
    x_orani: 54.0,
    y_orani: 26.0,
    etiket_tarafi: "sol",
    aciklama:
      "Burun ve ağız boşluğunun arkasında yer alan kaslı geçittir; nazofarinks, orofarinks ve hipofarinks bölümlerinden oluşur. Üst solunum yolu enfeksiyonlarında ve postnazal akıntıda (geniz akıntısı) tahriş olarak boğaz ağrısı ve öksürük refleksini tetikler. İnhale kortikosteroidlerin boğaz mukozasında birikmesi ses kısıklığı ve oral kandidiyazise yol açabildiğinden kullanım sonrası ağız çalkalamak kritik önem taşır.",
  },
  {
    sira: 3,
    etiket: "Larinks (Gırtlak)",
    alt_etiket: "Ses telleri ve alt hava yolu koruyucusu",
    x_orani: 54.5,
    y_orani: 35.0,
    etiket_tarafi: "sag",
    aciklama:
      "Farinks ile trakea arasında bulunan kıkırdak yapıdır; ses tellerini barındırır ve epiglot sayesinde yutma sırasında yiyeceklerin soluk borusuna kaçmasını önler. Viral enfeksiyonlar, reflü, sigara veya inhale steroid depozisyonu larinks mukozasında ödem ve ses kısıklığına (disfoni) neden olabilir.",
  },
  {
    sira: 4,
    etiket: "Trakea (Soluk Borusu)",
    alt_etiket: "Alt solunum yolu başlangıcı · C-şekilli kıkırdak halkalar",
    x_orani: 51.8,
    y_orani: 47.0,
    etiket_tarafi: "sol",
    aciklama:
      "Yaklaşık 10–12 cm uzunluğunda, C-şekilli kıkırdak halkalarla açık tutulan ana hava borusudur. İç yüzeyi silyalı epitel ve mukus üreten goblet hücreleriyle kaplıdır. Mukosiliyer asansör adı verilen bu yapı toz ve patojenleri yukarı doğru süpürerek akciğerleri korur; sigara dumanı silyaların hareketini felç ederek kronik öksürük ve balgam birikimine zemin hazırlar.",
  },
  {
    sira: 5,
    etiket: "Ana Bronşlar",
    alt_etiket: "Sağ ve sol akciğere ana hava dağılımı",
    x_orani: 54.0,
    y_orani: 55.0,
    etiket_tarafi: "sag",
    aciklama:
      "Trakeanın karina düzeyinde sağ ve sol ana bronşlara ayrılmasıyla başlar ve akciğer içinde lobar ve segmental dallara bölünür. Duvarlarında kıkırdak destek ve düz kas lifleri bulunur. Akut bronşit, astım ve KOAH’ta bronş duvarında inflamasyon, mukus artışı ve düz kas kasılması hava akımını daraltarak hışıltı ve nefes darlığına yol açar.",
  },
  {
    sira: 6,
    etiket: "Bronşiyoller",
    alt_etiket: "Kıkırdaksız küçük hava yolları · Bronkospazm odağı",
    x_orani: 44.5,
    y_orani: 60.5,
    etiket_tarafi: "sol",
    aciklama:
      "Çapı 1 milimetrenin altındaki, duvarında kıkırdak bulunmayan ve neredeyse tamamen düz kasla çevrili küçük hava yollarıdır. Kıkırdak destekleri olmadığı için astım atağında düz kas kasılması ve ödemle çok hızlı daralırlar. İnhale bronkodilatörler (beta-2 agonistler ve antikolinerjikler) başlıca bu bölgedeki düz kasları gevşeterek hava akımını rahatlatır.",
  },
  {
    sira: 7,
    etiket: "Alveoller ve Gaz Değişimi",
    alt_etiket: "Solunum yüzeyi · O₂ / CO₂ difüzyonu",
    x_orani: 60.5,
    y_orani: 62.5,
    etiket_tarafi: "sag",
    yakinPlanVar: true,
    aciklama:
      "Bronşiyollerin ucunda üzüm salkımı biçiminde dizilmiş yüz milyonlarca ince duvarlı hava keseciğidir; çevresi yoğun kılcal damar ağıyla sarılıdır. Oksijenin kana geçip karbondioksitin dışarı atıldığı asıl difüzyon yüzeyidir. Pnömonide alveoller iltihabi sıvıyla dolar; KOAH’ın amfizem bileşeninde ise alveol duvarları yıkılarak gaz değişim alanı kalıcı olarak küçülür.",
  },
  {
    sira: 8,
    etiket: "Plevra ve Akciğer Dokusu",
    alt_etiket: "Çift katlı zar ve süngerimsi parankim",
    x_orani: 39.2,
    y_orani: 67.5,
    etiket_tarafi: "sol",
    aciklama:
      "Akciğerler sağda üç, solda iki lobdan oluşan elastik parankim yapısındadır ve iki katlı plevra zarı ile sarılıdır. İki plevra yaprağı arasındaki ince sıvı tabakası solunum sırasında sürtünmeyi azaltır ve akciğerlerin göğüs duvarıyla birlikte genişlemesini sağlar. Plöritik (nefes almakla batan) göğüs ağrısı veya plevral efüzyon acil hekim değerlendirmesi gerektiren önemli bulgulardır.",
  },
  {
    sira: 9,
    etiket: "Diyafram ve Solunum Kasları",
    alt_etiket: "Ana inspirasyon kası · Göğüs-karın sınırı",
    x_orani: 53.5,
    y_orani: 76.0,
    etiket_tarafi: "sag",
    aciklama:
      "Göğüs ve karın boşluğunu ayıran kubbe şeklindeki ana solunum kasıdır. Kasıldığında aşağı doğru düzleşir, göğüs içi basıncı düşürerek havanın akciğerlere dolmasını sağlar. İleri evre KOAH’ta akciğerlerde hava hapsi (hiperinflasyon) diyaframı aşağı itip düzleştirerek solunum iş yükünü ve efor dispnesini belirgin biçimde artırır.",
  },
];

const HASTALIKLAR = [
  {
    sira: 1,
    slug: "astim",
    ad: "Astım",
    durum: "yayinda",
    mekanizmaGorseliEkle: true,
    kisa_tanim:
      "Hava yollarında kronik inflamasyon, aşırı duyarlılık (bronşiyal hiperreaktivite) ve değişken, genellikle geri dönüşümlü hava akımı kısıtlılığı ile seyreden kronik solunum hastalığıdır.",
    fizyopatoloji_maddeleri: [
      "Alerjen, viral enfeksiyon, soğuk hava veya egzersiz gibi tetikleyicilerle bronş mukozasında eozinofilik/kronik inflamasyon gelişir.",
      "Hava yolu düz kaslarında kasılma (bronkokonstriksiyon), mukoza ödemi ve yoğun mukus artışı lümeni daraltır.",
      "Hava akımı kısıtlılığı zaman ve şiddet bakımından değişkenlik gösterir; tedaviyle veya kendiliğinden büyük ölçüde geri dönebilir.",
      "Kontrolsüz uzun süreli inflamasyon hava yolu duvarında kalıcı yeniden yapılanmaya (remodeling) yol açabilir.",
    ],
    belirti_maddeleri: [
      "Hışıltılı solunum (wheezing)",
      "Özellikle gece veya sabaha karşı artan öksürük",
      "Nefes darlığı ve göğüste sıkışma hissi",
      "Efor veya tetikleyici maruziyetiyle alevlenen yakınmalar",
      "Kırmızı bayrak: Konuşmayı bölen nefes darlığı, dudaklarda morarma, kurtarıcı inhalere yanıtsızlık (acil yönlendirme)",
    ],
    tedavi_secenekleri: [
      {
        ad: "İnhale Kortikosteroidler (İKS)",
        rol_etiketi: "Temel Kontrol Edici",
        aciklama:
          "Hava yolu inflamasyonunu doğrudan hedefleyerek atak sıklığını ve şiddetini azaltır; güncel kılavuzlarda astım yönetiminin omurgasıdır.",
      },
      {
        ad: "İKS + Hızlı Etkili Uzun Etkili Beta-2 Agonist (İKS/LABA)",
        rol_etiketi: "Kontrol + Rahatlatıcı",
        aciklama:
          "Hem antiinflamatuvar etkiyi hem de uzun süreli bronkodilatasyonu tek inhalerde birleştirir; düzenli kontrol ve uygun protokollerde kurtarıcı yaklaşımda kullanılır.",
      },
      {
        ad: "Kısa Etkili Beta-2 Agonistler (SABA)",
        rol_etiketi: "Hızlı Rahatlatıcı",
        aciklama:
          "Bronş düz kaslarını dakikalar içinde gevşetir; ancak tek başına inflamasyonu tedavi etmediği için İKS olmaksızın sürekli tek başına kullanımı güncel kılavuzlarda önerilmez.",
      },
      {
        ad: "Lökotrien Reseptör Antagonistleri (LTRA)",
        rol_etiketi: "Oral Ek Kontrol",
        aciklama:
          "Bronkokonstriksiyon ve inflamasyonda rol alan lökotrien yolaklarını baskılar; özellikle eşlik eden alerjik rinitli veya inhaler uyumu zor olgularda destekleyici seçenek olarak değerlendirilir.",
      },
      {
        ad: "Uzun Etkili Antikolinerjikler (LAMA) ve Biyolojik Ajanlar",
        rol_etiketi: "İleri Basamak / Ağır Astım",
        aciklama:
          "Orta-yüksek doz İKS/LABA ile kontrol altına alınamayan ağır astım fenotiplerinde uzman hekim değerlendirmesiyle eklenen hedefe yönelik tedavi sınıflarıdır.",
      },
    ],
    pratik_notlar: {
      ortak: [
        "Astımda temel hedef yalnızca atağı rahatlatmak değil, altta yatan kronik hava yolu inflamasyonunu sürekli kontrol altında tutmaktır.",
        "Haftada ikiden fazla kurtarıcı inhaler ihtiyacı veya gece uyanmaları astım kontrolünün yetersiz olduğuna işaret eder; hekim kontrolü gerekir.",
        "İnhaler cihaz tekniğindeki küçük hatalar ilacın akciğere ulaşma oranını yarıdan fazla düşürebilir.",
      ],
      eczane: [
        "İnhale kortikosteroid içeren her cihaz kullanımından sonra ağzı su ile çalkalayıp tükürmek (yutmamak) ses kısıklığı ve ağız içi mantar riskini belirgin azaltır.",
        "Hasta sık sık yalnızca SABA (hızlı rahatlatıcı) yenilemeye geliyorsa (yılda 3 veya daha fazla kutu), kötü kontrol ve ağır atak riski açısından mutlaka hekimine yönlendirilmelidir.",
        "Ölçülü doz inhaler (ÖDİ) ile kuru toz inhaler (KTİ) çekiş hızları farklıdır: ÖDİ’de yavaş ve derin nefes (mümkünse ara hazne/spacer ile), KTİ’de ise hızlı ve güçlü inspirasyon gerekir.",
      ],
      saha: [
        "Güncel GINA yaklaşımında tek başına SABA stratejisinden antiinflamatuvar temelli (İKS içeren) kontrol yaklaşımına geçişin bilimsel gerekçesi hekim ve eczacı iletişiminde ana vurgudur.",
        "İnhaler tedavi başarısızlığında molekül değişiminden önce cihaz tekniği, inspiratuvar akım uyumu ve tedavi sürekliliği mutlaka sorgulanmalıdır.",
        "Eşlik eden alerjik rinit ve gastroözofageal reflü kontrolü, astım semptom kontrolünü doğrudan etkiler.",
      ],
    },
  },
  {
    sira: 2,
    slug: "koah",
    ad: "KOAH",
    durum: "yayinda",
    mekanizmaGorseliEkle: true,
    kisa_tanim:
      "Genellikle sigara dumanı veya zararlı partikül/gazlara uzun süreli maruziyet sonucu gelişen, kalıcı ve çoğunlukla ilerleyici hava akımı kısıtlılığıyla seyreden kronik akciğer hastalığıdır.",
    fizyopatoloji_maddeleri: [
      "Kronik bronşit bileşeninde küçük hava yollarında kalıcı inflamasyon, duvar kalınlaşması ve aşırı mukus salınımı görülür.",
      "Amfizem bileşeninde alveol duvarları yıkılır, akciğerin elastik geri çekilme gücü azalır ve ekspiryumda küçük hava yolları çöker.",
      "Akciğerlerde hava hapsi (hiperinflasyon) gelişir; özellikle efor sırasında nefes darlığı hızla belirginleşir.",
      "Astımdan farklı olarak hava akımı kısıtlılığı bronkodilatör sonrası tam olarak normale dönmez.",
    ],
    belirti_maddeleri: [
      "İlerleyici ve özellikle eforla artan nefes darlığı",
      "Kronik öksürük (çoğunlukla sabahları belirgin)",
      "Süreğen balgam çıkarma",
      "Sık alt solunum yolu enfeksiyonları ve alevlenme dönemleri",
      "Kırmızı bayrak: Balgam miktarında/renginde ani artış, istirahatte nefes darlığı, bilinç bulanıklığı veya bacaklarda ödem (acil değerlendirme)",
    ],
    tedavi_secenekleri: [
      {
        ad: "Uzun Etkili Antikolinerjikler (LAMA)",
        rol_etiketi: "Temel İdame Bronkodilatör",
        aciklama:
          "Muskarinik reseptörleri bloke ederek hava yolu düz kas tonusunu azaltır, hava hapsini düşürür ve alevlenme sıklığını azaltmada güçlü etkinlik sağlar.",
      },
      {
        ad: "Uzun Etkili Beta-2 Agonistler (LABA)",
        rol_etiketi: "İdame Bronkodilatör",
        aciklama:
          "Sürekli bronkodilatasyon sağlayarak nefes darlığını ve egzersiz kısıtlılığını azaltır; orta-ileri olgularda LAMA ile kombine (LABA/LAMA) kullanılır.",
      },
      {
        ad: "İnhale Kortikosteroid İçeren Üçlü Tedavi (İKS/LABA/LAMA)",
        rol_etiketi: "Sık Alevlenmeli / Eozinofilik KOAH",
        aciklama:
          "Sık alevlenme öyküsü olan veya kan eozinofil düzeyi yüksek hastalarda hekim kararıyla eklenir; pnömoni riski açısından uygun hasta seçimi önemlidir.",
      },
      {
        ad: "Kısa Etkili Bronkodilatörler (SABA / SAMA)",
        rol_etiketi: "Gerektiğinde Rahatlatıcı",
        aciklama:
          "Gün içi ani nefes darlığı artışlarında veya hafif olgularda hızlı semptom rahatlaması için kullanılır.",
      },
      {
        ad: "İlaç Dışı Temel Müdahaleler",
        rol_etiketi: "Hastalığın Gidişini Değiştiren",
        aciklama:
          "Sigaranın bırakılması hastalığın ilerlemesini yavaşlatan en güçlü müdahaledir; ek olarak pulmoner rehabilitasyon, grip ve pnömokok aşılaması temel yaklaşımdır.",
      },
    ],
    pratik_notlar: {
      ortak: [
        "KOAH tanısı spirometri ile doğrulanır; 40 yaş üstü sigara/biyokütle maruziyeti olan kronik öksürük-dispne hastalarında mutlaka akla gelmelidir.",
        "Her alevlenme akciğer fonksiyonunda ek kayba neden olur; idame tedavisinin kesintisiz sürdürülmesi alevlenmeleri önlemede kritiktir.",
        "Sigara bırakılmadan yalnızca inhaler tedaviyle hastalığın ilerleyişi tamamen durdurulamaz.",
      ],
      eczane: [
        "İleri yaş veya el-göz koordinasyonu kısıtlı KOAH hastalarında cihaz seçimi ve doğru nefes çekme tekniği her reçete yenilemesinde kısaca gözden geçirilmelidir.",
        "LAMA içeren inhalerlerin göze doğrudan temas etmemesine (özellikle nebülizatör maskesinde) dikkat edilmeli; dar açılı glokom ve prostat hiperplazisi öyküsü göz önünde bulundurulmalıdır.",
        "İdame inhalerlerin şikâyet azaldığında kesilmemesi gerektiği ve yıllık grip/pnömokok aşısı takibi hastaya hatırlatılmalıdır.",
      ],
      saha: [
        "Güncel GOLD yaklaşımında semptom yükü ve alevlenme öyküsüne göre ikili bronkodilatasyonun (LABA/LAMA) merkezi rolü ve İKS eklemesinde eozinofil eşiği temel bilimsel eksendir.",
        "Tek cihazda kombinasyon ve düşük inspiratuvar akım gerektiren cihaz profilleri, yaşlı KOAH hastalarında gerçek yaşam uyumunu doğrudan etkiler.",
        "Astım-KOAH ayrımında başlangıç yaşı, maruziyet öyküsü ve hava akımı kısıtlılığının geri dönüşlülüğü net biçimde ayrıştırılmalıdır.",
      ],
    },
  },
  {
    sira: 3,
    slug: "alerjik-rinit",
    ad: "Alerjik Rinit",
    durum: "yayinda",
    mekanizmaGorseliEkle: false,
    kisa_tanim:
      "Polen, ev tozu akarı, küf veya hayvan tüyü gibi alerjenlere karşı burun mukozasında gelişen IgE aracılı kronik inflamatuvar üst solunum yolu hastalığıdır.",
    fizyopatoloji_maddeleri: [
      "Alerjen maruziyeti mast hücrelerinden histamin ve lökotrien gibi mediyatörlerin hızlı salınımına yol açar (erken faz: hapşırık, kaşıntı, sulu akıntı).",
      "Saatler içinde eozinofil ve diğer inflamatuvar hücrelerin mukozaya göçüyle geç faz gelişir ve belirgin burun tıkanıklığı ortaya çıkar.",
      "Üst ve alt hava yolları tek bir bütün (“tek hava yolu, tek hastalık”) olduğu için kontrolsüz alerjik rinit astım kontrolünü zorlaştırır.",
    ],
    belirti_maddeleri: [
      "Peş peşe hapşırık nöbetleri",
      "Berrak, sulu burun akıntısı ve geniz akıntısı",
      "Burun tıkanıklığı",
      "Burun, damak ve gözlerde kaşıntı/sulanma (alerjik rinokonjonktivit)",
      "Kırmızı bayrak: Tek taraflı inatçı tıkanıklık, sık burun kanaması, şiddetli yüz ağrısı veya koku kaybının uzun sürmesi (KBB değerlendirmesi)",
    ],
    tedavi_secenekleri: [
      {
        ad: "İntranazal Kortikosteroidler (İNKS)",
        rol_etiketi: "En Etkin Birinci Basamak",
        aciklama:
          "Özellikle burun tıkanıklığı dahil tüm nazal semptomlarda en güçlü antiinflamatuvar kontrolü sağlar; düzenli günlük kullanım gerektirir.",
      },
      {
        ad: "İkinci Kuşak Oral Antihistaminikler",
        rol_etiketi: "Hızlı Semptom Kontrolü",
        aciklama:
          "Hapşırık, kaşıntı ve sulu akıntıda hızlı etki gösterir; birinci kuşağa kıyasla sedasyon ve antikolinerjik yan etkileri çok düşüktür.",
      },
      {
        ad: "İntranazal Antihistaminikler / İNKS Kombinasyonları",
        rol_etiketi: "Hızlı Başlangıçlı Nazal Kontrol",
        aciklama:
          "Doğrudan burun mukozasında dakikalar içinde etki başlar; orta-ağır olgularda İNKS ile kombine kullanımı ek semptom rahatlaması sağlar.",
      },
      {
        ad: "İzotonik Nazal Salin Yıkama",
        rol_etiketi: "Güvenli Destekleyici",
        aciklama:
          "Mukozadaki alerjenleri ve sekresyonları mekanik olarak uzaklaştırır; sprey uygulanmasından önce yapıldığında ilaç temasını artırır.",
      },
      {
        ad: "Topikal Nazal Dekonjestanlar",
        rol_etiketi: "Yalnız Kısa Süreli Kurtarıcı",
        aciklama:
          "Şiddetli tıkanıklıkta kısa süreli rahatlama sağlar; 3–5 günden uzun kullanımı rebound tıkanıklığa (rinitis medikamentoza) yol açar.",
      },
    ],
    pratik_notlar: {
      ortak: [
        "İntranazal steroidlerin tam etkisi ilk gün değil, düzenli kullanımın 1–2 haftası içinde maksimuma ulaşır.",
        "Birinci kuşak sedatif antihistaminikler uyku hali, dikkat dağınıklığı ve iş/okul performans düşüşü nedeniyle rutin alerjik rinit tedavisinde önerilmez.",
        "Alerjik rinit hastalarının önemli bir bölümünde eşlik eden astım semptomları (öksürük, hışıltı) bulunabilir.",
      ],
      eczane: [
        "Burun spreyi burun orta bölmesine (septum) değil, dış duvara (göz dış köşesi hizasına) doğru yönlendirilerek sıkılmalıdır; böylece mukozal tahriş ve burun kanaması riski azalır.",
        "Topikal dekonjestan spreylerde 3–5 gün üst sınırı hastaya net biçimde vurgulanmalı; uzun süreli kullanımda gelişen bağımlılık benzeri tıkanıklık anlatılmalıdır.",
        "Sprey öncesi izotonik salin ile nazal temizlik önermek hem konforu hem de intranazal tedavi etkinliğini artırır.",
      ],
      saha: [
        "“Tek hava yolu” yaklaşımı, alerjik rinit ve astım yönetimini birlikte ele alan bilimsel görüşmelerde güçlü bir çerçeve sunar.",
        "İkinci kuşak non-sedatif antihistaminikler ile intranazal kortikosteroidlerin semptom profiline göre (tıkanıklık ağırlıklı vs. kaşıntı/hapşırık ağırlıklı) konumlandırılması netleştirilmelidir.",
      ],
    },
  },
  {
    sira: 4,
    slug: "akut-bronsit",
    ad: "Akut Bronşit",
    durum: "yayinda",
    mekanizmaGorseliEkle: false,
    kisa_tanim:
      "Çoğunlukla viral enfeksiyonlara bağlı olarak büyük ve orta çaplı bronş mukozasında gelişen, genellikle 1–3 hafta süren kendi kendini sınırlayan akut öksürük tablosudur.",
    fizyopatoloji_maddeleri: [
      "Olguların %90’ından fazlasında etken solunum yolu virüsleridir (rinovirüs, influenza, koronavirüs, RSV, parainfluenza).",
      "Bronş epitelinde geçici hasar, mukozal ödem ve mukus artışı öksürük reseptörlerini duyarlılaştırır.",
      "Balgamın sarı veya yeşil renk alması tek başına bakteriyel enfeksiyon göstergesi değildir; nötrofil peroksidaz enzimine bağlı olarak viral bronşitte de sık görülür.",
    ],
    belirti_maddeleri: [
      "Önce kuru başlayıp günler içinde balgamlı hâle gelebilen öksürük (genellikle 10–21 gün)",
      "Hafif göğüs yanması veya öksürükle göğüs kaslarında ağrı",
      "Üst solunum yolu yakınmaları (burun akıntısı, boğaz ağrısı, hafif halsizlik)",
      "Kırmızı bayrak: 38°C üzeri inatçı ateş, hızlı solunum/nefes darlığı, kanlı balgam, 3 haftayı aşan öksürük veya ileri yaş/komorbidite (pnömoni dışlanmalı)",
    ],
    tedavi_secenekleri: [
      {
        ad: "Destekleyici ve Semptomatik Yaklaşım",
        rol_etiketi: "Temel Yaklaşım",
        aciklama:
          "Yeterli sıvı alımı, ortam nemlendirmesi, dinlenme ve sigara dumanından kaçınma iyileşme sürecinin temelidir.",
      },
      {
        ad: "Analjezik / Antipiretikler",
        rol_etiketi: "Ateş ve Ağrı Kontrolü",
        aciklama:
          "Eşlik eden hafif ateş, kırgınlık veya öksürüğe bağlı göğüs duvarı ağrısında semptomatik konfor sağlar.",
      },
      {
        ad: "Mukolitik / Ekspektoranlar ve Seçili Antitussifler",
        rol_etiketi: "Seçili Semptomatik Destek",
        aciklama:
          "Yoğun balgamda mukus klirensine yardımcı destekleyici ajanlar veya gece uykusunu bozan kuru öksürükte kısa süreli antitussifler hasta profiline göre değerlendirilir.",
      },
      {
        ad: "Antibiyotikler",
        rol_etiketi: "Rutin Önerilmez",
        aciklama:
          "Sağlıklı erişkinde komplike olmayan akut bronşit çoğunlukla viral olduğu için rutin antibiyotik kullanımı iyileşmeyi belirgin hızlandırmaz ve direnç/yan etki riskini artırır.",
      },
    ],
    pratik_notlar: {
      ortak: [
        "Akut bronşitte öksürüğün 2–3 haftaya kadar uzayabilmesi normal iyileşme sürecidir; bu beklentinin hastayla paylaşılması gereksiz antibiyotik talebini azaltır.",
        "Pnömoni bulguları (yüksek ateş, taşipne, taşikardi, belirgin genel durum bozukluğu) varsa akut bronşit gibi izlenmez; hekim muayenesi gerekir.",
      ],
      eczane: [
        "“Balgamım sarı-yeşil oldu, antibiyotik gerekir mi?” sorusunda balgam renginin tek başına bakteriyel kanıt olmadığı, ancak ateş veya nefes darlığı eşlik ediyorsa hekim değerlendirmesi gerektiği açıklanmalıdır.",
        "Balgamlı öksürükte öksürük baskılayıcı (antitussif) ile mukolitik/ekspektoranların birlikte rastgele kullanımı sekresyon birikimine yol açabileceğinden uygun seçim yapılmalıdır.",
        "Sigara içenlerde bu dönem sigarayı bırakmak için en yüksek motivasyon penceresidir.",
      ],
      saha: [
        "Akılcı antibiyotik kullanımı ve pnömoni-bronşit ayırıcı kırmızı bayrakları, birinci basamak ve eczane eğitimlerinde en yüksek klinik değeri taşıyan başlıklardır.",
        "İnhale bronkodilatörler rutin akut bronşitte değil, altta yatan astım/KOAH veya belirgin bronkospazm bulgusu olan seçili hastalarda anlamlıdır.",
      ],
    },
  },
  {
    sira: 5,
    slug: "toplum-kokenli-pnomoni",
    ad: "Toplum Kökenli Pnömoni",
    durum: "yayinda",
    mekanizmaGorseliEkle: false,
    kisa_tanim:
      "Hastane dışı ortamda edinilen bakteri, virüs veya atipik patojenlerin akciğer parankimi ve alveollerde oluşturduğu, mutlaka hekim tanısı ve takibi gerektiren akut alt solunum yolu enfeksiyonudur.",
    fizyopatoloji_maddeleri: [
      "Solunum savunma bariyerlerini aşan patojenler alveollere ulaşarak yoğun inflamatuvar yanıt başlatır.",
      "Alveol boşlukları sıvı, fibrin ve lökositlerden oluşan eksüda ile dolar (konsolidasyon).",
      "Sıvı dolan alveollerde gaz değişimi bozulur; hipoksemi, hızlı solunum ve sistemik enfeksiyon bulguları ortaya çıkar.",
    ],
    belirti_maddeleri: [
      "Yüksek ateş, üşüme ve titreme",
      "Balgamlı veya kuru öksürük",
      "Nefes darlığı ve hızlı solunum (taşipne)",
      "Derin nefes almakla artan yan/göğüs ağrısı (plöritik ağrı)",
      "Kırmızı bayrak: 65 yaş üstü ani bilinç bulanıklığı, tansiyon düşüklüğü, ciddi halsizlik, solunum sıkıntısı veya oksijen satürasyonu düşüklüğü (acil başvuru)",
    ],
    tedavi_secenekleri: [
      {
        ad: "Ampirik Antibakteriyel Tedavi (Hekim Reçetesi)",
        rol_etiketi: "Temel Nedene Yönelik Tedavi",
        aciklama:
          "Hastanın yaşı, eşlik eden hastalıkları ve ağırlık skoruna göre hekim tarafından seçilen beta-laktam, makrolid veya solunum florokinolonu gibi antibiyotik sınıflarını içerir.",
      },
      {
        ad: "Antiviral Tedavi (Seçili Viral Etkenlerde)",
        rol_etiketi: "Erken Dönem Hedefli",
        aciklama:
          "İnfluenza veya uygun risk grubundaki viral pnömoni olgularında hekim kararıyla erken dönemde başlanır.",
      },
      {
        ad: "Destekleyici Tedavi ve Oksijenizasyon",
        rol_etiketi: "Klinik İzlem",
        aciklama:
          "Hidrasyon, ateş/ağrı kontrolü ve hipoksemi gelişen olgularda hastane koşullarında oksijen desteği sağlanır.",
      },
      {
        ad: "Koruyucu Aşılama",
        rol_etiketi: "Birincil Korunma",
        aciklama:
          "65 yaş üstü bireyler ve kronik akciğer, kalp, diyabet gibi risk gruplarında pnömokok ve yıllık influenza aşıları ağır pnömoni ve hastane yatış riskini anlamlı azaltır.",
      },
    ],
    pratik_notlar: {
      ortak: [
        "Pnömoni eczanede veya kendi kendine semptomatik ilaçlarla geçiştirilecek bir tablo değildir; geciken tanı özellikle yaşlılarda hayati risk oluşturur.",
        "Yaşlı hastalarda ateş belirgin olmayabilir; ani bilinç bulanıklığı, düşme veya iştahsızlık pnömoninin ilk işareti olabilir.",
      ],
      eczane: [
        "Yüksek ateş + nefes darlığı + yan ağrısı tarifleyen hasta gecikmeden hekime veya acil servise yönlendirilmelidir.",
        "Reçete edilen antibiyotiğin belirtiler 2–3 günde hafiflese bile hekimin belirlediği tam süre ve doz aralığında tamamlanması gerektiği anlatılmalıdır.",
        "İlaç-gıda ve ilaç-ilaç etkileşimleri (örneğin makrolidler veya kalsiyum/demir/antiasit ile şelasyon yapan kinolon/tetrasiklin grupları) teslim anında kontrol edilmelidir.",
      ],
      saha: [
        "Pnömonide erken tanı, risk gruplarında aşılama farkındalığı ve yaşlı hastalarda atipik prezentasyon (deliryum/taşipne) hekim-eczacı iş birliğinde öne çıkar.",
        "KOAH’ta İKS içeren tedavilerde pnömoni risk-fayda dengesi bilimsel değerlendirmede mutlaka gözetilir.",
      ],
    },
  },
  {
    sira: 6,
    slug: "akut-rinosinuzit-usye",
    ad: "Akut Rinosinüzit ve ÜSYE",
    durum: "yayinda",
    mekanizmaGorseliEkle: false,
    kisa_tanim:
      "Burun boşluğu ve paranazal sinüs mukozasının çoğunlukla viral üst solunum yolu enfeksiyonu (soğuk algınlığı) ile başlayan akut inflamasyonudur.",
    fizyopatoloji_maddeleri: [
      "Viral enfeksiyon nazal ve sinüs mukozasında ödem oluşturarak sinüs ostiumlarını (drenaj kanallarını) daraltır.",
      "Sinüs içinde sekresyon birikmesi yüz dolgunluğu, baş ağrısı ve öne eğilmekle artan basınç hissine yol açar.",
      "Olguların büyük çoğunluğu 7–10 gün içinde kendiliğinden düzelir; yalnızca küçük bir grupta (%2–10) sekonder bakteriyel akut rinosinüzit gelişir.",
    ],
    belirti_maddeleri: [
      "Burun tıkanıklığı ve ön/arka burun akıntısı",
      "Yüzde basınç, dolgunluk veya öne eğilmekle artan ağrı",
      "Koku alma duyusunda geçici azalma",
      "Boğazda yanma ve geniz akıntısına bağlı öksürük",
      "Kırmızı bayrak: Göz çevresinde şişlik/kızarıklık, görme değişikliği, şiddetli tek taraflı baş ağrısı, ense sertliği veya 10 günü aşan ve/veya 5. günden sonra tekrar kötüleşen tablo (hekim değerlendirmesi)",
    ],
    tedavi_secenekleri: [
      {
        ad: "Nazal Salin İrrigasyonu (İzotonik / Hipertonik)",
        rol_etiketi: "Temel Mukozal Destek",
        aciklama:
          "Sinüs drenajını kolaylaştırır, mukosiliyer temizliği destekler ve her yaş grubunda güvenle uygulanabilir.",
      },
      {
        ad: "Analjezik / Antipiretikler",
        rol_etiketi: "Ağrı ve Ateş Kontrolü",
        aciklama:
          "Yüz ağrısı, baş ağrısı ve ateş kaynaklı rahatsızlığı azaltır.",
      },
      {
        ad: "İntranazal Kortikosteroidler",
        rol_etiketi: "Uzayan / Post-Viral Ödemde",
        aciklama:
          "5–10 günü aşan belirgin nazal ödem ve post-viral rinosinüzit yakınmalarında mukozal inflamasyonu azaltarak drenajı destekler.",
      },
      {
        ad: "Kısa Süreli Dekonjestanlar (Topikal / Seçili Oral)",
        rol_etiketi: "Kısa Süreli Tıkanıklık Kontrolü",
        aciklama:
          "Topikal spreyler en fazla 3–5 gün kullanılmalıdır; oral sempatomimetik dekonjestanlarda hipertansiyon, taşikardi ve tiroid/glokom öyküsü mutlaka sorgulanmalıdır.",
      },
      {
        ad: "Antibiyotikler (Yalnız Bakteriyel Kriterlerde)",
        rol_etiketi: "Seçili Hekim Kararı",
        aciklama:
          "10 günden uzun süren düzelmeyen belirtiler, yüksek ateşle ağır başlangıç veya ilk iyileşme sonrası yeniden kötüleşme (“çift kötüleşme”) durumunda hekim tarafından değerlendirilir.",
      },
    ],
    pratik_notlar: {
      ortak: [
        "Soğuk algınlığı ve akut viral rinosinüzit ilk 5–7 günde kendi kendini sınırlayan tablolardır; erken dönemde antibiyotik başlanması önerilmez.",
        "Kombine soğuk algınlığı preparatlarında aynı etkin maddenin (özellikle parasetamol/NSAİİ) çift doz alınma riskine dikkat edilmelidir.",
      ],
      eczane: [
        "Oral dekonjestan içeren kombine ürün vermeden önce hastanın tansiyon, kalp ritim ve prostat öyküsü mutlaka sorulmalıdır.",
        "Aynı anda hem kombine soğuk algınlığı ilacı hem ayrı ağrı kesici/ateş düşürücü kullanımında parasetamol günlük üst sınırının aşılma riski hastaya hatırlatılmalıdır.",
        "Göz kapağında şişlik, şiddetli alın/yanak ağrısı veya 10 günü geçen yakınmalarda hekime yönlendirme yapılmalıdır.",
      ],
      saha: [
        "Viral ÜSYE, post-viral rinosinüzit ve bakteriyel rinosinüzit arasındaki süre/gidiş ayrımı (5. gün çift kötüleşme ve 10. gün eşiği) akılcı tedavinin temel kriteridir.",
        "Mukozal ödemin nazal salin ve uygun olgularda intranazal steroidle yönetimi, gereksiz antibiyotik yükünü azaltır.",
      ],
    },
  },
  {
    sira: 7,
    slug: "oksuruk-yaklasimi",
    ad: "Öksürük Yaklaşımı (Akut / Kronik)",
    durum: "yayinda",
    mekanizmaGorseliEkle: false,
    kisa_tanim:
      "Öksürük başlı başına bir hastalık değil, hava yollarını koruyan bir reflekstir; süresine göre akut (<3 hafta), subakut (3–8 hafta) ve kronik (>8 hafta) olarak sınıflandırılır.",
    fizyopatoloji_maddeleri: [
      "Mekanik (sekresyon, yabancı cisim), kimyasal (sigara, asit reflü) veya inflamatuvar uyarılar hava yolu öksürük reseptörlerini harekete geçirir.",
      "Akut öksürüğün en sık nedeni viral üst/alt solunum yolu enfeksiyonlarıdır; subakut öksürükte enfeksiyon sonrası hava yolu aşırı duyarlılığı öne çıkar.",
      "Kronik öksürüğün (>8 hafta) en sık üç nedeni üst hava yolu öksürük sendromu (geniz akıntısı), astım/öksürük varyant astım ve gastroözofageal reflü hastalığıdır.",
      "İlaç kaynaklı kronik kuru öksürükte özellikle ACE inhibitörleri (bradikinin birikimine bağlı) mutlaka sorgulanmalıdır.",
    ],
    belirti_maddeleri: [
      "Kuru (non-prodüktif) veya balgamlı (prodüktif) öksürük karakteri",
      "Gece artışı veya eforla tetiklenme (astım / reflü ipucu)",
      "Boğaz temizleme ihtiyacı ve geniz akıntısı hissi",
      "Kırmızı bayrak: Kanlı balgam (hemoptizi), açıklanamayan kilo kaybı, gece terlemesi, nefes darlığı, ses kısıklığının uzaması veya 8 haftayı aşan öksürük (hekim incelemesi şart)",
    ],
    tedavi_secenekleri: [
      {
        ad: "Nedene Yönelik Değerlendirme",
        rol_etiketi: "Öncelikli Adım",
        aciklama:
          "Öksürüğü körlemesine bastırmak yerine süresini, balgam varlığını, kullanılan ilaçları (ACE inhibitörü) ve eşlik eden uyarıcı bulguları sorgulamak esastır.",
      },
      {
        ad: "Mukolitik / Ekspektoran Ajanlar",
        rol_etiketi: "Balgamlı Öksürükte",
        aciklama:
          "Koyu mukusun viskozitesini azaltarak veya mukosiliyer taşınmayı destekleyerek sekresyonun atılımını kolaylaştırır.",
      },
      {
        ad: "Antitussif Ajanlar",
        rol_etiketi: "Yalnız Kuru ve Yıpratıcı Öksürükte",
        aciklama:
          "Balgam bulunmayan, uyku ve günlük yaşamı ciddi bozan kuru öksürükte kısa süreli semptomatik rahatlama için değerlendirilir; balgamlı öksürükte sekresyon birikimi nedeniyle uygun değildir.",
      },
      {
        ad: "Demülsanlar (Boğaz Yumuşatıcılar) ve Hidrasyon",
        rol_etiketi: "Güvenli İlk Destek",
        aciklama:
          "Boğaz mukozasını yatıştırarak tahriş kaynaklı öksürük refleksini azaltır; bol ılık sıvı alımı mukusu inceltir (1 yaş altı bebeklerde bal kesinlikle verilmez).",
      },
    ],
    pratik_notlar: {
      ortak: [
        "Öksürük şurubu seçmeden önce sorulması gereken 4 temel soru: Ne kadar süredir var? Kuru mu balgamlı mı? Eşlik eden ateş/nefes darlığı/kan var mı? Düzenli kullandığı tansiyon ilacı (ACE inhibitörü) var mı?",
        "8 haftayı geçen öksürükte semptomatik ürünlerle oyalanılmamalı; hekim muayenesi ve gerekirse akciğer grafisi/spirometri planlanmalıdır.",
      ],
      eczane: [
        "Yeni başlanmış veya uzun süredir kullanılan bir ACE inhibitörü (örneğin -pril grubu tansiyon ilacı) gıcık tarzı kronik kuru öksürük yapabilir; hasta ilacı kendi kesmeden hekimine yönlendirilmelidir.",
        "Balgamlı öksürüğü olan hastaya öksürük kesici (antitussif) önerilmez; yeterli su tüketimi ve gerekirse mukolitik destek ön plandadır.",
        "Küçük çocuklarda kombine öksürük/soğuk algınlığı şuruplarında yaş sınırı ve güvenli doz kurallarına titizlikle uyulmalıdır.",
      ],
      saha: [
        "Öksürüğü tek semptom yerine süre (akut/subakut/kronik) ve mekanizma (kuru/prodüktif, üst/alt hava yolu) ekseninde sınıflandırmak hem eczacı hem hekim görüşmelerinde yüksek güven oluşturur.",
        "Öksürük varyant astım ve postnazal akıntı gibi sık gözden kaçan nedenlerin ayrımı, doğru tedavi sınıfına yönlendirmeyi hızlandırır.",
      ],
    },
  },
];

const SORULAR = [
  {
    sira: 1,
    hastalikSlug: "astim",
    soru_metni: "İnhale kortikosteroid (İKS) kullanan bir hastaya her doz sonrasında verilmesi gereken en temel eczane danışmanlık uyarısı hangisidir?",
    secenekler: [
      "Ağzı su ile çalkalayıp tükürmek (yutmamak)",
      "İlacı çektikten sonra en az 1 saat su içmemek",
      "İlacı yalnızca nefes darlığı başladığında kullanmak",
      "Her kullanımdan sonra topikal nazal dekonjestan sıkmak",
    ],
    dogru_index: 0,
    aciklama: "İKS sonrası ağzın suyla çalkalanıp tükürülmesi orofarinkste ilaç birikimini azaltarak ses kısıklığı ve oral kandidiyazis riskini belirgin biçimde düşürür.",
  },
  {
    sira: 2,
    hastalikSlug: "astim",
    soru_metni: "Eczaneye sık sık yalnızca kısa etkili beta-2 agonist (SABA) rahatlatıcı inhaler yenilemek için başvuran bir astım hastasında öncelikli değerlendirme ne olmalıdır?",
    secenekler: [
      "Astım kontrolünün yetersiz ve ağır atak riskinin yüksek olabileceği düşünülerek hekime yönlendirilmelidir",
      "SABA tek başına yeterli olduğu için kontrol edici tedaviye gerek yoktur",
      "SABA dozu iki katına çıkarılmalıdır",
      "Antibiyotik başlanması önerilmelidir",
    ],
    dogru_index: 0,
    aciklama: "Sık SABA ihtiyacı altta yatan hava yolu inflamasyonunun kontrolsüz olduğunu ve ciddi alevlenme riskini gösterir; güncel kılavuzlar İKS temelli kontrol değerlendirmesi önerir.",
  },
  {
    sira: 3,
    hastalikSlug: "koah",
    soru_metni: "KOAH’ın doğal seyrini ve akciğer fonksiyon kaybının hızını yavaşlatmada kanıt düzeyi en yüksek müdahale hangisidir?",
    secenekler: [
      "Sigaranın ve zararlı duman maruziyetinin tamamen bırakılması",
      "Yalnızca kısa etkili bronkodilatör kullanımı",
      "Her kış rutin koruyucu antibiyotik kürü",
      "Sadece mukolitik şurup kullanımı",
    ],
    dogru_index: 0,
    aciklama: "İnhale bronkodilatörler semptomları ve alevlenmeleri azaltır; ancak sigaranın bırakılması KOAH’ta akciğer fonksiyon kaybının hızını yavaşlatan en güçlü müdahaledir.",
  },
  {
    sira: 4,
    hastalikSlug: "koah",
    soru_metni: "KOAH ve astım arasındaki temel fizyopatolojik fark aşağıdakilerden hangisidir?",
    secenekler: [
      "KOAH’ta hava akımı kısıtlılığı kalıcı ve tam geri dönüşümsüzdür; astımda ise genellikle değişken ve geri dönüşümlüdür",
      "Astımda inflamasyon bulunmaz, yalnızca KOAH’ta görülür",
      "KOAH yalnızca çocukluk çağında başlar",
      "Her iki hastalıkta da alveol duvar yıkımı standart bulgudur",
    ],
    dogru_index: 0,
    aciklama: "Astımda hava akımı kısıtlılığı zamanla değişir ve genellikle geri döner; KOAH’ta ise bronkodilatör sonrası kalıcı hava akımı kısıtlılığı bulunur.",
  },
  {
    sira: 5,
    hastalikSlug: "alerjik-rinit",
    soru_metni: "İntranazal kortikosteroid burun spreyi kullanan bir hastaya spreyin yönü ve etki başlangıcı hakkında hangi bilgi verilmelidir?",
    secenekler: [
      "Sprey burun orta bölmesine değil dış duvara yönlendirilmeli; tam etki düzenli kullanımda 1–2 haftada oturur",
      "Doğrudan burun orta kıkırdağına sıkılmalı ve tek dozda kalıcı etki beklenmelidir",
      "Yalnızca hapşırık olduğunda 2 gün kullanılıp bırakılmalıdır",
      "En fazla 3 gün kullanılmalıdır, yoksa bağımlılık yapar",
    ],
    dogru_index: 0,
    aciklama: "Dış duvara doğru uygulama septum tahrişi ve kanama riskini azaltır; intranazal steroidler düzenli kullanımda maksimum antiinflamatuvar etkinliğe ulaşır.",
  },
  {
    sira: 6,
    hastalikSlug: "alerjik-rinit",
    soru_metni: "Topikal nazal dekonjestan spreylerin 3–5 günden uzun süre kesintisiz kullanılması hangi soruna yol açar?",
    secenekler: [
      "Rebound burun tıkanıklığı (rinitis medikamentoza)",
      "Akut bronkospazm atağı",
      "Alveol duvarlarında kalıcı amfizem",
      "Oral kandidiyazis",
    ],
    dogru_index: 0,
    aciklama: "Uzun süreli topikal alfa-agonist dekonjestan kullanımı mukozal reseptör duyarsızlaşması ve şiddetli geri tepme tıkanıklığına (rinitis medikamentoza) neden olur.",
  },
  {
    sira: 7,
    hastalikSlug: "akut-bronsit",
    soru_metni: "Sağlıklı bir erişkinde 6 gündür süren, yüksek ateşi ve nefes darlığı olmayan sarı-yeşil balgamlı öksürükte en doğru yaklaşım hangisidir?",
    secenekler: [
      "Balgam rengi tek başına bakteriyel kanıt değildir; destekleyici bakım önerilir ve uyarıcı bulgular açısından bilgilendirilir",
      "Sarı-yeşil balgam kesin bakteriyel pnömoni kanıtı olduğu için hemen antibiyotik başlanmalıdır",
      "Balgamı kesmek için yüksek doz antitussif verilmelidir",
      "İnhale kortikosteroid tek başına başlatılmalıdır",
    ],
    dogru_index: 0,
    aciklama: "Akut bronşitlerin %90’ından fazlası viraldir; sarı-yeşil balgam viral enfeksiyonlarda da sık görülür ve tek başına antibiyotik endikasyonu oluşturmaz.",
  },
  {
    sira: 8,
    hastalikSlug: "toplum-kokenli-pnomoni",
    soru_metni: "Aşağıdaki bulgulardan hangisi alt solunum yolu yakınması olan bir hastada acil hekim değerlendirmesi gerektiren kırmızı bayraklardan biridir?",
    secenekler: [
      "Yüksek ateşle birlikte nefes darlığı, plöritik yan ağrısı veya yaşlı hastada yeni gelişen bilinç bulanıklığı",
      "2 gündür süren hafif berrak burun akıntısı",
      "Yalnızca polen mevsiminde sabah hapşırığı",
      "Ilık su içince geçen hafif boğaz kuruluğu",
    ],
    dogru_index: 0,
    aciklama: "Taşipne/nefes darlığı, plöritik göğüs ağrısı, yüksek ateş ve yaşlılarda ani konfüzyon toplum kökenli pnömonide acil değerlendirme gerektiren kritik işaretlerdir.",
  },
  {
    sira: 9,
    hastalikSlug: "oksuruk-yaklasimi",
    soru_metni: "Balgamsız, gıcık tarzında ve 2 aydır süren kronik kuru öksürükle başvuran hipertansiyon hastasında eczanede mutlaka sorgulanması gereken ilaç grubu hangisidir?",
    secenekler: [
      "ACE inhibitörleri",
      "İzotonik nazal salin spreyler",
      "Topikal antifungaller",
      "D vitamini takviyeleri",
    ],
    dogru_index: 0,
    aciklama: "ACE inhibitörleri bradikinin yıkımını azaltarak inatçı, gıcık tarzı kronik kuru öksürüğe yol açabilir; hasta ilacını kendi bırakmadan hekimine yönlendirilmelidir.",
  },
  {
    sira: 10,
    hastalikSlug: null,
    soru_metni: "Solunum sisteminde oksijenin kana geçip karbondioksitin dışarı atıldığı asıl gaz değişimi hangi anatomik yapıda gerçekleşir?",
    secenekler: [
      "Alveoller",
      "Trakea",
      "Larinks",
      "Paranazal sinüsler",
    ],
    dogru_index: 0,
    aciklama: "Alveollerin ince epitel duvarı ve çevresindeki yoğun kılcal damar ağı, oksijen ve karbondioksitin difüzyonla yer değiştirdiği asıl solunum yüzeyidir.",
  },
];

async function calistir() {
  // Varsa mevcut solunum-sistemi görsellerini koru, eski sesleri temizleyip kayıtları yenile.
  const { data: mevcut } = await db
    .from("kutuphane_sistemler")
    .select("sistem_id, anatomi_gorsel_yolu, ozet_ses_yolu")
    .eq("slug", SOLUNUM_SISTEMI.slug)
    .maybeSingle();

  const eskiSesler = [];
  let anatomiYolu = mevcut?.anatomi_gorsel_yolu ?? null;
  let alveolYolu = null;
  let mekanizmaYolu = null;

  if (mevcut?.sistem_id) {
    if (mevcut.ozet_ses_yolu) eskiSesler.push(mevcut.ozet_ses_yolu);
    const [{ data: eskiNoktalar }, { data: eskiHastaliklar }] = await Promise.all([
      db.from("kutuphane_anatomi_noktalari").select("ses_yolu, yakin_plan_gorsel_yolu").eq("sistem_id", mevcut.sistem_id),
      db.from("kutuphane_hastaliklar").select("mekanizma_gorsel_yolu, hastalik_ses_yolu, tedavi_ses_yolu").eq("sistem_id", mevcut.sistem_id),
    ]);
    for (const n of eskiNoktalar ?? []) {
      if (n.ses_yolu) eskiSesler.push(n.ses_yolu);
      if (!alveolYolu && n.yakin_plan_gorsel_yolu) alveolYolu = n.yakin_plan_gorsel_yolu;
    }
    for (const h of eskiHastaliklar ?? []) {
      if (h.hastalik_ses_yolu) eskiSesler.push(h.hastalik_ses_yolu);
      if (h.tedavi_ses_yolu) eskiSesler.push(h.tedavi_ses_yolu);
      if (!mekanizmaYolu && h.mekanizma_gorsel_yolu) mekanizmaYolu = h.mekanizma_gorsel_yolu;
    }
  }

  console.log("1/4 Görseller kontrol ediliyor / Bunny CDN'e yükleniyor...");
  if (!anatomiYolu) anatomiYolu = await gorselYukle(ANATOMI_GORSEL, "solunum-sistemi-anatomi");
  if (!alveolYolu && existsSync(ALVEOL_GORSEL)) {
    alveolYolu = await gorselYukle(ALVEOL_GORSEL, "solunum-sistemi-yakin");
  }
  if (!mekanizmaYolu && existsSync(MEKANIZMA_GORSEL)) {
    mekanizmaYolu = await gorselYukle(MEKANIZMA_GORSEL, "solunum-sistemi-mekanizma");
  }
  console.log("  ✓ Ana anatomi:", anatomiYolu);
  if (alveolYolu) console.log("  ✓ Alveol yakın plan:", alveolYolu);
  if (mekanizmaYolu) console.log("  ✓ Hava yolu mekanizma:", mekanizmaYolu);

  console.log("2/4 Sistem özeti Mia ile seslendiriliyor ve kaydediliyor...");
  const ozetSesYolu = await miaSesUretVeYukle(
    `${SOLUNUM_SISTEMI.ad}. ${SOLUNUM_SISTEMI.ozet_metin}`,
    "solunum-sistemi-ozet",
    "Sistem Özeti"
  );

  if (mevcut?.sistem_id) {
    await db.from("kutuphane_sistemler").delete().eq("sistem_id", mevcut.sistem_id);
  }

  const { data: sistem, error: sistemErr } = await db
    .from("kutuphane_sistemler")
    .insert({
      ...SOLUNUM_SISTEMI,
      anatomi_gorsel_yolu: anatomiYolu,
      ozet_ses_yolu: ozetSesYolu,
    })
    .select("sistem_id")
    .single();
  if (sistemErr || !sistem) throw new Error(`Sistem eklenemedi: ${sistemErr?.message}`);
  const sistemId = sistem.sistem_id;

  console.log("3/4 9 anatomi noktası Mia ile seslendiriliyor ve kaydediliyor...");
  for (const n of NOKTALAR) {
    const sesYolu = await miaSesUretVeYukle(
      `${n.etiket}. ${n.aciklama}`,
      "solunum-sistemi-nokta",
      `Nokta ${n.sira}: ${n.etiket}`
    );
    const { error } = await db.from("kutuphane_anatomi_noktalari").insert({
      sistem_id: sistemId,
      etiket: n.etiket,
      alt_etiket: n.alt_etiket,
      x_orani: n.x_orani,
      y_orani: n.y_orani,
      etiket_tarafi: n.etiket_tarafi,
      aciklama: n.aciklama,
      ses_yolu: sesYolu,
      yakin_plan_gorsel_yolu: n.yakinPlanVar ? alveolYolu : null,
      sira: n.sira,
    });
    if (error) throw new Error(`Nokta eklenemedi (${n.etiket}): ${error.message}`);
  }

  console.log("4/4 7 hastalık + tedavi Mia ile seslendiriliyor ve 10 soru kaydediliyor...");
  const hastalikIdHaritasi = new Map();
  for (const h of HASTALIKLAR) {
    const hastalikMetni = `${h.ad}. ${h.kisa_tanim} Temel Fizyopatoloji: ${h.fizyopatoloji_maddeleri.join(" ")} Başlıca Belirtiler: ${h.belirti_maddeleri.join(". ")}.`;
    const tedaviMetni = `${h.ad} temel tedavi seçenekleri. ${h.tedavi_secenekleri
      .map((t) => `${t.ad}, ${t.rol_etiketi}: ${t.aciklama}`)
      .join(" ")}`;

    const hastalikSesYolu = await miaSesUretVeYukle(
      hastalikMetni,
      "solunum-sistemi-hastalik",
      `Hastalık: ${h.ad}`
    );
    const tedaviSesYolu = await miaSesUretVeYukle(
      tedaviMetni,
      "solunum-sistemi-tedavi",
      `Tedavi: ${h.ad}`
    );

    const { data: hKayit, error: hErr } = await db
      .from("kutuphane_hastaliklar")
      .insert({
        sistem_id: sistemId,
        slug: h.slug,
        ad: h.ad,
        kisa_tanim: h.kisa_tanim,
        sira: h.sira,
        durum: h.durum,
        fizyopatoloji_maddeleri: h.fizyopatoloji_maddeleri,
        belirti_maddeleri: h.belirti_maddeleri,
        tedavi_secenekleri: h.tedavi_secenekleri,
        pratik_notlar: h.pratik_notlar,
        mekanizma_gorsel_yolu: h.mekanizmaGorseliEkle ? mekanizmaYolu : null,
        mekanizma_kaynak_atfi: h.mekanizmaGorseliEkle && mekanizmaYolu
          ? "Blausen Medical Gallery (CC BY 3.0) · Türkçe etiketleme: Cogniti"
          : null,
        hastalik_ses_yolu: hastalikSesYolu,
        tedavi_ses_yolu: tedaviSesYolu,
      })
      .select("hastalik_id")
      .single();
    if (hErr || !hKayit) throw new Error(`Hastalık eklenemedi (${h.ad}): ${hErr?.message}`);
    hastalikIdHaritasi.set(h.slug, hKayit.hastalik_id);
  }

  for (const s of SORULAR) {
    const { error: sErr } = await db.from("kutuphane_sorular").insert({
      sistem_id: sistemId,
      hastalik_id: s.hastalikSlug ? hastalikIdHaritasi.get(s.hastalikSlug) ?? null : null,
      soru_metni: s.soru_metni,
      secenekler: s.secenekler,
      dogru_index: s.dogru_index,
      aciklama: s.aciklama,
      sira: s.sira,
    });
    if (sErr) throw new Error(`Soru eklenemedi (${s.sira}): ${sErr.message}`);
  }

  for (const eskiYol of eskiSesler) {
    await bunnySil(eskiYol);
  }

  console.log("\nTAMAMLANDI: Solunum Sistemi (9 nokta, 7 hastalık, 10 soru, 24 Mia MP3) güncellendi ve yayına alındı.");
}

calistir().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
