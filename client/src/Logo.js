import React from 'react';
// Ornate lotus emblem inspired by The Pink Loom brand mark.
export default function Logo({ size = 30 }) {
  const rose = '#c17a8f', roseDeep = '#a85d74', gold = '#c9a44c';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <path d="M6 40 C14 34 20 38 24 42" stroke={gold} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M58 40 C50 34 44 38 40 42" stroke={gold} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M32 44 C22 40 16 30 18 20 C26 24 30 32 32 44Z" fill={rose} opacity="0.55" />
      <path d="M32 44 C42 40 48 30 46 20 C38 24 34 32 32 44Z" fill={rose} opacity="0.55" />
      <path d="M32 46 C25 42 21 32 23 22 C29 27 31 35 32 46Z" fill={rose} opacity="0.8" />
      <path d="M32 46 C39 42 43 32 41 22 C35 27 33 35 32 46Z" fill={rose} opacity="0.8" />
      <path d="M32 47 C29 40 29 28 32 14 C35 28 35 40 32 47Z" fill={roseDeep} />
      <path d="M32 47 C30 50 30 54 32 57 C34 54 34 50 32 47Z" fill={gold} />
    </svg>
  );
}
