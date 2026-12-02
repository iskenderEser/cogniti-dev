// app/admin/api/kutuphane/sistemler/[sistem_id]/route.ts
// Yalnız Cogniti Admin: Tek sistem detayını (noktalar, hastalıklar, sorular) okur, günceller, siler.

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { adminGirisKontrol } from "@/lib/utils/adminGirisKontrol";
import { hataYaniti, sunucuHatasi } from "@/lib/utils/hataIsle";
import { kutuphaneMedyaImzaliUrl, kutuphaneMedyaSil } from "@/lib/kutuphane/medya";
import {
  kutuphaneUuidMi,
  sistemGuncellemeDogrula,
  type KutuphaneAnatomiNoktasi,
  type KutuphaneHastalik,
  type KutuphaneSistem,
  type KutuphaneSoru,
} from "@/lib/kutuphane/tipler";

function sistemUrlEkle(sistem: KutuphaneSistem): KutuphaneSistem {
  return {
    ...sistem,
    anatomi_gorsel_url: kutuphaneMedyaImzaliUrl(sistem.anatomi_gorsel_yolu, "gorsel"),
    ozet_ses_url: kutuphaneMedyaImzaliUrl(sistem.ozet_ses_yolu, "ses"),
  };
}

function noktaUrlEkle(nokta: KutuphaneAnatomiNoktasi): KutuphaneAnatomiNoktasi {
  return {
    ...nokta,
    x_orani: Number(nokta.x_orani),
    y_orani: Number(nokta.y_orani),
    ses_url: kutuphaneMedyaImzaliUrl(nokta.ses_yolu, "ses"),
    yakin_plan_gorsel_url: kutuphaneMedyaImzaliUrl(nokta.yakin_plan_gorsel_yolu, "gorsel"),
  };
}

function hastalikUrlEkle(h: KutuphaneHastalik): KutuphaneHastalik {
  return {
    ...h,
    mekanizma_gorsel_url: kutuphaneMedyaImzaliUrl(h.mekanizma_gorsel_yolu, "gorsel"),
    hastalik_ses_url: kutuphaneMedyaImzaliUrl(h.hastalik_ses_yolu, "ses"),
    tedavi_ses_url: kutuphaneMedyaImzaliUrl(h.tedavi_ses_yolu, "ses"),
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ sistem_id: string }> }
) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const { sistem_id } = await params;
    if (!kutuphaneUuidMi(sistem_id)) {
      return NextResponse.json({ hata: "Geçersiz sistem kimliği." }, { status: 400 });
    }

    const db = createAdminClient();
    const [sistemRes, noktaRes, hastalikRes, soruRes] = await Promise.all([
      db.from("kutuphane_sistemler").select("*").eq("sistem_id", sistem_id).maybeSingle(),
      db
        .from("kutuphane_anatomi_noktalari")
        .select("*")
        .eq("sistem_id", sistem_id)
        .order("sira", { ascending: true })
        .order("created_at", { ascending: true }),
      db
        .from("kutuphane_hastaliklar")
        .select("*")
        .eq("sistem_id", sistem_id)
        .order("sira", { ascending: true })
        .order("ad", { ascending: true }),
      db
        .from("kutuphane_sorular")
        .select("*")
        .eq("sistem_id", sistem_id)
        .order("sira", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    if (sistemRes.error) {
      return hataYaniti("Sistem okunamadı.", "kutuphane_sistemler SELECT — detay", sistemRes.error);
    }
    if (!sistemRes.data) {
      return NextResponse.json({ hata: "Sistem bulunamadı." }, { status: 404 });
    }
    if (noktaRes.error || hastalikRes.error || soruRes.error) {
      return hataYaniti(
        "Sistem alt içerikleri okunamadı.",
        "kutuphane alt tablolar SELECT",
        noktaRes.error ?? hastalikRes.error ?? soruRes.error
      );
    }

    return NextResponse.json({
      sistem: sistemUrlEkle(sistemRes.data as KutuphaneSistem),
      noktalar: ((noktaRes.data ?? []) as KutuphaneAnatomiNoktasi[]).map(noktaUrlEkle),
      hastaliklar: ((hastalikRes.data ?? []) as KutuphaneHastalik[]).map(hastalikUrlEkle),
      sorular: (soruRes.data ?? []) as KutuphaneSoru[],
    });
  } catch (err) {
    return sunucuHatasi(err, "GET /admin/api/kutuphane/sistemler/[sistem_id]");
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ sistem_id: string }> }
) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const { sistem_id } = await params;
    if (!kutuphaneUuidMi(sistem_id)) {
      return NextResponse.json({ hata: "Geçersiz sistem kimliği." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ hata: "Geçersiz istek gövdesi." }, { status: 400 });
    }

    const dogrulama = sistemGuncellemeDogrula(body as Record<string, unknown>);
    if (!dogrulama.ok) {
      return NextResponse.json({ hata: dogrulama.hata }, { status: 400 });
    }

    const db = createAdminClient();
    const { data, error } = await db
      .from("kutuphane_sistemler")
      .update(dogrulama.veri)
      .eq("sistem_id", sistem_id)
      .select("*")
      .maybeSingle();

    if (error?.code === "23505") {
      return NextResponse.json({ hata: "Bu kısa adrese (slug) sahip başka bir sistem var." }, { status: 422 });
    }
    if (error) {
      return hataYaniti("Sistem güncellenemedi.", "kutuphane_sistemler UPDATE", error);
    }
    if (!data) {
      return NextResponse.json({ hata: "Sistem bulunamadı." }, { status: 404 });
    }

    return NextResponse.json({
      mesaj: "Sistem güncellendi.",
      sistem: sistemUrlEkle(data as KutuphaneSistem),
    });
  } catch (err) {
    return sunucuHatasi(err, "PATCH /admin/api/kutuphane/sistemler/[sistem_id]");
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ sistem_id: string }> }
) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const { sistem_id } = await params;
    if (!kutuphaneUuidMi(sistem_id)) {
      return NextResponse.json({ hata: "Geçersiz sistem kimliği." }, { status: 400 });
    }

    const db = createAdminClient();
    const [sistemRes, noktaRes, hastalikRes] = await Promise.all([
      db
        .from("kutuphane_sistemler")
        .select("anatomi_gorsel_yolu, ozet_ses_yolu")
        .eq("sistem_id", sistem_id)
        .maybeSingle(),
      db
        .from("kutuphane_anatomi_noktalari")
        .select("ses_yolu, yakin_plan_gorsel_yolu")
        .eq("sistem_id", sistem_id),
      db
        .from("kutuphane_hastaliklar")
        .select("mekanizma_gorsel_yolu, hastalik_ses_yolu, tedavi_ses_yolu")
        .eq("sistem_id", sistem_id),
    ]);

    if (!sistemRes.data) {
      return NextResponse.json({ hata: "Sistem bulunamadı." }, { status: 404 });
    }

    const { error: silHatasi } = await db
      .from("kutuphane_sistemler")
      .delete()
      .eq("sistem_id", sistem_id);

    if (silHatasi) {
      return hataYaniti("Sistem silinemedi.", "kutuphane_sistemler DELETE", silHatasi);
    }

    // Bağlı Bunny medya dosyalarını arka planda temizle (yalnız kutuphane/ altındakiler).
    const silinecekYollar: Array<string | null | undefined> = [
      sistemRes.data.anatomi_gorsel_yolu,
      sistemRes.data.ozet_ses_yolu,
      ...(noktaRes.data ?? []).flatMap((n) => [n.ses_yolu, n.yakin_plan_gorsel_yolu]),
      ...(hastalikRes.data ?? []).flatMap((h) => [
        h.mekanizma_gorsel_yolu,
        h.hastalik_ses_yolu,
        h.tedavi_ses_yolu,
      ]),
    ];
    for (const yol of silinecekYollar) {
      if (yol) void kutuphaneMedyaSil(yol);
    }

    return NextResponse.json({ silindi: true, mesaj: "Sistem silindi." });
  } catch (err) {
    return sunucuHatasi(err, "DELETE /admin/api/kutuphane/sistemler/[sistem_id]");
  }
}
