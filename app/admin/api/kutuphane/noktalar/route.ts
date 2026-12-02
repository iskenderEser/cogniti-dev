// app/admin/api/kutuphane/noktalar/route.ts
// Yalnız Cogniti Admin: Sistemin 2D anatomi noktalarını ekler, günceller ve siler.

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { adminGirisKontrol } from "@/lib/utils/adminGirisKontrol";
import { hataYaniti, sunucuHatasi } from "@/lib/utils/hataIsle";
import { kutuphaneMedyaImzaliUrl, kutuphaneMedyaSil } from "@/lib/kutuphane/medya";
import {
  kutuphaneUuidMi,
  noktaGirdisiDogrula,
  type KutuphaneAnatomiNoktasi,
} from "@/lib/kutuphane/tipler";

function noktaUrlEkle(nokta: KutuphaneAnatomiNoktasi): KutuphaneAnatomiNoktasi {
  return {
    ...nokta,
    x_orani: Number(nokta.x_orani),
    y_orani: Number(nokta.y_orani),
    ses_url: kutuphaneMedyaImzaliUrl(nokta.ses_yolu, "ses"),
    yakin_plan_gorsel_url: kutuphaneMedyaImzaliUrl(nokta.yakin_plan_gorsel_yolu, "gorsel"),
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

    const dogrulama = noktaGirdisiDogrula(kayit);
    if (!dogrulama.ok) {
      return NextResponse.json({ hata: dogrulama.hata }, { status: 400 });
    }

    const db = createAdminClient();
    const { data, error } = await db
      .from("kutuphane_anatomi_noktalari")
      .insert({ sistem_id: kayit.sistem_id, ...dogrulama.veri })
      .select("*")
      .single();

    if (error || !data) {
      return hataYaniti("Anatomi noktası eklenemedi.", "kutuphane_anatomi_noktalari INSERT", error);
    }

    return NextResponse.json({
      mesaj: "Anatomi noktası eklendi.",
      nokta: noktaUrlEkle(data as KutuphaneAnatomiNoktasi),
    }, { status: 201 });
  } catch (err) {
    return sunucuHatasi(err, "POST /admin/api/kutuphane/noktalar");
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
    if (!kutuphaneUuidMi(kayit.nokta_id)) {
      return NextResponse.json({ hata: "Geçerli nokta kimliği zorunludur." }, { status: 400 });
    }

    const dogrulama = noktaGirdisiDogrula(kayit);
    if (!dogrulama.ok) {
      return NextResponse.json({ hata: dogrulama.hata }, { status: 400 });
    }

    const db = createAdminClient();
    const { data, error } = await db
      .from("kutuphane_anatomi_noktalari")
      .update(dogrulama.veri)
      .eq("nokta_id", kayit.nokta_id)
      .select("*")
      .maybeSingle();

    if (error) {
      return hataYaniti("Anatomi noktası güncellenemedi.", "kutuphane_anatomi_noktalari UPDATE", error);
    }
    if (!data) {
      return NextResponse.json({ hata: "Anatomi noktası bulunamadı." }, { status: 404 });
    }

    return NextResponse.json({
      mesaj: "Anatomi noktası güncellendi.",
      nokta: noktaUrlEkle(data as KutuphaneAnatomiNoktasi),
    });
  } catch (err) {
    return sunucuHatasi(err, "PATCH /admin/api/kutuphane/noktalar");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const body = await request.json().catch(() => null);
    const noktaId = body && typeof body === "object" ? (body as Record<string, unknown>).nokta_id : null;
    if (!kutuphaneUuidMi(noktaId)) {
      return NextResponse.json({ hata: "Geçerli nokta kimliği zorunludur." }, { status: 400 });
    }

    const db = createAdminClient();
    const { data: mevcut } = await db
      .from("kutuphane_anatomi_noktalari")
      .select("ses_yolu, yakin_plan_gorsel_yolu")
      .eq("nokta_id", noktaId)
      .maybeSingle();

    if (!mevcut) {
      return NextResponse.json({ hata: "Anatomi noktası bulunamadı." }, { status: 404 });
    }

    const { error } = await db
      .from("kutuphane_anatomi_noktalari")
      .delete()
      .eq("nokta_id", noktaId);

    if (error) {
      return hataYaniti("Anatomi noktası silinemedi.", "kutuphane_anatomi_noktalari DELETE", error);
    }

    if (mevcut.ses_yolu) void kutuphaneMedyaSil(mevcut.ses_yolu, "ses");
    if (mevcut.yakin_plan_gorsel_yolu) void kutuphaneMedyaSil(mevcut.yakin_plan_gorsel_yolu, "gorsel");

    return NextResponse.json({ silindi: true, mesaj: "Anatomi noktası silindi." });
  } catch (err) {
    return sunucuHatasi(err, "DELETE /admin/api/kutuphane/noktalar");
  }
}
