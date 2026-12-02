"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BookOpen,
  ChevronRight,
  Eye,
  HelpCircle,
  Layers,
  Search,
  Settings2,
} from "lucide-react";
import { BIBLIO_AD, BIBLIO_ALT_BASLIK } from "@/lib/kutuphane/marka";
import {
  sistemAraFiltrele,
  type PratikNotLensi,
} from "@/lib/kutuphane/kullaniciYardimci";
import type {
  KutuphaneAnatomiNoktasi,
  KutuphaneHastalik,
  KutuphaneSistem,
  KutuphaneSoru,
} from "@/lib/kutuphane/tipler";
import AnatomiSahnesi from "./_components/AnatomiSahnesi";
import HastalikTedaviPaneli from "./_components/HastalikTedaviPaneli";
import MiniPekistirme from "./_components/MiniPekistirme";

type SahneSekmesi = "anatomi" | "hastaliklar" | "sorular";

interface SistemDetayVerisi {
  slug: string;
  sistem: KutuphaneSistem;
  noktalar: KutuphaneAnatomiNoktasi[];
  hastaliklar: KutuphaneHastalik[];
  sorular: KutuphaneSoru[];
}

export default function KutuphaneSayfasi() {
  const [sistemler, setSistemler] = useState<KutuphaneSistem[]>([]);
  const [listeYuklendi, setListeYuklendi] = useState(false);
  const [listeHatasi, setListeHatasi] = useState("");
  const [adminMi, setAdminMi] = useState(false);
  const [onizlemeAcik, setOnizlemeAcik] = useState(false);
  const [rolLensi, setRolLensi] = useState<PratikNotLensi>("ortak");

  const [arama, setArama] = useState("");
  const [seciliSlug, setSeciliSlug] = useState<string | null>(null);
  const [detay, setDetay] = useState<SistemDetayVerisi | null>(null);
  const [detayHatasi, setDetayHatasi] = useState("");
  const [sahneSekmesi, setSahneSekmesi] = useState<SahneSekmesi>("anatomi");
  const [seciliHastalikId, setSeciliHastalikId] = useState<string | null>(null);

  useEffect(() => {
    let iptal = false;
    const sorgu = onizlemeAcik ? "?onizleme=1" : "";
    void (async () => {
      try {
        const res = await fetch(`/kutuphane/api/sistemler${sorgu}`, { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (iptal) return;
        if (!res.ok) {
          setListeHatasi(data.hata ?? `${BIBLIO_AD} içerikleri yüklenemedi.`);
          setSistemler([]);
          setListeYuklendi(true);
          return;
        }
        const liste: KutuphaneSistem[] = data.sistemler ?? [];
        setListeHatasi("");
        setSistemler(liste);
        setAdminMi(data.admin_mi === true);
        if (data.rol_lensi === "eczane" || data.rol_lensi === "saha" || data.rol_lensi === "ortak") {
          setRolLensi(data.rol_lensi);
        }
        setSeciliSlug((onceki) =>
          onceki && liste.some((s) => s.slug === onceki) ? onceki : liste[0]?.slug ?? null
        );
        setListeYuklendi(true);
      } catch {
        if (!iptal) {
          setListeHatasi(`${BIBLIO_AD} içerikleri yüklenemedi.`);
          setListeYuklendi(true);
        }
      }
    })();
    return () => {
      iptal = true;
    };
  }, [onizlemeAcik]);

  useEffect(() => {
    if (!seciliSlug) return;
    let iptal = false;
    const sorgu = onizlemeAcik ? "?onizleme=1" : "";
    void (async () => {
      try {
        const res = await fetch(
          `/kutuphane/api/sistemler/${encodeURIComponent(seciliSlug)}${sorgu}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => ({}));
        if (iptal) return;
        if (!res.ok || !data.sistem) {
          setDetayHatasi(data.hata ?? "Sistem içeriği yüklenemedi.");
          return;
        }
        setDetayHatasi("");
        setDetay({
          slug: seciliSlug,
          sistem: data.sistem,
          noktalar: data.noktalar ?? [],
          hastaliklar: data.hastaliklar ?? [],
          sorular: data.sorular ?? [],
        });
        setSeciliHastalikId(data.hastaliklar?.[0]?.hastalik_id ?? null);
      } catch {
        if (!iptal) setDetayHatasi("Sistem içeriği yüklenemedi.");
      }
    })();
    return () => {
      iptal = true;
    };
  }, [seciliSlug, onizlemeAcik]);

  const gorunenSistemler = useMemo(() => sistemAraFiltrele(sistemler, arama), [sistemler, arama]);
  const detayYukleniyor = Boolean(seciliSlug && detay?.slug !== seciliSlug && !detayHatasi);

  function sistemSec(slug: string) {
    setSeciliSlug(slug);
    setSahneSekmesi("anatomi");
    setDetayHatasi("");
  }

  return (
    <div className="mx-auto w-full max-w-[1380px] space-y-5 px-3 pt-7 pb-10 sm:px-6 sm:pt-9">
      {/* Üst başlık + arama + admin önizleme */}
      <header
        className="flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        style={{
          background: "var(--tema-yuzey)",
          borderColor: "var(--tema-cizgi)",
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{
              background: "var(--tema-kontrol-hover)",
              color: "var(--tema-vurgu)",
            }}
          >
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="m-0 text-lg font-extrabold sm:text-xl" style={{ color: "var(--tema-baslik)" }}>
              {BIBLIO_AD} <span className="font-semibold opacity-70">· {BIBLIO_ALT_BASLIK}</span>
            </h1>
            <p className="m-0 text-xs sm:text-[13px]" style={{ color: "var(--tema-ikincil-metin)" }}>
              Vücut sistemleri, etkileşimli 2D anatomi, temel hastalıklar ve marka bağımsız tedavi sınıfları
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative flex-1 sm:w-56 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 opacity-60"
              style={{ color: "var(--tema-ikincil-metin)" }}
              aria-hidden="true"
            />
            <input
              type="search"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Sistem ara…"
              aria-label="Sistem ara"
              className="w-full rounded-full border py-1.5 pr-3 pl-9 text-xs font-medium outline-none sm:text-[13px]"
              style={{
                background: "var(--tema-zemin)",
                borderColor: "var(--tema-cizgi)",
                color: "var(--tema-metin)",
              }}
            />
          </label>

          {adminMi && (
            <>
              <button
                type="button"
                onClick={() => setOnizlemeAcik((v) => !v)}
                aria-pressed={onizlemeAcik}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition"
                style={{
                  background: onizlemeAcik ? "var(--tema-vurgu)" : "var(--tema-zemin)",
                  color: onizlemeAcik ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-metin)",
                  borderColor: onizlemeAcik ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
                }}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{onizlemeAcik ? "Taslaklar Açık" : "Taslakları Önizle"}</span>
              </button>
              <Link
                href="/admin?bolum=kutuphane"
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold no-underline transition"
                style={{
                  background: "var(--tema-zemin)",
                  borderColor: "var(--tema-cizgi)",
                  color: "var(--tema-metin)",
                }}
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Yönetim</span>
              </Link>
            </>
          )}
        </div>
      </header>

      {listeHatasi && (
        <div
          role="alert"
          className="rounded-2xl border p-4 text-sm font-semibold text-red-700"
          style={{ background: "var(--tema-yuzey)", borderColor: "#fca5a5" }}
        >
          {listeHatasi}
        </div>
      )}

      {!listeYuklendi ? (
        <div
          role="status"
          className="rounded-2xl border p-8 text-center text-sm"
          style={{
            background: "var(--tema-yuzey)",
            borderColor: "var(--tema-cizgi)",
            color: "var(--tema-ikincil-metin)",
          }}
        >
          {BIBLIO_AD} yükleniyor…
        </div>
      ) : sistemler.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            background: "var(--tema-yuzey)",
            borderColor: "var(--tema-cizgi)",
          }}
        >
          <p className="m-0 text-sm font-semibold" style={{ color: "var(--tema-baslik)" }}>
            Henüz yayınlanmış bir sistem bulunmuyor.
          </p>
          <p className="mt-1 mb-0 text-xs" style={{ color: "var(--tema-ikincil-metin)" }}>
            {adminMi
              ? "Taslak sistemleri görmek için yukarıdan Taslakları Önizle’yi açabilir veya Yönetim ekranından içerik ekleyebilirsiniz."
              : "İlk pilot içerik (Solunum Sistemi) yayına alındığında burada görüntülenecek."}
          </p>
        </div>
      ) : (
        <>
          {/* Mobil sistem seçici şeridi */}
          <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {gorunenSistemler.map((s) => {
              const secili = s.slug === seciliSlug;
              return (
                <button
                  key={s.sistem_id}
                  type="button"
                  onClick={() => sistemSec(s.slug)}
                  className="shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition"
                  style={{
                    background: secili ? "var(--tema-vurgu)" : "var(--tema-yuzey)",
                    color: secili ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-metin)",
                    borderColor: secili ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
                  }}
                >
                  {s.ad}
                  {s.durum === "taslak" && " · Taslak"}
                </button>
              );
            })}
          </div>

          <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
            {/* Sol: Sistem Listesi (masaüstü) */}
            <aside
              aria-label="Vücut sistemleri"
              className="hidden h-fit rounded-2xl border p-3 lg:block"
              style={{
                background: "var(--tema-yuzey)",
                borderColor: "var(--tema-cizgi)",
              }}
            >
              <div
                className="mb-2 px-2 text-[11px] font-extrabold uppercase tracking-wider"
                style={{ color: "var(--tema-ikincil-metin)" }}
              >
                Vücut Sistemleri ({gorunenSistemler.length})
              </div>
              <div className="space-y-1">
                {gorunenSistemler.map((s) => {
                  const secili = s.slug === seciliSlug;
                  return (
                    <button
                      key={s.sistem_id}
                      type="button"
                      onClick={() => sistemSec(s.slug)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition"
                      style={{
                        background: secili ? "var(--tema-kontrol-hover)" : "transparent",
                        borderColor: secili ? "var(--tema-vurgu)" : "transparent",
                        color: secili ? "var(--tema-vurgu)" : "var(--tema-metin)",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-bold">
                          {s.ad}
                          {s.durum === "taslak" && (
                            <span className="ml-1.5 text-[10px] font-semibold opacity-70">Taslak</span>
                          )}
                        </div>
                        <div
                          className="text-[11px]"
                          style={{ color: "var(--tema-ikincil-metin)" }}
                        >
                          {s.nokta_sayisi ?? 0} yapı · {s.hastalik_sayisi ?? 0} hastalık
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
                    </button>
                  );
                })}
                {gorunenSistemler.length === 0 && (
                  <p className="px-2 py-3 text-xs" style={{ color: "var(--tema-ikincil-metin)" }}>
                    Aramanızla eşleşen sistem yok.
                  </p>
                )}
              </div>
            </aside>

            {/* Ana Sahne */}
            <div className="min-w-0 space-y-4">
              {detayHatasi && (
                <div
                  role="alert"
                  className="rounded-2xl border p-4 text-sm font-semibold text-red-700"
                  style={{ background: "var(--tema-yuzey)", borderColor: "#fca5a5" }}
                >
                  {detayHatasi}
                </div>
              )}

              {detayYukleniyor ? (
                <div
                  role="status"
                  className="rounded-2xl border p-8 text-center text-sm"
                  style={{
                    background: "var(--tema-yuzey)",
                    borderColor: "var(--tema-cizgi)",
                    color: "var(--tema-ikincil-metin)",
                  }}
                >
                  Sistem içeriği yükleniyor…
                </div>
              ) : detay ? (
                <>
                  {/* Sistem Başlık & Sahne Sekmeleri */}
                  <div
                    className="flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
                    style={{
                      background: "var(--tema-yuzey)",
                      borderColor: "var(--tema-cizgi)",
                    }}
                  >
                    <div>
                      <h2 className="m-0 text-lg font-extrabold" style={{ color: "var(--tema-baslik)" }}>
                        {detay.sistem.ad}
                      </h2>
                      {detay.sistem.alt_baslik && (
                        <p className="m-0 text-xs sm:text-[13px]" style={{ color: "var(--tema-ikincil-metin)" }}>
                          {detay.sistem.alt_baslik}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="İçerik görünümü">
                      {([
                        { id: "anatomi", etiket: "Anatomi", ikon: <Layers className="h-3.5 w-3.5" /> },
                        {
                          id: "hastaliklar",
                          etiket: `Hastalık & Tedavi (${detay.hastaliklar.length})`,
                          ikon: <Activity className="h-3.5 w-3.5" />,
                        },
                        {
                          id: "sorular",
                          etiket: `Pekiştirme (${detay.sorular.length})`,
                          ikon: <HelpCircle className="h-3.5 w-3.5" />,
                        },
                      ] as const).map((sekme) => {
                        const secili = sahneSekmesi === sekme.id;
                        return (
                          <button
                            key={sekme.id}
                            type="button"
                            role="tab"
                            aria-selected={secili}
                            onClick={() => setSahneSekmesi(sekme.id)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition"
                            style={{
                              background: secili ? "var(--tema-vurgu)" : "var(--tema-zemin)",
                              color: secili ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-metin)",
                              borderColor: secili ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
                            }}
                          >
                            {sekme.ikon}
                            <span>{sekme.etiket}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {sahneSekmesi === "anatomi" && (
                    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
                      <AnatomiSahnesi
                        key={detay.sistem.sistem_id}
                        sistem={detay.sistem}
                        noktalar={detay.noktalar}
                      />

                      {/* Sağ hızlı hastalık kısayolları */}
                      <aside
                        className="h-fit space-y-3 rounded-2xl border p-4"
                        style={{
                          background: "var(--tema-yuzey)",
                          borderColor: "var(--tema-cizgi)",
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="m-0 text-sm font-extrabold" style={{ color: "var(--tema-baslik)" }}>
                            Temel Hastalıklar
                          </h3>
                          <span className="text-[11px] font-semibold" style={{ color: "var(--tema-ikincil-metin)" }}>
                            {detay.hastaliklar.length} başlık
                          </span>
                        </div>

                        {detay.hastaliklar.length === 0 ? (
                          <p className="m-0 text-xs" style={{ color: "var(--tema-ikincil-metin)" }}>
                            Bu sistem için henüz hastalık başlığı eklenmedi.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {detay.hastaliklar.map((h) => (
                              <button
                                key={h.hastalik_id}
                                type="button"
                                onClick={() => {
                                  setSeciliHastalikId(h.hastalik_id);
                                  setSahneSekmesi("hastaliklar");
                                }}
                                className="block w-full cursor-pointer rounded-xl border p-3 text-left transition hover:brightness-95"
                                style={{
                                  background: "var(--tema-zemin)",
                                  borderColor: "var(--tema-cizgi)",
                                }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <strong className="text-[13px] font-extrabold" style={{ color: "var(--tema-baslik)" }}>
                                    {h.ad}
                                  </strong>
                                  <ChevronRight className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
                                </div>
                                {h.kisa_tanim && (
                                  <p
                                    className="mt-1 mb-0 line-clamp-2 text-xs leading-snug"
                                    style={{ color: "var(--tema-ikincil-metin)" }}
                                  >
                                    {h.kisa_tanim}
                                  </p>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </aside>
                    </div>
                  )}

                  {sahneSekmesi === "hastaliklar" && (
                    <HastalikTedaviPaneli
                      key={`${detay.sistem.sistem_id}-${rolLensi}`}
                      hastaliklar={detay.hastaliklar}
                      seciliHastalikId={seciliHastalikId}
                      onHastalikSec={setSeciliHastalikId}
                      varsayilanLens={rolLensi}
                    />
                  )}

                  {sahneSekmesi === "sorular" && (
                    <MiniPekistirme key={detay.sistem.sistem_id} sorular={detay.sorular} />
                  )}
                </>
              ) : null}
            </div>
          </div>
        </>
      )}

      {/* Tıbbi bilgilendirme notu */}
      <footer
        className="rounded-xl border px-4 py-2.5 text-[11px] leading-relaxed"
        style={{
          background: "var(--tema-yuzey)",
          borderColor: "var(--tema-cizgi)",
          color: "var(--tema-ikincil-metin)",
        }}
      >
        Bu bölüm sağlık ve ilaç sektörü profesyonellerine yönelik genel başvuru ve mesleki bilgi
        amaçlıdır; tanı, reçeteleme veya bireysel tedavi kararlarının yerine geçmez.
      </footer>
    </div>
  );
}
