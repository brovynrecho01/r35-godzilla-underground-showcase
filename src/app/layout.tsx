import type { Metadata } from "next";
import {
  Barlow_Condensed,
  Oxanium,
  Plus_Jakarta_Sans,
  Share_Tech_Mono,
} from "next/font/google";
import "./globals.css";

const barlowCondensed = Barlow_Condensed({
  weight: ["800", "900"],
  style: ["italic"],
  subsets: ["latin"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

const oxanium = Oxanium({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-oxanium",
  display: "swap",
});

const shareTechMono = Share_Tech_Mono({
  weight: ["400"],
  subsets: ["latin"],
  variable: "--font-share-tech-mono",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  weight: ["400", "600"],
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://r35-godzilla-underground-showcase.vercel.app"),
  title: "R35 NISMO // Underground Garage 3D Showcase",
  description:
    'Interactive real-time WebGL showcase of the Nissan GT-R CBA-R35 "Godzilla" — hand-assembled VR38DETT 3.8L twin-turbo V6 (600 PS / 652 Nm), TRA Kyoto Rocket Bunny widebody, dry-carbon aero, and live engine telemetry.',
  openGraph: {
    title: "R35 NISMO // Underground Garage 3D Showcase",
    description:
      'Real-time WebGL showcase of the Nissan GT-R CBA-R35 "Godzilla" featuring VR38DETT twin-turbo engine bay, Rocket Bunny widebody, 360° cockpit POV, and Web Audio exhaust flames.',
    type: "website",
    siteName: "R35 NISMO // Underground Garage",
    images: [
      {
        url: "/icon.png",
        width: 512,
        height: 512,
        alt: "GT-R R35 NISMO Godzilla Emblem",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "R35 NISMO // Underground Garage 3D Showcase",
    description:
      'Nissan GT-R CBA-R35 "Godzilla" real-time WebGL showcase with VR38DETT twin-turbo audio & Rocket Bunny widebody.',
    images: ["/icon.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${barlowCondensed.variable} ${oxanium.variable} ${shareTechMono.variable} ${plusJakartaSans.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[var(--bg-void)] text-[var(--nfs-white)] font-sans selection:bg-[var(--nismo-red)] selection:text-[var(--nfs-white)]">
        {children}
      </body>
    </html>
  );
}
