/** Relit le CSV du serveur (séparateur « ; », virgule décimale) pour en faire un classeur Excel. */
export function csvToRows(content: string): (string | number)[][] {
  const text = content.replace(/^\uFEFF/, "");
  const rows: (string | number)[][] = [];
  let row: (string | number)[] = [];
  let cell = "";
  let quoted = false;
  const closeCell = () => {
    row.push(/^-?(0|[1-9]\d{0,14})(,\d+)?$/.test(cell) ? Number(cell.replace(",", ".")) : cell);
    cell = "";
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index++;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ";") closeCell();
    else if (char === "\n") {
      closeCell();
      rows.push(row);
      row = [];
    } else if (char !== "\r") cell += char;
  }
  if (cell || row.length) {
    closeCell();
    rows.push(row);
  }
  return rows;
}
