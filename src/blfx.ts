// Boss Loot FX (BLFX) free animations, used with the Boss Loot team's permission: every one of them is listed in
// the add-on, and each is fetched from Boss Loot's own GitHub the first time it is used, into a folder in your
// vault (as JB2A's are). The list is of one fixed version of the pack, so a file's name never changes under you.
// With the BLFX animation style, a spell or an attack BLFX has an animation for gets it; JB2A's for the rest.
import { requestUrl, TFile, type App } from 'obsidian';
import { BLFX_SHA, blfxFiles, type BlfxFile } from './blfxPick';
export { blfxFiles, blfxSpell, blfxAttack, blfxBytes } from './blfxPick';

const REPO = 'boss-loot/boss-loot-assets-free';
const raw = (rel: string) => `https://raw.githubusercontent.com/${REPO}/${BLFX_SHA}/${rel.split('/').map(encodeURIComponent).join('/')}`;

export const BLFX_CREDIT = `# Boss Loot FX animations

These animations are from **Boss Loot FX Assets** (free pack), by the Boss Loot team (quantiq, razvani and others),
used in Combat+ with the Boss Loot team's permission.

- Source: https://github.com/${REPO}
- Licence: "License for Boss Loot FX Assets", https://github.com/${REPO}/blob/main/LICENSE
- Support them and get the premium pack: https://www.patreon.com/BossLoot

Downloaded by Combat+ for Atlas VTT, unchanged. Not made or endorsed by the Boss Loot team.
`;

async function folderFor(app: App, path: string): Promise<void> {
  const parts = path.split('/').slice(0, -1);
  for (let i = 1; i <= parts.length; i++) {
    const p = parts.slice(0, i).join('/');
    if (!app.vault.getAbstractFileByPath(p)) { try { await app.vault.createFolder(p); } catch { /* made meanwhile */ } }
  }
}

/** The credit and licence beside the downloaded files. */
export async function writeBlfxCredit(app: App, root: string): Promise<void> {
  const p = `${root}/BLFX credit and licence.md`;
  if (app.vault.getAbstractFileByPath(p)) return;
  await folderFor(app, p);
  try { await app.vault.create(p, BLFX_CREDIT); } catch { /* there already */ }
}

/** Fetches one animation into `root` (the vault folder for BLFX), unless it is there already. Its vault path. */
export async function fetchBlfx(app: App, root: string, rel: string): Promise<string> {
  const path = `${root}/${rel}`;
  if (app.vault.getAbstractFileByPath(path) instanceof TFile) return path;
  const res = await requestUrl({ url: raw(rel), method: 'GET', throw: false });
  if (res.status !== 200 || !res.arrayBuffer || res.arrayBuffer.byteLength < 64) throw new Error(`BLFX said ${res.status} for ${rel.split('/').pop()}`);
  await folderFor(app, path);
  if (!app.vault.getAbstractFileByPath(path)) await app.vault.createBinary(path, res.arrayBuffer);
  await writeBlfxCredit(app, root);
  return path;
}

/** Every BLFX animation not in the vault yet, in the pack's own paths. */
export function blfxMissing(app: App, root: string): BlfxFile[] {
  return blfxFiles().filter((f) => !(app.vault.getAbstractFileByPath(`${root}/${f.rel}`) instanceof TFile));
}

