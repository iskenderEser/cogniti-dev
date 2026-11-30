// app/challenge-club/izle/[yayin_id]/page.tsx
//
// CC izleme sayfası. BM rolündeki kullanıcı bir CC yayınını izlemek için bu sayfaya gelir.
// CcVideoOynatici bileşenini sarmalar; yayın bilgisini çeker, BM rol kontrolü yapar.

"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { useAuth } from "@/app/providers/AuthProvider";
import CcVideoOynatici from "@/components/challenge-club/CcVideoOynatici";
import { HataMesajiContainer, 
  useHataMesaji,
} from "@/components/HataMesaji";

interface Yayin {
  yayin_id: string;
  urun_adi: string;
  teknik_adi: string;
  video_url: string | null;
  ileri_sarma_acik: boolean;
  arac_id: string | null;
  arac_turu: "video" | "podcast" | "gorsel" | "flip_pdf";
}

export default function CcIzlemePage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const yayin_id = params?.yayin_id as string;
  const challenge_id = searchParams?.get("challenge_id") ?? null;
  const donusYolu = searchParams?.get("donus") === "ana-sayfa" ? "/ana-sayfa" : "/challenge-club";

  const [yayin, setYayin] = useState<Yayin | null>(null);
  const [loading, setLoading] = useState(true);
  const [yetkiliMi, setYetkiliMi] = useState<boolean | null>(null);

  const { mesajlar, hata, basari, uyari } = useHataMesaji();
  const { kullanici, yukleniyor: kimlikYukleniyor } = useAuth();

  // Yetki + yayın bilgisi çek — kimlik kaynağı useAuth/v_auth_kimlik (B-04);
  // user_metadata bayatlayabildiği için okunmaz (rolCozucu dersi).
  useEffect(() => {
    if (kimlikYukleniyor) return;
    let iptal = false;
    const veriCek = async () => {
      // Auth
      if (!kullanici) {
        router.push("/login");
        return;
      }

      // Rol kontrolü — sadece BM
      if ((kullanici.rol ?? "").toLowerCase() !== "bm") {
        setYetkiliMi(false);
        setLoading(false);
        return;
      }
      setYetkiliMi(true);

      try {
        const res = await fetch(`/challenge-club/izle/api/${encodeURIComponent(yayin_id)}`, {
          cache: "no-store",
        });
        const body = await res.json();
        if (iptal) return;

        if (!res.ok || !body?.yayin) {
          hata(body?.hata ?? "Yayın bulunamadı.", body?.adim ?? "GET /challenge-club/izle/api/[yayin_id]", body?.detay);
          setLoading(false);
          return;
        }

        setYayin(body.yayin as Yayin);
      } catch (err) {
        if (iptal) return;
        hata("Yayın yüklenemedi.", "GET /challenge-club/izle/api/[yayin_id]", err instanceof Error ? err.message : undefined);
      } finally {
        if (!iptal) setLoading(false);
      }
    };

    void veriCek();
    return () => { iptal = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kullanici, kimlikYukleniyor, yayin_id]);

  // Loading durumu
  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-3 py-4 md:px-6 md:py-5 lg:px-8 lg:py-7">
        <div className="text-sm text-[var(--tema-yerel-lig-yardimci-metin-03)]">Yükleniyor...</div>
      </div>
    );
  }

  // Yetkisiz erişim
  if (yetkiliMi === false) {
    return (
      <div className="max-w-6xl mx-auto px-3 py-4 md:px-6 md:py-5 lg:px-8 lg:py-7">
        <div className="bg-[var(--tema-yerel-lig-kart-01)] border border-[var(--tema-yerel-lig-cizgi-02)] rounded-xl p-6">
          <div className="text-base font-semibold text-[var(--tema-yerel-lig-ana-metin-03)] mb-2">
            Yetkisiz Erişim
          </div>
          <div className="text-sm text-[var(--tema-yerel-lig-yardimci-metin-03)]">
            Challenge Club yalnızca BM rolündeki kullanıcılar içindir.
          </div>
        </div>
      </div>
    );
  }

  // Yayın bulunamadı
  if (!yayin) {
    return (
      <div className="max-w-6xl mx-auto px-3 py-4 md:px-6 md:py-5 lg:px-8 lg:py-7">
        <HataMesajiContainer mesajlar={mesajlar} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 py-4 md:px-6 md:py-5 lg:px-8 lg:py-7">
      <HataMesajiContainer mesajlar={mesajlar} />
      <CcVideoOynatici
        key={yayin.yayin_id}
        video={yayin}
        challenge_id={challenge_id}
        onKapat={() => router.push(donusYolu)}
        onVeriYenile={async () => {}}
        hata={hata}
        basari={basari}
        uyari={uyari}
      />
    </div>
  );
}
