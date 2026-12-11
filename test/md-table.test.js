import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseDelimited,
  parseJson,
  detectFormat,
  toMarkdownTable,
  formatMarkdownTables,
  displayWidth,
} from "../lib/index.js";

const BIN = fileURLToPath(new URL("../bin/md-table.js", import.meta.url));

test("parses quoted CSV with commas, quotes and newlines", () => {
  const rows = parseDelimited('name,note\r\n"Smith, J","He said ""hi""\nthen left"\n');
  assert.deepEqual(rows, [
    ["name", "note"],
    ["Smith, J", 'He said "hi"\nthen left'],
  ]);
});

test("parses JSON arrays of objects with a union of keys", () => {
  assert.deepEqual(parseJson('[{"a":1},{"b":true,"a":null}]'), [
    ["a", "b"],
    ["1", ""],
    ["", "true"],
  ]);
});

test("detects formats", () => {
  assert.equal(detectFormat("a\tb\n1\t2"), "tsv");
  assert.equal(detectFormat('[{"a":1}]'), "json");
  assert.equal(detectFormat("a;b\n1;2"), "ssv");
  assert.equal(detectFormat("a,b"), "csv");
  assert.equal(detectFormat("a,b", "x.tsv"), "tsv");
});

test("builds an aligned table and escapes pipes and newlines", () => {
  const md = toMarkdownTable(
    [
      ["Item", "Qty"],
      ["a|b", "10"],
      ["line1\nline2", "2"],
    ],
    { align: "l,r" }
  );
  assert.equal(
    md,
    [
      "| Item           | Qty |",
      "| :------------- | --: |",
      "| a\\|b           |  10 |",
      "| line1<br>line2 |   2 |",
    ].join("\n")
  );
});

test("pads ragged rows and supports headerless input", () => {
  const md = toMarkdownTable([["1", "2"], ["3"]], { header: false, compact: true });
  assert.equal(md, "| Column 1 | Column 2 |\n| --- | --- |\n| 1 | 2 |\n| 3 |  |");
});

test("counts wide characters as two columns", () => {
  assert.equal(displayWidth("日本"), 4);
  assert.equal(displayWidth("abc"), 3);
});

test("rejects unknown alignment", () => {
  assert.throws(() => toMarkdownTable([["a"], ["b"]], { align: "x" }), /Unknown alignment/);
});

test("formats tables in Markdown but leaves code fences alone", () => {
  const src = [
    "# Title",
    "",
    "|Name|Score|",
    "|:-|-:|",
    "|Ann|9|",
    "|Bob \\| Jr|10|",
    "",
    "```",
    "|not|a|",
    "|-|-|",
    "```",
  ].join("\n");
  const { text, tables } = formatMarkdownTables(src);
  assert.equal(tables, 1);
  assert.equal(
    text,
    [
      "# Title",
      "",
      "| Name      | Score |",
      "| :-------- | ----: |",
      "| Ann       |     9 |",
      "| Bob \\| Jr |    10 |",
      "",
      "```",
      "|not|a|",
      "|-|-|",
      "```",
    ].join("\n")
  );
  assert.equal(formatMarkdownTables(text).text, text, "formatting is idempotent");
});

test("keeps CRLF line endings", () => {
  const { text } = formatMarkdownTables("|a|b|\r\n|-|-|\r\n|1|2|\r\n");
  assert.ok(text.includes("\r\n") && !/[^\r]\n/.test(text));
});

test("CLI converts stdin CSV", () => {
  const out = execFileSync(process.execPath, [BIN, "-a", "c"], { input: "x,y\n1,2\n" }).toString();
  assert.equal(out, "|  x  |  y  |\n| :-: | :-: |\n|  1  |  2  |\n");
});

test("CLI format --check and --write", () => {
  const dir = mkdtempSync(join(tmpdir(), "md-table-"));
  const file = join(dir, "README.md");
  writeFileSync(file, "|a|b|\n|-|-|\n|1|2|\n");
  const check = spawnSync(process.execPath, [BIN, "format", "--check", file]);
  assert.equal(check.status, 1);
  execFileSync(process.execPath, [BIN, "format", "--write", file], { stdio: "pipe" });
  assert.equal(readFileSync(file, "utf8"), "| a   | b   |\n| --- | --- |\n| 1   | 2   |\n");
  assert.equal(spawnSync(process.execPath, [BIN, "format", "--check", file]).status, 0);
});

test("CLI --no-header and bad input exit codes", () => {
  const out = execFileSync(process.execPath, [BIN, "--no-header", "-c"], { input: "1,2\n" }).toString();
  assert.equal(out, "| Column 1 | Column 2 |\n| --- | --- |\n| 1 | 2 |\n");
  assert.equal(spawnSync(process.execPath, [BIN, "-f", "xml"], { input: "a" }).status, 2);
});
