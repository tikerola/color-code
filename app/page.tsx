"use client";
import { useState } from "react";
import { ManualChordsSection } from "../components/ManualChordsSection";
import { MelodiesSection } from "../components/MelodiesSection";
import { HelpModal } from "../components/HelpModal";
import { createMelody } from "../lib/services/melody";
import { defaultSectionLabel } from "../lib/services/sections";
import type { ChordSection, Melody } from "../lib/types";

export default function HomePage() {
  const [sections, setSections] = useState<ChordSection[]>([]);
  const [melodies, setMelodies] = useState<Melody[]>(() => [createMelody("Melodia 1", null)]);
  const [transpose, setTranspose] = useState(0);

  function removeSection(id: string) {
    const idx = sections.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const name = sections[idx].label.trim() || defaultSectionLabel(idx);
    setSections((prev) => prev.filter((s) => s.id !== id));
    // Melodies of a removed section are kept and moved to the end, named after the section
    setMelodies((prev) => prev.map((m) => (m.sectionId === id ? { ...m, sectionId: null, name } : m)));
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="text-left mb-10 relative">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Sointukortti PDF</h1>
          <p className="text-gray-500 text-lg">
            Luo värikoodattuja sointukaavioita ja pianon kuvionuottisarjoja
          </p>
          <div className="absolute right-0 top-0">
            <HelpModal />
          </div>
        </header>

        <ManualChordsSection
          sections={sections}
          onSectionsChange={setSections}
          onSectionRemove={removeSection}
          melodies={melodies}
          transpose={transpose}
          onTransposeChange={setTranspose}
        />

        <MelodiesSection
          melodies={melodies}
          onMelodiesChange={setMelodies}
          sections={sections}
          transpose={transpose}
        />
      </div>
    </main>
  );
}
