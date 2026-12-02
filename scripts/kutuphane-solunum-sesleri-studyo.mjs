// Solunum Sistemi kalan 23 stüdyo Mia ses kaydını (1 sistem özeti + 9 anatomi noktası +
// 6 hastalık anlatımı + 7 tedavi seçenekleri) onaylanan stüdyo standardıyla üretir ve günceller.
//
// Kurallar:
// - Ekran metinlerine HİÇ dokunmaz (yalnız ses yolu kolonlarını günceller).
// - Onaylanan "akut-rinosinuzit-usye" hastalık sesine dokunmaz.
// - Eski Bunny MP3 dosyalarını silmez.
// - Tüm bölüm WAV'larını /tmp/cogniti-mia-cache altında saklar.
// - Onaylı "Temel Fizyopatoloji.", "Başlıca Belirtiler.", "Kırmızı bayrak." başlıkları önbellekten birebir gelir.
//
// Çalıştırma: node --env-file=.env.local scripts/kutuphane-solunum-sesleri-studyo.mjs

import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { miaStudyoMp3Uret } from "./lib/miaStudyo.mjs";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY?.trim();
const BUNNY_ZONE = process.env.BUNNY_LEARNING_STORAGE_ZONE;
const BUNNY_KEY = process.env.BUNNY_LEARNING_STORAGE_ACCESS_KEY;
const BUNNY_HOST = process.env.BUNNY_LEARNING_STORAGE_HOST || "storage.bunnycdn.com";

if (!SUPABASE_URL || !SERVICE_KEY || !ELEVEN_KEY || !BUNNY_ZONE || !BUNNY_KEY) {
  throw new Error("Gerekli .env.local ortam değişkenleri eksik.");
}

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function bunnyYukle(dosyaYolu, bytes) {
  const checksum = createHash("sha256").update(bytes).digest("hex");
  const kodlu = dosyaYolu.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`https://${BUNNY_HOST}/${encodeURIComponent(BUNNY_ZONE)}/${kodlu}`, {
    method: "PUT",
    headers: { AccessKey: BUNNY_KEY, "Content-Type": "audio/mpeg", Checksum: checksum },
    body: Buffer.from(bytes),
  });
  if (!res.ok) throw new Error(`Bunny yükleme hatası (${res.status}): ${dosyaYolu}`);
}

const BASLIK_FIZYO = { metin: "Temel Fizyopatoloji.", baslikMi: true, sonraEsSn: 0.95 };
const BASLIK_BELIRTI = { metin: "Başlıca Belirtiler.", baslikMi: true, sonraEsSn: 0.95 };
const BASLIK_KIRMIZI = {
  metin: "Kırmızı bayrak.",
  baslikMi: true,
  baslikBaglam: "Başlıca Belirtiler.",
  sonraEsSn: 0.9,
};

function tedaviBolumleriOlustur(hastalikBaslik, maddeler) {
  const sonuc = [
    { metin: `${hastalikBaslik}. Temel Tedavi Seçenekleri.`, baslikMi: true, sonraEsSn: 0.9 },
  ];
  for (let i = 0; i < maddeler.length; i++) {
    const m = maddeler[i];
    const sonMu = i === maddeler.length - 1;
    sonuc.push({ metin: `${m.baslik}.`, baslikMi: true, sonraEsSn: 0.65 });
    sonuc.push({ metin: m.metin, sonraEsSn: sonMu ? 0 : 0.85 });
  }
  return sonuc;
}

// -----------------------------------------------------------------------------
// 1) SİSTEM ÖZETİ (1 kayıt)
// -----------------------------------------------------------------------------
const SISTEM_OZET_BOLUMLERI = [
  { metin: "Solunum Sistemi.", baslikMi: true, sonraEsSn: 0.85 },
  {
    metin:
      "Solunum sistemi, dış ortamdan alınan oksijeni kana ulaştıran ve metabolizma sonucu oluşan karbondioksiti vücuttan uzaklaştıran hayati sistemdir. Anatomik olarak burun boşluğu, sinüsler, farinks ve larinksten oluşan üst solunum yollarıyla; trakea, bronşlar, bronşiyoller ve alveollerden oluşan alt solunum yolları olarak ikiye ayrılır.",
    sonraEsSn: 0.65,
  },
  {
    metin:
      "Soluk alma sürecinde diyafram ve kaburgalar arası kaslar göğüs kafesini genişleterek havanın akciğerlere çekilmesini sağlar. Hava yolu mukozasındaki mukosiliyer temizlik sistemi ise partikül ve mikroorganizmalara karşı ilk savunma hattını oluşturur.",
    sonraEsSn: 0,
  },
];

// -----------------------------------------------------------------------------
// 2) ANATOMİ NOKTALARI (9 kayıt — sira 1..9)
// -----------------------------------------------------------------------------
const NOKTA_SENARYOLARI = {
  1: [
    { metin: "Burun Boşluğu ve Sinüsler.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Solunan havanın ilk giriş kapısıdır. Burun mukozası ve konkalar havayı ısıtır, nemlendirir ve iri partikülleri filtreler. Paranazal sinüsler (maksiller, frontal, etmoid ve sfenoid sinüsler) burun boşluğuna açılan hava dolu boşluklardır. Alerjik rinit ve akut rinosinüzitte mukozal ödem, akıntı ve sinüs drenaj bozukluğu doğrudan bu bölgede gelişir; burun içi spreylerin doğru açı ve teknikle uygulanması klinik yanıtı belirler.",
      sonraEsSn: 0,
    },
  ],
  2: [
    { metin: "Farinks, yani Yutak.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Burun ve ağız boşluğunun arkasında yer alan kaslı geçittir; nazofarinks, orofarinks ve hipofarinks bölümlerinden oluşur. Üst solunum yolu enfeksiyonlarında ve geniz akıntısında tahriş olarak boğaz ağrısıyla öksürük refleksini tetikler. İnhale kortikosteroidlerin boğaz mukozasında birikmesi ses kısıklığı ve ağız içi mantar enfeksiyonuna yol açabildiğinden, kullanım sonrası ağzı suyla çalkalamak kritik önem taşır.",
      sonraEsSn: 0,
    },
  ],
  3: [
    { metin: "Larinks, yani Gırtlak.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Farinks ile trakea arasında bulunan kıkırdak yapıdır; ses tellerini barındırır ve epiglot sayesinde yutma sırasında yiyeceklerin soluk borusuna kaçmasını önler. Viral enfeksiyonlar, reflü, sigara ya da inhale steroid birikimi larinks mukozasında ödem ve ses kısıklığına (yani disfoniye) neden olabilir.",
      sonraEsSn: 0,
    },
  ],
  4: [
    { metin: "Trakea, yani Soluk Borusu.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Yaklaşık on ilâ on iki santimetre uzunluğunda, C şekilli kıkırdak halkalarla açık tutulan ana hava borusudur. İç yüzeyi silyalı epitel ve mukus üreten goblet hücreleriyle kaplıdır. Mukosiliyer asansör adı verilen bu yapı toz ve patojenleri yukarı doğru süpürerek akciğerleri korur; sigara dumanı silyaların hareketini felç ederek kronik öksürük ve balgam birikimine zemin hazırlar.",
      sonraEsSn: 0,
    },
  ],
  5: [
    { metin: "Ana Bronşlar.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Trakeanın karina düzeyinde sağ ve sol ana bronşlara ayrılmasıyla başlar ve akciğer içinde lobar ve segmental dallara bölünür. Duvarlarında kıkırdak destek ve düz kas lifleri bulunur. Akut bronşit, astım ve KOAH’ta bronş duvarında inflamasyon, mukus artışı ve düz kas kasılması hava akımını daraltarak hışıltı ve nefes darlığına yol açar.",
      sonraEsSn: 0,
    },
  ],
  6: [
    { metin: "Bronşiyoller.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Çapı bir milimetrenin altındaki, duvarında kıkırdak bulunmayan ve neredeyse tamamen düz kasla çevrili küçük hava yollarıdır. Kıkırdak destekleri olmadığı için astım atağında düz kas kasılması ve ödemle çok hızlı daralırlar. İnhale bronkodilatörler (beta iki agonistler ve antikolinerjikler) başlıca bu bölgedeki düz kasları gevşeterek hava akımını rahatlatır.",
      sonraEsSn: 0,
    },
  ],
  7: [
    { metin: "Alveoller ve Gaz Değişimi.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Bronşiyollerin ucunda üzüm salkımı biçiminde dizilmiş yüz milyonlarca ince duvarlı hava keseciğidir; çevresi yoğun kılcal damar ağıyla sarılıdır. Oksijenin kana geçip karbondioksitin dışarı atıldığı asıl difüzyon yüzeyidir. Pnömonide alveoller iltihabi sıvıyla dolar; KOAH’ın amfizem bileşeninde ise alveol duvarları yıkılarak gaz değişim alanı kalıcı olarak küçülür.",
      sonraEsSn: 0,
    },
  ],
  8: [
    { metin: "Plevra ve Akciğer Dokusu.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Akciğerler sağda üç, solda iki lobdan oluşan elastik parankim yapısındadır ve iki katlı plevra zarıyla sarılıdır. İki plevra yaprağı arasındaki ince sıvı tabakası solunum sırasında sürtünmeyi azaltır ve akciğerlerin göğüs duvarıyla birlikte genişlemesini sağlar. Nefes almakla batan göğüs ağrısı ya da plevrada sıvı birikimi acil doktor değerlendirmesi gerektiren önemli bulgulardır.",
      sonraEsSn: 0,
    },
  ],
  9: [
    { metin: "Diyafram ve Solunum Kasları.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Göğüs ve karın boşluğunu ayıran kubbe şeklindeki ana solunum kasıdır. Kasıldığında aşağı doğru düzleşir, göğüs içi basıncı düşürerek havanın akciğerlere dolmasını sağlar. İleri evre KOAH’ta akciğerlerde hava hapsi (yani hiperinflasyon) diyaframı aşağı itip düzleştirerek solunum iş yükünü ve eforla gelen nefes darlığını belirgin biçimde artırır.",
      sonraEsSn: 0,
    },
  ],
};

// -----------------------------------------------------------------------------
// 3) HASTALIK ANLATIMLARI (kalan 6 hastalık — akut-rinosinuzit-usye ONAYLI, ATLANIR)
// -----------------------------------------------------------------------------
const HASTALIK_SENARYOLARI = {
  astim: [
    { metin: "Astım.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Hava yollarında kronik inflamasyon, aşırı duyarlılık (yani bronşiyal hiperreaktivite) ve değişken, genellikle geri dönüşümlü hava akımı kısıtlılığıyla seyreden kronik bir solunum hastalığıdır.",
      sonraEsSn: 0.85,
    },
    BASLIK_FIZYO,
    {
      metin:
        "Alerjen, viral enfeksiyon, soğuk hava ya da egzersiz gibi tetikleyicilerle bronş mukozasında kronik inflamasyon gelişir. Hava yolu düz kaslarında kasılma (yani bronkokonstriksiyon), mukoza ödemi ve yoğun mukus artışı hava yolunu daraltır. Bu daralma zaman ve şiddet bakımından değişkenlik gösterir; tedaviyle ya da kendiliğinden büyük ölçüde geri dönebilir. Ancak kontrolsüz uzun süreli inflamasyon hava yolu duvarında kalıcı yapısal değişimlere yol açabilir.",
      sonraEsSn: 0.85,
    },
    BASLIK_BELIRTI,
    {
      metin:
        "Hışıltılı solunum, özellikle gece veya sabaha karşı artan öksürük, nefes darlığı ve göğüste sıkışma hissi başlıca belirtilerdir. Yakınmalar çoğu zaman eforla ya da tetikleyici maruziyetiyle alevlenir.",
      sonraEsSn: 0.85,
    },
    BASLIK_KIRMIZI,
    {
      metin:
        "Konuşmayı bölen şiddetli nefes darlığı, dudaklarda morarma veya kurtarıcı inhalere yanıt alınamaması acil durum işaretidir. Bu bulgularda (vakit kaybetmeden) hasta derhal acil servise veya doktora yönlendirilmelidir.",
      sonraEsSn: 0,
    },
  ],

  koah: [
    { metin: "KOAH, yani Kronik Obstrüktif Akciğer Hastalığı.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Genellikle sigara dumanı veya zararlı partikül ve gazlara uzun süreli maruziyet sonucu gelişen, kalıcı ve çoğunlukla ilerleyici hava akımı kısıtlılığıyla seyreden kronik akciğer hastalığıdır.",
      sonraEsSn: 0.85,
    },
    BASLIK_FIZYO,
    {
      metin:
        "Kronik bronşit bileşeninde küçük hava yollarında kalıcı inflamasyon, duvar kalınlaşması ve aşırı mukus salınımı görülür. Amfizem bileşeninde ise alveol duvarları yıkılır, akciğerin elastik geri çekilme gücü azalır ve nefes verirken küçük hava yolları çöker. Akciğerlerde hava hapsi gelişir ve özellikle efor sırasında nefes darlığı hızla belirginleşir. Astımdan farklı olarak hava akımı kısıtlılığı bronkodilatör sonrası tam olarak normale dönmez.",
      sonraEsSn: 0.85,
    },
    BASLIK_BELIRTI,
    {
      metin:
        "İlerleyici ve özellikle eforla artan nefes darlığı, çoğunlukla sabahları belirgin kronik öksürük, süreğen balgam çıkarma ve sık tekrarlayan alevlenme dönemleri temel belirtilerdir.",
      sonraEsSn: 0.85,
    },
    BASLIK_KIRMIZI,
    {
      metin:
        "Balgam miktarında veya renginde ani artış, istirahatte nefes darlığı, bilinç bulanıklığı ya da bacaklarda şişlik gelişmesi acil uyarı işaretidir. Bu durumda (gecikmeden) hasta mutlaka doktora veya acil servise yönlendirilmelidir.",
      sonraEsSn: 0,
    },
  ],

  "alerjik-rinit": [
    { metin: "Alerjik Rinit.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Polen, ev tozu akarı, küf veya hayvan tüyü gibi alerjenlere karşı burun mukozasında gelişen, immünoglobulin E aracılı kronik inflamatuvar bir üst solunum yolu hastalığıdır.",
      sonraEsSn: 0.85,
    },
    BASLIK_FIZYO,
    {
      metin:
        "Alerjen maruziyeti mast hücrelerinden histamin ve lökotrien gibi mediyatörlerin hızlı salınımına yol açar; bu erken fazda hapşırık, kaşıntı ve sulu akıntı ortaya çıkar. Saatler içinde inflamatuvar hücrelerin mukozaya göçüyle geç faz gelişir ve belirgin burun tıkanıklığı başlar. Üst ve alt hava yolları tek bir bütün olduğu için kontrolsüz alerjik rinit astım kontrolünü de zorlaştırır.",
      sonraEsSn: 0.85,
    },
    BASLIK_BELIRTI,
    {
      metin:
        "Peş peşe hapşırık nöbetleri, berrak ve sulu burun akıntısı, geniz akıntısı, burun tıkanıklığıyla birlikte burun, damak ve gözlerde kaşıntı veya sulanma sık görülür.",
      sonraEsSn: 0.85,
    },
    BASLIK_KIRMIZI,
    {
      metin:
        "Tek taraflı inatçı burun tıkanıklığı, sık burun kanaması, şiddetli yüz ağrısı ya da uzun süren koku kaybı tipik alerjik rinit dışındaki sorunlara işaret edebilir. Bu bulgularda hasta mutlaka kulak burun boğaz doktoruna yönlendirilmelidir.",
      sonraEsSn: 0,
    },
  ],

  "akut-bronsit": [
    { metin: "Akut Bronşit.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Çoğunlukla viral enfeksiyonlara bağlı olarak büyük ve orta çaplı bronş mukozasında gelişen, genellikle bir ilâ üç hafta süren ve kendi kendini sınırlayan akut öksürük tablosudur.",
      sonraEsSn: 0.85,
    },
    BASLIK_FIZYO,
    {
      metin:
        "Olguların yüzde doksanından fazlasında etken solunum yolu virüsleridir. Bronş epitelinde geçici hasar, mukozal ödem ve mukus artışı öksürük reseptörlerini duyarlılaştırır. Balgamın sarı veya yeşil renk alması tek başına bakteriyel enfeksiyon göstergesi değildir; viral bronşitte de sık görülür.",
      sonraEsSn: 0.85,
    },
    BASLIK_BELIRTI,
    {
      metin:
        "Önce kuru başlayıp günler içinde balgamlı hâle gelebilen ve genellikle on ilâ yirmi bir gün süren öksürük ön plandadır. Buna hafif göğüs yanması, öksürükle göğüs kaslarında ağrı, burun akıntısı, boğaz ağrısı ve hafif halsizlik eşlik edebilir.",
      sonraEsSn: 0.85,
    },
    BASLIK_KIRMIZI,
    {
      metin:
        "Otuz sekiz derecenin üzerinde inatçı ateş, hızlı solunum veya nefes darlığı, kanlı balgam ya da üç haftayı aşan öksürük varsa pnömoni mutlaka dışlanmalıdır. Özellikle ileri yaş ve kronik hastalığı olan bireyler (gecikmeden) doktora yönlendirilmelidir.",
      sonraEsSn: 0,
    },
  ],

  "toplum-kokenli-pnomoni": [
    { metin: "Toplum Kökenli Pnömoni.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Hastane dışı ortamda edinilen bakteri, virüs veya atipik patojenlerin akciğer dokusuyla alveollerde oluşturduğu, mutlaka doktor tanısı ve takibi gerektiren akut alt solunum yolu enfeksiyonudur.",
      sonraEsSn: 0.85,
    },
    BASLIK_FIZYO,
    {
      metin:
        "Solunum savunma bariyerlerini aşan patojenler alveollere ulaşarak yoğun bir iltihabi yanıt başlatır. Alveol boşlukları sıvı ve iltihap hücreleriyle dolar (buna konsolidasyon adı verilir). Sıvı dolan alveollerde gaz değişimi bozulur; kanda oksijen düşüklüğü, hızlı solunum ve sistemik enfeksiyon bulguları ortaya çıkar.",
      sonraEsSn: 0.85,
    },
    BASLIK_BELIRTI,
    {
      metin:
        "Yüksek ateş, üşüme ve titreme, balgamlı veya kuru öksürük, nefes darlığı, hızlı solunum ve derin nefes almakla artan yan ya da göğüs ağrısı temel belirtilerdir.",
      sonraEsSn: 0.85,
    },
    BASLIK_KIRMIZI,
    {
      metin:
        "Altmış beş yaş üstü hastalarda ani bilinç bulanıklığı, tansiyon düşüklüğü, ciddi halsizlik, belirgin solunum sıkıntısı veya oksijen düşüklüğü hayati risk taşır. Bu bulgularda (vakit kaybetmeden) acil servise başvurulmalıdır.",
      sonraEsSn: 0,
    },
  ],

  "oksuruk-yaklasimi": [
    { metin: "Akut ve Kronik Öksürük Yaklaşımı.", baslikMi: true, sonraEsSn: 0.85 },
    {
      metin:
        "Öksürük başlı başına bir hastalık değil, hava yollarını koruyan bir reflekstir. Süresine göre üç haftadan kısa sürüyorsa akut, üç ilâ sekiz hafta arasındaysa subakut, sekiz haftayı aşıyorsa kronik öksürük olarak sınıflandırılır.",
      sonraEsSn: 0.85,
    },
    BASLIK_FIZYO,
    {
      metin:
        "Mekanik, kimyasal ya da iltihabi uyarılar hava yolundaki öksürük reseptörlerini harekete geçirir. Akut öksürüğün en sık nedeni viral solunum yolu enfeksiyonlarıdır. Sekiz haftayı aşan kronik öksürüğün en sık üç nedeni ise geniz akıntısı, astım ve mide reflüsüdür. Ayrıca özellikle ACE inhibitörü grubu tansiyon ilaçlarına bağlı kronik kuru öksürük mutlaka sorgulanmalıdır.",
      sonraEsSn: 0.85,
    },
    BASLIK_BELIRTI,
    {
      metin:
        "Öksürüğün kuru mu yoksa balgamlı mı olduğu, gece veya eforla artıp artmadığı, boğaz temizleme ihtiyacı ve geniz akıntısı hissi değerlendirmede yol göstericidir.",
      sonraEsSn: 0.85,
    },
    BASLIK_KIRMIZI,
    {
      metin:
        "Kanlı balgam, açıklanamayan kilo kaybı, gece terlemesi, nefes darlığı, uzayan ses kısıklığı ya da sekiz haftayı aşan öksürük önemli uyarı bulgularıdır. Bu durumlarda (semptomatik ürünlerle oyalanmadan) hasta mutlaka doktora yönlendirilmelidir.",
      sonraEsSn: 0,
    },
  ],
};

// -----------------------------------------------------------------------------
// 4) TEDAVİ SEÇENEKLERİ (7 hastalık tamamı)
// -----------------------------------------------------------------------------
const TEDAVI_SENARYOLARI = {
  astim: tedaviBolumleriOlustur("Astım", [
    {
      baslik: "İnhale Kortikosteroidler",
      metin:
        "Temel kontrol edici sınıftır. Hava yolu inflamasyonunu doğrudan hedefleyerek atak sıklığını ve şiddetini azaltır; güncel kılavuzlarda astım yönetiminin omurgasını oluşturur.",
    },
    {
      baslik: "İnhale Kortikosteroid ve Uzun Etkili Beta İki Agonist Kombinasyonları",
      metin:
        "Hem kontrol edici hem de rahatlatıcı yaklaşım sunar. Antiinflamatuvar etkiyle uzun süreli bronş genişlemesini tek inhalerde birleştirir.",
    },
    {
      baslik: "Kısa Etkili Beta İki Agonistler",
      metin:
        "Hızlı rahatlatıcı sınıftır. Bronş düz kaslarını dakikalar içinde gevşetir; ancak tek başına inflamasyonu tedavi etmediği için (inhale kortikosteroid olmaksızın) sürekli tek başına kullanımı önerilmez.",
    },
    {
      baslik: "Lökotrien Reseptör Antagonistleri",
      metin:
        "Ağızdan alınan ek kontrol seçeneğidir. Bronş daralması ve inflamasyonda rol alan lökotrien yolaklarını baskılar; özellikle eşlik eden alerjik rinitte destekleyici olarak değerlendirilir.",
    },
    {
      baslik: "Uzun Etkili Antikolinerjikler ve Biyolojik Ajanlar",
      metin:
        "İleri basamak tedavi seçenekleridir. Standart kombinasyonlarla kontrol altına alınamayan ağır astımda uzman doktor değerlendirmesiyle eklenir.",
    },
  ]),

  koah: tedaviBolumleriOlustur("KOAH", [
    {
      baslik: "Uzun Etkili Antikolinerjikler",
      metin:
        "Temel idame bronkodilatör sınıfıdır. Hava yolu düz kas tonusunu azaltarak hava hapsini düşürür ve alevlenme sıklığını azaltmada güçlü etkinlik sağlar.",
    },
    {
      baslik: "Uzun Etkili Beta İki Agonistler",
      metin:
        "Sürekli bronş genişlemesi sağlayarak nefes darlığını ve egzersiz kısıtlılığını azaltır. Orta ve ileri olgularda uzun etkili antikolinerjiklerle kombine kullanılır.",
    },
    {
      baslik: "İnhale Kortikosteroid İçeren Üçlü Tedavi",
      metin:
        "Sık alevlenme öyküsü olan veya kan eozinofil düzeyi yüksek hastalarda doktor kararıyla eklenir; pnömoni riski açısından uygun hasta seçimi önemlidir.",
    },
    {
      baslik: "Kısa Etkili Bronkodilatörler",
      metin:
        "Gün içi ani nefes darlığı artışlarında veya hafif olgularda hızlı semptom rahatlaması için gerektiğinde kullanılır.",
    },
    {
      baslik: "İlaç Dışı Temel Müdahaleler",
      metin:
        "Sigaranın bırakılması hastalığın ilerlemesini yavaşlatan en güçlü müdahaledir. Buna ek olarak pulmoner rehabilitasyonla grip ve pnömokok aşılaması temel yaklaşımın ayrılmaz parçasıdır.",
    },
  ]),

  "alerjik-rinit": tedaviBolumleriOlustur("Alerjik Rinit", [
    {
      baslik: "Burun İçi Kortikosteroid Spreyler",
      metin:
        "En etkin birinci basamak tedavidir. Özellikle burun tıkanıklığı dahil tüm burun yakınmalarında en güçlü antiinflamatuvar kontrolü sağlar; tam etki düzenli kullanımın bir ilâ iki haftasında oturur.",
    },
    {
      baslik: "İkinci Kuşak Ağızdan Antihistaminikler",
      metin:
        "Hapşırık, kaşıntı ve sulu akıntıda hızlı etki gösterir. Birinci kuşak ilaçlara kıyasla uyku hâli ve dikkat dağınıklığı yan etkileri çok düşüktür.",
    },
    {
      baslik: "Burun İçi Antihistaminikler ve Kombinasyon Spreyler",
      metin:
        "Doğrudan burun mukozasında dakikalar içinde etki başlar; orta ve ağır olgularda steroid sprey ile birlikte ek rahatlama sağlar.",
    },
    {
      baslik: "İzotonik Tuzlu Suyla Burun Yıkama",
      metin:
        "Mukozadaki alerjenleri ve akıntıyı mekanik olarak uzaklaştırır; sprey uygulanmadan önce yapıldığında ilacın mukozayla temasını artırır.",
    },
    {
      baslik: "Topikal Burun Açıcı Dekonjestanlar",
      metin:
        "Yalnızca kısa süreli kurtarıcı olarak kullanılmalıdır. Üç ilâ beş günden uzun kullanımı (rinitis medikamentoza adı verilen) geri tepme tıkanıklığına yol açar.",
    },
  ]),

  "akut-bronsit": tedaviBolumleriOlustur("Akut Bronşit", [
    {
      baslik: "Destekleyici ve Semptomatik Yaklaşım",
      metin:
        "Yeterli sıvı alımı, ortam nemlendirmesi, dinlenme ve sigara dumanından kaçınma iyileşme sürecinin temelidir.",
    },
    {
      baslik: "Ağrı Kesici ve Ateş Düşürücüler",
      metin:
        "Eşlik eden hafif ateş, kırgınlık ya da öksürüğe bağlı göğüs duvarı ağrısında semptomatik konfor sağlar.",
    },
    {
      baslik: "Mukolitikler, Ekspektoranlar ve Seçili Öksürük Kesiciler",
      metin:
        "Yoğun balgamda sekresyon atılımını kolaylaştıran destekler ya da gece uykusunu bozan kuru öksürükte kısa süreli öksürük kesiciler hasta profiline göre değerlendirilir.",
    },
    {
      baslik: "Antibiyotikler",
      metin:
        "Rutin olarak önerilmez. Sağlıklı erişkinde komplike olmayan akut bronşit çoğunlukla viral olduğu için gereksiz antibiyotik kullanımı iyileşmeyi hızlandırmaz, direnç ve yan etki riskini artırır.",
    },
  ]),

  "toplum-kokenli-pnomoni": tedaviBolumleriOlustur("Toplum Kökenli Pnömoni", [
    {
      baslik: "Doktor Reçeteli Antibakteriyel Tedavi",
      metin:
        "Nedene yönelik temel tedavidir. Hastanın yaşı, eşlik eden hastalıkları ve klinik ağırlığına göre doktor tarafından seçilen antibiyotik sınıflarını içerir; belirtiler iki ilâ üç günde hafiflese bile tedavi süresi tam tamamlanmalıdır.",
    },
    {
      baslik: "Seçili Olgularda Antiviral Tedavi",
      metin:
        "Grip veya uygun risk grubundaki viral pnömoni olgularında doktor kararıyla erken dönemde başlanır.",
    },
    {
      baslik: "Destekleyici Bakım ve Oksijen Desteği",
      metin:
        "Yeterli sıvı alımı, ateş ve ağrı kontrolüyle kanda oksijen düşüklüğü gelişen hastalarda hastane koşullarında oksijen desteği sağlanır.",
    },
    {
      baslik: "Koruyucu Aşılama",
      metin:
        "Altmış beş yaş üstü bireylerle kronik akciğer, kalp veya diyabet hastalarında pnömokok ve yıllık grip aşıları ağır pnömoni ve hastane yatış riskini anlamlı ölçüde azaltır.",
    },
  ]),

  "akut-rinosinuzit-usye": tedaviBolumleriOlustur("Akut Rinosinüzit ve Üst Solunum Yolu Enfeksiyonları", [
    {
      baslik: "Tuzlu Suyla Burun Yıkama",
      metin:
        "Temel mukozal destektir. Sinüs drenajını kolaylaştırır, mukosiliyer temizliği destekler ve her yaş grubunda güvenle uygulanabilir.",
    },
    {
      baslik: "Ağrı Kesici ve Ateş Düşürücüler",
      metin:
        "Yüz ağrısı, baş ağrısı ve ateş kaynaklı rahatsızlığı azaltır. Kombine soğuk algınlığı ilaçlarıyla birlikte çift doz alınmamasına dikkat edilmelidir.",
    },
    {
      baslik: "Burun İçi Kortikosteroidler",
      metin:
        "Beş ilâ on günü aşan belirgin burun ödemi ve viral enfeksiyon sonrası uzayan sinüzit yakınmalarında mukozal iltihabı azaltarak drenajı destekler.",
    },
    {
      baslik: "Kısa Süreli Dekonjestanlar",
      metin:
        "Topikal burun açıcı spreyler en fazla üç ilâ beş gün kullanılmalıdır. Ağızdan alınan dekonjestanlarda ise tansiyon, kalp ritmi, tiroid ve göz tansiyonu öyküsü mutlaka sorgulanmalıdır.",
    },
    {
      baslik: "Antibiyotikler",
      metin:
        "Yalnızca bakteriyel kriterler varsa doktor kararıyla başlanır. On günden uzun süren düzelmeyen belirtiler, yüksek ateşle ağır başlangıç ya da ilk iyileşme sonrası yeniden kötüleşme durumunda değerlendirilir.",
    },
  ]),

  "oksuruk-yaklasimi": tedaviBolumleriOlustur("Akut ve Kronik Öksürük Yaklaşımı", [
    {
      baslik: "Nedene Yönelik Değerlendirme",
      metin:
        "Öncelikli adımdır. Öksürüğü körlemesine bastırmak yerine süresini, balgam varlığını, kullanılan tansiyon ilaçlarını (özellikle ACE inhibitörlerini) ve uyarıcı bulguları sorgulamak esastır.",
    },
    {
      baslik: "Mukolitik ve Ekspektoran Ajanlar",
      metin:
        "Balgamlı öksürükte koyu mukusun yoğunluğunu azaltarak veya mukosiliyer taşınmayı destekleyerek sekresyonun atılımını kolaylaştırır.",
    },
    {
      baslik: "Öksürük Kesici Antitussif Ajanlar",
      metin:
        "Yalnızca balgam bulunmayan, uyku ve günlük yaşamı ciddi bozan kuru öksürükte kısa süreli rahatlama için değerlendirilir; balgamlı öksürükte sekresyon birikimine yol açabileceği için uygun değildir.",
    },
    {
      baslik: "Boğaz Yumuşatıcılar ve Sıvı Desteği",
      metin:
        "Boğaz mukozasını yatıştırarak tahriş kaynaklı öksürük refleksini azaltır; bol ılık sıvı alımı mukusu inceltir (bir yaş altı bebeklere bal kesinlikle verilmez).",
    },
  ]),
};

async function calistir() {
  const { data: sistem, error: sErr } = await db
    .from("kutuphane_sistemler")
    .select("sistem_id, ad, ozet_ses_yolu")
    .eq("slug", "solunum-sistemi")
    .single();
  if (sErr || !sistem) throw new Error(`Solunum Sistemi bulunamadı: ${sErr?.message}`);

  const [{ data: noktalar, error: nErr }, { data: hastaliklar, error: hErr }] = await Promise.all([
    db
      .from("kutuphane_anatomi_noktalari")
      .select("nokta_id, sira, etiket, ses_yolu")
      .eq("sistem_id", sistem.sistem_id)
      .order("sira", { ascending: true }),
    db
      .from("kutuphane_hastaliklar")
      .select("hastalik_id, slug, ad, hastalik_ses_yolu, tedavi_ses_yolu")
      .eq("sistem_id", sistem.sistem_id)
      .order("sira", { ascending: true }),
  ]);
  if (nErr || hErr) throw new Error(`Alt kayıtlar okunamadı: ${nErr?.message ?? hErr?.message}`);

  // 1) Sistem Özeti
  console.log("\n[1/23] Sistem Özeti üretiliyor...");
  const ozetMp3 = await miaStudyoMp3Uret({ apiKey: ELEVEN_KEY, bolumler: SISTEM_OZET_BOLUMLERI });
  const ozetYol = `kutuphane/sesler/solunum-sistemi-ozet/${randomUUID()}.mp3`;
  await bunnyYukle(ozetYol, ozetMp3);
  const { error: ozetDbErr } = await db
    .from("kutuphane_sistemler")
    .update({ ozet_ses_yolu: ozetYol })
    .eq("sistem_id", sistem.sistem_id);
  if (ozetDbErr) throw new Error(`Sistem özeti DB hatası: ${ozetDbErr.message}`);
  console.log(`  ✓ Sistem Özeti: ${ozetYol} (${Math.round(ozetMp3.byteLength / 1024)} KB)`);

  // 2) 9 Anatomi Noktası
  let sayac = 1;
  for (const n of noktalar ?? []) {
    const bolumler = NOKTA_SENARYOLARI[n.sira];
    if (!bolumler) continue;
    sayac++;
    console.log(`\n[${sayac}/23] Anatomi Noktası ${n.sira}: ${n.etiket}...`);
    const mp3 = await miaStudyoMp3Uret({ apiKey: ELEVEN_KEY, bolumler });
    const yol = `kutuphane/sesler/solunum-sistemi-nokta/${randomUUID()}.mp3`;
    await bunnyYukle(yol, mp3);
    const { error } = await db
      .from("kutuphane_anatomi_noktalari")
      .update({ ses_yolu: yol })
      .eq("nokta_id", n.nokta_id);
    if (error) throw new Error(`Nokta DB hatası (${n.etiket}): ${error.message}`);
    console.log(`  ✓ Nokta ${n.sira}: ${yol} (${Math.round(mp3.byteLength / 1024)} KB)`);
  }

  // 3) Kalan 6 Hastalık Anlatımı + 7 Tedavi Seçenekleri
  for (const h of hastaliklar ?? []) {
    const hastalikBolumleri = HASTALIK_SENARYOLARI[h.slug];
    if (hastalikBolumleri) {
      sayac++;
      console.log(`\n[${sayac}/23] Hastalık Anlatımı: ${h.ad}...`);
      const mp3 = await miaStudyoMp3Uret({ apiKey: ELEVEN_KEY, bolumler: hastalikBolumleri });
      const yol = `kutuphane/sesler/solunum-sistemi-hastalik/${randomUUID()}.mp3`;
      await bunnyYukle(yol, mp3);
      const { error } = await db
        .from("kutuphane_hastaliklar")
        .update({ hastalik_ses_yolu: yol })
        .eq("hastalik_id", h.hastalik_id);
      if (error) throw new Error(`Hastalık DB hatası (${h.ad}): ${error.message}`);
      console.log(`  ✓ Hastalık (${h.ad}): ${yol} (${Math.round(mp3.byteLength / 1024)} KB)`);
    } else {
      console.log(`\n  → Hastalık (${h.ad}) onaylı mevcut kayıt korundu: ${h.hastalik_ses_yolu}`);
    }

    const tedaviBolumleri = TEDAVI_SENARYOLARI[h.slug];
    if (tedaviBolumleri) {
      sayac++;
      console.log(`\n[${sayac}/23] Tedavi Seçenekleri: ${h.ad}...`);
      const mp3 = await miaStudyoMp3Uret({ apiKey: ELEVEN_KEY, bolumler: tedaviBolumleri });
      const yol = `kutuphane/sesler/solunum-sistemi-tedavi/${randomUUID()}.mp3`;
      await bunnyYukle(yol, mp3);
      const { error } = await db
        .from("kutuphane_hastaliklar")
        .update({ tedavi_ses_yolu: yol })
        .eq("hastalik_id", h.hastalik_id);
      if (error) throw new Error(`Tedavi DB hatası (${h.ad}): ${error.message}`);
      console.log(`  ✓ Tedavi (${h.ad}): ${yol} (${Math.round(mp3.byteLength / 1024)} KB)`);
    }
  }

  console.log(`\nTAMAMLANDI: ${sayac} stüdyo Mia kaydı güncellendi (Akut Rinosinüzit hastalık sesi korundu; ekran metinlerine dokunulmadı).`);
}

calistir().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
