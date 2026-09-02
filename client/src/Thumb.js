import React from 'react';

export default function Thumb({ src, size = 44 }) {
  return src
    ? <img src={src} alt="" style={{ width: size, height: size, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--line)' }} />
    : <div style={{ width: size, height: size, borderRadius: 8, background: 'var(--cream-2)', border: '1px dashed var(--line)' }} />;
}
