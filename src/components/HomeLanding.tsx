import React from 'react';

interface HomeLandingProps {
  onNavigate: (path: '/admin' | '/tv') => void;
  familyName?: string;
}

export const HomeLanding: React.FC<HomeLandingProps> = ({ onNavigate, familyName = 'Familia Blanco' }) => {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '36px 20px',
        position: 'relative',
        zIndex: 10,
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: 780, marginBottom: 44 }}>
        <div
          style={{
            fontSize: '0.8rem',
            fontWeight: 700,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: '#d4af37',
            marginBottom: 12,
          }}
        >
          Edición Especial de Navidad
        </div>
        <h1 className="font-festive gold-title" style={{ fontSize: 'clamp(2.6rem, 5.5vw, 4.2rem)', margin: '0 0 16px', lineHeight: 1.1 }}>
          La Navidad de la {familyName}
        </h1>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, marginBottom: 16 }}>
          <span style={{ height: 1, width: 64, background: 'linear-gradient(90deg, transparent, rgba(212, 175, 55, 0.65))' }} />
          <svg width="16" height="16" viewBox="0 0 24 24" fill="#d4af37" aria-hidden="true">
            <path d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5Z" />
          </svg>
          <span style={{ height: 1, width: 64, background: 'linear-gradient(90deg, rgba(212, 175, 55, 0.65), transparent)' }} />
        </div>
        <p style={{ fontSize: '1.05rem', color: '#9cb0a8', margin: 0, lineHeight: 1.55 }}>
          Concurso Trivial Internacional (PT · ES · EN) y Gran Pasapalabra Final de Vocales
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 24,
          width: '100%',
          maxWidth: 820,
        }}
      >
        <div
          className="festive-card"
          style={{
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 22,
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: '#d4af37',
                marginBottom: 8,
              }}
            >
              Control de Emisión
            </div>
            <h2 className="font-festive" style={{ margin: '0 0 10px', fontSize: '1.65rem', color: '#f8f5ee' }}>
              Panel de Moderador
            </h2>
            <p style={{ margin: 0, color: '#9cb0a8', lineHeight: 1.55, fontSize: '0.95rem' }}>
              Configura equipos y participantes, gestiona el Excel de preguntas y controla la ruleta, el pulsador,
              el rebote automático de 10s, la tensión de 5s y el Pasapalabra final.
            </p>
          </div>
          <button className="btn btn-gold" style={{ padding: '13px 20px', fontSize: '0.98rem' }} onClick={() => onNavigate('/admin')}>
            Abrir Panel de Moderador →
          </button>
        </div>

        <div
          className="festive-card"
          style={{
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 22,
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: '#d4af37',
                marginBottom: 8,
              }}
            >
              Pantalla Principal HDMI
            </div>
            <h2 className="font-festive" style={{ margin: '0 0 10px', fontSize: '1.65rem', color: '#f8f5ee' }}>
              Visor de Televisión
            </h2>
            <p style={{ margin: 0, color: '#9cb0a8', lineHeight: 1.55, fontSize: '0.95rem' }}>
              Plató limpio para los participantes sin respuestas visibles: marcadores en vivo, ruleta de categorías,
              reloj circular, efectos de sonido y Rosco final.
            </p>
          </div>
          <button className="btn btn-crimson" style={{ padding: '13px 20px', fontSize: '0.98rem' }} onClick={() => onNavigate('/tv')}>
            Abrir Visor de TV →
          </button>
        </div>
      </div>

      <p style={{ marginTop: 30, color: '#748981', fontSize: '0.86rem', textAlign: 'center' }}>
        Abre el <strong>Visor de TV</strong> en la pantalla de la televisión (pulsa <strong>F11</strong> para pantalla completa) y mantén el <strong>Panel de Moderador</strong> en el portátil.
      </p>
    </div>
  );
};
