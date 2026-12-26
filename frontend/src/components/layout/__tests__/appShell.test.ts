import { readFileSync } from 'fs';
import { resolve } from 'path';

const srcRoot = resolve(__dirname, '../../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

describe('locked PWA app shell', () => {
  it('pins the bottom nav in a 100dvh flex shell and scrolls only the main pane', () => {
    const css = readSrc('index.css');
    const glass = readSrc('theme/glass.css');
    const shell = readSrc('components/layout/AppShell.tsx');
    expect(css).toContain('height: 100dvh');
    expect(css).toContain('overscroll-behavior: none');
    expect(css).toContain('overscroll-behavior-y: contain');
    expect(css).toContain('-webkit-overflow-scrolling: touch');
    expect(css).toContain('.bottom-nav');
    expect(css).toContain('flex-shrink: 0');
    expect(css).toContain('padding-bottom: env(safe-area-inset-bottom, 0px)');
    expect(css).not.toMatch(/\.bottom-nav\s*\{[^}]*position:\s*fixed/);
    expect(glass).toContain('height: 100dvh');
    expect(glass).toContain('overflow: hidden');
    expect(shell).toContain('app-content');
    expect(shell).toContain('bottom-nav');
    expect(shell).toContain("location.pathname === '/world'");
  });
});
