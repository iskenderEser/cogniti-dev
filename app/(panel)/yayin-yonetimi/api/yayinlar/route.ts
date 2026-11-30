import { partnerJsonOku } from "@/lib/agora/partnerHttp";
import { ECZANEM_TALEP_ACAN_ROLLER } from "@/lib/utils/roller";
import { puanAraligaUygunMu, puanAraligiMetni } from "@/lib/uretici/puanAraliklari";
import { talepPuanAraliklariOku } from "@/lib/uretici/puanAraliklariSunucu";
// app/yayin-yonetimi/api/yayinlar/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { hataYaniti, veriKontrol, sunucuHatasi, yetkiHatasi, rolHatasi, validasyonHatasi, isKuraluHatasi } from "@/lib/utils/hataIsle";
import { cokluBildirimOlustur } from "@/lib/utils/bildirimOlustur";
import { URETICI_ROLLER, yalnizEclubHedefliMi } from "@/lib/utils/roller";
import { talepBilgisiSoruSeti } from "@/lib/utils/talepZinciri";
import { tekrarPeriyotSecenekleri } from "@/lib/tclub/tur/ayarlar";
import { gecerliTurBaslangiclari, turKaydiAc } from "@/lib/tclub/tur/kayit";
import { eczanemKazanimKosullariHatasi } from "@/lib/eczanem/kazanimModeli";
import { rolCozucu } from "@/lib/utils/rolCozucu";
import { yayinThumbnailCevabi, type YayinKapakGirdisi } from "@/lib/ogrenmeAraci/yayinThumbnail";
import { kapakYayinKapisiDogrula } from "@/lib/ogrenmeAraci/sozlesme";
import { yayinTokenHatasi } from "@/lib/token/yayinHatasi";
import { sahaHedefliMi, sahaMerkeziPuanKosullariHatasi } from "@/lib/uretici/sahaPuanModeli";
import { firmaCekDegerleriGecerli } from "@/lib/eclub/store/firmaCekTanimi";
import { baremTablosuDogrula } from "@/lib/eclub/store/eclubStoreTipler";
import { pushYayinlaArkada } from "@/lib/push/orkestrasyon";

const YAYIN_LISTE_ALANLARI = "yayin_id, arac_id, soru_seti_durum_id, durum, yayin_tarihi, durdurma_tarihi, urun_adi, teknik_adi, video_url, thumbnail_url, video_puani, soru_puani, sorular, hedef_roller, eczanem_kazanim_modeli, talep_no, firma_adi, egitim_turu, arac_turu, arac_kapak_yolu, arac_dosya_yolu, arac_metadata, video_suresi_saniye, arac_metadata_dogrulandi";
const ECLUB_KOSUL_ALANLARI = "yayin_id, karsilik_puan, karsilik_tl, cek_karsiligi_var_mi, saha_puan_modeli, satis_sarti_tipi, gizli_sart_katlama_orani, barem_tablosu";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const adminSupabase = createAdminClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return yetkiHatasi();

    const rol = await rolCozucu(adminSupabase, user.id);
    if (!URETICI_ROLLER.includes(rol)) return rolHatasi("Sadece yetkili roller yayınlarını görebilir.");

    const { data: yayinlar, error } = await adminSupabase
      .from("v_yayin_detay")
      .select(YAYIN_LISTE_ALANLARI)
      .eq("uretici_id", user.id)
      .order("yayin_tarihi", { ascending: false });

    if (error) return hataYaniti("Yayınlar yüklenemedi.", "v_yayin_detay SELECT — üretici filtresi", error);

    const eclubYayinIdleri = (yayinlar ?? [])
      .filter((y) => { const hedefler = Array.isArray(y.hedef_roller) ? y.hedef_roller : []; return yalnizEclubHedefliMi(hedefler) || sahaHedefliMi(hedefler); })
      .map((y) => y.yayin_id);
    const eclubKosullari = new Map<string, Record<string, unknown>>();
    if (eclubYayinIdleri.length > 0) {
      const { data: kosullar, error: kosulHatasi } = await adminSupabase
        .from("yayin_yonetimi")
        .select(ECLUB_KOSUL_ALANLARI)
        .in("yayin_id", eclubYayinIdleri);
      if (kosulHatasi) return hataYaniti("Yayın puan koşulları yüklenemedi.", "yayin_yonetimi SELECT — üretici yayın koşulları", kosulHatasi);
      for (const kosul of kosullar ?? []) eclubKosullari.set(kosul.yayin_id, kosul);
    }

    const urlParams = new URL(request.url).searchParams;
    const agoraKapsami = urlParams.get("kapsam") === "agora";
    const ekBilgiIsteniyor = urlParams.get("ek_bilgi") === "1";
    const filtrelenmisYayinlar = (yayinlar ?? []).filter(
      (y) => Boolean((y.arac_metadata as Record<string, unknown> | null)?.agora_siparis_id) === agoraKapsami
    );
    const islenmisYayinlar = filtrelenmisYayinlar.map((y: Record<string, unknown>) => {
      const kapakli = yayinThumbnailCevabi(y as unknown as YayinKapakGirdisi & Record<string, unknown>);
      const aracTuru = (y.arac_turu as string | undefined) ?? "video";
      const videoSuresi = Number(y.video_suresi_saniye) || 0;
      const metadataDogrulandi = y.arac_metadata_dogrulandi === true;
      const videoIsleniyor = aracTuru === "video" && (!metadataDogrulandi && videoSuresi <= 0);
      return {
        ...kapakli,
        ...(eclubKosullari.get(String(y.yayin_id)) ?? {}),
        video_isleniyor: videoIsleniyor,
      };
    });

    if (ekBilgiIsteniyor) {
      const yayinIdler = filtrelenmisYayinlar.map((y) => String(y.yayin_id));
      const soruSetiDurumIdler = [...new Set(
        filtrelenmisYayinlar
          .map((y) => (typeof y.soru_seti_durum_id === "string" ? y.soru_seti_durum_id : null))
          .filter((id): id is string => Boolean(id))
      )];

      const [tekrarBilgi, spSonuc] = await Promise.all([
        yayinIdler.length > 0 ? gecerliTurBaslangiclari(adminSupabase, yayinIdler) : Promise.resolve({}),
        soruSetiDurumIdler.length > 0
          ? adminSupabase
              .from("soru_seti_puanlari")
              .select("soru_seti_durum_id, soru_index, soru_puani")
              .in("soru_seti_durum_id", soruSetiDurumIdler)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const soruPuanlari: Record<string, Record<number, number>> = {};
      if (!spSonuc.error && spSonuc.data) {
        for (const sp of spSonuc.data) {
          if (!soruPuanlari[sp.soru_seti_durum_id]) soruPuanlari[sp.soru_seti_durum_id] = {};
          soruPuanlari[sp.soru_seti_durum_id][sp.soru_index] = sp.soru_puani;
        }
      }

      return NextResponse.json(
        { yayinlar: islenmisYayinlar, tekrar_bilgi: tekrarBilgi, soru_puanlari: soruPuanlari },
        { status: 200 }
      );
    }

    return NextResponse.json({ yayinlar: islenmisYayinlar }, { status: 200 });
  } catch (err) {
    return sunucuHatasi(err, "GET /yayin-yonetimi/api/yayinlar");
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const adminSupabase = createAdminClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return yetkiHatasi();

    const rol = await rolCozucu(adminSupabase, user.id);
    if (!URETICI_ROLLER.includes(rol)) return rolHatasi("Sadece yetkili roller yayına alabilir.");

    const okunan = await partnerJsonOku(request, 65536);
    if (!okunan.ok) return okunan.yanit;
    // Mevcut yayın sözleşmesinin alanları aşağıdaki hedefe özgü kapılarda doğrulanır.
    const body = okunan.veri as Record<string, unknown> & {
      barem_tablosu: Parameters<typeof baremTablosuDogrula>[0];
      gizli_sart_katlama_orani: number; tekrar_periyot_gun: number | null;
      satis_fiyati: number;
    };
    const {
      soru_seti_durum_id,
      ileri_sarma_acik,
      extra_puan,
      tekrar_periyot_gun,
      eczanem_kazanim_modeli,
      barkod,
      karsilik_puan,
      karsilik_tl,
      satis_fiyati,
      satis_sarti_tipi,
      gizli_sart_katlama_orani,
      barem_tablosu,
      cek_karsiligi_var_mi,
    } = body;

    if (!soru_seti_durum_id) return validasyonHatasi("soru_seti_durum_id zorunludur.", ["soru_seti_durum_id"]);
    // Extra puan / tekrar periyodu doğrulaması hedef kitleler türetildikten SONRA yapılır:
    // eczanem yayınında bu alanlar yoktur, barkod + Karşılık zorunludur (aşağıda).

    const { data: soruSetiDurum, error: ssError } = await adminSupabase
      .from("soru_seti_durumu")
      .select("soru_seti_durum_id, soru_seti_id, durum")
      .eq("soru_seti_durum_id", soru_seti_durum_id)
      .single();

    const ssKontrol = veriKontrol(soruSetiDurum, "soru_seti_durumu tablosu SELECT — soru_seti_durum_id kontrolü", "Soru seti durumu bulunamadı.");
    if (!ssKontrol.gecerli) return ssKontrol.yanit;
    if (ssError) return hataYaniti("Soru seti durumu sorgulanırken hata oluştu.", "soru_seti_durumu tablosu SELECT", ssError, 404);
    if (soruSetiDurum.durum !== "onaylandi") return isKuraluHatasi(`Soru seti onaylı değil. Mevcut durum: ${soruSetiDurum.durum}`);

    const { data: soruSeti, error: soruSetiError } = await adminSupabase
      .from("soru_setleri")
      .select("soru_seti_id, arac_durum_id, sorular")
      .eq("soru_seti_id", soruSetiDurum.soru_seti_id)
      .single();

    const soruSetiKontrol = veriKontrol(soruSeti, "soru_setleri tablosu SELECT — soru_seti_id kontrolü", "Soru seti bulunamadı.");
    if (!soruSetiKontrol.gecerli) return soruSetiKontrol.yanit;
    if (soruSetiError) return hataYaniti("Soru seti sorgulanırken hata oluştu.", "soru_setleri tablosu SELECT", soruSetiError, 404);

    // Hedef rolleri talep'ten türet (kullanıcı seçimi yok — Karar 1: hedef rol talep aşamasında belirlenir)
    const talepBilgisi = await talepBilgisiSoruSeti(adminSupabase, soruSeti.soru_seti_id);
    if (!talepBilgisi) return hataYaniti("Talep bilgisi bulunamadı, hedef rol türetilemedi.", "talepBilgisiSoruSeti", null);
    if (talepBilgisi.uretici_id !== user.id) return rolHatasi("Yalnız kendi içeriğinizi yayına alabilirsiniz.");
    if (talepBilgisi.yayin_oncesi_silme_durumu) {
      return isKuraluHatasi("Silme işlemi başlatılmış yayın adayı yayına alınamaz.");
    }
    const { data: talepTaslakKontrol, error: talepKontrolHatasi } = await adminSupabase
      .from("talepler")
      .select("taslak_mi, uretim_bedeli_token, uretim_bedeli_odendi_at")
      .eq("talep_id", talepBilgisi.talep_id)
      .maybeSingle();
    if (talepKontrolHatasi || !talepTaslakKontrol) {
      return hataYaniti("Talep durumu doğrulanamadı.", "talepler SELECT — yayın kontrolü", talepKontrolHatasi);
    }
    if (talepTaslakKontrol.taslak_mi) {
      return isKuraluHatasi("Taslak talep yayına alınamaz.");
    }
    if ((talepTaslakKontrol.uretim_bedeli_token ?? 0) > 0 && !talepTaslakKontrol.uretim_bedeli_odendi_at) {
      return isKuraluHatasi("Bu yayın içerik üretimi ödemesini bekliyor.");
    }
    const hedefRoller = talepBilgisi.hedef_roller;
    const puanAraliklari = await talepPuanAraliklariOku(adminSupabase, talepBilgisi.talep_id, user.id);

    // Eczanem yayını mı? Hedef rol talepten türer — forma güvenmez (sunucu tarafı).
    const eczanemHedefi = hedefRoller.includes("eczanem");
    const tokenHesabi = body.eczanem_token_hesap_turu;
    if (eczanemHedefi && !ECZANEM_TALEP_ACAN_ROLLER.includes(rol)) return rolHatasi("Bu hedefe yayın açma yetkiniz bulunmuyor.");
    if (eczanemHedefi && tokenHesabi !== "kisisel" && tokenHesabi !== "firma_ortak") {
      return validasyonHatasi("Eczanem yayını için kullanılacak token hesabını seçin.", ["eczanem_token_hesap_turu"]);
    }
    if (!eczanemHedefi && tokenHesabi !== undefined && tokenHesabi !== null) return validasyonHatasi("Bu hesap seçimi yalnız Eczanem yayınları içindir.", ["eczanem_token_hesap_turu"]);
    const eczanemIndirimsiz = eczanemHedefi && eczanem_kazanim_modeli === "indirimsiz";
    if (!eczanemHedefi && eczanem_kazanim_modeli != null) {
      return validasyonHatasi("Eczanem kazanım modeli bu hedefte kullanılamaz.", ["eczanem_kazanim_modeli"]);
    }
    const eclubHedefi = yalnizEclubHedefliMi(hedefRoller);
    const sahaHedefi = sahaHedefliMi(hedefRoller);
    const yayinTokenHesabi = body.token_hesap_turu;
    if (eczanemHedefi && yayinTokenHesabi != null) return validasyonHatasi("Eczanem ayrı token hesabı seçimini kullanır.", ["token_hesap_turu"]);
    if (!eczanemHedefi && yayinTokenHesabi !== "kisisel" && yayinTokenHesabi !== "firma_ortak") return validasyonHatasi("Kullanılacak token hesabını seçin.", ["token_hesap_turu"]);
    if (sahaHedefi) {
      const kosulHatasi = sahaMerkeziPuanKosullariHatasi(cek_karsiligi_var_mi, karsilik_puan, karsilik_tl);
      if (kosulHatasi) return validasyonHatasi(kosulHatasi, ["cek_karsiligi_var_mi", "karsilik_puan", "karsilik_tl"]);
      if (satis_sarti_tipi != null || gizli_sart_katlama_orani != null || barem_tablosu != null) {
        return validasyonHatasi("UTT/BM yayınında E-Club sipariş veya barem koşulları bulunamaz.", ["satis_sarti_tipi", "barem_tablosu"]);
      }
    }

    if (eclubHedefi) {
      if (typeof cek_karsiligi_var_mi !== "boolean") {
        return validasyonHatasi("cek_karsiligi_var_mi boolean olmalıdır.", ["cek_karsiligi_var_mi"]);
      }
      if (cek_karsiligi_var_mi) {
        if (satis_sarti_tipi !== "satis_sartli" && satis_sarti_tipi !== "serbest_siparis" && satis_sarti_tipi !== "siparissiz_cek") {
          return validasyonHatasi("Satış şartı tipi geçersizdir.", ["satis_sarti_tipi"]);
        }
        const baremHatasi = baremTablosuDogrula(barem_tablosu);
        if (baremHatasi) return validasyonHatasi(baremHatasi, ["barem_tablosu"]);
        if (barem_tablosu[0].min_puan <= 0) return validasyonHatasi("İlk puan sınırı sıfırdan büyük olmalıdır.", ["barem_tablosu"]);
        if (satis_sarti_tipi === "siparissiz_cek" && barem_tablosu.some((barem: { adet: number; mal_fazlasi: number }) => barem.adet !== 0 || barem.mal_fazlasi !== 0)) {
          return validasyonHatasi("Siparişsiz çek yayınında adet ve mal fazlası bulunamaz.", ["barem_tablosu"]);
        }
        if (satis_sarti_tipi !== "siparissiz_cek" && barem_tablosu.some((barem: { adet: number }) => barem.adet <= 0)) {
          return validasyonHatasi("Sipariş sunulan yayınlarda her baremin sipariş adedi pozitif olmalıdır.", ["barem_tablosu"]);
        }
        if (karsilik_puan != null || karsilik_tl != null) {
          return validasyonHatasi("E-Club puan–TL karşılığı admin firma tanımından alınır.", ["karsilik_puan", "karsilik_tl"]);
        }
        const { data: kaynakTalep, error: firmaHatasi } = await adminSupabase.from("talepler").select("firma_id").eq("talep_id", talepBilgisi.talep_id).single();
        if (firmaHatasi) return hataYaniti("Yayının firması doğrulanamadı.", "E-Club firma kimliği", firmaHatasi);
        const { data: firmaTanimi, error: tanimHatasi } = await adminSupabase.from("eclub_firma_cek_tanimlari").select("karsilik_puan,karsilik_tl").eq("firma_id", kaynakTalep.firma_id).maybeSingle();
        if (tanimHatasi) return hataYaniti("Firma puan–TL tanımı alınamadı.", "E-Club firma tanımı", tanimHatasi);
        if (!firmaTanimi || !firmaCekDegerleriGecerli(firmaTanimi.karsilik_puan, firmaTanimi.karsilik_tl)) {
          return isKuraluHatasi("Bu firma için admin tarafından puan–TL karşılığı tanımlanmalıdır.");
        }
        if (satis_sarti_tipi === "serbest_siparis" && (!Number.isInteger(gizli_sart_katlama_orani) || gizli_sart_katlama_orani <= 0 || gizli_sart_katlama_orani > 200)) {
          return validasyonHatasi("Siparişle çek artış oranı 1-200 arasında tam sayı olmalıdır.", ["gizli_sart_katlama_orani"]);
        }
        if (satis_sarti_tipi !== "serbest_siparis" && gizli_sart_katlama_orani != null) return validasyonHatasi("Bu modelde çek artış oranı bulunamaz.", ["gizli_sart_katlama_orani"]);
      } else if (satis_sarti_tipi != null || gizli_sart_katlama_orani != null || barem_tablosu != null || karsilik_puan != null || karsilik_tl != null) {
        return validasyonHatasi("Yalnız puan yayınında çek veya sipariş koşulu bulunamaz.", ["cek_karsiligi_var_mi"]);
      }
    }

    let kayitliBarkod: string | null = null;
    if (eczanemHedefi) {
      if (tekrar_periyot_gun !== undefined && tekrar_periyot_gun !== null) {
        return validasyonHatasi("Eczanem yayınında tekrar periyodu bulunmaz.", ["tekrar_periyot_gun"]);
      }

      const { data: talepUrun } = await adminSupabase
        .from("talepler")
        .select("urun_id, firma_id")
        .eq("talep_id", talepBilgisi.talep_id)
        .single();
      if (!talepUrun?.urun_id) return isKuraluHatasi("Eczanem yayınının ürünü bulunamadı.");
      if (!eczanemIndirimsiz) {
        const { data: urunFirma, error: urunFirmaHatasi } = await adminSupabase.from("urunler").select("firma_id, barkod").eq("urun_id", talepUrun.urun_id).eq("firma_id", talepUrun.firma_id).single();
        if (urunFirmaHatasi) return hataYaniti("Ürünün firması alınamadı.", "Eczanem ürün firması", urunFirmaHatasi);
        kayitliBarkod = urunFirma.barkod;
        const { data: oran, error: oranHatasi } = await adminSupabase.from("eczanem_firma_cek_tanimlari").select("karsilik_puan,karsilik_tl").eq("firma_id", urunFirma.firma_id).maybeSingle();
        if (oranHatasi) return hataYaniti("Firma puan–TL tanımı alınamadı.", "Eczanem firma tanımı", oranHatasi);
        if (!oran || !firmaCekDegerleriGecerli(oran.karsilik_puan, oran.karsilik_tl)) return isKuraluHatasi("Bu firma için Eczanem Çek Yönetimi bölümünde puan–TL karşılığı tanımlanmalıdır.");
      }
      const kosulHatasi = eczanemKazanimKosullariHatasi(eczanem_kazanim_modeli, {
        barkod: eczanemIndirimsiz ? barkod : kayitliBarkod, puan: karsilik_puan, tl: karsilik_tl, satisFiyati: satis_fiyati,
      });
      if (kosulHatasi) return validasyonHatasi(kosulHatasi, ["eczanem_kazanim_modeli", "karsilik_puan", "karsilik_tl", "satis_fiyati"]);
    } else {
      // E-Club kişileri yalnız tam izleme + doğru cevap puanı kazanır; bu hedefte
      // extra puan sözleşmenin parçası değildir. Saha yayınlarında ise zorunludur.
      if (eclubHedefi) {
        if (extra_puan !== undefined && extra_puan !== null) {
          return validasyonHatasi("Eczacı/Eczane Teknisyeni yayınında Extra puan bulunmaz.", ["extra_puan"]);
        }
      } else if (!puanAraligaUygunMu(extra_puan, puanAraliklari.extra)) {
        return validasyonHatasi(`Extra puan firma aralığına uygun değil. ${puanAraligiMetni(puanAraliklari.extra)}`, ["extra_puan"]);
      }
      if (tekrar_periyot_gun !== undefined && tekrar_periyot_gun !== null) {
        const secenekler = await tekrarPeriyotSecenekleri(adminSupabase);
        if (!secenekler.includes(tekrar_periyot_gun)) {
          return validasyonHatasi(
            `Tekrar periyodu geçersiz. Geçerli değerler: ${secenekler.join(", ")} gün.`,
            ["tekrar_periyot_gun"]
          );
        }
      }
    }

    if (!soruSeti.arac_durum_id) return isKuraluHatasi("Soru setinin öğrenme aracı bağlantısı eksik.");
    const soruSayisi = soruSeti.sorular?.length ?? 0;
    if (soruSayisi === 0) return isKuraluHatasi("Soru seti boş. Yayına alınamaz.");

    if (!eczanemIndirimsiz) {
      const { data: videoPuan, error: vpError } = await adminSupabase.from("ogrenme_araci_puanlari")
        .select("arac_puani").eq("arac_durum_id", soruSeti.arac_durum_id).maybeSingle();

      if (vpError && vpError.code !== "PGRST116") {
        return hataYaniti("Öğrenme aracı puanı sorgulanırken hata oluştu.", "öğrenme aracı puanı SELECT", vpError);
      }
      const aracPuani = videoPuan?.arac_puani;
      if (aracPuani === null || aracPuani === undefined) {
        return isKuraluHatasi("Öğrenme aracı puanı tanımlanmadan yayına alınamaz.");
      }

      if (!puanAraligaUygunMu(aracPuani, puanAraliklari.yayin)) return validasyonHatasi(`Kayıtlı yayın puanı güncel firma aralığına uygun değil. ${puanAraligiMetni(puanAraliklari.yayin)}`, ["video_puani"]);

      const { data: soruPuanlari, error: spError } = await adminSupabase
        .from("soru_seti_puanlari")
        .select("soru_index, soru_puani")
        .eq("soru_seti_durum_id", soru_seti_durum_id);

      if (spError) return hataYaniti("Soru puanları sorgulanırken hata oluştu.", "soru_seti_puanlari tablosu SELECT — soru_seti_durum_id kontrolü", spError);

      if (!soruPuanlari || soruPuanlari.length < soruSayisi) {
        return isKuraluHatasi(`Tüm sorulara puan atanmadan yayına alınamaz. ${soruPuanlari?.length ?? 0}/${soruSayisi} soru puanlandı.`);
      }

      if (soruPuanlari.some(p => !puanAraligaUygunMu(p.soru_puani, puanAraliklari.cevap))) return validasyonHatasi(`Kayıtlı doğru cevap puanları güncel firma aralığına uygun değil. ${puanAraligiMetni(puanAraliklari.cevap)}`, ["soru_puani"]);
      const puansizSoru = soruPuanlari.find(p => !p.soru_puani);
      if (puansizSoru) return isKuraluHatasi(`${puansizSoru.soru_index + 1}. sorunun puanı eksik. Tüm sorulara puan atanmalıdır.`);
    }

    const { data: mevcutYayin, error: myError } = await adminSupabase
      .from("yayin_yonetimi")
      .select("yayin_id")
      .eq("soru_seti_durum_id", soru_seti_durum_id)
      .single();

    if (myError && myError.code !== "PGRST116") {
      return hataYaniti("Yayın durumu sorgulanırken hata oluştu.", "yayin_yonetimi tablosu SELECT — mevcut yayın kontrolü", myError);
    }
    if (mevcutYayin) return isKuraluHatasi("Bu öğrenme içeriği zaten yayına alınmış.");

    // Tarih bazlı yayın (opsiyonel): gün seçildiyse yayın 'planlandi' doğar,
    // yayin_tarihi = o gün 07:00 TR (puan penceresi açılışı; TR sabit UTC+3).
    // Tüketici ekranları durum='yayinda' süzdüğünden tarihi gelmeden görünmez;
    // aktivasyon (durum + tur-1 + bildirimler) pg_cron'daki tek kaynaktan koşar:
    // yayin_planlananlari_aktive — scripts/sql/yayin_aktivasyon.sql.
    const { yayin_gunu } = body;
    let planliTarih: Date | null = null;
    if (yayin_gunu !== undefined && yayin_gunu !== null && yayin_gunu !== "") {
      if (typeof yayin_gunu !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(yayin_gunu)) {
        return validasyonHatasi("yayin_gunu YYYY-AA-GG biçiminde olmalıdır.", ["yayin_gunu"]);
      }
      const aday = new Date(`${yayin_gunu}T07:00:00+03:00`);
      if (isNaN(aday.getTime())) return validasyonHatasi("yayin_gunu geçerli bir tarih değil.", ["yayin_gunu"]);
      // O günün 07:00'i geçmişse (bugün dahil) plan anlamsızdır — hemen yayınlanır.
      if (aday.getTime() > Date.now()) planliTarih = aday;
    }

    // Video, üreticiyi Bunny'nin anlık durumuna bağlamaz. Hazır Video zinciri
    // webhook/mutabakat ile arka planda tamamlanır; yayın adayı oluştuğunda üretici
    // kararını verebilir. Diğer dosya türlerinin doğrulama kapıları korunur.
    const { data: aracDurum, error: aracDurumError } = await adminSupabase.from("ogrenme_araci_durumu")
        .select("arac_id, durum, ogrenme_araclari!inner(arac_turu, dosya_yolu, kapak_yolu, transkript_yolu, sure_saniye, sayfa_sayisi, genislik, yukseklik, metadata, metadata_dogrulandi)")
        .eq("arac_durum_id", soruSeti.arac_durum_id).maybeSingle();
    const arac = Array.isArray(aracDurum?.ogrenme_araclari) ? aracDurum.ogrenme_araclari[0] : aracDurum?.ogrenme_araclari;
    if (aracDurumError || !arac) {
      return isKuraluHatasi("Öğrenme aracı kaydı doğrulanamadı.");
    }
    const agoraMetadata = arac.metadata as Record<string, unknown> | null;
    if (agoraMetadata?.agora_siparis_id && agoraMetadata.agora_yayin_ayarlari !== true) {
      return isKuraluHatasi("Agora Yayınları sayfasında hedef rol ve ürün ayarlarını tamamlayın.");
    }
    if (arac.arac_turu !== "video" && (aracDurum?.durum !== "onaylandi" || !arac.metadata_dogrulandi || !arac.dosya_yolu)) {
      return isKuraluHatasi("Öğrenme aracı onayı ve dosya doğrulaması tamamlanmadan yayımlanamaz.");
    }
    if (arac.arac_turu !== "video") {
      const kapakKapisi = kapakYayinKapisiDogrula({ kapakYolu: arac.kapak_yolu, metadata: arac.metadata as Record<string, unknown> | null });
      if (!kapakKapisi.ok) return isKuraluHatasi(kapakKapisi.hata);
      if (arac.arac_turu === "podcast" && Number(arac.sure_saniye) <= 0) {
        return isKuraluHatasi("Podcast ses ve süre doğrulaması tamamlanmadan yayımlanamaz.");
      }
      if (arac.arac_turu === "gorsel" && (Number(arac.genislik) <= 0 || Number(arac.yukseklik) <= 0)) {
        return isKuraluHatasi("Görsel dosyası ve ölçüleri doğrulanmadan yayımlanamaz.");
      }
      if (arac.arac_turu === "flip_pdf" && Number(arac.sayfa_sayisi) <= 0) {
        return isKuraluHatasi("Literatür dosyası ve sayfa sayısı doğrulanmadan yayımlanamaz.");
      }
    }

    const simdi = new Date().toISOString();
    const yayinKaydi = {
      soru_seti_durum_id,
      arac_durum_id: soruSeti.arac_durum_id ?? null,
      uretici_id: user.id,
      ...(eczanemHedefi ? { eczanem_token_hesap_turu: tokenHesabi } : {}),
      ...(!eczanemHedefi ? { token_hesap_turu: yayinTokenHesabi } : {}),
      eczanem_kazanim_modeli: eczanemHedefi ? eczanem_kazanim_modeli : null,
      durum: planliTarih ? "planlandi" : "yayinda",
      yayin_tarihi: planliTarih ? planliTarih.toISOString() : simdi,
      // E-Club'da ileri sarma puan kayıplı olarak açıktır; Extra puan yoktur.
      // Eczanem'de her ikisi de kapalı, saha yayınlarında mevcut karar korunur.
      ileri_sarma_acik: eczanemHedefi ? false : eclubHedefi ? true : (ileri_sarma_acik ?? false),
      extra_puan: eczanemHedefi || eclubHedefi ? null : extra_puan,
      hedef_roller: hedefRoller,
      tekrar_periyot_gun: eczanemHedefi ? null : (tekrar_periyot_gun ?? null),
      satis_sarti_tipi: eclubHedefi && cek_karsiligi_var_mi ? (satis_sarti_tipi ?? "satis_sartli") : null,
      gizli_sart_katlama_orani: eclubHedefi && cek_karsiligi_var_mi && satis_sarti_tipi === "serbest_siparis" ? (gizli_sart_katlama_orani ?? 20) : null,
      barem_tablosu: eclubHedefi && cek_karsiligi_var_mi ? barem_tablosu : null,
      karsilik_puan: null,
      karsilik_tl: null,
      cek_karsiligi_var_mi: eclubHedefi || sahaHedefi ? cek_karsiligi_var_mi : true,
      saha_puan_modeli: sahaHedefi ? (cek_karsiligi_var_mi ? "tl_karsilikli" : "tlsiz") : null,
    };
    const { data: yeniYayin, error: yayinError } = eczanemHedefi && !eczanemIndirimsiz
      ? await adminSupabase.rpc("eczanem_indirimli_yayin_olustur", {
          p_uretici_id: user.id,
          p_soru_seti_durum_id: soru_seti_durum_id,
          p_barkod: kayitliBarkod,
          p_satis_fiyati: satis_fiyati,
          p_hesap_turu: tokenHesabi,
          p_planli_tarih: planliTarih?.toISOString() ?? null,
        }).single<{ yayin_id: string; durum: string; yayin_tarihi: string }>()
      : await adminSupabase.from("yayin_yonetimi")
          .insert(yayinKaydi)
          .select("yayin_id, durum, yayin_tarihi")
          .single();

    if (yayinError) {
      const tokenHatasi = yayinTokenHatasi(yayinError);
      if (tokenHatasi) return isKuraluHatasi(tokenHatasi);
      return hataYaniti("Yayına alınamadı.", "yayin_yonetimi tablosu INSERT", yayinError);
    }

    const yayinKontrol = veriKontrol(yeniYayin, "yayin_yonetimi tablosu INSERT — dönen veri", "Yayın oluşturuldu ancak veri döndürülemedi.");
    if (!yayinKontrol.gecerli) return yayinKontrol.yanit;

    // Planlı yayın: tur-1 ve tüketici bildirimleri AKTİVASYON anına ertelenir
    // (yayin_planlananlari_aktive üretir) — burada üretilirse tarih gelmeden
    // bildirim gider ve tur penceresi erken başlardı.
    if (planliTarih) {
      return NextResponse.json({
        mesaj: `Yayın ${planliTarih.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" })} 07:00 için planlandı.`,
        yayin: yeniYayin,
      }, { status: 201 });
    }

    // Tur-1 kaydı — yayının ilk turu (tek kaynak: lib/tur/kayit.ts).
    // Başarısızlıkta yayın geri alınmaz; gecerliTur() eksik tur-1'i kendini onararak açar (U3).
    const turSonuc = await turKaydiAc(adminSupabase, {
      yayin_id: yeniYayin.yayin_id,
      tur_no: 1,
      acilis_turu: "ilk_yayin",
      baslangic_tarihi: simdi,
    });
    if (!turSonuc.ok) {
      console.error("[UYARI] Tur-1 kaydı açılamadı:", { yayin_id: yeniYayin.yayin_id, hata: turSonuc.error });
    }

    // Token kaydı, ilk gerçek gönderimin alıcı listesini saklar. Bildirim/push
    // başarısızlığı tüketimi geri almaz; alıcının içeriği açması beklenmez.
    try {
      const [{ data: yayinDetay }, { data: alicilar, error: aliciHatasi }] = await Promise.all([
        adminSupabase.from("v_yayin_detay").select("urun_adi, firma_id, takim_id").eq("yayin_id", yeniYayin.yayin_id).single(),
        adminSupabase.rpc("cogniti_token_yayin_gonderim_alicilari", { p_yayin_id: yeniYayin.yayin_id }),
      ]);
      if (aliciHatasi) throw new Error("Yayın gönderim alıcıları okunamadı.");
      const hedefIdler = (alicilar ?? []).map((k: { kullanici_id: string }) => k.kullanici_id);
      if (hedefIdler.length > 0) {
        await cokluBildirimOlustur({
          adminSupabase, alici_idler: hedefIdler, gonderen_id: user.id,
          kayit_turu: "yayin", kayit_id: yeniYayin.yayin_id,
          mesaj: `Yeni öğrenme içeriği yayında: ${yayinDetay?.urun_adi ?? "-"}`,
        });
      }

      let bmIdler: string[] = [];
      if (sahaHedefi && yayinDetay?.firma_id) {
        let bmSorgu = adminSupabase
          .from("kullanicilar")
          .select("kullanici_id")
          .eq("firma_id", yayinDetay.firma_id)
          .eq("rol", "bm")
          .eq("aktif_mi", true);
        if (yayinDetay.takim_id) {
          bmSorgu = bmSorgu.eq("takim_id", yayinDetay.takim_id);
        }
        const { data: bmler } = await bmSorgu;
        bmIdler = (bmler ?? []).map((k: { kullanici_id: string }) => k.kullanici_id);
        if (bmIdler.length > 0) {
          await cokluBildirimOlustur({
            adminSupabase,
            alici_idler: bmIdler,
            gonderen_id: user.id,
            kayit_turu: "yayin",
            kayit_id: yeniYayin.yayin_id,
            mesaj: `Ekibinize önerebileceğiniz yeni öğrenme içeriği yayında: ${yayinDetay?.urun_adi ?? "-"}`,
          });
        }
      }

      const pushAlicilar = [...new Set([...hedefIdler, ...bmIdler])];
      if (pushAlicilar.length > 0) {
        pushYayinlaArkada(adminSupabase, "video_yayini", pushAlicilar, { yayinId: yeniYayin.yayin_id });
      }
    } catch (bildirimHatasi) {
      console.error("[UYARI] Yayın bildirimleri gönderilemedi:", bildirimHatasi);
    }

    return NextResponse.json({ mesaj: "Öğrenme içeriği yayına alındı.", yayin: yeniYayin }, { status: 201 });

  } catch (err) {
    return sunucuHatasi(err, "POST /yayin-yonetimi/api/yayinlar");
  }
}
