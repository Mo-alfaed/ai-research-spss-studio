import { DataColumn, DataRow } from '../types/research';

interface SavVariableMeta {
  shortName: string;
  type: number;
  slots: number;
  label: string;
  finalName: string;
}

/**
 * Pure TypeScript SPSS (.sav) Binary Parser
 * Supports uncompressed (compression = 0) and bytecode compressed (compression = 1),
 * Record 7 subtype 13 (long variable names), and UTF-8 strings.
 */
export function parseSAV(arrayBuffer: ArrayBuffer): { columns: DataColumn[]; rows: DataRow[] } {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const decUtf8 = new TextDecoder('utf-8', { fatal: false });

  if (bytes.length < 176) {
    throw new Error('File is too small to be a valid SPSS .sav file.');
  }

  const magic = String.fromCharCode(...bytes.slice(0, 4));
  if (magic !== '$FL2' && magic !== '$FL3') {
    throw new Error('Invalid SPSS .sav header ($FL2 signature missing).');
  }

  const layoutRawLE = view.getInt32(64, true);
  const le = layoutRawLE === 2 || layoutRawLE === 3;
  const nominalCaseSize = view.getInt32(68, le);
  const compression = view.getInt32(72, le);
  const ncases = view.getInt32(80, le);
  const bias = view.getFloat64(84, le) || 100.0;

  let offset = 176;
  const vars: SavVariableMeta[] = [];
  const longNamesMap: Record<string, string> = {};
  let sysmisVal = -1.7976931348623157e308;

  const readStr = (pos: number, len: number) =>
    decUtf8.decode(bytes.slice(pos, pos + len)).replace(/\0+$/, '').trimEnd();

  while (offset + 4 <= bytes.length) {
    const recType = view.getInt32(offset, le);
    offset += 4;

    if (recType === 2) {
      const type = view.getInt32(offset, le);
      offset += 4;
      const hasVarLabel = view.getInt32(offset, le);
      offset += 4;
      const nMissing = view.getInt32(offset, le);
      offset += 4;
      offset += 8; // print + write formats
      const shortName = readStr(offset, 8);
      offset += 8;

      let label = '';
      if (hasVarLabel === 1) {
        const lblLen = view.getInt32(offset, le);
        offset += 4;
        label = readStr(offset, lblLen);
        offset += Math.ceil(lblLen / 4) * 4;
      }
      if (nMissing !== 0) {
        offset += Math.abs(nMissing) * 8;
      }

      if (type !== -1) {
        const slots = type === 0 ? 1 : Math.max(1, Math.ceil(type / 8));
        vars.push({ shortName, type, slots, label, finalName: shortName });
      }
    } else if (recType === 3) {
      const labelCount = view.getInt32(offset, le);
      offset += 4;
      for (let i = 0; i < labelCount; i++) {
        offset += 8;
        const lblLen = bytes[offset];
        offset += 1;
        offset += Math.ceil((lblLen + 1) / 8) * 8 - 1;
      }
    } else if (recType === 4) {
      const varCount = view.getInt32(offset, le);
      offset += 4;
      offset += varCount * 4;
    } else if (recType === 6) {
      const nLines = view.getInt32(offset, le);
      offset += 4;
      offset += nLines * 80;
    } else if (recType === 7) {
      const subtype = view.getInt32(offset, le);
      offset += 4;
      const size = view.getInt32(offset, le);
      offset += 4;
      const count = view.getInt32(offset, le);
      offset += 4;
      const totalBytes = size * count;
      if (subtype === 4 && size === 8 && count >= 1) {
        sysmisVal = view.getFloat64(offset, le);
      } else if (subtype === 13) {
        const rawMap = decUtf8.decode(bytes.slice(offset, offset + totalBytes));
        rawMap.split('\t').forEach((pair) => {
          const eq = pair.indexOf('=');
          if (eq > 0) {
            longNamesMap[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
          }
        });
      }
      offset += totalBytes;
    } else if (recType === 999) {
      offset += 4;
      break;
    } else {
      throw new Error(`Unsupported .sav dictionary record type: ${recType}`);
    }
  }

  const used = new Set<string>();
  vars.forEach((v, i) => {
    let candidate = longNamesMap[v.shortName] || v.shortName || `Var_${i + 1}`;
    if (used.has(candidate)) candidate = `${candidate}_${i + 1}`;
    used.add(candidate);
    v.finalName = candidate;
  });

  const rows: DataRow[] = [];
  const totalSlots = vars.reduce((s, v) => s + v.slots, 0) || nominalCaseSize;

  if (compression === 0) {
    const caseByteLen = totalSlots * 8;
    const estCases = ncases > 0 ? ncases : Math.floor((bytes.length - offset) / caseByteLen);
    for (let r = 0; r < estCases && offset + caseByteLen <= bytes.length; r++) {
      const row: DataRow = {};
      for (const v of vars) {
        if (v.type === 0) {
          const val = view.getFloat64(offset, le);
          offset += 8;
          row[v.finalName] =
            val <= -1e307 || val === sysmisVal || Number.isNaN(val)
              ? ''
              : Number(val.toPrecision(12));
        } else {
          const slen = v.slots * 8;
          row[v.finalName] = readStr(offset, slen);
          offset += slen;
        }
      }
      rows.push(row);
    }
  } else if (compression === 1) {
    type SlotItem =
      | { kind: 'raw'; buf: Uint8Array }
      | { kind: 'spaces' }
      | { kind: 'sysmis' }
      | { kind: 'num'; val: number };

    const slotsBuf: SlotItem[] = [];
    let eof = false;

    while (offset + 8 <= bytes.length && !eof) {
      const ctrl = bytes.slice(offset, offset + 8);
      offset += 8;
      for (let i = 0; i < 8; i++) {
        const code = ctrl[i];
        if (code === 0) continue;
        if (code === 252) {
          eof = true;
          break;
        }
        if (code === 253) {
          if (offset + 8 > bytes.length) {
            eof = true;
            break;
          }
          slotsBuf.push({ kind: 'raw', buf: bytes.slice(offset, offset + 8) });
          offset += 8;
        } else if (code === 254) {
          slotsBuf.push({ kind: 'spaces' });
        } else if (code === 255) {
          slotsBuf.push({ kind: 'sysmis' });
        } else {
          slotsBuf.push({ kind: 'num', val: code - bias });
        }

        if (slotsBuf.length === totalSlots) {
          const row: DataRow = {};
          let sIdx = 0;
          for (const v of vars) {
            if (v.type === 0) {
              const slot = slotsBuf[sIdx++];
              if (!slot || slot.kind === 'sysmis') row[v.finalName] = '';
              else if (slot.kind === 'num') row[v.finalName] = slot.val;
              else if (slot.kind === 'raw') {
                const dv = new DataView(slot.buf.buffer, slot.buf.byteOffset, 8);
                const val = dv.getFloat64(0, le);
                row[v.finalName] =
                  val <= -1e307 || val === sysmisVal || Number.isNaN(val)
                    ? ''
                    : Number(val.toPrecision(12));
              } else {
                row[v.finalName] = '';
              }
            } else {
              const chunks: Uint8Array[] = [];
              for (let k = 0; k < v.slots; k++) {
                const slot = slotsBuf[sIdx++];
                if (!slot || slot.kind === 'raw') {
                  chunks.push(slot ? slot.buf : new Uint8Array(8).fill(32));
                } else {
                  chunks.push(new Uint8Array(8).fill(32));
                }
              }
              const merged = new Uint8Array(v.slots * 8);
              chunks.forEach((c, idx) => merged.set(c, idx * 8));
              row[v.finalName] = decUtf8.decode(merged).replace(/\0+$/, '').trimEnd();
            }
          }
          rows.push(row);
          slotsBuf.length = 0;
        }
      }
    }
  } else {
    throw new Error('ZLIB (.sav compression=2) is not supported; please export uncompressed or bytecode .sav.');
  }

  return {
    columns: vars.map((v) => ({
      name: v.finalName,
      type: v.type === 0 ? 'numeric' : 'string',
    })),
    rows,
  };
}

/**
 * Pure TypeScript SPSS (.sav) Binary Writer
 * Generates uncompressed .sav files with UTF-8 encoding and long variable names.
 */
export function writeSAV(columns: DataColumn[], rows: DataRow[]): ArrayBuffer {
  const enc = new TextEncoder();
  const SYSMIS = -Number.MAX_VALUE;
  const parts: Uint8Array[] = [];

  const pushBytes = (u8: Uint8Array) => parts.push(u8);
  const pushInt32 = (n: number) => {
    const b = new ArrayBuffer(4);
    new DataView(b).setInt32(0, n, true);
    parts.push(new Uint8Array(b));
  };
  const pushFloat64 = (n: number) => {
    const b = new ArrayBuffer(8);
    new DataView(b).setFloat64(0, n, true);
    parts.push(new Uint8Array(b));
  };
  const pushFixedStr = (str: string, len: number) => {
    const out = new Uint8Array(len).fill(32);
    const raw = enc.encode(str);
    out.set(raw.slice(0, len));
    parts.push(out);
  };

  const varMeta = columns.map((col, idx) => {
    let maxByteLen = 8;
    if (col.type !== 'numeric') {
      for (const r of rows) {
        const bl = enc.encode(String(r[col.name] ?? '')).length;
        if (bl > maxByteLen) maxByteLen = bl;
      }
      maxByteLen = Math.min(255, Math.ceil(maxByteLen / 8) * 8);
    }
    const shortName = `V${String(idx + 1).padStart(7, '0')}`;
    const slots = col.type === 'numeric' ? 1 : Math.ceil(maxByteLen / 8);
    return { col, shortName, typeCode: col.type === 'numeric' ? 0 : maxByteLen, slots };
  });

  const nominalCaseSize = varMeta.reduce((s, v) => s + v.slots, 0);

  // Header (176 bytes)
  pushFixedStr('$FL2', 4);
  pushFixedStr('@(#) SPSS DATA FILE - AI Research & SPSS Studio', 60);
  pushInt32(2);
  pushInt32(nominalCaseSize);
  pushInt32(0); // uncompressed
  pushInt32(0);
  pushInt32(rows.length);
  pushFloat64(100.0);
  pushFixedStr('06 Dec 26', 9);
  pushFixedStr('18:00:00', 8);
  pushFixedStr('Created by AI Research & SPSS Studio (Mohammed Al-Faed)', 64);
  pushBytes(new Uint8Array([0, 0, 0]));

  // Variable dictionary records
  for (const v of varMeta) {
    pushInt32(2);
    pushInt32(v.typeCode);
    const labelBytes = enc.encode(v.col.name);
    pushInt32(1);
    pushInt32(0);
    const fmt = v.typeCode === 0 ? (5 << 16) | (8 << 8) | 2 : (1 << 16) | (v.typeCode << 8);
    pushInt32(fmt);
    pushInt32(fmt);
    pushFixedStr(v.shortName, 8);
    pushInt32(labelBytes.length);
    const paddedLblLen = Math.ceil(labelBytes.length / 4) * 4;
    const lblPad = new Uint8Array(paddedLblLen).fill(32);
    lblPad.set(labelBytes);
    pushBytes(lblPad);

    for (let s = 1; s < v.slots; s++) {
      pushInt32(2);
      pushInt32(-1);
      pushInt32(0);
      pushInt32(0);
      pushInt32(0);
      pushInt32(0);
      pushFixedStr('', 8);
    }
  }

  // Record 7 subtype 3: Machine integer info
  pushInt32(7);
  pushInt32(3);
  pushInt32(4);
  pushInt32(8);
  [2, 0, 0, 0, 1, 2, 1, 65001].forEach(pushInt32);

  // Record 7 subtype 4: Machine float info
  pushInt32(7);
  pushInt32(4);
  pushInt32(8);
  pushInt32(3);
  [SYSMIS, Number.MAX_VALUE, -Number.MAX_VALUE].forEach(pushFloat64);

  // Record 7 subtype 13: Long variable names
  const mapBytes = enc.encode(varMeta.map((v) => `${v.shortName}=${v.col.name}`).join('\t'));
  pushInt32(7);
  pushInt32(13);
  pushInt32(1);
  pushInt32(mapBytes.length);
  pushBytes(mapBytes);

  // Record 7 subtype 20: UTF-8 encoding
  const encBytes = enc.encode('UTF-8');
  pushInt32(7);
  pushInt32(20);
  pushInt32(1);
  pushInt32(encBytes.length);
  pushBytes(encBytes);

  // Record 999: End of dictionary
  pushInt32(999);
  pushInt32(0);

  // Data records
  for (const r of rows) {
    for (const v of varMeta) {
      const raw = r[v.col.name];
      if (v.typeCode === 0) {
        const num =
          raw === '' || raw === null || raw === undefined || isNaN(Number(raw))
            ? SYSMIS
            : Number(raw);
        pushFloat64(num);
      } else {
        pushFixedStr(String(raw ?? ''), v.slots * 8);
      }
    }
  }

  const totalSize = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out.buffer;
}
