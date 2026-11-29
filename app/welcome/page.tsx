import { createAdminClient } from "@/lib/supabase/server";
import type { KamuSosyalLink } from "@/lib/sosyalLinkler";
import { kamuSosyalLinkleriniOku } from "@/lib/sosyalLinklerSunucu";
import type { TanitimVideosu } from "../_components/CognitiSunduklari";
import KarsilamaSayfasi from "../_components/KarsilamaSayfasi";
import { montserrat } from "../_components/montserrat";

export const dynamic = "force-dynamic";

const SUNDUKLARI_VIDEOLAR: readonly Omit<TanitimVideosu, "oynatmaAdresi">[] = [
  {
    id: "firmalar",
    odak: "FİRMALAR İÇİN",
    baslik: "Firmalar",
    altBaslik: "E-Tanıtım ve E-Öğrenme Platformu",
    sure: "52 sn",
    guid: "52298a97-b214-4533-b291-058a7fd8e903",
  },
  {
    id: "bolge-mudurleri",
    odak: "BÖLGE MÜDÜRLERİ İÇİN",
    baslik: "Bölge Müdürleri",
    altBaslik: "Geri Bildirim ve Mesleki Gelişim",
    sure: "54 sn",
    guid: "bfbae5fb-5ebb-4008-93f4-b94f7058786c",
  },
  {
    id: "temsilciler",
    odak: "TEMSİLCİLER İÇİN",
    baslik: "Temsilciler",
    altBaslik: "Temsilcilerin asistanı",
    sure: "50 sn",
    guid: "c7f9c249-8f50-4119-b67d-f6f863450d86",
  },
  {
    id: "eczaneler",
    odak: "ECZANELER İÇİN",
    baslik: "Eczaneler",
    altBaslik: "Kurumsal bilginin adresi",
    sure: "45 sn",
    guid: "eeebd5bc-396b-4564-8c95-f08362eb555d",
  },
  {
    id: "danisanlar",
    odak: "DANIŞANLAR İÇİN",
    baslik: "Danışanlar",
    altBaslik: "Güvenilir bilginin kapısı",
    sure: "41 sn",
    guid: "df1460ad-e0af-4ba4-be39-c3e160ad1a60",
  },
  {
    id: "partnerler",
    odak: "İŞ PARTNERLERİ İÇİN",
    baslik: "İş Partnerleri",
    altBaslik: "Uzmanlık platformu",
    sure: "40 sn",
    guid: "960c3253-7c9e-42bc-926f-156a5ee80ae0",
  },
];

export default async function Welcome() {
  const bunnyLibraryId = encodeURIComponent(process.env.BUNNY_LIBRARY_ID ?? "707975");
  const bunnyPullZone = process.env.NEXT_PUBLIC_BUNNY_PULL_ZONE;
  const tanitimVideolari = SUNDUKLARI_VIDEOLAR.map((video) => ({
    ...video,
    oynatmaAdresi: `https://player.mediadelivery.net/embed/${bunnyLibraryId}/${video.guid}?autoplay=true`,
  }));

  let sosyalLinkler: KamuSosyalLink[] = [];
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      sosyalLinkler = await kamuSosyalLinkleriniOku(createAdminClient(AbortSignal.timeout(5000)));
    } catch {
      sosyalLinkler = [];
    }
  }

  return (
    <div className={montserrat.variable}>
      <KarsilamaSayfasi
        tanitimVideolari={tanitimVideolari}
        bunnyPullZone={bunnyPullZone}
        sosyalLinkler={sosyalLinkler}
      />
    </div>
  );
}
