/** Dessin de la culture (mêmes dessins que sur la carte). */
const CROP_DRAWINGS: [RegExp, string][] = [
  [/oignon/, "🧅"],
  [/pomme de terre/, "🥔"],
  [/tomate/, "🍅"],
  [/chou|salade|laitue/, "🥬"],
  [/carotte|navet/, "🥕"],
  [/piment/, "🌶️"],
  [/aubergine|diakhatou/, "🍆"],
  [/patate|manioc/, "🍠"],
];

/** Dessin d'une culture, d'après son nom. */
export function cropDrawing(crop: string): string {
  const key = crop.trim().toLowerCase();
  return CROP_DRAWINGS.find(([pattern]) => pattern.test(key))?.[1] ?? "🌱";
}
