// app/(panel)/kutuphane/api/sistemler/route.ts
// Salt okunur Biblio sistem listesi API'si.
// Yetkili kullanıcılar yalnız yayındaki sistemleri görür; Cogniti admini ?onizleme=1 ile taslakları da görebilir.

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { hataYaniti, sunucuHatasi, yetkiHatasi } from "@/lib/utils/hataIsle";
import { kutuphaneErisimiDogrula } from "@/lib/kutuphane/erisim";
import { varsayilanPratikLensi } from "@/lib/kutuphane/kullaniciYardimci";
import { BIBLIO_AD } from "@/lib/kutuphane/marka";
import { kutuphaneMedyaImzaliUrl } from "@/lib/kutuphane/medya";
import type { KutuphaneSistem } from "@/lib/kutuphane/tipler";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return yetkiHatasi();

    const db = createAdminClient();
    const erisim = await kutuphaneErisimiDogrula(db, user.id);
    if (!erisim.ok) {
      return NextResponse.json({ hata: erisim.hata }, { status: erisim.durum });
    }
    if (!erisim.acik) {
      return NextResponse.json(
        { hata: `${BIBLIO_AD} erişiminiz bulunmuyor.` },
        { status: 403 }
      );
    }

    const onizleme = erisim.adminMi && request.nextUrl.searchParams.get("onizleme") === "1";

    let sistemSorgu = db
      .from("kutuphane_sistemler")
      .select("*")
      .order("sira", { ascending: true })
      .order("ad", { ascending: true });

    if (onizleme) {
      sistemSorgu = sistemSorgu.in("durum", ["yayinda", "taslak"]);
    } else {
      sistemSorgu = sistemSorgu.eq("durum", "yayinda");
    }

    const { data: sistemVerisi, error: sistemHatasi } = await sistemSorgu;
    if (sistemHatasi) {
      return hataYaniti("Sistemler yüklenemedi.", "kutuphane_sistemler SELECT — kullanıcı", sistemHatasi);
    }

    const hamSistemler = (sistemVerisi ?? []) as KutuphaneSistem[];
    const sistemIdler = hamSistemler.map((s) => s.sistem_id);

    const noktaSayilari = new Map<string, number>();
    const hastalikSayilari = new Map<string, number>();
    const soruSayilari = new Map<string, number>();

    if (sistemIdler.length > 0) {
      let hastalikSorgu = db
        .from("kutuphane_hastaliklar")
        .select("sistem_id")
        .in("sistem_id", sistemIdler);
      if (!onizleme) {
        hastalikSorgu = hastalikSorgu.eq("durum", "yayinda");
      }

      const [noktaRes, hastalikRes, soruRes] = await Promise.all([
        db.from("kutuphane_anatomi_noktalari").select("sistem_id").in("sistem_id", sistemIdler),
        hastalikSorgu,
        db.from("kutuphane_sorular").select("sistem_id").in("sistem_id", sistemIdler),
      ]);

      for (const n of (noktaRes.data ?? []) as Array<{ sistem_id: string }>) {
        noktaSayilari.set(n.sistem_id, (noktaSayilari.get(n.sistem_id) ?? 0) + 1);
      }
      for (const h of (hastalikRes.data ?? []) as Array<{ sistem_id: string }>) {
        hastalikSayilari.set(h.sistem_id, (hastalikSayilari.get(h.sistem_id) ?? 0) + 1);
      }
      for (const q of (soruRes.data ?? []) as Array<{ sistem_id: string }>) {
        soruSayilari.set(q.sistem_id, (soruSayilari.get(q.sistem_id) ?? 0) + 1);
      }
    }

    const sistemler = hamSistemler.map((s) => ({
      ...s,
      anatomi_gorsel_url: kutuphaneMedyaImzaliUrl(s.anatomi_gorsel_yolu, "gorsel"),
      ozet_ses_url: kutuphaneMedyaImzaliUrl(s.ozet_ses_yolu, "ses"),
      nokta_sayisi: noktaSayilari.get(s.sistem_id) ?? 0,
      hastalik_sayisi: hastalikSayilari.get(s.sistem_id) ?? 0,
      soru_sayisi: soruSayilari.get(s.sistem_id) ?? 0,
    }));

    return NextResponse.json(
      {
        sistemler,
        admin_mi: erisim.adminMi,
        admin_onizleme: onizleme,
        rol_lensi: varsayilanPratikLensi(erisim.kimlikTuru, erisim.rol),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return sunucuHatasi(err, "GET /kutuphane/api/sistemler");
  }
}
