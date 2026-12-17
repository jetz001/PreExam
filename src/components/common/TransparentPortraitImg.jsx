import React, { useEffect, useState } from 'react';
import { removeStudioBackgroundToDataUrl } from '../../utils/removePortraitBg';

const processedCache = new Map();

export default function TransparentPortraitImg({ src, alt = '', className = '', ...props }) {
  const [resolvedSrc, setResolvedSrc] = useState(() => (src && processedCache.get(src)) || src);

  useEffect(() => {
    let active = true;
    if (!src) {
      setResolvedSrc('');
      return;
    }
    if (processedCache.has(src)) {
      setResolvedSrc(processedCache.get(src));
      return;
    }
    setResolvedSrc(src);
    removeStudioBackgroundToDataUrl(src)
      .then((dataUrl) => {
        if (!active || !dataUrl) return;
        processedCache.set(src, dataUrl);
        setResolvedSrc(dataUrl);
      })
      .catch(() => {
        // Fallback to original src if CORS/canvas fails
      });
    return () => {
      active = false;
    };
  }, [src]);

  return <img src={resolvedSrc} alt={alt} className={className} {...props} />;
}
