import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://deltavelocity.org'),
  title: '小小巨人期望总收益计算器',
  description: '输入血量、撤离率和扣血规则，估算订单净收益、局数和战备成本。',
  openGraph: {
    title: '小小巨人期望总收益计算器',
    description: '输入订单规则，估算订单净收益与预计局数。',
    url: 'https://deltavelocity.org',
    type: 'website',
    images: [
      {
        url: 'https://deltavelocity.org/og.png',
        width: 1200,
        height: 630,
        alt: '小小巨人期望总收益计算器',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '小小巨人期望总收益计算器',
    description: '输入订单规则，估算订单净收益与预计局数。',
    images: ['https://deltavelocity.org/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
