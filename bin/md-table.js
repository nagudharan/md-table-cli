#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseInput, toMarkdownTable, formatMarkdownTables } from "../lib/index.js";

const HELP = `md-table: turn CSV, TSV or JSON into Markdown tables, and tidy existing tables.

Usage
  md-table [file]               Convert CSV/TSV/JSON (file or stdin) to a Markdown table
  md-table format <file...>     Align every Markdown table in the given .md files

Convert options
  -f, --format <csv|tsv|json>   Input format (default: detect from extension/content)
  -d, --delimiter <char>        Custom delimiter, e.g. ";" or "|"
  -a, --align <spec>            Column alignment: l,c,r or none (one value applies to all)
      --no-header               First row is data; generate "Column N" headers
  -c, --compact                 Don't pad cells to equal width
  -o, --output <file>           Write to a file instead of stdout

Format options
  -w, --write                   Rewrite files in place (default: print to stdout)
      --check                   Exit with code 1 if any file would change (for CI)
  -c, --compact                 Minimal spacing instead of aligned columns

Examples
  md-table data.csv
  cat report.tsv | md-table -a l,r,r
  md-table users.json -o users.md
  md-table format README.md --write

Prefer a visual editor? https://markdowntoolsonline.com/markdown-table-generator
`;

function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function fail(message) {
  process.stderr.write(`md-table: ${message}\n`);
  process.exit(2);
}

const argv = process.argv.slice(2);
const isFormat = argv[0] === "format";
const rawArgs = isFormat ? argv.slice(1) : argv;
const noHeader = rawArgs.includes("--no-header");

let parsed;
try {
  parsed = parseArgs({
    args: rawArgs.filter((a) => a !== "--no-header"),
    allowPositionals: true,
    options: {
      format: { type: "string", short: "f" },
      delimiter: { type: "string", short: "d" },
      align: { type: "string", short: "a" },
      compact: { type: "boolean", short: "c", default: false },
      output: { type: "string", short: "o" },
      write: { type: "boolean", short: "w", default: false },
      check: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });
} catch (err) {
  fail(`${err.message}\nRun "md-table --help" for usage.`);
}

const { values, positionals } = parsed;

if (values.help) {
  process.stdout.write(HELP);
  process.exit(0);
}

if (values.version) {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  process.stdout.write(`${pkg.version}\n`);
  process.exit(0);
}

if (isFormat) {
  if (positionals.length === 0) fail('format needs at least one file, e.g. "md-table format README.md"');
  let changed = 0;
  for (const file of positionals) {
    let source;
    try {
      source = readFileSync(file, "utf8");
    } catch (err) {
      fail(`cannot read ${file}: ${err.code ?? err.message}`);
    }
    const { text, tables } = formatMarkdownTables(source, { compact: values.compact });
    const differs = text !== source;
    if (differs) changed++;
    if (values.check) {
      if (differs) process.stderr.write(`${file}: tables need formatting\n`);
    } else if (values.write) {
      if (differs) writeFileSync(file, text);
      process.stderr.write(`${file}: ${tables} table${tables === 1 ? "" : "s"}${differs ? " formatted" : " already tidy"}\n`);
    } else {
      process.stdout.write(text.endsWith("\n") ? text : text + "\n");
    }
  }
  process.exit(values.check && changed > 0 ? 1 : 0);
}

if (positionals.length > 1) fail("convert takes one input file (or stdin)");
const file = positionals[0];
let text;
if (file && file !== "-") {
  try {
    text = readFileSync(file, "utf8");
  } catch (err) {
    fail(`cannot read ${file}: ${err.code ?? err.message}`);
  }
} else {
  if (process.stdin.isTTY) {
    process.stdout.write(HELP);
    process.exit(0);
  }
  text = readStdin();
}

if (values.format && !["csv", "tsv", "json"].includes(values.format)) fail(`unknown format "${values.format}"`);
if (values.delimiter !== undefined && values.delimiter.length !== 1) {
  if (values.delimiter === "\\t") values.delimiter = "\t";
  else fail("delimiter must be a single character");
}

let table;
try {
  const rows = parseInput(text, { format: values.format, delimiter: values.delimiter, filename: file ?? "" });
  if (rows.length === 0) fail("no rows found in input");
  table = toMarkdownTable(rows, { header: !noHeader, align: values.align, compact: values.compact });
} catch (err) {
  fail(err.message);
}

if (values.output) writeFileSync(values.output, table + "\n");
else process.stdout.write(table + "\n");
