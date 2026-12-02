"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff, Info, MapPin } from "lucide-react";
import type { KutuphaneAnatomiNoktasi, KutuphaneSistem } from "@/lib/kutuphane/tipler";
import MiaSesOynatici from "./MiaSesOynatici";

interface Props {
  sistem: KutuphaneSistem;
  noktalar: KutuphaneAnatomiNoktasi[];
}

interface EtiketKonumu {
  nokta: KutuphaneAnatomiNoktasi;
  siraNo: number;
  x: number;
  y: number;
  etiketY: number;
  sol: boolean;
}

/** Aynı taraftaki etiketlerin dikeyde çakışmasını engeller (0..1000 SVG koordinatları). */
function etiketKonumlariniHesapla(noktalar: KutuphaneAnatomiNoktasi[]): EtiketKonumu[] {
  const ham: EtiketKonumu[] = noktalar.map((nokta, idx) => ({
    nokta,
    siraNo: idx + 1,
    x: Number(nokta.x_orani) * 10,
    y: Number(nokta.y_orani) * 7.5,
    etiketY: Number(nokta.y_orani) * 7.5,
    sol: nokta.etiket_tarafi === "sol",
  }));

  const ayir = (grup: EtiketKonumu[]) => {
    const sirali = [...grup].sort((a, b) => a.y - b.y);
    const minAralik = 62;
    const altSinir = 42;
    const ustSinir = 708;

    for (let i = 0; i < sirali.length; i++) {
      sirali[i].etiketY = Math.max(altSinir, Math.min(ustSinir, sirali[i].y));
      if (i > 0 && sirali[i].etiketY - sirali[i - 1].etiketY < minAralik) {
        sirali[i].etiketY = sirali[i - 1].etiketY + minAralik;
      }
    }
    for (let i = sirali.length - 1; i >= 0; i--) {
      if (sirali[i].etiketY > ustSinir) sirali[i].etiketY = ustSinir;
      if (i < sirali.length - 1 && sirali[i + 1].etiketY - sirali[i].etiketY < minAralik) {
        sirali[i].etiketY = sirali[i + 1].etiketY - minAralik;
      }
      if (sirali[i].etiketY < altSinir) sirali[i].etiketY = altSinir;
    }
  };

  ayir(ham.filter((k) => k.sol));
  ayir(ham.filter((k) => !k.sol));
  return ham;
}

export default function AnatomiSahnesi({ sistem, noktalar }: Props) {
  const [etiketlerAcik, setEtiketlerAcik] = useState(true);
  const [seciliNoktaId, setSeciliNoktaId] = useState<string | null>(noktalar[0]?.nokta_id ?? null);

  const aktifNokta = noktalar.find((n) => n.nokta_id === seciliNoktaId) ?? null;
  const konumlar = useMemo(() => etiketKonumlariniHesapla(noktalar), [noktalar]);

  return (
    <div className="space-y-4">
      {/* Görsel üst araç çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--tema-ikincil-metin)" }}>
          <MapPin className="h-3.5 w-3.5" style={{ color: "var(--tema-vurgu)" }} aria-hidden="true" />
          <span>
            {noktalar.length > 0
              ? `${noktalar.length} etkileşimli yapı · İncelemek için bir yapıya veya etikete tıklayın`
              : "Anatomi görünümü"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSeciliNoktaId(null)}
            className="cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold transition"
            style={{
              background: aktifNokta === null ? "var(--tema-vurgu)" : "var(--tema-yuzey)",
              color: aktifNokta === null ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-metin)",
              borderColor: aktifNokta === null ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
            }}
          >
            Sistem Özeti
          </button>

          {noktalar.length > 0 && (
            <button
              type="button"
              onClick={() => setEtiketlerAcik((v) => !v)}
              aria-pressed={etiketlerAcik}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition"
              style={{
                background: "var(--tema-yuzey)",
                color: "var(--tema-metin)",
                borderColor: "var(--tema-cizgi)",
              }}
            >
              {etiketlerAcik ? (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Etiketler: {etiketlerAcik ? "Açık" : "Kapalı"}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2D Anatomi Görseli + Lider Çizgili Türkçe Etiket Katmanı */}
      <div
        className="relative overflow-hidden rounded-2xl border bg-white"
        style={{ borderColor: "var(--tema-cizgi)" }}
      >
        {sistem.anatomi_gorsel_url ? (
          <div className="relative mx-auto w-full max-w-[880px] select-none">
            <svg
              viewBox="0 0 1000 750"
              className="block h-auto w-full"
              role="img"
              aria-label={`${sistem.ad} etkileşimli 2D anatomi görseli`}
            >
              <image
                href={sistem.anatomi_gorsel_url}
                x="0"
                y="0"
                width="1000"
                height="750"
                preserveAspectRatio="xMidYMid meet"
              />

              {konumlar.map(({ nokta, siraNo, x, y, etiketY, sol }) => {
                const secili = aktifNokta?.nokta_id === nokta.nokta_id;
                const kutuG = 236;
                const kutuY = 38;
                const kutuX = sol ? 12 : 1000 - 12 - kutuG;
                const cizgiHedefX = sol ? kutuX + kutuG : kutuX;
                const kisaEtiket =
                  nokta.etiket.length > 26 ? `${nokta.etiket.slice(0, 25)}…` : nokta.etiket;

                return (
                  <g
                    key={nokta.nokta_id}
                    onClick={() => setSeciliNoktaId(nokta.nokta_id)}
                    style={{ cursor: "pointer" }}
                  >
                    {etiketlerAcik && (
                      <line
                        x1={x}
                        y1={y}
                        x2={cizgiHedefX}
                        y2={etiketY}
                        stroke={secili ? "var(--tema-vurgu)" : "#64748b"}
                        strokeWidth={secili ? 2.6 : 1.5}
                        strokeDasharray={secili ? undefined : "5 4"}
                      />
                    )}

                    {/* Nabız halkası (yalnız seçilide) */}
                    {secili && (
                      <circle
                        cx={x}
                        cy={y}
                        r={21}
                        fill="var(--tema-vurgu)"
                        fillOpacity={0.22}
                      />
                    )}

                    {/* Numaralı pin */}
                    <circle
                      cx={x}
                      cy={y}
                      r={secili ? 14 : 11.5}
                      fill={secili ? "var(--tema-vurgu)" : "#0f172a"}
                      stroke="#ffffff"
                      strokeWidth={3}
                    />
                    <text
                      x={x}
                      y={y + 4.5}
                      textAnchor="middle"
                      fontSize={secili ? 13 : 11}
                      fontWeight={800}
                      fill="#ffffff"
                    >
                      {siraNo}
                    </text>

                    {/* Türkçe etiket kutusu */}
                    {etiketlerAcik && (
                      <g>
                        <rect
                          x={kutuX}
                          y={etiketY - kutuY / 2}
                          width={kutuG}
                          height={kutuY}
                          rx={11}
                          fill={secili ? "var(--tema-vurgu)" : "#ffffff"}
                          fillOpacity={secili ? 1 : 0.96}
                          stroke={secili ? "var(--tema-vurgu)" : "#cbd5e1"}
                          strokeWidth={secili ? 2 : 1.5}
                        />
                        <text
                          x={kutuX + 14}
                          y={etiketY + 5}
                          fontSize={13.5}
                          fontWeight={700}
                          fill={secili ? "#ffffff" : "#0f172a"}
                        >
                          {siraNo}. {kisaEtiket}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="flex min-h-[260px] flex-col items-center justify-center p-8 text-center">
            <Info className="mb-2 h-6 w-6 opacity-50" style={{ color: "var(--tema-ikincil-metin)" }} />
            <p className="m-0 text-sm" style={{ color: "var(--tema-ikincil-metin)" }}>
              Bu sistem için 2D anatomi görseli henüz eklenmedi.
            </p>
          </div>
        )}

        {sistem.gorsel_kaynak_atfi && (
          <div
            className="border-t px-3.5 py-2 text-[11px]"
            style={{
              background: "var(--tema-zemin)",
              borderColor: "var(--tema-cizgi)",
              color: "var(--tema-ikincil-metin)",
            }}
          >
            Görsel kaynağı: {sistem.gorsel_kaynak_atfi}
          </div>
        )}
      </div>

      {/* Mobil + Hızlı Yapı Seçici Çipleri */}
      {noktalar.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {noktalar.map((n, idx) => {
            const secili = aktifNokta?.nokta_id === n.nokta_id;
            return (
              <button
                key={n.nokta_id}
                type="button"
                onClick={() => setSeciliNoktaId(n.nokta_id)}
                className="cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition"
                style={{
                  background: secili ? "var(--tema-vurgu)" : "var(--tema-yuzey)",
                  color: secili ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-metin)",
                  borderColor: secili ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
                }}
              >
                {idx + 1}. {n.etiket}
              </button>
            );
          })}
        </div>
      )}

      {/* Seçili Yapı veya Sistem Özeti Bilgi Kartı + Mia Ses Oynatıcı */}
      <div
        className="space-y-3 rounded-2xl border p-4 sm:p-5"
        style={{
          background: "var(--tema-yuzey)",
          borderColor: "var(--tema-cizgi)",
        }}
      >
        {aktifNokta ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <h3 className="m-0 text-base font-extrabold" style={{ color: "var(--tema-baslik)" }}>
                  {aktifNokta.etiket}
                </h3>
                {aktifNokta.alt_etiket && (
                  <p className="m-0 text-xs font-semibold" style={{ color: "var(--tema-vurgu)" }}>
                    {aktifNokta.alt_etiket}
                  </p>
                )}
              </div>
              {aktifNokta.yakin_plan_gorsel_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={aktifNokta.yakin_plan_gorsel_url}
                  alt={`${aktifNokta.etiket} yakın plan`}
                  className="h-28 w-36 shrink-0 rounded-xl border bg-white object-contain p-1.5"
                  style={{ borderColor: "var(--tema-cizgi)" }}
                />
              )}
            </div>

            {aktifNokta.aciklama && (
              <p className="m-0 whitespace-pre-line text-sm leading-relaxed" style={{ color: "var(--tema-metin)" }}>
                {aktifNokta.aciklama}
              </p>
            )}

            <MiaSesOynatici
              key={`nokta-${aktifNokta.nokta_id}-${aktifNokta.ses_yolu ?? "yok"}`}
              sesUrl={aktifNokta.ses_url}
              baslik={`${aktifNokta.etiket} — Sesli Anlatım`}
              altBilgi="Mia · Türkçe Seslendirme"
            />
          </>
        ) : (
          <>
            <div className="space-y-1">
              <h3 className="m-0 text-base font-extrabold" style={{ color: "var(--tema-baslik)" }}>
                {sistem.ad} — Genel Bakış
              </h3>
              {sistem.alt_baslik && (
                <p className="m-0 text-xs font-semibold" style={{ color: "var(--tema-vurgu)" }}>
                  {sistem.alt_baslik}
                </p>
              )}
            </div>

            {sistem.ozet_metin && (
              <p className="m-0 whitespace-pre-line text-sm leading-relaxed" style={{ color: "var(--tema-metin)" }}>
                {sistem.ozet_metin}
              </p>
            )}

            <MiaSesOynatici
              key={`sistem-${sistem.sistem_id}-${sistem.ozet_ses_yolu ?? "yok"}`}
              sesUrl={sistem.ozet_ses_url}
              baslik={`${sistem.ad} — Sistem Özeti`}
              altBilgi="Mia · Türkçe Seslendirme"
            />
          </>
        )}
      </div>
    </div>
  );
}
