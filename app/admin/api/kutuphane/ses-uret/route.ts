// app/admin/api/kutuphane/ses-uret/route.ts
// Yalnız Cogniti Admin: ElevenLabs (varsayılan Mia) ile Türkçe MP3 üretir ve Bunny CDN'e kaydeder.

import { NextRequest, NextResponse } from "next/server";
import { adminGirisKontrol } from "@/lib/utils/adminGirisKontrol";
import { sunucuHatasi } from "@/lib/utils/hataIsle";
import {
  elevenlabsTurkceMp3Uret,
  elevenlabsVarsayilanSesiCoz,
  elevenlabsYapilandirma,
} from "@/lib/kutuphane/elevenlabs";
import { kutuphaneMedyaHazirMi, kutuphaneMedyaSil, kutuphaneSesYukle } from "@/lib/kutuphane/medya";
import { kutuphaneYolGecerliMi } from "@/lib/kutuphane/medyaDogrulama";

export async function GET() {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    const ayar = elevenlabsYapilandirma();
    const depolamaHazir = kutuphaneMedyaHazirMi();
    if (!ayar.yapilandirildi) {
      return NextResponse.json({
        yapilandirildi: false,
        depolama_hazir: depolamaHazir,
        secili_ses: null,
        model_id: ayar.modelId,
        hata: "ELEVENLABS_API_KEY tanımlı değil.",
      });
    }

    const ses = await elevenlabsVarsayilanSesiCoz();
    if (!ses.ok) {
      return NextResponse.json({
        yapilandirildi: true,
        depolama_hazir: depolamaHazir,
        secili_ses: null,
        model_id: ayar.modelId,
        hata: ses.hata,
      });
    }

    return NextResponse.json({
      yapilandirildi: true,
      depolama_hazir: depolamaHazir,
      secili_ses: { id: ses.voiceId, ad: ses.voiceAd },
      model_id: ayar.modelId,
    });
  } catch (err) {
    return sunucuHatasi(err, "GET /admin/api/kutuphane/ses-uret");
  }
}

export async function POST(request: NextRequest) {
  try {
    const kontrol = await adminGirisKontrol();
    if (!kontrol.gecerli) return kontrol.yanit;

    if (!kutuphaneMedyaHazirMi()) {
      return NextResponse.json({ hata: "Medya depolama hizmeti yapılandırılmamış." }, { status: 503 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ hata: "Geçersiz seslendirme isteği." }, { status: 400 });
    }

    const metin = body.metin;
    const kapsam = typeof body.kapsam === "string" ? body.kapsam : null;
    const voiceId = typeof body.voice_id === "string" ? body.voice_id : null;
    const eskiDosyaYolu = typeof body.eski_dosya_yolu === "string" ? body.eski_dosya_yolu.trim() : null;

    const tts = await elevenlabsTurkceMp3Uret({ metin, voiceId });
    if (!tts.ok) {
      return NextResponse.json({ hata: tts.hata }, { status: tts.durum });
    }

    const yukleme = await kutuphaneSesYukle({
      dosyaAdi: "mia.mp3",
      mimeType: "audio/mpeg",
      baytlar: tts.baytlar,
      kapsam,
    });
    if (!yukleme.ok) {
      return NextResponse.json({ hata: yukleme.hata }, { status: yukleme.durum });
    }

    if (eskiDosyaYolu && eskiDosyaYolu !== yukleme.dosyaYolu && kutuphaneYolGecerliMi(eskiDosyaYolu, "ses")) {
      void kutuphaneMedyaSil(eskiDosyaYolu, "ses");
    }

    return NextResponse.json({
      dosya_yolu: yukleme.dosyaYolu,
      erisim_url: yukleme.erisimUrl,
      boyut_bayt: yukleme.boyutBayt,
      ses_adi: tts.voiceAd,
      voice_id: tts.voiceId,
      model_id: tts.modelId,
    });
  } catch (err) {
    return sunucuHatasi(err, "POST /admin/api/kutuphane/ses-uret");
  }
}
