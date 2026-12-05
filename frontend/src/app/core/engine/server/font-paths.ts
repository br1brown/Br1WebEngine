import { join } from 'node:path';
import { serverEnv } from './server-env';
import { ContestoSito } from '../../../site';
import { type FontChoice, type ResolvedFontChoice } from '../font-system';

/** Percorso assoluto di una faccia di un font custom di progetto (`fontsDir` + nome file
 *  dichiarato in `CustomFontFace.file`) — solo risoluzione, nessuna verifica di esistenza (la fa
 *  chi legge, a runtime: `system-font.ts` per servire il file, `canvas-fonts.ts` per registrarlo). */
export function customFontFacePath(fileName: string): string {
    return join(serverEnv.site.fontsDir, fileName);
}

/** Valida un font da `DesignSystemPreset.og.testo`: deve essere uno dei font scritti nel gruppo `font` del design system
 *  (un `SystemFont`, o un font custom riconosciuto per `key`), mai un font nuovo al volo: soltanto quelli sono installati
 *  e registrati per le og:image, e quindi garantiti. Ritorna la definizione risolta, null se non valido (il chiamante
 *  ripiega sul font del corpo). */
export function validateOgFontOverride(choice: FontChoice): ResolvedFontChoice | null {
    const { systemFonts, customFonts } = ContestoSito.config.fonts;
    if (typeof choice === 'string') return systemFonts.includes(choice) ? choice : null;
    if (choice == null || typeof choice !== 'object') return null;
    return customFonts.find(c => c.key === choice.key) ?? null;
}
