import { useEffect, useRef } from 'react';
import katex from 'katex';

interface MathTexProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

export function MathTex({ latex, displayMode = false, className = '' }: MathTexProps) {
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!latex || latex.length > 1200) {
      el.textContent = latex.slice(0, 1200);
      return;
    }
    try {
      katex.render(latex, el, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
        maxExpand: 200,
        maxSize: 10,
      });
    } catch {
      el.textContent = latex;
    }
  }, [latex, displayMode]);

  return <span ref={ref} className={className} />;
}
