import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  metadataBase: new URL('https://giant-ev-calculator.mingye.chatgpt.site'),
  title: '小小巨人期望总收益计算器',
  description: '输入血量、撤离率和扣血规则，精确计算订单结束前的期望撤离物资总价值。',
  openGraph: {
    title: '小小巨人期望总收益计算器',
    description: '输入订单规则，精确计算期望撤离价值。',
    url: 'https://giant-ev-calculator.mingye.chatgpt.site',
    type: 'website',
    images: [{ url: 'https://giant-ev-calculator.mingye.chatgpt.site/og.png', width: 1200, height: 630, alt: '小小巨人期望总收益计算器' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '小小巨人期望总收益计算器',
    description: '输入订单规则，精确计算期望撤离价值。',
    images: ['https://giant-ev-calculator.mingye.chatgpt.site/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>{children}</body></html>;
}
