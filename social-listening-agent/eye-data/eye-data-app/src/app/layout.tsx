import type { Metadata } from 'next';
import Script from 'next/script';

import './globals.css';

export const metadata: Metadata = {
  title: 'Eye Data - Bright Data Social Intelligence Terminal',
  description: 'Evidence-linked social intelligence for product and business teams.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const analyticsEnabled =
    process.env.NEXT_PUBLIC_ENABLE_ANALYTICS === 'true' || process.env.NODE_ENV === 'production';

  return (
    <html lang="en">
      <head>
        {analyticsEnabled ? (
          <>
            <Script src="https://www.googletagmanager.com/gtag/js?id=G-SDGRVMER2G" strategy="afterInteractive" />
            <Script id="gtag-ga4" strategy="afterInteractive">{`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'G-SDGRVMER2G');
            `}</Script>
            <Script src="https://www.googletagmanager.com/gtag/js?id=AW-879571748" strategy="afterInteractive" />
            <Script id="gtag-ads" strategy="afterInteractive">{`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'AW-879571748');
            `}</Script>
          </>
        ) : null}
      </head>
      <body suppressHydrationWarning className="antialiased">
        {children}
      </body>
    </html>
  );
}
