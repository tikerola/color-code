"use client";
import { useState } from "react";
import { AI_INSTRUCTIONS } from "../lib/services/ai-instructions";
import { parseSongData, type SongData } from "../lib/services/song-file";

interface Props {
  /** Called with a valid song; returns false if the user cancelled replacing the current one */
  onImport: (song: SongData) => boolean;
}

export function PasteSongModal({ onImport }: Props) {
  const [open, setOpen]     = useState(false);
  const [text, setText]     = useState("");
  const [error, setError]   = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function close() {
    setOpen(false);
    setError(null);
  }

  async function copyInstructions() {
    try {
      await navigator.clipboard.writeText(AI_INSTRUCTIONS);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Kopiointi epäonnistui. Valitse ohjeteksti alta ja kopioi se itse.");
    }
  }

  function submit() {
    setError(null);
    try {
      const song = parseSongData(text);
      if (onImport(song)) {
        setText("");
        close();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kappaleen lukeminen epäonnistui.");
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Liitä tekoälyn (esim. ChatGPT) tekemä kappale"
        className="text-sm font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg px-3 py-2 transition-colors"
      >
        Liitä kappale
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={close}>
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900 uppercase tracking-wide">Liitä kappale</h2>
              <button
                onClick={close}
                className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 flex items-center justify-center text-xl transition-colors"
                aria-label="Sulje"
              >
                ×
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Step 1 */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wide">1. Anna ohje tekoälylle</h3>
                <p className="text-sm text-gray-600 leading-relaxed">
                  Kopioi ohje ja liitä se tekoälylle (esim. ChatGPT, Claude tai Gemini) keskustelun alkuun. Pyydä sitten
                  kappale, esimerkiksi: <em>”Tee sointukortti kappaleesta Jaakko kulta: säkeistö, kitarakaaviot ja
                  pianomelodia.”</em>
                </p>
                <button
                  onClick={copyInstructions}
                  className="text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg px-3 py-2 transition-colors"
                >
                  {copied ? "✓ Kopioitu" : "Kopioi ohje"}
                </button>
                <details className="group">
                  <summary className="text-sm text-gray-500 cursor-pointer hover:text-gray-700 select-none">Näytä ohjeen teksti</summary>
                  <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">
                    {AI_INSTRUCTIONS}
                  </pre>
                </details>
              </div>

              {/* Step 2 */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wide">2. Liitä tekoälyn vastaus</h3>
                <p className="text-sm text-gray-600 leading-relaxed">
                  Kopioi tekoälyn koko vastaus tähän. Ylimääräinen teksti JSONin ympärillä ei haittaa. Tarkista kappale
                  liittämisen jälkeen: tekoäly voi erehtyä etenkin melodioissa.
                </p>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={10}
                  placeholder={'```json\n{ "title": "…", "sections": [ … ], "melodies": [ … ] }\n```'}
                  className="w-full font-mono text-xs text-gray-800 border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">{error}</div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-100">
              <button onClick={close} className="text-sm font-semibold text-gray-600 hover:text-gray-800 px-4 py-2">
                Peruuta
              </button>
              <button
                onClick={submit}
                disabled={!text.trim()}
                className="text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 rounded-lg px-4 py-2 transition-colors"
              >
                Avaa kappale
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
