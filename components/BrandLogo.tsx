import Image from 'next/image';

type BrandLogoProps = {
  variant?: 'full' | 'wordmark' | 'symbol';
  tone?: 'light' | 'dark';
  className?: string;
  priority?: boolean;
};

const base = '/assets/branding';
const assets = {
  full: { src: `${base}/menu-flow-logo-vertical.svg`, width: 3000, height: 2000, sizes: '(max-width: 640px) 70vw, 260px' },
  wordmark: { src: `${base}/menu-flow-logo.svg`, width: 3000, height: 900, sizes: '220px' },
  symbol: { src: `${base}/menu-flow-icon-192.png`, width: 192, height: 192, sizes: '64px' },
} as const;

export function BrandLogo({ variant = 'full', tone = 'light', className = '', priority = false }: BrandLogoProps) {
  const asset = assets[variant];
  const src = tone === 'dark' && variant !== 'symbol' ? `${base}/menu-flow-logo${variant === 'full' ? '-vertical' : ''}-dark.svg` : asset.src;
  return <span className={`inline-block max-w-full bg-transparent align-middle ${className}`}>
    <Image src={src} width={asset.width} height={asset.height} alt="Menu Flow" priority={priority} sizes={asset.sizes} className="block h-auto w-full object-contain" />
  </span>;
}
