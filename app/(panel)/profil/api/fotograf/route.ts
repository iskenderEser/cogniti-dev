import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { hataYaniti, sunucuHatasi, yetkiHatasi, validasyonHatasi, isKuraluHatasi } from "@/lib/utils/hataIsle";
import {
  PROFIL_FOTO_LIMITLERI,
  profilFotoBaytTuru,
  kendiProfilFotoDosyaAdi,
} from "@/lib/profil/fotoDogrula";

const BUCKET = "profil-fotograflari";

async function kullaniciKimlikKontrol() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { ok: false as const, yanit: yetkiHatasi() };

  const adminSupabase = createAdminClient();
  const { data: kimlik, error: kimlikError } = await adminSupabase
    .from("v_auth_kimlik_admin")
    .select("kimlik_turu")
    .eq("auth_id", user.id)
    .maybeSingle();

  if (kimlikError || !kimlik) {
    return {
      ok: false as const,
      yanit: hataYaniti("Kimlik bilgisi alınamadı.", "v_auth_kimlik_admin SELECT — profil fotoğrafı", kimlikError),
    };
  }
  if (kimlik.kimlik_turu !== "kullanici") {
    return {
      ok: false as const,
      yanit: isKuraluHatasi("E-Club profilinde fotoğraf yönetimi henüz bulunmuyor."),
    };
  }

  return { ok: true as const, user, adminSupabase };
}

export async function POST(request: NextRequest) {
  try {
    const kontrol = await kullaniciKimlikKontrol();
    if (!kontrol.ok) return kontrol.yanit;
    const { user, adminSupabase } = kontrol;

    const formData = await request.formData();
    const dosya = formData.get("dosya");
    if (!dosya || !(dosya instanceof File)) {
      return validasyonHatasi("Fotoğraf dosyası zorunludur.", ["dosya"]);
    }
    if (dosya.size <= 0) {
      return validasyonHatasi("Seçilen dosya boş veya geçersiz.", ["dosya"]);
    }
    if (dosya.size > PROFIL_FOTO_LIMITLERI.MAKS_CIKTI_BYTE) {
      return validasyonHatasi("Optimize edilmiş fotoğraf boyutu sınırı aşıyor (maksimum 500 KB).", ["dosya"]);
    }

    const buffer = new Uint8Array(await dosya.arrayBuffer());
    const tur = profilFotoBaytTuru(buffer);
    if (!tur) {
      return validasyonHatasi("Sadece geçerli JPG, PNG veya WebP görselleri kabul edilir.", ["dosya"]);
    }

    const { data: mevcut } = await adminSupabase
      .from("kullanicilar")
      .select("fotograf_url")
      .eq("kullanici_id", user.id)
      .maybeSingle();

    const eskiDosyaAdi = kendiProfilFotoDosyaAdi(mevcut?.fotograf_url, user.id);
    const yeniDosyaAdi = `${user.id}-${Date.now()}.${tur.uzanti}`;

    const { error: uploadError } = await adminSupabase.storage
      .from(BUCKET)
      .upload(yeniDosyaAdi, buffer, { contentType: tur.mime, upsert: false });

    if (uploadError) {
      return hataYaniti("Fotoğraf yüklenemedi.", "profil-fotograflari storage upload", uploadError);
    }

    const { data: urlData } = adminSupabase.storage.from(BUCKET).getPublicUrl(yeniDosyaAdi);
    const fotograf_url = urlData.publicUrl;

    const { error: updateError } = await adminSupabase
      .from("kullanicilar")
      .update({ fotograf_url })
      .eq("kullanici_id", user.id);

    if (updateError) {
      await adminSupabase.storage.from(BUCKET).remove([yeniDosyaAdi]).catch(() => {});
      return hataYaniti("Fotoğraf kaydedilemedi.", "kullanicilar tablosu UPDATE — fotograf_url", updateError);
    }

    if (eskiDosyaAdi && eskiDosyaAdi !== yeniDosyaAdi) {
      await adminSupabase.storage.from(BUCKET).remove([eskiDosyaAdi]).catch(() => {});
    }

    return NextResponse.json({ mesaj: "Fotoğraf güncellendi.", fotograf_url }, { status: 200 });
  } catch (err) {
    return sunucuHatasi(err, "POST /profil/api/fotograf");
  }
}

export async function DELETE() {
  try {
    const kontrol = await kullaniciKimlikKontrol();
    if (!kontrol.ok) return kontrol.yanit;
    const { user, adminSupabase } = kontrol;

    const { data: mevcut } = await adminSupabase
      .from("kullanicilar")
      .select("fotograf_url")
      .eq("kullanici_id", user.id)
      .maybeSingle();

    const eskiDosyaAdi = kendiProfilFotoDosyaAdi(mevcut?.fotograf_url, user.id);

    const { error: updateError } = await adminSupabase
      .from("kullanicilar")
      .update({ fotograf_url: null })
      .eq("kullanici_id", user.id);

    if (updateError) {
      return hataYaniti("Fotoğraf silinemedi.", "kullanicilar tablosu UPDATE — fotograf_url null", updateError);
    }

    if (eskiDosyaAdi) {
      await adminSupabase.storage.from(BUCKET).remove([eskiDosyaAdi]).catch(() => {});
    }

    return NextResponse.json({ mesaj: "Fotoğraf silindi.", fotograf_url: null }, { status: 200 });
  } catch (err) {
    return sunucuHatasi(err, "DELETE /profil/api/fotograf");
  }
}
