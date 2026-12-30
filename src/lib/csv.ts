// Students type names and titles, so a cell must not start a spreadsheet formula.
const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;

// The mark at the start makes Excel read it as UTF-8.
export const toCsv = (rows: string[][]) => "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n");

// Every line, blank ones too, so that row numbers match the spreadsheet's.
export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = text.startsWith("\ufeff") ? 1 : 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') value += text[++i];
      else quoted = false;
    } else if (c === '"' && !value) quoted = true;
    else if (c === ",") {
      row.push(value);
      value = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, value]);
      row = [];
      value = "";
    } else value += c;
  }
  if (value || row.length) rows.push([...row, value]);
  return rows;
}
