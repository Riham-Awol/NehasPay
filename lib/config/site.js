export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "PaySure",
  tagline: "Payment verification infrastructure for modern businesses",
  description:
    "PaySure helps businesses verify payments through authorized provider integrations — transaction ID checks, receipt uploads with OCR extraction, and a developer-first API.",
  url: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  supportEmail: "support@paysure.example",
};
