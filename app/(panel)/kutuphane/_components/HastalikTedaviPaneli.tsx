"use client";

import { useState } from "react";
import { Activity, Pill, Stethoscope } from "lucide-react";
import type { PratikNotLensi } from "@/lib/kutuphane/kullaniciYardimci";
import type { KutuphaneHastalik } from "@/lib/kutuphane/tipler";
import MiaSesOynatici from "./MiaSesOynatici";

interface Props {
  hastaliklar: KutuphaneHastalik[];
  seciliHastalikId: string | null;
  onHastalikSec: (id: string) => void;
  varsayilanLens: PratikNotLensi;
}

const LENS_ETIKETLERI: ReadonlyArray<{ id: PratikNotLensi; etiket: string }> = [
  { id: "ortak", etiket: "Ortak" },
  { id: "eczane", etiket: "Eczane" },
  { id: "saha", etiket: "UTT / Saha" },
];

export default function HastalikTedaviPaneli({
  hastaliklar,
  seciliHastalikId,
  onHastalikSec,
  varsayilanLens,
}: Props) {
  const [lens, setLens] = useState<PratikNotLensi>(varsayilanLens);
  const [sesSekmesi, setSesSekmesi] = useState<"hastalik" | "tedavi">("hastalik");

  if (hastaliklar.length === 0) {
    return (
      <div
        className="rounded-2xl border p-6 text-center text-sm"
        style={{
          background: "var(--tema-yuzey)",
          borderColor: "var(--tema-cizgi)",
          color: "var(--tema-ikincil-metin)",
        }}
      >
        Bu sistem için henüz yayınlanmış hastalık içeriği bulunmuyor.
      </div>
    );
  }

  const aktif = hastaliklar.find((h) => h.hastalik_id === seciliHastalikId) ?? hastaliklar[0];
  const notlar = aktif.pratik_notlar?.[lens] ?? [];
  const aktifSesUrl = sesSekmesi === "hastalik" ? aktif.hastalik_ses_url : aktif.tedavi_ses_url;
  const aktifSesBaslik = sesSekmesi === "hastalik"
    ? `${aktif.ad} — Hastalık Anlatımı`
    : `${aktif.ad} — Temel Tedavi Seçenekleri`;

  return (
    <div className="space-y-4">
      {/* Hastalık seçici çipler */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Temel hastalıklar">
        {hastaliklar.map((h) => {
          const secili = h.hastalik_id === aktif.hastalik_id;
          return (
            <button
              key={h.hastalik_id}
              type="button"
              role="tab"
              aria-selected={secili}
              onClick={() => onHastalikSec(h.hastalik_id)}
              className="cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition sm:text-[13px]"
              style={{
                background: secili ? "var(--tema-vurgu)" : "var(--tema-yuzey)",
                color: secili ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-metin)",
                borderColor: secili ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
              }}
            >
              {h.ad}
              {h.durum === "taslak" && " (Taslak)"}
            </button>
          );
        })}
      </div>

      {/* Hastalık üst özet + Mekanizma görseli */}
      <div
        className="space-y-4 rounded-2xl border p-4 sm:p-5"
        style={{
          background: "var(--tema-yuzey)",
          borderColor: "var(--tema-cizgi)",
        }}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: "var(--tema-vurgu)" }} aria-hidden="true" />
            <h3 className="m-0 text-lg font-extrabold" style={{ color: "var(--tema-baslik)" }}>
              {aktif.ad}
            </h3>
          </div>
          {aktif.kisa_tanim && (
            <p className="m-0 text-sm leading-relaxed" style={{ color: "var(--tema-metin)" }}>
              {aktif.kisa_tanim}
            </p>
          )}
        </div>

        {/* Sesli anlatım geçişi (Hastalık / Tedavi) */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSesSekmesi("hastalik")}
              className="cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition"
              style={{
                background: sesSekmesi === "hastalik" ? "var(--tema-vurgu)" : "var(--tema-zemin)",
                color: sesSekmesi === "hastalik" ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-ikincil-metin)",
                borderColor: sesSekmesi === "hastalik" ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
              }}
            >
              Hastalık Seslendirmesi
            </button>
            <button
              type="button"
              onClick={() => setSesSekmesi("tedavi")}
              className="cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition"
              style={{
                background: sesSekmesi === "tedavi" ? "var(--tema-vurgu)" : "var(--tema-zemin)",
                color: sesSekmesi === "tedavi" ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-ikincil-metin)",
                borderColor: sesSekmesi === "tedavi" ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
              }}
            >
              Tedavi Seslendirmesi
            </button>
          </div>
          <MiaSesOynatici
            key={`${aktif.hastalik_id}-${sesSekmesi}-${aktifSesUrl ?? "yok"}`}
            sesUrl={aktifSesUrl}
            baslik={aktifSesBaslik}
            altBilgi="Mia · Türkçe Seslendirme"
          />
        </div>

        {aktif.mekanizma_gorsel_url && (
          <div className="overflow-hidden rounded-xl border bg-white" style={{ borderColor: "var(--tema-cizgi)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={aktif.mekanizma_gorsel_url}
              alt={`${aktif.ad} mekanizma görseli`}
              className="mx-auto block max-h-[340px] w-full object-contain p-3"
            />
            {aktif.mekanizma_kaynak_atfi && (
              <div
                className="border-t px-3 py-1.5 text-[11px]"
                style={{
                  background: "var(--tema-zemin)",
                  borderColor: "var(--tema-cizgi)",
                  color: "var(--tema-ikincil-metin)",
                }}
              >
                Görsel kaynağı: {aktif.mekanizma_kaynak_atfi}
              </div>
            )}
          </div>
        )}

        {/* Fizyopatoloji & Belirtiler */}
        <div className="grid gap-4 md:grid-cols-2">
          {(aktif.fizyopatoloji_maddeleri ?? []).length > 0 && (
            <div
              className="rounded-xl border p-3.5"
              style={{ background: "var(--tema-zemin)", borderColor: "var(--tema-cizgi)" }}
            >
              <h4 className="mt-0 mb-2 text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--tema-vurgu)" }}>
                Temel Fizyopatoloji
              </h4>
              <ul className="m-0 list-disc space-y-1.5 pl-4 text-xs leading-relaxed sm:text-[13px]" style={{ color: "var(--tema-metin)" }}>
                {aktif.fizyopatoloji_maddeleri.map((madde, i) => (
                  <li key={i}>{madde}</li>
                ))}
              </ul>
            </div>
          )}

          {(aktif.belirti_maddeleri ?? []).length > 0 && (
            <div
              className="rounded-xl border p-3.5"
              style={{ background: "var(--tema-zemin)", borderColor: "var(--tema-cizgi)" }}
            >
              <h4 className="mt-0 mb-2 text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--tema-vurgu)" }}>
                Başlıca Belirtiler
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {aktif.belirti_maddeleri.map((belirti, i) => (
                  <span
                    key={i}
                    className="rounded-full border px-2.5 py-1 text-xs font-semibold"
                    style={{
                      background: "var(--tema-yuzey)",
                      borderColor: "var(--tema-cizgi)",
                      color: "var(--tema-metin)",
                    }}
                  >
                    {belirti}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Temel Tedavi Seçenekleri (Marka Bağımsız İlaç Sınıfları) */}
        {(aktif.tedavi_secenekleri ?? []).length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Pill className="h-4 w-4" style={{ color: "var(--tema-vurgu)" }} aria-hidden="true" />
              <h4 className="m-0 text-sm font-extrabold" style={{ color: "var(--tema-baslik)" }}>
                Temel Tedavi Seçenekleri (Marka Bağımsız İlaç Sınıfları)
              </h4>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {aktif.tedavi_secenekleri.map((tedavi, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border p-3.5"
                  style={{
                    background: "var(--tema-zemin)",
                    borderColor: "var(--tema-cizgi)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[13px] font-extrabold" style={{ color: "var(--tema-baslik)" }}>
                      {tedavi.ad}
                    </strong>
                    {tedavi.rol_etiketi && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          background: "var(--tema-kontrol-hover)",
                          color: "var(--tema-vurgu)",
                        }}
                      >
                        {tedavi.rol_etiketi}
                      </span>
                    )}
                  </div>
                  {tedavi.aciklama && (
                    <p className="mt-1.5 mb-0 text-xs leading-relaxed" style={{ color: "var(--tema-ikincil-metin)" }}>
                      {tedavi.aciklama}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Rol Bazlı Pratik Notlar */}
        <div
          className="space-y-3 rounded-xl border p-3.5 sm:p-4"
          style={{
            background: "var(--tema-zemin)",
            borderColor: "var(--tema-cizgi)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4" style={{ color: "var(--tema-vurgu)" }} aria-hidden="true" />
              <h4 className="m-0 text-sm font-extrabold" style={{ color: "var(--tema-baslik)" }}>
                Pratik Notlar
              </h4>
            </div>

            <div className="flex gap-1" role="tablist" aria-label="Pratik not perspektifi">
              {LENS_ETIKETLERI.map((item) => {
                const secili = lens === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={secili}
                    onClick={() => setLens(item.id)}
                    className="cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition"
                    style={{
                      background: secili ? "var(--tema-vurgu)" : "var(--tema-yuzey)",
                      color: secili ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-ikincil-metin)",
                      borderColor: secili ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
                    }}
                  >
                    {item.etiket}
                  </button>
                );
              })}
            </div>
          </div>

          {notlar.length > 0 ? (
            <ul className="m-0 list-disc space-y-1.5 pl-4 text-xs leading-relaxed sm:text-[13px]" style={{ color: "var(--tema-metin)" }}>
              {notlar.map((not, i) => (
                <li key={i}>{not}</li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-xs" style={{ color: "var(--tema-ikincil-metin)" }}>
              Bu perspektif için henüz ek pratik not girilmedi.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
