// lib/kutuphane/erisim.ts
// Biblio (Tıbbi Bilgi Kütüphanesi) sunucu erişim denetleyicisi.
//
// Kurallar:
//   - Eczanem müşterileri (musteri) hiçbir koşulda erişemez.
//   - Cogniti admini (aktif) her zaman erişir (yönetim + kullanıcı önizlemesi).
//   - Firma iç rolleri (firma_admin hariç): kendi firmasında aktif=true ve kutuphane_aktif=true ise erişir.
//   - E-Club kişileri (eczacı / teknisyen): en az bir aktif bağlı firmada
//     aktif=true, eclub_aktif=true ve kutuphane_aktif=true ise erişir.

import type { SupabaseClient } from "@supabase/supabase-js";
import { eclubKisiErisimi } from "@/lib/eclub/kisiErisim";
import { ADMIN_ROLLER, FIRMA_ADMIN_ROLU, MUSTERI_ROLU } from "@/lib/utils/roller";
import type { KimlikTuru } from "@/types/auth";

export type KutuphaneErisimSonucu =
  | {
      ok: false;
      durum: number;
      hata: string;
    }
  | {
      ok: true;
      acik: boolean;
      adminMi: boolean;
      musteriMi: boolean;
      rol: string;
      kimlikTuru: KimlikTuru | null;
      firmaId: string | null;
    };

export async function kutuphaneErisimiDogrula(
  db: SupabaseClient,
  authUserId: string
): Promise<KutuphaneErisimSonucu> {
  const { data: kimlik, error: kimlikHatasi } = await db
    .from("v_auth_kimlik_admin")
    .select("kimlik_turu, rol, aktif_mi, firma_id")
    .eq("auth_id", authUserId)
    .maybeSingle();

  if (kimlikHatasi) {
    return { ok: false, durum: 503, hata: "Biblio erişimi doğrulanamadı." };
  }

  if (!kimlik) {
    return {
      ok: true,
      acik: false,
      adminMi: false,
      musteriMi: false,
      rol: "",
      kimlikTuru: null,
      firmaId: null,
    };
  }

  const kimlikTuru = kimlik.kimlik_turu as KimlikTuru;
  const rol = (kimlik.rol ?? "").trim().toLowerCase();

  // Eczanem müşterisi kesinlikle erişemez.
  if (kimlikTuru === "musteri" || rol === MUSTERI_ROLU) {
    return {
      ok: true,
      acik: false,
      adminMi: false,
      musteriMi: true,
      rol: MUSTERI_ROLU,
      kimlikTuru: "musteri",
      firmaId: null,
    };
  }

  // Cogniti merkezi admini her zaman erişir (aktif kayıt zorunlu).
  if (kimlikTuru === "kullanici" && ADMIN_ROLLER.includes(rol)) {
    const aktif = kimlik.aktif_mi === true;
    return {
      ok: true,
      acik: aktif,
      adminMi: aktif,
      musteriMi: false,
      rol,
      kimlikTuru,
      firmaId: kimlik.firma_id ?? null,
    };
  }

  // Firma admini panel kabuğuna değil yalnız kendi /admin ekranına sınırlandırılmıştır.
  if (kimlikTuru === "kullanici" && rol === FIRMA_ADMIN_ROLU) {
    return {
      ok: true,
      acik: false,
      adminMi: false,
      musteriMi: false,
      rol,
      kimlikTuru,
      firmaId: kimlik.firma_id ?? null,
    };
  }

  // Firma iç kullanıcıları: kullanıcı aktif + firma aktif + firmalar.kutuphane_aktif = true.
  if (kimlikTuru === "kullanici") {
    if (kimlik.aktif_mi !== true || !kimlik.firma_id) {
      return {
        ok: true,
        acik: false,
        adminMi: false,
        musteriMi: false,
        rol,
        kimlikTuru,
        firmaId: kimlik.firma_id ?? null,
      };
    }

    const { data: firma, error: firmaHatasi } = await db
      .from("firmalar")
      .select("aktif, kutuphane_aktif")
      .eq("firma_id", kimlik.firma_id)
      .maybeSingle();

    if (firmaHatasi) {
      return { ok: false, durum: 503, hata: "Firma Biblio durumu doğrulanamadı." };
    }

    return {
      ok: true,
      acik: firma?.aktif === true && firma?.kutuphane_aktif === true,
      adminMi: false,
      musteriMi: false,
      rol,
      kimlikTuru,
      firmaId: kimlik.firma_id,
    };
  }

  // E-Club kişisi (eczacı / eczane teknisyeni): aktif eczane → aktif firma zincirinde
  // eclub_aktif=true ve kutuphane_aktif=true olan en az bir firma gerekir.
  if (kimlikTuru === "eclub_kisi") {
    try {
      const eclubErisim = await eclubKisiErisimi(db, authUserId);
      return {
        ok: true,
        acik: Boolean(eclubErisim.kisi && eclubErisim.kutuphane_aktif),
        adminMi: false,
        musteriMi: false,
        rol,
        kimlikTuru,
        firmaId: null,
      };
    } catch {
      return { ok: false, durum: 503, hata: "E-Club Biblio erişimi doğrulanamadı." };
    }
  }

  return {
    ok: true,
    acik: false,
    adminMi: false,
    musteriMi: false,
    rol,
    kimlikTuru,
    firmaId: null,
  };
}
