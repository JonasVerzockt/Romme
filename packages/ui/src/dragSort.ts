/**
 * Dragging cards of the hand to a new place (3.6.0), as a Svelte action on the hand row.
 * - Mouse: press and move.
 * - Touch/pen: hold still for a moment, then move (a quick swipe still scrolls the row).
 * - Keyboard: Alt + ←/→ on a focused card.
 * The click that ends a drag does not select the card.
 *
 * 4.0.1: Android cancels the pointer when it sees its own long press (about 0.5 s), while the
 * finger still holds the card. A touch drag therefore ignores that cancel and follows the
 * finger with touch events until it is lifted.
 * 4.0.2: a hold without moving is a tap (a slow tap selects the card as before).
 */
export interface DragSortOptions {
  /** Move the card at index `from` so that it ends up at index `to`. */
  onMove(from: number, to: number): void;
}

const HOLD_MS = 280;
const SLOP_PX = 8;
const EDGE_PX = 36;

export function dragSort(node: HTMLElement, options: DragSortOptions) {
  let opts = options;
  let pending: { el: HTMLElement; index: number; x: number; y: number; id: number; timer: ReturnType<typeof setTimeout> | null } | null = null;
  let drag: { el: HTMLElement; index: number; startX: number; downX: number; moved: boolean; centers: number[]; target: number; id: number; touch: boolean } | null = null;
  let lastClick = 0;
  let marker: HTMLElement | null = null;
  let scrollTimer: ReturnType<typeof setInterval> | null = null;
  let lastX = 0;

  const items = () => [...node.querySelectorAll<HTMLElement>(':scope > .pc')];

  function start() {
    if (!pending) return;
    const { el, index, x, id } = pending;
    const touch = pending.timer !== null;
    if (pending.timer) clearTimeout(pending.timer);
    pending = null;
    const all = items();
    // Centers of the other cards in row coordinates (independent of scrolling).
    const centers = all.filter((e) => e !== el).map((e) => {
      const r = e.getBoundingClientRect();
      return r.left + r.width / 2 + node.scrollLeft;
    });
    drag = { el, index, startX: x + node.scrollLeft, downX: x, moved: false, centers, target: index, id, touch };
    try {
      el.setPointerCapture(id);
    } catch {
      /* already released */
    }
    el.classList.add('dragging');
    node.classList.add('sorting');
    lastX = x;
    scrollTimer = setInterval(autoScroll, 30);
  }

  function autoScroll() {
    if (!drag) return;
    const r = node.getBoundingClientRect();
    const step = lastX < r.left + EDGE_PX ? -12 : lastX > r.right - EDGE_PX ? 12 : 0;
    if (step) {
      node.scrollLeft += step;
      update(lastX);
    }
  }

  function update(x: number) {
    if (!drag) return;
    if (Math.abs(x - drag.downX) > SLOP_PX) drag.moved = true;
    const pos = x + node.scrollLeft;
    drag.el.style.setProperty('--drag-x', `${pos - drag.startX}px`);
    drag.target = drag.centers.filter((c) => c < pos).length;
    marker?.classList.remove('drop-before', 'drop-after');
    const others = items().filter((e) => e !== drag!.el);
    marker = others[drag.target] ?? others.at(-1) ?? null;
    marker?.classList.add(drag.target < others.length ? 'drop-before' : 'drop-after');
  }

  function stop(commit: boolean) {
    if (pending?.timer) clearTimeout(pending.timer);
    pending = null;
    if (!drag) return;
    const { el, index, target, moved } = drag;
    drag = null;
    if (scrollTimer) clearInterval(scrollTimer);
    scrollTimer = null;
    el.classList.remove('dragging');
    el.style.removeProperty('--drag-x');
    node.classList.remove('sorting');
    marker?.classList.remove('drop-before', 'drop-after');
    marker = null;
    if (!moved) {
      // Held but not moved: a tap. Android sends no click after its long press, so click once
      // ourselves if the browser did not.
      const since = Date.now();
      if (commit) setTimeout(() => lastClick < since && el.isConnected && el.click(), 350);
      return;
    }
    // Swallow the click that follows the drag.
    const swallow = (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
    };
    node.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => node.removeEventListener('click', swallow, { capture: true }), 0);
    if (commit && target !== index) opts.onMove(index, target);
  }

  function down(e: PointerEvent) {
    if (e.button !== 0 || drag || pending) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('.pc');
    if (!el || el.parentElement !== node) return;
    const index = items().indexOf(el);
    if (index < 0) return;
    pending = {
      el,
      index,
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      timer: e.pointerType === 'mouse' ? null : setTimeout(start, HOLD_MS),
    };
  }

  function move(e: PointerEvent) {
    if (drag && e.pointerId === drag.id) {
      lastX = e.clientX;
      update(e.clientX);
      return;
    }
    if (!pending || e.pointerId !== pending.id) return;
    const far = Math.abs(e.clientX - pending.x) > SLOP_PX || Math.abs(e.clientY - pending.y) > SLOP_PX;
    if (!far) return;
    if (pending.timer) stop(false); // touch moved before the hold: it is a scroll
    else start(); // mouse: dragging starts with the movement
  }

  const up = (e: PointerEvent) => {
    if ((drag && e.pointerId === drag.id) || (pending && e.pointerId === pending.id)) stop(true);
  };
  // A touch drag is not ended by a cancelled pointer (Android long press): the touch events end it.
  const cancel = () => {
    if (drag?.touch) return;
    stop(false);
  };
  // While dragging, the touch must not scroll the row (pointer events alone cannot stop that);
  // the touch events also move the card when the pointer was cancelled.
  const touchMove = (e: TouchEvent) => {
    if (!drag) return;
    e.preventDefault();
    const t = e.touches[0];
    if (drag.touch && t) {
      lastX = t.clientX;
      update(t.clientX);
    }
  };
  const touchEnd = (e: TouchEvent) => {
    if (drag?.touch && e.touches.length === 0) stop(e.type === 'touchend');
  };
  const contextMenu = (e: Event) => {
    if (drag || pending) e.preventDefault();
  };

  function key(e: KeyboardEvent) {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('.pc');
    if (!el || el.parentElement !== node) return;
    const index = items().indexOf(el);
    const to = index + (e.key === 'ArrowLeft' ? -1 : 1);
    if (index < 0 || to < 0 || to >= items().length) return;
    e.preventDefault();
    opts.onMove(index, to);
  }

  const clicked = () => {
    lastClick = Date.now();
  };
  node.addEventListener('click', clicked, { capture: true });
  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', cancel);
  node.addEventListener('lostpointercapture', cancel);
  node.addEventListener('touchmove', touchMove, { passive: false });
  node.addEventListener('touchend', touchEnd);
  node.addEventListener('touchcancel', touchEnd);
  node.addEventListener('contextmenu', contextMenu);
  node.addEventListener('keydown', key);

  return {
    update(next: DragSortOptions) {
      opts = next;
    },
    destroy() {
      stop(false);
      node.removeEventListener('click', clicked, { capture: true });
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', cancel);
      node.removeEventListener('lostpointercapture', cancel);
      node.removeEventListener('touchmove', touchMove);
      node.removeEventListener('touchend', touchEnd);
      node.removeEventListener('touchcancel', touchEnd);
      node.removeEventListener('contextmenu', contextMenu);
      node.removeEventListener('keydown', key);
    },
  };
}
