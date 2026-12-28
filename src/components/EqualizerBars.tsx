import React from 'react';

export const EqualizerBars: React.FC<{ active?: boolean; className?: string }> = ({
  active = true,
  className = '',
}) => {
  if (!active) return null;
  return (
    <span className={`inline-flex items-center gap-[2px] h-3.5 ${className}`} aria-hidden="true">
      <span
        className="w-[2.5px] h-3 rounded-full bg-current animate-voice-bar"
        style={{ animationDelay: '0ms' }}
      />
      <span
        className="w-[2.5px] h-3.5 rounded-full bg-current animate-voice-bar"
        style={{ animationDelay: '130ms' }}
      />
      <span
        className="w-[2.5px] h-2.5 rounded-full bg-current animate-voice-bar"
        style={{ animationDelay: '260ms' }}
      />
    </span>
  );
};
