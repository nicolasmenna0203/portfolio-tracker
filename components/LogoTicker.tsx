'use client';

// Logo de un activo, redondo. Lo usan el calendario y el brief.
//
// Logos de acciones/ETF vía Financial Modeling Prep (URL pública directa por
// ticker, sin API key). Los bonos ARG no tienen logo: el que llama pasa
// `conLogo={false}` si ya lo sabe, y si la imagen no carga se cae igual a la
// inicial del ticker, así que un ticker sin logo nunca deja un hueco.

import { useState } from 'react';

export function logoUrlDe(ticker: string): string {
  return `https://financialmodelingprep.com/image-stock/${encodeURIComponent(ticker)}.png`;
}

/** `alt=""` cuando el ticker ya está escrito al lado: el logo pasa a ser decorativo. */
export default function LogoTicker({ ticker, conLogo = true, size, alt = ticker }: {
  ticker: string; conLogo?: boolean; size: number; alt?: string;
}) {
  const [error, setError] = useState(false);
  if (!conLogo || error) {
    return (
      <div {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })} style={{
        width: size, height: size, borderRadius: '50%', background: 'var(--chip-hover)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: size * 0.42, fontWeight: 600, color: 'var(--text-sec)', flexShrink: 0,
      }}>
        {ticker[0]}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logoUrlDe(ticker)}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setError(true)}
      // El borde fino marca el círculo en el tema claro, donde el fondo blanco
      // del logo se confundía con la tarjeta.
      style={{ borderRadius: '50%', flexShrink: 0, objectFit: 'contain', background: '#fff', boxShadow: '0 0 0 1px var(--border)' }}
    />
  );
}
