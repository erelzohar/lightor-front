/**
 * LT-758 (round 3): a source file's text, for a test that reads a stylesheet's
 * rules (under vitest a CSS import, even `?raw`, comes back empty). Node's fs is
 * reached by a dynamic import, so the app's tsconfig, which has no node types,
 * needs none: the files that import fs directly each carry three errors there.
 */
type Fs = { readFileSync(path: string, encoding: 'utf8'): string };

/** `path` from the front's root (vitest runs there), e.g. 'src/components/ui/HeroButtons.css'. */
export const sourceText = async (path: string): Promise<string> => {
  const fs = (await import(/* @vite-ignore */ `node:${'fs'}`)) as Fs;
  const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
  return fs.readFileSync(`${root}/${path}`, 'utf8');
};
