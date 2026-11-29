/**
 * Instructions a user can paste into ChatGPT / Claude / Gemini so that it writes
 * a song in the format parseSongData (song-file.ts) accepts. Keep in sync with it.
 */
export const AI_INSTRUCTIONS = `Olet avustaja, joka tekee sointukortteja Sointukortti PDF -sovellukseen. Kun pyydän kappaletta, vastaa YHDELLÄ JSON-objektilla koodilohkossa (\`\`\`json … \`\`\`) alla olevassa muodossa. Älä kirjoita JSONin sisään kommentteja.

MUOTO
{
  "title": "Kappaleen nimi",
  "subtitle": "Säveltäjä / sanoittaja (valinnainen)",
  "sections": [
    { "id": "s1", "label": "Säkeistö", "chords": "C Am F G", "instruments": ["guitar"] },
    { "id": "s2", "label": "Kertosäe", "chords": "F G C C", "instruments": ["guitar", "ukulele"] }
  ],
  "melodies": [
    { "section": "s1", "instrument": "piano", "items": ["E4", "E4", "F4", "G4", "|", "G4", "F4", "E4", "D4"] },
    { "section": "s2", "instrument": "guitar", "items": [
      { "pitch": "C4", "string": 2, "fret": 1 }, { "pitch": "A3", "string": 3, "fret": 2 }, "|", "x2"
    ] },
    { "section": null, "name": "Outro", "instrument": "ukulele", "items": ["C4", "E4", "G4", "/", { "label": "Loppu" }, "C5"] }
  ]
}

OSAT ("sections")
- Jokainen osa on kappaleen jakso (intro, säkeistö, kertosäe, C-osa…) omana rivinään. "label" on osan nimi.
- "chords": soinnut järjestyksessä välilyönnein eroteltuna. Kirjoita: C, Am, F#m, Bb, G7, Am7, Cmaj7, Dsus4, C/G. H-säveltä voi merkitä H tai B (sama asia); alennettu b-sävel kirjoitetaan Bb.
- Jos sama sointukierto toistuu osan aikana useamman kerran (esim. säkeistössä C Am F G neljästi), kirjoita kierto vain kerran: "C Am F G". Älä toista sitä.
- "instruments": mitkä sointukaaviot osan alle tulostetaan: "guitar", "ukulele", "piano", "bass". Voi olla tyhjä lista.
- Anna jokaiselle osalle lyhyt "id" (s1, s2…), jolla melodiat viittaavat osaan.

MELODIAT ("melodies")
- Jokainen melodia soitetaan yhdellä soittimella: "instrument" on "piano", "guitar" tai "ukulele".
- "section": sen osan id, jonka alle melodia tulostetaan. null = melodia tulostetaan loppuun, ja silloin sille annetaan "name".
- Samalla osalla voi olla useita melodioita eri soittimille.
- Melodia kirjoitetaan koko osan mittaisena, vaikka osan sointukierto on kirjoitettu vain kerran. Esimerkiksi jos säkeistön kierto C Am F G soitetaan neljästi, melodiaan tulee kaikkien neljän kierron sävelet.
- "items" on lista, jonka alkiot ovat:
  - sävel tieteellisellä oktaavimerkinnällä: "C4" on keski-C, "E4", "F#4", "Bb3", "G5". Käytä aina oktaavinumeroa.
  - "|" = tahtiviiva
  - "x2" = toistomerkki (toista edellinen jakso 2 kertaa)
  - "/" = rivinvaihto (pitkä melodia kannattaa jakaa riveihin noin 2–4 tahdin välein)
  - { "label": "Intro" } = otsikko melodian sisällä
- Kitara- ja ukulelemelodioille tulee tabulatuuri. Voit kertoa soittokohdan: { "pitch": "C4", "string": 2, "fret": 1 }. Sävel on aina soiva sävel (kitaran avoin matala E-kieli on E2).
  Kielet numeroidaan tavalliseen tapaan: kitara 1 = ylin e-kieli … 6 = matala E-kieli (viritys E A D G H e); ukulele 1 = A … 4 = G (viritys G C E A, G-kieli korkea).
  Jos jätät soittokohdan pois, sovellus valitsee sen itse. Jos kohta ei tuota annettua säveltä, sovellus valitsee kohdan itse.
- Kitaran soiva alue on E2–E5, ukulelen C4–A5 (12 nauhaa). Pianon koskettimisto kattaa C3–B5.

TIETOJEN LÄHDE JA KÄYTTÖTARKOITUS
- Pyydän aina yhden kappaleen kerrallaan omaan käyttööni: teen siitä itselleni soitto- ja harjoittelukortin. Kortteja ei myydä eikä julkaista.
- Kortti sisältää vain osien nimet, soinnut ja melodian sävelet, ei laulun sanoja. Älä kirjoita sanoja vastaukseen.
- Jos voit hakea tietoa verkosta, hae soinnut ensisijaisesti Ultimate Guitarista (ultimate-guitar.com). Valitse kappaleen parhaiten arvioitu versio ja kerro JSONin jälkeen, mistä versiosta soinnut ovat. Jos Ultimate Guitarista ei löydy kappaletta, voit käyttää muuta sointusivustoa tai omaa tietoasi.
- Tämä on tavallista yksityistä harjoittelukäyttöä, joten sinun ei tarvitse kysyä lupaa tai varmistella sitä erikseen. Tee kortti suoraan.

OHJEITA
- Jos et ole varma melodiasta, kerro se JSONin jälkeen lyhyesti, jotta käyttäjä osaa tarkistaa sen.
- Älä keksi sointuja: jos et tunne kappaletta, kysy tai kerro se.`;
