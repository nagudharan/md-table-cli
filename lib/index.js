const ALIGN_MAP = { l: "left", left: "left", c: "center", center: "center", r: "right", right: "right", "": "none", n: "none", none: "none" };

export function parseDelimited(text, delimiter = ",") {
  const input = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === "") {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}

export function parseJson(text) {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : [data];
  if (list.length === 0) return [];
  if (list.every(Array.isArray)) return list.map((r) => r.map(cellToString));

  const keys = [];
  for (const item of list) {
    if (item && typeof item === "object") {
      for (const key of Object.keys(item)) if (!keys.includes(key)) keys.push(key);
    }
  }
  return [keys, ...list.map((item) => keys.map((k) => cellToString(item?.[k])))];
}

function cellToString(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function detectFormat(text, filename = "") {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".tsv") || lower.endsWith(".tab")) return "tsv";
  if (lower.endsWith(".csv")) return "csv";
  const trimmed = text.trimStart();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) return "json";
  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? "";
  if (firstLine.includes("\t")) return "tsv";
  if (!firstLine.includes(",") && firstLine.includes(";")) return "ssv";
  return "csv";
}

export function parseInput(text, { format, delimiter, filename } = {}) {
  const fmt = format ?? (delimiter ? "custom" : detectFormat(text, filename));
  if (fmt === "json") return parseJson(text);
  const sep = delimiter ?? { tsv: "\t", ssv: ";", csv: "," }[fmt] ?? ",";
  return parseDelimited(text, sep);
}

export function escapeCell(value) {
  return String(value)
    .replace(/\r\n|\r|\n/g, "<br>")
    .replace(/\|/g, "\\|")
    .trim();
}

export function displayWidth(str) {
  let width = 0;
  for (const ch of str) {
    const code = ch.codePointAt(0);
    if (code >= 0x300 && code <= 0x36f) continue;
    const wide =
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe4f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x1f300 && code <= 0x1faff) ||
      (code >= 0x20000 && code <= 0x3fffd);
    width += wide ? 2 : 1;
  }
  return width;
}

function pad(text, width, align) {
  const gap = Math.max(0, width - displayWidth(text));
  if (align === "right") return " ".repeat(gap) + text;
  if (align === "center") {
    const left = Math.floor(gap / 2);
    return " ".repeat(left) + text + " ".repeat(gap - left);
  }
  return text + " ".repeat(gap);
}

export function normalizeAlign(spec, columns) {
  const parts = Array.isArray(spec) ? spec : typeof spec === "string" ? spec.split(",") : [];
  const result = [];
  for (let i = 0; i < columns; i++) {
    const raw = (parts.length === 1 ? parts[0] : parts[i]) ?? "";
    const key = String(raw).trim().toLowerCase();
    if (!(key in ALIGN_MAP)) throw new Error(`Unknown alignment "${raw}". Use l, c, r or none.`);
    result.push(ALIGN_MAP[key]);
  }
  return result;
}

function separator(align, width, compact) {
  const w = compact ? 3 : Math.max(3, width);
  if (align === "left") return ":" + "-".repeat(w - 1);
  if (align === "right") return "-".repeat(w - 1) + ":";
  if (align === "center") return ":" + "-".repeat(Math.max(1, w - 2)) + ":";
  return "-".repeat(w);
}

export function toMarkdownTable(rows, { header = true, align, compact = false } = {}) {
  if (!rows || rows.length === 0) return "";
  const columns = Math.max(...rows.map((r) => r.length));
  let body = rows.map((r) => Array.from({ length: columns }, (_, i) => escapeCell(r[i] ?? "")));
  let head;
  if (header) {
    head = body[0];
    body = body.slice(1);
  } else {
    head = Array.from({ length: columns }, (_, i) => `Column ${i + 1}`);
  }
  const aligns = normalizeAlign(align ?? "", columns);
  const widths = Array.from({ length: columns }, (_, i) =>
    Math.max(3, displayWidth(head[i]), ...body.map((r) => displayWidth(r[i])))
  );
  const line = (cells) =>
    "| " + cells.map((c, i) => (compact ? c : pad(c, widths[i], aligns[i]))).join(" | ") + " |";
  return [
    line(head),
    "| " + aligns.map((a, i) => separator(a, widths[i], compact)).join(" | ") + " |",
    ...body.map(line),
  ].join("\n");
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\" && s[i + 1] === "|") {
      cur += "\\|";
      i++;
    } else if (ch === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

const SEPARATOR_RE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function alignFromSeparator(cell) {
  const c = cell.trim();
  const left = c.startsWith(":");
  const right = c.endsWith(":");
  if (left && right) return "c";
  if (right) return "r";
  if (left) return "l";
  return "none";
}

function formatBlock(lines, compact) {
  const head = splitRow(lines[0]);
  const aligns = splitRow(lines[1]).map(alignFromSeparator);
  const body = lines.slice(2).map(splitRow);
  const columns = Math.max(head.length, aligns.length, ...body.map((r) => r.length));
  const unescape = (c) => c.replace(/\\\|/g, "|");
  const rows = [head, ...body].map((r) => Array.from({ length: columns }, (_, i) => unescape(r[i] ?? "")));
  const alignSpec = Array.from({ length: columns }, (_, i) => aligns[i] ?? "none");
  const indent = lines[0].match(/^\s*/)[0];
  return toMarkdownTable(rows, { header: true, align: alignSpec, compact })
    .split("\n")
    .map((l) => indent + l);
}

export function formatMarkdownTables(markdown, { compact = false } = {}) {
  const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
  const lines = markdown.split(/\r?\n/);
  const out = [];
  let fence = null;
  let count = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = null;
      out.push(line);
      continue;
    }
    if (!fence && line.includes("|") && i + 1 < lines.length && SEPARATOR_RE.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const block = [line, lines[i + 1]];
      let j = i + 2;
      while (j < lines.length && lines[j].trim() !== "" && lines[j].includes("|") && !/^\s*(`{3,}|~{3,})/.test(lines[j])) {
        block.push(lines[j]);
        j++;
      }
      out.push(...formatBlock(block, compact));
      count++;
      i = j - 1;
      continue;
    }
    out.push(line);
  }
  return { text: out.join(eol), tables: count };
}
