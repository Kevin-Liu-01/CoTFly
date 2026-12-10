/**
 * The lab owns the arena's frame loop. The game pauses a window that loses focus (frameLoopScheduler.ts), so a battle
 * never runs unattended. In the console the fly plays and the viewer only watches, so the arena keeps playing while
 * the lab is visible, focused or not, and pauses only when the lab's page is hidden. Window focus and blur therefore
 * never reach the scheduler; input events still wake it.
 */
export function createFlyFrameDocument(host: Window) {
  let owner: Document;
  try {
    owner = host.parent.document;
  } catch {
    owner = host.document;
  }
  const view: Window = owner.defaultView ?? host;
  const focusEvent = (type: string) => type === 'blur' || type === 'focus';
  return {
    inputTarget: {
      addEventListener(type: string, listener: EventListener, options?: AddEventListenerOptions) {
        if (!focusEvent(type)) view.addEventListener(type, listener, options);
      },
      removeEventListener(type: string, listener: EventListener, options?: EventListenerOptions) {
        if (!focusEvent(type)) view.removeEventListener(type, listener, options);
      },
    },
    get hidden() {
      return owner.hidden;
    },
    hasFocus: () => !owner.hidden,
    addEventListener: owner.addEventListener.bind(owner),
    removeEventListener: owner.removeEventListener.bind(owner),
  };
}
