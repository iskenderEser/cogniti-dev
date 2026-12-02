// app/admin/api/kutuphane/sorular/route.ts
// Yalnız Cogniti Admin: Biblio mini pekiştirme sorularını ekler, günceller ve siler.

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { adminGirisKontrol } from "@/lib/utils/adminGirisKontrol";
import { hataYaniti, sunucuHatasi } from "@/lib/utils/hataIsle";
import { kutuphaneUuidMi, soruGirdisiDogrula } from "@/lib/kutuphane/tipler";

export async function POST(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ hata: "Geçersiz istek gövdesi." }, { status: 400 });
    }
    const kayit = body as Record<string, unknown>;
    if (!kutuphaneUuidMi(kayit.sistem_id)) {
      return NextResponse.json({ hata: "Geçerli sistem kimliği zorunludur." }, { status: 400 });
    }

    const dogrulama = soruGirdisiDogrula(kayit);
    if (!dogrulama.ok) {
      return NextResponse.json({ hata: dogrulama.hata }, { status: 400 });
    }

    const db = createAdminClient();
    const { data, error } = await db
      .from("kutuphane_sorular")
      .insert({ sistem_id: kayit.sistem_id, ...dogrulama.veri })
      .select("*")
      .single();

    if (error || !data) {
      return hataYaniti("Soru eklenemedi.", "kutuphane_sorular INSERT", error);
    }

    return NextResponse.json({ mesaj: "Soru eklendi.", soru: data }, { status: 201 });
  } catch (err) {
    return sunucuHatasi(err, "POST /admin/api/kutuphane/sorular");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ hata: "Geçersiz istek gövdesi." }, { status: 400 });
    }
    const kayit = body as Record<string, unknown>;
    if (!kutuphaneUuidMi(kayit.soru_id)) {
      return NextResponse.json({ hata: "Geçerli soru kimliği zorunludur." }, { status: 400 });
    }

    const dogrulama = soruGirdisiDogrula(kayit);
    if (!dogrulama.ok) {
      return NextResponse.json({ hata: dogrulama.hata }, { status: 400 });
    }

    const db = createAdminClient();
    const { data, error } = await db
      .from("kutuphane_sorular")
      .update(dogrulama.veri)
      .eq("soru_id", kayit.soru_id)
      .select("*")
      .maybeSingle();

    if (error) {
      return hataYaniti("Soru güncellenemedi.", "kutuphane_sorular UPDATE", error);
    }
    if (!data) {
      return NextResponse.json({ hata: "Soru bulunamadı." }, { status: 404 });
    }

    return NextResponse.json({ mesaj: "Soru güncellendi.", soru: data });
  } catch (err) {
    return sunucuHatasi(err, "PATCH /admin/api/kutuphane/sorular");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const body = await request.json().catch(() => null);
    const soruId = body && typeof body === "object" ? (body as Record<string, unknown>).soru_id : null;
    if (!kutuphaneUuidMi(soruId)) {
      return NextResponse.json({ hata: "Geçerli soru kimliği zorunludur." }, { status: 400 });
    }

    const db = createAdminClient();
    const { error } = await db
      .from("kutuphane_sorular")
      .delete()
      .eq("soru_id", soruId);

    if (error) {
      return hataYaniti("Soru silinemedi.", "kutuphane_sorular DELETE", error);
    }

    return NextResponse.json({ silindi: true, mesaj: "Soru silindi." });
  } catch (err) {
    return sunucuHatasi(err, "DELETE /admin/api/kutuphane/sorular");
  }
}
