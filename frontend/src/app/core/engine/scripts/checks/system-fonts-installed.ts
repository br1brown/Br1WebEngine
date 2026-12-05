/** Verifica che OGNI faccia di OGNI voce di `SYSTEM_FONTS`, e il font emoji (`EMOJI_FONT_FILE`), si registri nel motore
 *  che disegna le og:image (`server/canvas-fonts.ts`, @napi-rs/canvas): non basta che il file esista, deve aprirsi come
 *  font. È la garanzia di contratto dei `SystemFont`: un fallimento qui è quasi sempre un font aggiunto senza aggiornare
 *  `FONT_PACKAGES` nel Dockerfile, o un pacchetto Alpine che ha cambiato nome o percorso da una release all'altra. Uso:
 *  tsx system-fonts-installed.ts, invocato dal Dockerfile (RUN, stage di build) — fallisce sempre fuori dal container per
 *  definizione, di proposito non cablato nel gate "frontend" bare in CI. I font custom del progetto non sono qui: arrivano
 *  col volume `fonts/` all'avvio, e li verifica il server prima di ascoltare (`OG_FONTS_STRICT`). */
import { SystemFont } from '../../font-system';
import { registerCanvasFonts } from '../../server/canvas-fonts';

const { registered, failures } = registerCanvasFonts([], file => file);

if (failures.length > 0) {
    for (const line of failures) console.error(`[system-fonts-check] ${line}`);
    console.error(
        `[system-fonts-check] ${failures.length}/${registered + failures.length} facce non registrate — i pacchetti Alpine ` +
        `installati (FONT_PACKAGES nel Dockerfile, più font-noto-emoji) non coprono per intero SYSTEM_FONTS. Aggiorna ` +
        `FONT_PACKAGES, o se il percorso di un pacchetto è cambiato aggiorna SYSTEM_FONTS o EMOJI_FONT_FILE in font-system.ts.`
    );
    process.exit(1);
}

console.log(`[system-fonts-check] OK — ${registered} facce (${Object.values(SystemFont).length} SystemFont e il font emoji), tutte registrate`);
