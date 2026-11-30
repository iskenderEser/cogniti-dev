import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { hataYaniti, sunucuHatasi, yetkiHatasi, rolHatasi, validasyonHatasi } from "@/lib/utils/hataIsle";
import { rolCozucu } from "@/lib/utils/rolCozucu";
import { URETICI_ROLLER } from "@/lib/utils/roller";
import { guvenliDosyaAdi } from "@/lib/utils/guvenliDosyaAdi";
import { uuidGecerliMi } from "@/lib/uretim/rpc";

const BUCKET = "talep-dosyalari";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const adminSupabase = createAdminClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return yetkiHatasi();

    const rol = await rolCozucu(adminSupabase, user.id);
    if (!URETICI_ROLLER.includes(rol)) {
      return rolHatasi("Yalnız talep açabilen üretici roller dosya yükleyebilir.");
    }

    const body = await request.json();
    const { talep_id, dosya_adi } = body as { talep_id?: unknown; dosya_adi?: unknown };

    if (typeof talep_id !== "string" || !uuidGecerliMi(talep_id)) {
      return validasyonHatasi("Geçerli talep_id zorunludur.", ["talep_id"]);
    }
    if (typeof dosya_adi !== "string" || !dosya_adi.trim()) {
      return validasyonHatasi("dosya_adi zorunludur.", ["dosya_adi"]);
    }

    const { data: talep, error: talepError } = await adminSupabase
      .from("talepler")
      .select("talep_id, uretici_id")
      .eq("talep_id", talep_id)
      .single();

    if (talepError || !talep) {
      return hataYaniti("Talep bulunamadı.", "talepler tablosu SELECT — talep_id", talepError, 404);
    }
    if (talep.uretici_id !== user.id) {
      return rolHatasi("Bu talebe dosya yükleme yetkiniz yok.");
    }

    const dosyaYolu = `${talep_id}/${Date.now()}_${guvenliDosyaAdi(dosya_adi.trim())}`;

    const { data: signedData, error: signedError } = await adminSupabase.storage
      .from(BUCKET)
      .createSignedUploadUrl(dosyaYolu);

    if (signedError || !signedData?.token) {
      return hataYaniti("İmzalı yükleme adresi oluşturulamadı.", "talep-dosyalari createSignedUploadUrl", signedError);
    }

    const { data: urlData } = adminSupabase.storage.from(BUCKET).getPublicUrl(dosyaYolu);

    return NextResponse.json(
      {
        dosya_yolu: dosyaYolu,
        token: signedData.token,
        url: urlData.publicUrl,
      },
      { status: 200 }
    );
  } catch (err) {
    return sunucuHatasi(err, "POST /talepler/api/dosyalar/yukleme-baslat");
  }
}
