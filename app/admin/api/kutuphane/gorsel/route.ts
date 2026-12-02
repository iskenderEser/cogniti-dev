// app/admin/api/kutuphane/gorsel/route.ts
// Yalnız Cogniti Admin: Biblio 2D görsellerini Bunny CDN'e yükler veya siler.

import { NextRequest, NextResponse } from "next/server";
import { adminGirisKontrol } from "@/lib/utils/adminGirisKontrol";
import { sunucuHatasi } from "@/lib/utils/hataIsle";
import { kutuphaneGorselYukle, kutuphaneMedyaSil } from "@/lib/kutuphane/medya";
import { kutuphaneYolGecerliMi } from "@/lib/kutuphane/medyaDogrulama";

export async function POST(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ hata: "Geçersiz dosya isteği." }, { status: 400 });
    }

    const dosya = formData.get("dosya");
    if (!(dosya instanceof File)) {
      return NextResponse.json({ hata: "Yüklenecek görsel dosyası zorunludur." }, { status: 400 });
    }

    const kapsam = typeof formData.get("kapsam") === "string" ? String(formData.get("kapsam")) : null;
    const eskiDosyaYolu = typeof formData.get("eski_dosya_yolu") === "string"
      ? String(formData.get("eski_dosya_yolu")).trim()
      : null;

    const baytlar = new Uint8Array(await dosya.arrayBuffer());
    const sonuc = await kutuphaneGorselYukle({
      dosyaAdi: dosya.name,
      mimeType: dosya.type || "application/octet-stream",
      baytlar,
      kapsam,
    });

    if (!sonuc.ok) {
      return NextResponse.json({ hata: sonuc.hata }, { status: sonuc.durum });
    }

    if (eskiDosyaYolu && eskiDosyaYolu !== sonuc.dosyaYolu && kutuphaneYolGecerliMi(eskiDosyaYolu, "gorsel")) {
      void kutuphaneMedyaSil(eskiDosyaYolu, "gorsel");
    }

    return NextResponse.json({
      dosya_yolu: sonuc.dosyaYolu,
      erisim_url: sonuc.erisimUrl,
      boyut_bayt: sonuc.boyutBayt,
    });
  } catch (err) {
    return sunucuHatasi(err, "POST /admin/api/kutuphane/gorsel");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const body = await request.json().catch(() => null);
    const dosyaYolu = typeof body?.dosya_yolu === "string" ? body.dosya_yolu.trim() : "";
    if (!kutuphaneYolGecerliMi(dosyaYolu, "gorsel")) {
      return NextResponse.json({ hata: "Geçerli bir kütüphane görsel yolu gönderin." }, { status: 400 });
    }

    const silindi = await kutuphaneMedyaSil(dosyaYolu, "gorsel");
    if (!silindi) {
      return NextResponse.json({ hata: "Görsel depolamadan silinemedi." }, { status: 502 });
    }

    return NextResponse.json({ silindi: true });
  } catch (err) {
    return sunucuHatasi(err, "DELETE /admin/api/kutuphane/gorsel");
  }
}
