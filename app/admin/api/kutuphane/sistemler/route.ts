// app/admin/api/kutuphane/sistemler/route.ts
// Yalnız Cogniti Admin: Biblio sistemlerini listeler ve yeni sistem oluşturur.

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { adminGirisKontrol } from "@/lib/utils/adminGirisKontrol";
import { hataYaniti, sunucuHatasi } from "@/lib/utils/hataIsle";
import { kutuphaneMedyaImzaliUrl } from "@/lib/kutuphane/medya";
import { sistemOlusturmaDogrula, type KutuphaneSistem } from "@/lib/kutuphane/tipler";

function sistemUrlEkle(sistem: KutuphaneSistem): KutuphaneSistem {
  return {
    ...sistem,
    anatomi_gorsel_url: kutuphaneMedyaImzaliUrl(sistem.anatomi_gorsel_yolu, "gorsel"),
    ozet_ses_url: kutuphaneMedyaImzaliUrl(sistem.ozet_ses_yolu, "ses"),
  };
}

export async function GET() {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const db = createAdminClient();
    const [sistemRes, noktaRes, hastalikRes, soruRes] = await Promise.all([
      db
        .from("kutuphane_sistemler")
        .select("*")
        .order("sira", { ascending: true })
        .order("ad", { ascending: true }),
      db.from("kutuphane_anatomi_noktalari").select("sistem_id"),
      db.from("kutuphane_hastaliklar").select("sistem_id"),
      db.from("kutuphane_sorular").select("sistem_id"),
    ]);

    if (sistemRes.error) {
      return hataYaniti("Sistemler yüklenemedi.", "kutuphane_sistemler SELECT", sistemRes.error);
    }

    const say = (satirlar: Array<{ sistem_id: string }> | null | undefined) => {
      const harita = new Map<string, number>();
      for (const s of satirlar ?? []) {
        harita.set(s.sistem_id, (harita.get(s.sistem_id) ?? 0) + 1);
      }
      return harita;
    };

    const noktaSayilari = say(noktaRes.data as Array<{ sistem_id: string }> | null);
    const hastalikSayilari = say(hastalikRes.data as Array<{ sistem_id: string }> | null);
    const soruSayilari = say(soruRes.data as Array<{ sistem_id: string }> | null);

    const sistemler = ((sistemRes.data ?? []) as KutuphaneSistem[]).map((s) => ({
      ...sistemUrlEkle(s),
      nokta_sayisi: noktaSayilari.get(s.sistem_id) ?? 0,
      hastalik_sayisi: hastalikSayilari.get(s.sistem_id) ?? 0,
      soru_sayisi: soruSayilari.get(s.sistem_id) ?? 0,
    }));

    return NextResponse.json({ sistemler });
  } catch (err) {
    return sunucuHatasi(err, "GET /admin/api/kutuphane/sistemler");
  }
}

export async function POST(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ hata: "Geçersiz istek gövdesi." }, { status: 400 });
    }

    const dogrulama = sistemOlusturmaDogrula(body as Record<string, unknown>);
    if (!dogrulama.ok) {
      return NextResponse.json({ hata: dogrulama.hata }, { status: 400 });
    }

    const db = createAdminClient();
    const { data, error } = await db
      .from("kutuphane_sistemler")
      .insert(dogrulama.veri)
      .select("*")
      .single();

    if (error?.code === "23505") {
      return NextResponse.json({ hata: "Bu kısa adrese (slug) sahip bir sistem zaten var." }, { status: 422 });
    }
    if (error || !data) {
      return hataYaniti("Sistem oluşturulamadı.", "kutuphane_sistemler INSERT", error);
    }

    return NextResponse.json({
      mesaj: "Sistem oluşturuldu.",
      sistem: {
        ...sistemUrlEkle(data as KutuphaneSistem),
        nokta_sayisi: 0,
        hastalik_sayisi: 0,
        soru_sayisi: 0,
      },
    }, { status: 201 });
  } catch (err) {
    return sunucuHatasi(err, "POST /admin/api/kutuphane/sistemler");
  }
}
