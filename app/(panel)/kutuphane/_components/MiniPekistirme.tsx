"use client";

import { useState } from "react";
import { CheckCircle2, HelpCircle, RotateCcw, XCircle } from "lucide-react";
import type { KutuphaneSoru } from "@/lib/kutuphane/tipler";

interface Props {
  sorular: KutuphaneSoru[];
}

export default function MiniPekistirme({ sorular }: Props) {
  const [cevaplar, setCevaplar] = useState<Record<string, number>>({});

  if (sorular.length === 0) {
    return (
      <div
        className="rounded-2xl border p-6 text-center text-sm"
        style={{
          background: "var(--tema-yuzey)",
          borderColor: "var(--tema-cizgi)",
          color: "var(--tema-ikincil-metin)",
        }}
      >
        Bu sistem için henüz pekiştirme sorusu eklenmedi.
      </div>
    );
  }

  const cevaplananSayi = Object.keys(cevaplar).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--tema-ikincil-metin)" }}>
          <HelpCircle className="h-4 w-4" style={{ color: "var(--tema-vurgu)" }} aria-hidden="true" />
          <span>Kendini test et · Puan veya kayıt tutulmaz ({cevaplananSayi}/{sorular.length})</span>
        </div>

        {cevaplananSayi > 0 && (
          <button
            type="button"
            onClick={() => setCevaplar({})}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold"
            style={{
              background: "var(--tema-yuzey)",
              borderColor: "var(--tema-cizgi)",
              color: "var(--tema-metin)",
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Yeniden Çöz
          </button>
        )}
      </div>

      <div className="space-y-3">
        {sorular.map((soru, idx) => {
          const secilen = cevaplar[soru.soru_id];
          const cevaplandi = secilen !== undefined;
          const dogruMu = cevaplandi && secilen === soru.dogru_index;

          return (
            <section
              key={soru.soru_id}
              className="space-y-3 rounded-2xl border p-4 sm:p-5"
              style={{
                background: "var(--tema-yuzey)",
                borderColor: "var(--tema-cizgi)",
              }}
            >
              <h3 className="m-0 text-sm font-extrabold leading-snug sm:text-[15px]" style={{ color: "var(--tema-baslik)" }}>
                {idx + 1}. {soru.soru_metni}
              </h3>

              <div className="grid gap-2">
                {soru.secenekler.map((secenek, sIdx) => {
                  const buSecildi = secilen === sIdx;
                  const buDogru = sIdx === soru.dogru_index;
                  let kenarlik = "var(--tema-cizgi)";
                  let zemin = "var(--tema-zemin)";

                  if (cevaplandi) {
                    if (buDogru) {
                      kenarlik = "#16a34a";
                      zemin = "rgba(22, 163, 74, 0.08)";
                    } else if (buSecildi) {
                      kenarlik = "#dc2626";
                      zemin = "rgba(220, 38, 38, 0.08)";
                    }
                  }

                  return (
                    <button
                      key={sIdx}
                      type="button"
                      onClick={() =>
                        setCevaplar((onceki) => ({ ...onceki, [soru.soru_id]: sIdx }))
                      }
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition sm:text-[13px]"
                      style={{
                        background: zemin,
                        borderColor: kenarlik,
                        color: "var(--tema-metin)",
                      }}
                    >
                      <span>
                        <strong className="mr-2">{String.fromCharCode(65 + sIdx)}.</strong>
                        {secenek}
                      </span>
                      {cevaplandi && buDogru && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />
                      )}
                      {cevaplandi && buSecildi && !buDogru && (
                        <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {cevaplandi && soru.aciklama && (
                <div
                  className="rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
                  style={{
                    background: dogruMu ? "rgba(22, 163, 74, 0.08)" : "var(--tema-zemin)",
                    borderColor: dogruMu ? "#16a34a" : "var(--tema-cizgi)",
                    color: "var(--tema-metin)",
                  }}
                >
                  <strong>{dogruMu ? "Doğru." : "Açıklama:"}</strong> {soru.aciklama}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
