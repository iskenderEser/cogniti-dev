// app/admin/api/kutuphane/hastaliklar/route.ts
// Yalnız Cogniti Admin: Sistem hastalıklarını, tedavi seçeneklerini ve rol notlarını yönetir.

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { adminGirisKontrol } from "@/lib/utils/adminGirisKontrol";
import { hataYaniti, sunucuHatasi } from "@/lib/utils/hataIsle";
import { kutuphaneMedyaImzaliUrl, kutuphaneMedyaSil } from "@/lib/kutuphane/medya";
import {
  hastalikGirdisiDogrula,
  kutuphaneUuidMi,
  type KutuphaneHastalik,
} from "@/lib/kutuphane/tipler";

function hastalikUrlEkle(h: KutuphaneHastalik): KutuphaneHastalik {
  return {
    ...h,
    mekanizma_gorsel_url: kutuphaneMedyaImzaliUrl(h.mekanizma_gorsel_yolu, "gorsel"),
    hastalik_ses_url: kutuphaneMedyaImzaliUrl(h.hastalik_ses_yolu, "ses"),
    tedavi_ses_url: kutuphaneMedyaImzaliUrl(h.tedavi_ses_yolu, "ses"),
  };
}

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

    const dogrulama = hastalikGirdisiDogrula(kayit);
    if (!dogrulama.ok) {
      return NextResponse.json({ hata: dogrulama.hata }, { status: 400 });
    }

    const db = createAdminClient();
    const { data, error } = await db
      .from("kutuphane_hastaliklar")
      .insert({ sistem_id: kayit.sistem_id, ...dogrulama.veri })
      .select("*")
      .single();

    if (error?.code === "23505") {
      return NextResponse.json({ hata: "Bu sistemde aynı kısa adrese (slug) sahip bir hastalık zaten var." }, { status: 422 });
    }
    if (error || !data) {
      return hataYaniti("Hastalık eklenemedi.", "kutuphane_hastaliklar INSERT", error);
    }

    return NextResponse.json({
      mesaj: "Hastalık eklendi.",
      hastalik: hastalikUrlEkle(data as KutuphaneHastalik),
    }, { status: 201 });
  } catch (err) {
    return sunucuHatasi(err, "POST /admin/api/kutuphane/hastaliklar");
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
    if (!kutuphaneUuidMi(kayit.hastalik_id)) {
      return NextResponse.json({ hata: "Geçerli hastalık kimliği zorunludur." }, { status: 400 });
    }

    const dogrulama = hastalikGirdisiDogrula(kayit);
    if (!dogrulama.ok) {
      return NextResponse.json({ hata: dogrulama.hata }, { status: 400 });
    }

    const db = createAdminClient();
    const { data, error } = await db
      .from("kutuphane_hastaliklar")
      .update(dogrulama.veri)
      .eq("hastalik_id", kayit.hastalik_id)
      .select("*")
      .maybeSingle();

    if (error?.code === "23505") {
      return NextResponse.json({ hata: "Bu sistemde aynı kısa adrese (slug) sahip başka bir hastalık var." }, { status: 422 });
    }
    if (error) {
      return hataYaniti("Hastalık güncellenemedi.", "kutuphane_hastaliklar UPDATE", error);
    }
    if (!data) {
      return NextResponse.json({ hata: "Hastalık bulunamadı." }, { status: 404 });
    }

    return NextResponse.json({
      mesaj: "Hastalık güncellendi.",
      hastalik: hastalikUrlEkle(data as KutuphaneHastalik),
    });
  } catch (err) {
    return sunucuHatasi(err, "PATCH /admin/api/kutuphane/hastaliklar");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const body = await request.json().catch(() => null);
    const hastalikId = body && typeof body === "object" ? (body as Record<string, unknown>).hastalik_id : null;
    if (!kutuphaneUuidMi(hastalikId)) {
      return NextResponse.json({ hata: "Geçerli hastalık kimliği zorunludur." }, { status: 400 });
    }

    const db = createAdminClient();
    const { data: mevcut } = await db
      .from("kutuphane_hastaliklar")
      .select("mekanizma_gorsel_yolu, hastalik_ses_yolu, tedavi_ses_yolu")
      .eq("hastalik_id", hastalikId)
      .maybeSingle();

    if (!mevcut) {
      return NextResponse.json({ hata: "Hastalık bulunamadı." }, { status: 404 });
    }

    const { error } = await db
      .from("kutuphane_hastaliklar")
      .delete()
      .eq("hastalik_id", hastalikId);

    if (error) {
      return hataYaniti("Hastalık silinemedi.", "kutuphane_hastaliklar DELETE", error);
    }

    if (mevcut.mekanizma_gorsel_yolu) void kutuphaneMedyaSil(mevcut.mekanizma_gorsel_yolu, "gorsel");
    if (mevcut.hastalik_ses_yolu) void kutuphaneMedyaSil(mevcut.hastalik_ses_yolu, "ses");
    if (mevcut.tedavi_ses_yolu) void kutuphaneMedyaSil(mevcut.tedavi_ses_yolu, "ses");

    return NextResponse.json({ silindi: true, mesaj: "Hastalık silindi." });
  } catch (err) {
    return sunucuHatasi(err, "DELETE /admin/api/kutuphane/hastaliklar");
  }
}
