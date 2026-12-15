import React from 'react';
import Lottie from 'lottie-react';

/**
 * Animated Lottie background/accent layer for Home showcase cards.
 */
export default function LottieCardBg({ animationData, className = '' }) {
  if (!animationData) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-y-2 right-2 flex w-1/2 items-center justify-end overflow-hidden opacity-70 transition-all duration-300 group-hover:scale-105 group-hover:opacity-95 ${className}`}
    >
      <Lottie
        animationData={animationData}
        loop
        autoplay
        className="h-full max-h-[190px] w-full object-contain"
      />
    </div>
  );
}
