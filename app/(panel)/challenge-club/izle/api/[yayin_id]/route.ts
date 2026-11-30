import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { hataYaniti, sunucuHatasi, yetkiHatasi, rolHatasi, validasyonHatasi, isKuraluHatasi } from "@/lib/utils/hataIsle";
import { rolCozucu } from "@/lib/utils/rolCozucu";
import { yayinVideoUrlCoz } from "@/lib/ogrenmeAraci/yayinThumbnail";
import { SUREC9_TOAST } from "@/lib/bildirimler/toastMesajlari";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ yayin_id: string }> }
) {
  try {
    const { yayin_id } = await params;
    if (!yayin_id) return validasyonHatasi("yayin_id zorunludur.", ["yayin_id"]);

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return yetkiHatasi();

    const adminSupabase = createAdminClient();
    const rol = await rolCozucu(adminSupabase, user.id);
    if (rol !== "bm") {
      return rolHatasi("Challenge Club yalnızca BM rolündeki kullanıcılar içindir.");
    }

    const { data: bmKullanici, error: bmError } = await adminSupabase
      .from("kullanicilar")
      .select("firma_id, aktif_mi")
      .eq("kullanici_id", user.id)
      .single();
    if (bmError || !bmKullanici) {
      return hataYaniti("BM kullanıcı bilgisi alınamadı.", "kullanicilar SELECT — CC izleme detayı", bmError);
    }
    if (!bmKullanici.aktif_mi || !bmKullanici.firma_id) {
      return rolHatasi("Aktif olmayan BM kullanıcısı C-Club videosu izleyemez.");
    }

    const { data: bmFirma, error: firmaError } = await adminSupabase
      .from("firmalar")
      .select("aktif, cc_aktif")
      .eq("firma_id", bmKullanici.firma_id)
      .single();
    if (firmaError || !bmFirma) {
      return hataYaniti("Firma bilgisi alınamadı.", "firmalar SELECT — CC izleme detayı", firmaError);
    }
    if (!bmFirma.aktif || !bmFirma.cc_aktif) {
      return rolHatasi("Firmanızda C-Club erişimi kapalıdır.");
    }

    const [{ data, error }, { data: yayinYonetimi, error: yyError }] = await Promise.all([
      adminSupabase
        .from("v_yayin_detay")
        .select("yayin_id, firma_id, urun_adi, teknik_adi, video_url, hedef_roller, durum, arac_id, arac_turu, arac_dosya_yolu, arac_metadata")
        .eq("yayin_id", yayin_id)
        .single(),
      adminSupabase
        .from("yayin_yonetimi")
        .select("ileri_sarma_acik")
        .eq("yayin_id", yayin_id)
        .single(),
    ]);

    if (error || !data) {
      return hataYaniti("Yayın bulunamadı.", "v_yayin_detay SELECT", error, 404);
    }
    if (!(data.hedef_roller ?? []).includes("bm")) {
      return isKuraluHatasi("Bu yayın Challenge Club kanalı için değil.");
    }
    if (data.firma_id !== bmKullanici.firma_id) {
      return rolHatasi("Bu C-Club yayını firmanıza ait değil.");
    }
    if (data.durum !== "yayinda") {
      return isKuraluHatasi(SUREC9_TOAST.icerikYayindaDegil);
    }
    if (yyError || !yayinYonetimi) {
      return hataYaniti("Yayın izleme ayarı çekilemedi.", "yayin_yonetimi SELECT — ileri_sarma_acik", yyError);
    }

    return NextResponse.json(
      {
        yayin: {
          yayin_id: data.yayin_id,
          urun_adi: data.urun_adi,
          teknik_adi: data.teknik_adi,
          video_url: yayinVideoUrlCoz(data),
          ileri_sarma_acik: yayinYonetimi.ileri_sarma_acik ?? false,
          arac_id: data.arac_id ?? null,
          arac_turu: data.arac_turu ?? "video",
        },
      },
      { status: 200, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return sunucuHatasi(err, "GET /challenge-club/izle/api/[yayin_id]");
  }
}
