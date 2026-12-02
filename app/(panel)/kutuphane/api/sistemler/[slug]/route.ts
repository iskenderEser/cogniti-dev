// app/(panel)/kutuphane/api/sistemler/[slug]/route.ts
// Salt okunur Biblio sistem detay API'si: sistem + anatomi noktaları + hastalıklar + mini sorular.

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { hataYaniti, sunucuHatasi, yetkiHatasi } from "@/lib/utils/hataIsle";
import { kutuphaneErisimiDogrula } from "@/lib/kutuphane/erisim";
import { BIBLIO_AD } from "@/lib/kutuphane/marka";
import { kutuphaneMedyaImzaliUrl } from "@/lib/kutuphane/medya";
import {
  slugOlustur,
  type KutuphaneAnatomiNoktasi,
  type KutuphaneHastalik,
  type KutuphaneSistem,
  type KutuphaneSoru,
} from "@/lib/kutuphane/tipler";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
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

    const { slug: hamSlug } = await params;
    const slug = slugOlustur(hamSlug);
    if (!slug) {
      return NextResponse.json({ hata: "Geçersiz sistem adresi." }, { status: 400 });
    }

    const onizleme = erisim.adminMi && request.nextUrl.searchParams.get("onizleme") === "1";

    let sistemSorgu = db
      .from("kutuphane_sistemler")
      .select("*")
      .eq("slug", slug);

    if (onizleme) {
      sistemSorgu = sistemSorgu.in("durum", ["yayinda", "taslak"]);
    } else {
      sistemSorgu = sistemSorgu.eq("durum", "yayinda");
    }

    const { data: sistemVerisi, error: sistemHatasi } = await sistemSorgu.maybeSingle();
    if (sistemHatasi) {
      return hataYaniti("Sistem okunamadı.", "kutuphane_sistemler SELECT — slug", sistemHatasi);
    }
    if (!sistemVerisi) {
      return NextResponse.json({ hata: "Sistem bulunamadı." }, { status: 404 });
    }

    const sistem = sistemVerisi as KutuphaneSistem;

    let hastalikSorgu = db
      .from("kutuphane_hastaliklar")
      .select("*")
      .eq("sistem_id", sistem.sistem_id)
      .order("sira", { ascending: true })
      .order("ad", { ascending: true });
    if (!onizleme) {
      hastalikSorgu = hastalikSorgu.eq("durum", "yayinda");
    }

    const [noktaRes, hastalikRes, soruRes] = await Promise.all([
      db
        .from("kutuphane_anatomi_noktalari")
        .select("*")
        .eq("sistem_id", sistem.sistem_id)
        .order("sira", { ascending: true })
        .order("created_at", { ascending: true }),
      hastalikSorgu,
      db
        .from("kutuphane_sorular")
        .select("*")
        .eq("sistem_id", sistem.sistem_id)
        .order("sira", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    if (noktaRes.error || hastalikRes.error || soruRes.error) {
      return hataYaniti(
        "Sistem içerikleri okunamadı.",
        "kutuphane alt tablolar SELECT — kullanıcı",
        noktaRes.error ?? hastalikRes.error ?? soruRes.error
      );
    }

    const noktalar = ((noktaRes.data ?? []) as KutuphaneAnatomiNoktasi[]).map((n) => ({
      ...n,
      x_orani: Number(n.x_orani),
      y_orani: Number(n.y_orani),
      ses_url: kutuphaneMedyaImzaliUrl(n.ses_yolu, "ses"),
      yakin_plan_gorsel_url: kutuphaneMedyaImzaliUrl(n.yakin_plan_gorsel_yolu, "gorsel"),
    }));

    const hastaliklar = ((hastalikRes.data ?? []) as KutuphaneHastalik[]).map((h) => ({
      ...h,
      mekanizma_gorsel_url: kutuphaneMedyaImzaliUrl(h.mekanizma_gorsel_yolu, "gorsel"),
      hastalik_ses_url: kutuphaneMedyaImzaliUrl(h.hastalik_ses_yolu, "ses"),
      tedavi_ses_url: kutuphaneMedyaImzaliUrl(h.tedavi_ses_yolu, "ses"),
    }));

    const yayindakiHastalikIdler = new Set(hastaliklar.map((h) => h.hastalik_id));
    const sorular = ((soruRes.data ?? []) as KutuphaneSoru[]).filter(
      (q) => !q.hastalik_id || yayindakiHastalikIdler.has(q.hastalik_id)
    );

    return NextResponse.json(
      {
        sistem: {
          ...sistem,
          anatomi_gorsel_url: kutuphaneMedyaImzaliUrl(sistem.anatomi_gorsel_yolu, "gorsel"),
          ozet_ses_url: kutuphaneMedyaImzaliUrl(sistem.ozet_ses_yolu, "ses"),
        },
        noktalar,
        hastaliklar,
        sorular,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return sunucuHatasi(err, "GET /kutuphane/api/sistemler/[slug]");
  }
}
