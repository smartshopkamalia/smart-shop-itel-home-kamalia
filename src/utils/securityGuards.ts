/**
 * Client-side keyboard & context-menu hardening to prevent accidental or casual
 * DevTools / Console opening via F12 and standard inspect shortcuts on desktop browsers.
 */
let guardInstalled = false;

export function installClientDevToolsGuard(): void {
  if (guardInstalled || typeof window === 'undefined') return;
  guardInstalled = true;

  const handleKeyDown = (e: KeyboardEvent) => {
    const key = (e.key || '').toUpperCase();
    const code = (e.code || '').toUpperCase();
    const isCtrlOrMeta = e.ctrlKey || e.metaKey;
    const isInspectModifier = (e.ctrlKey && e.shiftKey) || (e.metaKey && e.altKey);

    const isF12 = key === 'F12' || code === 'F12' || e.keyCode === 123;
    const isDevToolsShortcut =
      isInspectModifier && (key === 'I' || key === 'J' || key === 'C' || key === 'K');
    const isViewSource = isCtrlOrMeta && !e.shiftKey && !e.altKey && key === 'U';

    if (isF12 || isDevToolsShortcut || isViewSource) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleContextMenu = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
  };

  window.addEventListener('keydown', handleKeyDown, { capture: true });
  window.addEventListener('contextmenu', handleContextMenu, { capture: true });
}
