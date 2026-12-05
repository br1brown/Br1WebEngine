import { join } from 'node:path';
import { serverEnv } from './server-env';
import { ContestoSito } from '../../../site';
import { isSystemFont, type FontChoice } from '../font-system';

/** Percorso assoluto di una faccia di un font custom di progetto (`fontsDir` + nome file
 *  dichiarato in `CustomFontFace.file`) — solo risoluzione, nessuna verifica di esistenza (la fa
 *  chi legge, a runtime: `system-font.ts` per servire il file, `canvas-fonts.ts` per registrarlo). */
export function customFontFacePath(fileName: string): string {
    return join(serverEnv.site.fontsDir, fileName);
}

/** Valida un font da `DesignSystemPreset.og.testo`: SystemFont sempre valido; CustomFontDef deve coincidere per `key` con un
 *  font custom del catalogo (`font.principale` o `font.aggiuntivi`), mai un font nuovo al volo: soltanto quelli sono
 *  registrati per le og:image, e quindi garantiti. Ritorna sempre la definizione CANONICA registrata, null se non valido
 *  (il chiamante ripiega sul default). */
export function validateOgFontOverride(choice: FontChoice): FontChoice | null {
    if (typeof choice === 'string') return isSystemFont(choice) ? choice : null;
    if (choice == null || typeof choice !== 'object') return null;
    return ContestoSito.config.customFontsCatalog.find(c => c.key === choice.key) ?? null;
}
