import "server-only";
import { parquetMetadata } from "hyparquet";
import { readColumn } from "hyparquet/src/column.js";
import { DEFAULT_PARSERS } from "hyparquet/src/convert.js";
import { getSchemaPath } from "hyparquet/src/schema.js";
import { compressors } from "hyparquet-compressors";

// Reads a whole Parquet file of flat, non-null columns in one synchronous call.
//
// hyparquet's public readers return promises, because they are built for files fetched in ranges.
// The site's data modules are plain values that forty-odd files import and use at once, so the
// standard's tables have to be readable without awaiting. With the file already in memory nothing
// in the decoding is asynchronous: this calls the library's own column decoder (an exported
// module, `hyparquet/src/column.js`) on each column chunk in turn.
//
// Only what data/standard/ writes is supported: flat columns, none nullable (scripts/standard/county.py).

export type Columns = Record<string, ArrayLike<unknown>>;

export function readParquetSync(bytes: Uint8Array, columns?: string[]): { rows: number; columns: Columns } {
  const file = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const metadata = parquetMetadata(file);
  const out: Record<string, unknown[][]> = {};
  let groupStart = 0;
  for (const group of metadata.row_groups) {
    const groupRows = Number(group.num_rows);
    for (const chunk of group.columns) {
      const meta = chunk.meta_data;
      if (!meta) throw new Error("parquet: a column chunk without metadata");
      const name = meta.path_in_schema[0];
      if (meta.path_in_schema.length !== 1) throw new Error(`parquet: ${meta.path_in_schema.join(".")} is nested; only flat columns are read`);
      if (columns && !columns.includes(name)) continue;
      const schemaPath = getSchemaPath(metadata.schema, meta.path_in_schema);
      const start = Number(meta.dictionary_page_offset ?? meta.data_page_offset);
      const reader = { view: new DataView(file, start, Number(meta.total_compressed_size)), offset: 0 };
      const decoder = { pathInSchema: meta.path_in_schema, element: schemaPath[schemaPath.length - 1].element, schemaPath, compressors, ...meta, parsers: DEFAULT_PARSERS };
      const { data } = readColumn(reader, { groupStart, selectStart: 0, selectEnd: groupRows, groupRows }, decoder as Parameters<typeof readColumn>[2]);
      (out[name] ??= []).push(...(data as unknown[][]));
    }
    groupStart += groupRows;
  }
  const flat: Columns = {};
  for (const [name, parts] of Object.entries(out)) flat[name] = parts.length === 1 ? parts[0] : parts.flatMap((p) => Array.from(p as ArrayLike<unknown>));
  return { rows: Number(metadata.num_rows), columns: flat };
}
