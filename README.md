# md-table-cli

Convert **CSV, TSV and JSON to Markdown tables** from the command line, and **align every Markdown table** in your README or docs. No dependencies, works on Node.js 18.11+.

```bash
npx md-table-cli data.csv
```

```
| Tool            | Free | Signup |
| :-------------- | :--: | -----: |
| Markdown to PDF | yes  |     no |
| Table generator | yes  |     no |
```

Prefer a visual editor? Use the free online [Markdown Table Generator](https://markdowntoolsonline.com/markdown-table-generator), or convert in the browser with [CSV to Markdown Table](https://markdowntoolsonline.com/csv-to-markdown-table) and [Excel to Markdown](https://markdowntoolsonline.com/excel-to-markdown).

## Install

```bash
npm install -g md-table-cli   # adds the `md-table` command
# or run once without installing
npx md-table-cli data.csv
```

## Convert data to a Markdown table

```bash
md-table data.csv                    # CSV file
md-table report.tsv                  # TSV (tab-separated)
md-table users.json                  # JSON array of objects or arrays
cat export.csv | md-table            # stdin
md-table data.csv -o table.md        # write to a file
md-table data.csv -a l,r,r           # align columns: l, c, r or none
md-table data.csv -a c               # one value applies to every column
md-table -d ";" european.csv         # custom delimiter
md-table --no-header values.csv      # first row is data
md-table data.csv --compact          # no padding, smallest diff
```

The input format is detected from the file extension, then from the content (`[`/`{` means JSON, tabs mean TSV, `;` means semicolon-separated).

Cell handling:

- quoted CSV fields with commas, quotes (`""`) and line breaks are supported
- `|` in a cell is escaped as `\|`
- line breaks inside a cell become `<br>`
- ragged rows are padded with empty cells
- JSON objects with different keys are merged into one header row
- CJK characters and emoji count as double width, so columns stay aligned

## Format tables in Markdown files

```bash
md-table format README.md            # print the formatted file
md-table format README.md --write    # rewrite in place
md-table format docs/*.md --check    # exit 1 if any table is misaligned (CI)
```

Before:

```
|Name|Score|
|:-|-:|
|Ann|9|
|Bob|10|
```

After:

```
| Name | Score |
| :--- | ----: |
| Ann  |     9 |
| Bob  |    10 |
```

Alignment markers (`:--`, `:-:`, `--:`) are kept. Tables inside fenced code blocks are left untouched, and CRLF line endings are preserved.

### Use in CI

```yaml
- run: npx md-table-cli format README.md docs/*.md --check
```

## Use as a library

```js
import { parseInput, toMarkdownTable, formatMarkdownTables } from "md-table-cli";

const rows = parseInput("name,qty\napple,3\n");
console.log(toMarkdownTable(rows, { align: "l,r" }));

const { text, tables } = formatMarkdownTables(readme);
```

| Function | Description |
| :------- | :---------- |
| `parseInput(text, { format, delimiter, filename })` | Parse CSV/TSV/JSON text into an array of rows |
| `toMarkdownTable(rows, { header, align, compact })` | Build a Markdown table string |
| `formatMarkdownTables(markdown, { compact })` | Re-align every table in a Markdown document; returns `{ text, tables }` |

## Exit codes

| Code | Meaning |
| ---: | :------ |
| 0 | Success |
| 1 | `--check` found tables that need formatting |
| 2 | Invalid arguments or unreadable input |

## More Markdown tools

Free browser tools from the same author at [markdowntoolsonline.com](https://markdowntoolsonline.com):

- [Markdown to PDF](https://markdowntoolsonline.com/markdown-to-pdf) with page sizes, margins and orientation
- [Markdown to Word (DOCX)](https://markdowntoolsonline.com/markdown-to-docx)
- [Markdown live preview editor](https://markdowntoolsonline.com/markdown-preview)
- [Markdown table syntax guide](https://markdowntoolsonline.com/blog/markdown-tables-for-documentation)

## License

MIT
