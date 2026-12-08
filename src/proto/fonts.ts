// The UI faces, loaded relative to the page (not the stylesheet), so the same paths work in the
// dev server (public/fonts) and in the one-page artifact build (fonts/ next to the page).
//   Anton            condensed grotesk: numbers, buttons, labels   (SIL OFL)
//   Instrument Serif editorial italic: the game's voice            (SIL OFL)
//   IBM Plex Mono    labels and instructions, printed-matter feel   (SIL OFL)
//   Permanent Marker hand lettering: the boss's name, END TURN    (Apache 2.0)
//   Courier Prime    typewritten labels: HP, cuts, turns          (SIL OFL)
const FACES: [family: string, file: string, desc: FontFaceDescriptors][] = [
  ['Permanent Marker', 'fonts/permanent-marker.woff2', {}],
  ['Courier Prime', 'fonts/courier-prime-400.woff2', { weight: '400' }],
  ['Courier Prime', 'fonts/courier-prime-700.woff2', { weight: '700' }],
  ['Anton', 'fonts/anton.woff2', {}],
  ['Instrument Serif', 'fonts/instrument-serif.woff2', {}],
  ['Instrument Serif', 'fonts/instrument-serif-italic.woff2', { style: 'italic' }],
  ['Plex Mono', 'fonts/plex-mono.woff2', { weight: '400' }],
  ['Plex Mono', 'fonts/plex-mono-600.woff2', { weight: '600' }],
];

export function loadFonts() {
  return Promise.all(
    FACES.map(([family, file, desc]) =>
      new FontFace(family, `url(${new URL(file, document.baseURI).href})`, { display: 'swap', ...desc })
        .load()
        .then((f) => void document.fonts.add(f))
        .catch(() => undefined),
    ),
  );
}
