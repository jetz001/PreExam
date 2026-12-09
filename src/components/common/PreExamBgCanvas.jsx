import React, { useEffect, useRef } from 'react';
import { createPreExamAuroraBg } from '../../utils/preExamAuroraBg';

const PreExamBgCanvas = ({ hoverMode = 'idle' }) => {
  const containerRef = useRef(null);
  const engineRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = createPreExamAuroraBg(el);
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setHoverMode(hoverMode);
    }
  }, [hoverMode]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 1,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    />
  );
};

export default PreExamBgCanvas;
