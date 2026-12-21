const SELECTOR = '.filters, .hscroll, .ad-states, .ad-day-row';

const canScrollX = (element: HTMLElement): boolean =>
  element.scrollWidth > element.clientWidth + 1;

const canScrollY = (element: HTMLElement): boolean => {
  const style = getComputedStyle(element);
  return /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1;
};

export const installHorizontalScroll = (): void => {
  document.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.defaultPrevented) return;
      const origin = event.target as HTMLElement | null;
      const row = origin?.closest?.(SELECTOR) as HTMLElement | null;
      if (!row || !canScrollX(row) || canScrollY(row)) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      row.scrollBy({ left: event.deltaY, behavior: 'auto' });
      event.preventDefault();
    },
    { passive: false },
  );

  let active: HTMLElement | null = null;
  let startX = 0;
  let startLeft = 0;
  let dragged = false;

  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const row = (event.target as HTMLElement | null)?.closest?.(SELECTOR) as HTMLElement | null;
    if (!row || !canScrollX(row)) return;
    active = row;
    startX = event.clientX;
    startLeft = row.scrollLeft;
    dragged = false;
  });

  document.addEventListener('pointermove', (event) => {
    if (!active) return;
    const delta = event.clientX - startX;
    if (!dragged && Math.abs(delta) < 5) return;
    dragged = true;
    active.scrollLeft = startLeft - delta;
    active.style.cursor = 'grabbing';
    active.style.userSelect = 'none';
  });

  const stop = () => {
    if (!active) return;
    active.style.cursor = '';
    active.style.userSelect = '';
    active = null;
  };

  document.addEventListener('pointerup', stop);
  document.addEventListener('pointercancel', stop);
  document.addEventListener(
    'click',
    (event) => {
      if (dragged) {
        event.stopPropagation();
        event.preventDefault();
        dragged = false;
      }
    },
    true,
  );
};
