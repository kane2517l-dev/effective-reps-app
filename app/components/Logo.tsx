"use client";

import { useId } from "react";

/**
 * Фирменный знак eReps: контур согнутого бицепса, растущий график
 * и галочка засчитанного повторения на зелёно-бирюзовом фоне.
 * Геометрия контура руки адаптирована из Lucide «biceps-flexed» (лицензия ISC).
 * Тот же артворк используется в public/icons/icon.svg и PNG-иконках приложения.
 */
export default function Logo({ className }: { className?: string }) {
  const gradientId = useId().replace(/:/g, "");

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`ereps-logo-${gradientId}`}
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#10b981" />
          <stop offset="1" stopColor="#0d9488" />
        </linearGradient>
      </defs>
      <rect
        width="64"
        height="64"
        rx="15"
        fill={`url(#ereps-logo-${gradientId})`}
      />
      <g
        fill="none"
        stroke="#ffffff"
        strokeWidth="5.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M33.1 34.7A13.3 13.3 0 0 1 58.7 40c0 10.3-10.7 18.7-24 18.7-10.9 0-21.7-2.2-27.7-6.6-1.1-.8-1.7-2.2-1.7-3.6C5.6 33.9 7 5.3 26.7 5.3a8 8 0 0 1 8 8 5.3 5.3 0 0 1-5.3 5.3c-2.9 0-4.4-1.2-5.3-2.7" />
        <path d="M40 37.3a13.3 13.3 0 0 0-20.2 5.3" />
        <path d="M26.6 18.2C21.4 21.2 25.3 34.7 21.3 40" />
      </g>
      {/* Растущий график эффективности внутри сгиба руки */}
      <path
        d="M30 48L38 41L43 44L51 36"
        fill="none"
        stroke="#5eead4"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M45 36L51 36L51 42"
        fill="none"
        stroke="#5eead4"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Галочка засчитанного повторения */}
      <path
        d="M49 10.5L52.5 14L58 7.5"
        fill="none"
        stroke="#ecfdf5"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
