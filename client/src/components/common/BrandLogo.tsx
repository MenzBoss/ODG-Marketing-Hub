import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9 p-1',
  md: 'w-10 h-10 p-1',
  lg: 'w-12 h-12 p-1.5',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', className = '' }) => {
  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full bg-white shadow-md ring-2 ring-brand-500/35 flex items-center justify-center shrink-0 overflow-hidden ${className}`}
    >
      <img
        src="/odg-logo.png"
        alt="ODG Logo"
        className="w-full h-full object-contain"
      />
    </div>
  );
};
