import type { Metadata } from "next";
import "./globals.css";
import "./site-chrome.css";
import "./catalog.css";
import Nav from "@/components/nav";
import Footer from "@/components/footer";
import DemoNotice from "@/components/demo-notice";

export const metadata: Metadata = {
  title: "B2B 주문·견적 플랫폼",
  description: "기업 전용 폐쇄몰 — 견적 요청부터 주문·결제·배송까지",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>
        <Nav />
        <div className="site-content">{children}</div>
        <Footer />
        <DemoNotice />
      </body>
    </html>
  );
}
