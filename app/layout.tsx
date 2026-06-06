import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "마을조사 AI 정리 도구",
  description: "현장 조사 문서를 템플릿 기반 결과물로 정리하는 MVP"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
