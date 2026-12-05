/** Copre `systemFontHandler` DAL VIVO (funzione reale) con `node:fs` mockato — CI-safe fuori da un
 *  container Alpine. `vi.mock` non funziona su import relativi in `ng test` (solo su specificatori
 *  bare come `node:fs`), quindi il ramo custom dell'endpoint non è esercitato qui: solo dal vivo.
 *  Copre l'invariante che conta per il ramo SystemFont: ogni key/indice di un font DICHIARATO dal design
 *  system attivo risolve a un file, ogni altra combinazione (font del catalogo non dichiarato, key ignota,
 *  indice fuori range, path traversal) mai. Il font servito si legge dal sito, non si scrive a mano: lo
 *  spec vale per qualunque design system che dichiari almeno un SystemFont. */
import '@angular/compiler'; // site.ts porta con sé librerie Angular compilate in parziale
import { describe, it, expect, vi } from 'vitest';
import { ContestoSito } from '../site';
import { SYSTEM_FONTS, SystemFont } from '../core/engine/font-system';

const SERVITO = ContestoSito.config.fonts.systemFonts[0];
const NON_DICHIARATO = Object.values(SystemFont).find(f => !ContestoSito.config.fonts.systemFonts.includes(f));
// Solo la faccia 0 del font servito "esiste" su disco: la 1 è dichiarata ma assente, vedi test dedicato.
const FILE_SERVITO = SERVITO ? SYSTEM_FONTS[SERVITO].faces[0].file : '';
const knownFiles = new Set([FILE_SERVITO, ...(NON_DICHIARATO ? [SYSTEM_FONTS[NON_DICHIARATO].faces[0].file] : [])]);

vi.mock('node:fs', () => {
    const existsSync = (p: string): boolean => knownFiles.has(p);
    return { existsSync, default: { existsSync } };
});

function mockRes() {
    const state: { statusCode: number; headers: Record<string, string>; sentFile: string | null } = {
        statusCode: 200, headers: {}, sentFile: null,
    };
    const res = {
        status(code: number) { state.statusCode = code; return res; },
        setHeader(k: string, v: string) { state.headers[k] = v; },
        sendFile(p: string) { state.sentFile = p; },
        end() { /* no-op */ },
    };
    return { res, state };
}

async function callHandler(key: string | string[], index: string) {
    const { systemFontHandler } = await import('../core/engine/server/routes/system-font');
    const { res, state } = mockRes();
    systemFontHandler({ params: { key, index } } as never, res as never);
    return state;
}

describe('systemFontHandler — reachability e adversarial, sulla funzione REALE (non ricopiata)', () => {
    it('il design system della demo dichiara almeno un SystemFont (precondizione dello spec)', () => {
        expect(SERVITO).toBeDefined();
    });

    it('SystemFont dichiarato (indice 0): sendFile sul path del catalogo, Content-Type font/ttf, cache immutabile, 200', async () => {
        const state = await callHandler(SERVITO!, '0');
        expect(state.sentFile).toBe(FILE_SERVITO);
        expect(state.headers['Content-Type']).toBe('font/ttf');
        expect(state.headers['Cache-Control']).toContain('immutable');
        expect(state.statusCode).toBe(200);
    });

    it('SystemFont del catalogo NON dichiarato dal design system: 404 anche col file presente su disco', async () => {
        if (!NON_DICHIARATO) return;
        const state = await callHandler(NON_DICHIARATO, '0');
        expect(state.sentFile).toBeNull();
        expect(state.statusCode).toBe(404);
    });

    it('key sconosciuta (né SystemFont né un font custom del sito): 404, nessun sendFile', async () => {
        const state = await callHandler('nonexistent', '0');
        expect(state.sentFile).toBeNull();
        expect(state.statusCode).toBe(404);
    });

    it('indice fuori range su un SystemFont dichiarato: 404', async () => {
        expect((await callHandler(SERVITO!, '99')).statusCode).toBe(404);
    });

    it('indice negativo, non numerico, o non intero: 404 — guardia PRIMA di qualunque lookup su key valide', async () => {
        for (const index of ['-1', 'abc', '1.5', '']) {
            expect((await callHandler(SERVITO!, index)).statusCode).toBe(404);
        }
    });

    it('key vuota: 404', async () => {
        expect((await callHandler('', '0')).statusCode).toBe(404);
    });

    it('path traversal nella key: 404 — non risolve mai a un path fuori da fontsDir/SYSTEM_FONTS (nessun nome di file dall\'esterno, per costruzione)', async () => {
        for (const key of ['../../../etc/passwd', `${SERVITO}/../../../etc/passwd`, '..%2F..%2Fetc%2Fpasswd']) {
            expect((await callHandler(key, '0')).statusCode).toBe(404);
        }
    });

    it('case-mismatch sulla key: 404 — nessuna normalizzazione implicita', async () => {
        expect((await callHandler(SERVITO!.toLowerCase(), '0')).statusCode).toBe(404);
    });

    it('key come array (Express può darla string[] su alcune configurazioni di routing): prende il primo elemento', async () => {
        const state = await callHandler([SERVITO!, 'Noto'], '0');
        expect(state.sentFile).toBe(FILE_SERVITO);
    });

    it('file assente su disco per una key/indice altrimenti validi: 404 (mai un crash, mai un file inventato)', async () => {
        // L'indice 1 del font servito è dichiarato ma il suo file NON è fra quelli noti al mock di existsSync:
        // replica lo scenario reale "immagine Docker mal costruita".
        if (SYSTEM_FONTS[SERVITO!].faces.length < 2) return;
        const state = await callHandler(SERVITO!, '1');
        expect(state.sentFile).toBeNull();
        expect(state.statusCode).toBe(404);
    });
});
