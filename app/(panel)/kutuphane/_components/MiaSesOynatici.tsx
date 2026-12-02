"use client";

import { useRef, useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";
import { sureBicimle } from "@/lib/kutuphane/kullaniciYardimci";

interface Props {
  sesUrl?: string | null;
  baslik: string;
  altBilgi?: string;
}

const HIZLAR = [0.85, 1, 1.15] as const;

export default function MiaSesOynatici({ sesUrl, baslik, altBilgi }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [oynuyor, setOynuyor] = useState(false);
  const [hiz, setHiz] = useState<(typeof HIZLAR)[number]>(1);
  const [mevcutSn, setMevcutSn] = useState(0);
  const [toplamSn, setToplamSn] = useState(0);
  const [hata, setHata] = useState(false);

  if (!sesUrl) {
    return (
      <div
        className="flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
        style={{
          background: "var(--tema-zemin)",
          borderColor: "var(--tema-cizgi)",
          color: "var(--tema-ikincil-metin)",
        }}
      >
        <Volume2 className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
        <span>Bu bölüm için sesli anlatım henüz eklenmedi.</span>
      </div>
    );
  }

  async function oynatDurdur() {
    const el = audioRef.current;
    if (!el) return;
    setHata(false);
    if (oynuyor) {
      el.pause();
      setOynuyor(false);
      return;
    }
    el.playbackRate = hiz;
    try {
      await el.play();
      setOynuyor(true);
    } catch {
      setOynuyor(false);
      setHata(true);
    }
  }

  function hizDegistir(yeniHiz: (typeof HIZLAR)[number]) {
    setHiz(yeniHiz);
    if (audioRef.current) {
      audioRef.current.playbackRate = yeniHiz;
    }
  }

  const oran = toplamSn > 0 ? Math.min(100, (mevcutSn / toplamSn) * 100) : 0;

  return (
    <div
      className="rounded-xl border p-3 sm:p-3.5"
      style={{
        background: "var(--tema-zemin)",
        borderColor: "var(--tema-cizgi)",
      }}
    >
      <audio
        ref={audioRef}
        src={sesUrl}
        preload="metadata"
        onLoadedMetadata={(e) => setToplamSn(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setMevcutSn(e.currentTarget.currentTime || 0)}
        onEnded={() => {
          setOynuyor(false);
          setMevcutSn(0);
        }}
        onPause={() => setOynuyor(false)}
        onError={() => {
          setOynuyor(false);
          setHata(true);
        }}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void oynatDurdur()}
          aria-label={oynuyor ? "Seslendirmeyi duraklat" : "Türkçe seslendirmeyi oynat"}
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 transition hover:brightness-105"
          style={{
            background: "var(--tema-vurgu)",
            color: "var(--tema-ters-metin, #ffffff)",
          }}
        >
          {oynuyor ? (
            <Pause className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className="truncate text-xs font-bold sm:text-[13px]"
              style={{ color: "var(--tema-baslik)" }}
            >
              {baslik}
            </span>
            <span
              className="shrink-0 text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--tema-ikincil-metin)" }}
            >
              {sureBicimle(mevcutSn)} / {sureBicimle(toplamSn)}
            </span>
          </div>

          {altBilgi && (
            <div className="truncate text-[11px]" style={{ color: "var(--tema-ikincil-metin)" }}>
              {altBilgi}
            </div>
          )}

          <input
            type="range"
            min={0}
            max={toplamSn || 100}
            step={0.1}
            value={mevcutSn}
            aria-label="Ses konumu"
            onChange={(e) => {
              const hedef = Number(e.target.value);
              setMevcutSn(hedef);
              if (audioRef.current) audioRef.current.currentTime = hedef;
            }}
            className="mt-1.5 h-1.5 w-full cursor-pointer accent-[var(--tema-vurgu)]"
            style={{
              background: `linear-gradient(to right, var(--tema-vurgu) ${oran}%, var(--tema-cizgi) ${oran}%)`,
            }}
          />
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Oynatma hızı">
          {HIZLAR.map((h) => {
            const aktif = hiz === h;
            return (
              <button
                key={h}
                type="button"
                onClick={() => hizDegistir(h)}
                aria-pressed={aktif}
                className="cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-bold transition"
                style={{
                  background: aktif ? "var(--tema-vurgu)" : "var(--tema-yuzey)",
                  color: aktif ? "var(--tema-ters-metin, #ffffff)" : "var(--tema-ikincil-metin)",
                  borderColor: aktif ? "var(--tema-vurgu)" : "var(--tema-cizgi)",
                }}
              >
                {h}x
              </button>
            );
          })}
        </div>
      </div>

      {hata && (
        <p className="mt-2 mb-0 text-xs font-medium text-red-600" role="alert">
          Ses kaydı şu an oynatılamadı. Tekrar deneyin.
        </p>
      )}
    </div>
  );
}
