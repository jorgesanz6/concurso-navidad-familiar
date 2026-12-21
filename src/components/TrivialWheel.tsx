import React, { useEffect, useState } from 'react';

interface TrivialWheelProps {
  spinning: boolean;
  targetCategory: string | null;
}

const SLICES = [
  { name: 'Cultura', color: '#6d28d9' },
  { name: 'Deportes', color: '#c2410c' },
  { name: 'Geografía', color: '#1d4ed8' },
  { name: 'Historia', color: '#a16207' },
  { name: 'Ciencias', color: '#15803d' },
];

export const TrivialWheel: React.FC<TrivialWheelProps> = ({ spinning, targetCategory }) => {
  const [rotation, setRotation] = useState(0);
  const [landed, setLanded] = useState(false);

  useEffect(() => {
    if (!spinning || !targetCategory) return;

    setLanded(false);
    const idx = SLICES.findIndex((s) => s.name === targetCategory);
    const sliceIdx = idx >= 0 ? idx : 0;
    const sliceAngle = 360 / SLICES.length;
    const targetAngle = 360 - (sliceIdx * sliceAngle + sliceAngle / 2);

    const startTimer = window.setTimeout(() => {
      setRotation(1800 + targetAngle);
    }, 50);

    const landTimer = window.setTimeout(() => {
      setLanded(true);
    }, 3050);

    return () => {
      clearTimeout(startTimer);
      clearTimeout(landTimer);
    };
  }, [spinning, targetCategory]);

  const polarToCartesian = (cx: number, cy: number, r: number, angleDeg: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (cx: number, cy: number, r: number, startAngle: number, endAngle: number) => {
    const start = polarToCartesian(cx, cy, r, endAngle);
    const end = polarToCartesian(cx, cy, r, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
    return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
      <div style={{ position: 'relative', width: 340, height: 340 }}>
        {/* Pointer */}
        <div
          style={{
            position: 'absolute',
            top: -16,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 0,
            height: 0,
            borderLeft: '14px solid transparent',
            borderRight: '14px solid transparent',
            borderTop: '26px solid #ecd06f',
            zIndex: 10,
            filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.65))',
          }}
        />
        <svg
          viewBox="0 0 300 300"
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            border: '7px solid #d4af37',
            boxShadow: '0 16px 44px rgba(0, 0, 0, 0.55)',
            transform: `rotate(${rotation}deg)`,
            transition: 'transform 3s cubic-bezier(0.12, 0.8, 0.15, 1)',
          }}
        >
          {SLICES.map((slice, i) => {
            const start = i * 72;
            const end = start + 72;
            const mid = start + 36;
            const labelPos = polarToCartesian(150, 150, 96, mid);
            return (
              <g key={slice.name}>
                <path d={describeArc(150, 150, 150, start, end)} fill={slice.color} stroke="rgba(248,245,238,0.45)" strokeWidth="1.5" />
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  fill="#f8f5ee"
                  fontSize="14.5"
                  fontWeight="700"
                  letterSpacing="0.03em"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${mid}, ${labelPos.x}, ${labelPos.y})`}
                >
                  {slice.name}
                </text>
              </g>
            );
          })}
          <circle cx="150" cy="150" r="24" fill="#091510" stroke="#d4af37" strokeWidth="3.5" />
          <path d="M150 139 L152.5 147.5 L161 150 L152.5 152.5 L150 161 L147.5 152.5 L139 150 L147.5 147.5 Z" fill="#ecd06f" />
        </svg>
      </div>

      {!landed ? (
        <div
          style={{
            fontSize: '1.15rem',
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            padding: '10px 28px',
            borderRadius: 999,
            background: 'rgba(6, 14, 11, 0.78)',
            border: '1px solid rgba(212, 175, 55, 0.45)',
            color: '#ecd06f',
          }}
        >
          Seleccionando categoría...
        </div>
      ) : (
        targetCategory && (
          <div
            className={`cat-${targetCategory}`}
            style={{
              fontSize: '1.6rem',
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              padding: '12px 38px',
              borderRadius: 999,
              border: '1.5px solid rgba(248, 245, 238, 0.7)',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.5)',
              color: '#f8f5ee',
            }}
          >
            {targetCategory}
          </div>
        )
      )}
    </div>
  );
};
