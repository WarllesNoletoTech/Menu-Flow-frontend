import type { Metadata } from 'next';
import { Menu } from '../../../../components/menu';

export const metadata: Metadata = {
  title: 'Cardápio da mesa',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function TableMenuPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  return <Menu key={`${slug}:${token}`} slug={slug} tableQrToken={token} />;
}
