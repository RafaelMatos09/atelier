import { useEffect, useRef } from 'react';

export function usePoll(fn, ms) {
  const ref = useRef(fn);
  ref.current = fn;

  useEffect(() => {
    let on = true;
    const tick = () => {
      if (!on || document.hidden) return;
      ref.current();
    };
    tick();
    const id = setInterval(tick, ms);
    const onVisible = () => {
      if (!document.hidden) ref.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      on = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ms]);
}

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · atelier` : 'atelier';
  }, [title]);
}
