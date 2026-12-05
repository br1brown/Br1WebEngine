/** Verifica che OGNI faccia di OGNI voce di `SYSTEM_FONTS`, e il font emoji (`EMOJI_FONT_FILE`), sia il font dichiarato
 *  e si registri nel motore che disegna le og:image (`server/canvas-fonts.ts`, @napi-rs/canvas). Due controlli:
 *  - identità: famiglia, peso e stile letti dal file (tabelle name e OS/2, `fontIdentity`) coincidono con la dichiarazione.
 *    Un file che si apre ma è un altro font (un pacchetto Alpine che cambia contenuto o percorso, una faccia scambiata)
 *    darebbe al sito e alle og:image un font diverso da quello che l'enum promette;
 *  - registrazione: il file si apre come font nel canvas.
 *  È la garanzia di contratto dei `SystemFont`: un fallimento qui è quasi sempre un font aggiunto senza aggiornare
 *  `FONT_PACKAGES` nel Dockerfile, o un pacchetto Alpine che ha cambiato nome o percorso da una release all'altra. Uso:
 *  tsx system-fonts-installed.ts, invocato dal Dockerfile (RUN, stage di build) — fallisce sempre fuori dal container per
 *  definizione, di proposito non cablato nel gate "frontend" bare in CI. I font custom del progetto non sono qui: arrivano
 *  col volume `fonts/` all'avvio, e li verifica il server prima di ascoltare (`OG_FONTS_STRICT`). */
import { readFileSync } from 'node:fs';
import { EMOJI_FONT_FILE, SYSTEM_FONTS, SystemFont } from '../../font-system';
import { registerCanvasFonts } from '../../server/canvas-fonts';
import { fontIdentity, readTables } from '../build/sfnt-tables';

const failures: string[] = [];

const expected = [
    ...Object.values(SystemFont).flatMap(key => SYSTEM_FONTS[key].faces.map(face => ({
        label: `SystemFont.${key}`, family: SYSTEM_FONTS[key].family, ...face,
    }))),
    { label: 'font emoji', family: 'Noto Color Emoji', file: EMOJI_FONT_FILE, weight: 400, style: 'normal' as const },
];
for (const face of expected) {
    const where = `${face.label} (${face.weight} ${face.style}): ${face.file}`;
    try {
        const id = fontIdentity(readTables(readFileSync(face.file)));
        const italic = face.style === 'italic';
        if (id.family !== face.family || id.weight !== face.weight || id.italic !== italic) {
            failures.push(`${where} è «${id.family}» ${id.weight}${id.italic ? ' italic' : ''}, ` +
                `atteso «${face.family}» ${face.weight}${italic ? ' italic' : ''}`);
        }
    } catch (err) {
        failures.push(`${where} non leggibile (${(err as Error).message})`);
    }
}

const { registered, failures: notRegistered } = registerCanvasFonts(Object.values(SystemFont), [], file => file);
failures.push(...notRegistered);

if (failures.length > 0) {
    for (const line of failures) console.error(`[system-fonts-check] ${line}`);
    console.error(
        `[system-fonts-check] ${failures.length} problemi su ${expected.length} facce — i file installati dai pacchetti ` +
        `Alpine (FONT_PACKAGES nel Dockerfile, più font-noto-emoji) non sono quelli che SYSTEM_FONTS dichiara. Aggiorna ` +
        `FONT_PACKAGES, o se il percorso di un pacchetto è cambiato aggiorna SYSTEM_FONTS o EMOJI_FONT_FILE in font-system.ts.`
    );
    process.exit(1);
}

console.log(`[system-fonts-check] OK — ${registered} facce (${Object.values(SystemFont).length} SystemFont e il font emoji): ` +
    `famiglia, peso e stile come dichiarati, tutte registrate`);
