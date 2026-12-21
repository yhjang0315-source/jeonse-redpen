import type { Metadata } from 'next';
import { Nanum_Pen_Script } from 'next/font/google';
import './globals.css';

const pen = Nanum_Pen_Script({ weight: '400', preload: false, variable: '--font-pen', display: 'swap' });

export const metadata: Metadata = {
  title: '전세 빨간펜: 계약 전 서류 점검',
  description: '주소와 등기부등본으로 전세 위험 신호를 찾고 쉬운 말로 풀어 드려요.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" className={pen.variable}>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
