import React, { useMemo } from 'react';

export const Snowfall: React.FC = () => {
  const particles = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => {
        const size = 3 + ((i * 3) % 4);
        return {
          id: i,
          left: `${(i * 41) % 100}%`,
          duration: `${12 + ((i * 5) % 12)}s`,
          delay: `${-((i * 4) % 14)}s`,
          size: `${size}px`,
          opacity: 0.14 + ((i * 7) % 22) / 100,
        };
      }),
    []
  );

  return (
    <>
      <div className="studio-top-rule" aria-hidden="true" />
      <div className="snow-container" aria-hidden="true">
        {particles.map((p) => (
          <span
            key={p.id}
            className="snow-bokeh"
            style={{
              left: p.left,
              width: p.size,
              height: p.size,
              animationDuration: p.duration,
              animationDelay: p.delay,
              opacity: p.opacity,
            }}
          />
        ))}
      </div>
    </>
  );
};
