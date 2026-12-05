import { brotliDecompressSync, inflateSync } from 'node:zlib';

/** Lettura delle tabelle di un file di font (TTF/OTF, WOFF, WOFF2) per il calcolo del fallback CSS anti-CLS
 *  (`font-fallback-metrics.ts`, a build-time): head, hhea e OS/2, letti senza dipendenze native. Le og:image non ne hanno
 *  bisogno, misurano col motore che le disegna (`server/canvas-fonts.ts`). */

/** Tabelle decompresse: il buffer e l'offset di ciascuna tabella al suo interno. Le tabelle trasformate di WOFF2
 *  (glyf, loca, hmtx) restano nella forma trasformata: qui servono solo head, hhea e OS/2, che non lo sono mai. */
export interface FontTables {
    b: Buffer;
    table: Record<string, number>;
}

/** Tetto ai byte decompressi di un WOFF/WOFF2: un font reale sta ben sotto, un file anomalo non
 *  può gonfiare la memoria del processo. */
const MAX_DECOMPRESSED_BYTES = 32 * 1024 * 1024;

/** Tag delle tabelle note di WOFF2, per indice (spec W3C, "Known Table Tags"). */
const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf',
    'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea',
    'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ',
    'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty',
    'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

/** Tabelle di un TTF/OTF, di un WOFF (zlib per tabella) o di un WOFF2 (un unico flusso Brotli). */
export function readTables(b: Buffer): FontTables {
    const signature = b.toString('latin1', 0, 4);
    if (signature === 'wOFF') {
        const parts: Buffer[] = [];
        const table: Record<string, number> = {};
        let offset = 0;
        for (let i = 0; i < b.readUInt16BE(12); i++) {
            const rec = 44 + i * 20;
            const start = b.readUInt32BE(rec + 4), compLength = b.readUInt32BE(rec + 8), origLength = b.readUInt32BE(rec + 12);
            const raw = b.subarray(start, start + compLength);
            parts.push(compLength < origLength ? inflateSync(raw, { maxOutputLength: MAX_DECOMPRESSED_BYTES }) : raw);
            table[b.toString('latin1', rec, rec + 4)] = offset;
            offset += origLength;
        }
        return { b: Buffer.concat(parts), table };
    }
    if (signature === 'wOF2') {
        if (b.toString('latin1', 4, 8) === 'ttcf') throw new Error('WOFF2: collezioni non gestite');
        let pos = 48;
        const uintBase128 = (): number => {
            let value = 0;
            for (let i = 0; i < 5; i++) {
                const byte = b[pos++];
                value = value * 128 + (byte & 0x7f);
                if (!(byte & 0x80)) return value;
            }
            throw new Error('WOFF2: UIntBase128 non valido');
        };
        const entries: { tag: string; length: number; transformed: boolean }[] = [];
        for (let i = 0; i < b.readUInt16BE(12); i++) {
            const flags = b[pos++];
            const tag = (flags & 0x3f) === 63 ? b.toString('latin1', pos, (pos += 4)) : WOFF2_TAGS[flags & 0x3f];
            const version = flags >> 6;
            const origLength = uintBase128();
            // glyf/loca sono trasformati con la versione 0, ogni altra tabella con una versione ≠ 0.
            const transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
            entries.push({ tag, length: transformed ? uintBase128() : origLength, transformed });
        }
        const data = brotliDecompressSync(b.subarray(pos, pos + b.readUInt32BE(20)), { maxOutputLength: MAX_DECOMPRESSED_BYTES });
        const table: Record<string, number> = {};
        let offset = 0;
        for (const e of entries) {
            table[e.tag] = offset;
            offset += e.length;
        }
        return { b: data, table };
    }
    // TTF/OTF: record da 16 byte (tag, checksum, offset, length) da +12.
    const table: Record<string, number> = {};
    for (let i = 0; i < b.readUInt16BE(4); i++) {
        const rec = 12 + i * 16;
        table[b.toString('latin1', rec, rec + 4)] = b.readUInt32BE(rec + 8);
    }
    return { b, table };
}

