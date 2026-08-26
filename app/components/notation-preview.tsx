'use client';

import { useEffect, useRef } from 'react';
import ABCJS from 'abcjs';

export function NotationPreview({ abc }: { abc: string }) {
  const target = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!target.current) return;
    target.current.replaceChildren();
    ABCJS.renderAbc(target.current, abc, {
      responsive: 'resize',
      add_classes: true,
      staffwidth: 760,
      paddingtop: 4,
      paddingbottom: 6,
      paddingleft: 8,
      paddingright: 8,
      scale: 0.82,
    });
  }, [abc]);

  return <div className="abc-preview" ref={target} aria-label="Rendered sheet music preview" />;
}
