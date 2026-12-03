import { useEffect, useRef } from "react";

/**
 * Makes a sideways strip usable with a desktop mouse (KPOT, Wave 2026-12-03: the group rail
 * "could not be scrolled with the mouse at all"). The wheel scrolls the strip sideways while
 * it can still move that way — at its ends the page takes the wheel back — and dragging with
 * the mouse pans it, swallowing the click a drag ends with so a chip is not followed by
 * accident. Touch keeps the native pan; nothing here touches it.
 */
export function useHorizontalScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const onWheel = (e: WheelEvent) => {
      if (box.scrollWidth <= box.clientWidth) return;
      const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      const max = box.scrollWidth - box.clientWidth;
      const next = Math.min(max, Math.max(0, box.scrollLeft + delta));
      if (next === box.scrollLeft) return;
      e.preventDefault();
      box.scrollLeft = next;
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    // Chips are links, and a mouse press on a link starts the browser's native drag instead of
    // panning — cancel it so the pointer pan below owns the gesture.
    const onDragStart = (e: DragEvent) => e.preventDefault();
    box.addEventListener("dragstart", onDragStart);

    let down: { x: number; left: number; moved: boolean } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = { x: e.clientX, left: box.scrollLeft, moved: false };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - down.x;
      if (Math.abs(dx) > 4) down.moved = true;
      if (down.moved) box.scrollLeft = down.left - dx;
    };
    const onPointerUp = () => {
      if (down?.moved) {
        const swallow = (ev: Event) => {
          ev.stopPropagation();
          ev.preventDefault();
        };
        box.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => box.removeEventListener("click", swallow, { capture: true }), 350);
      }
      down = null;
    };
    box.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      box.removeEventListener("wheel", onWheel);
      box.removeEventListener("dragstart", onDragStart);
      box.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);
  return ref;
}
