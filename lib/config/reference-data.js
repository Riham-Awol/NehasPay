/**
 * Reference data for onboarding and business settings.
 * Ethiopia first; the lists grow with international expansion.
 */

export const COUNTRIES = [
  { code: "ET", name: "Ethiopia", currency: "ETB", timezone: "Africa/Addis_Ababa" },
  { code: "KE", name: "Kenya", currency: "KES", timezone: "Africa/Nairobi" },
  { code: "UG", name: "Uganda", currency: "UGX", timezone: "Africa/Kampala" },
  { code: "TZ", name: "Tanzania", currency: "TZS", timezone: "Africa/Dar_es_Salaam" },
  { code: "RW", name: "Rwanda", currency: "RWF", timezone: "Africa/Kigali" },
  { code: "DJ", name: "Djibouti", currency: "DJF", timezone: "Africa/Djibouti" },
  { code: "NG", name: "Nigeria", currency: "NGN", timezone: "Africa/Lagos" },
  { code: "GH", name: "Ghana", currency: "GHS", timezone: "Africa/Accra" },
  { code: "ZA", name: "South Africa", currency: "ZAR", timezone: "Africa/Johannesburg" },
  { code: "AE", name: "United Arab Emirates", currency: "AED", timezone: "Asia/Dubai" },
  { code: "GB", name: "United Kingdom", currency: "GBP", timezone: "Europe/London" },
  { code: "US", name: "United States", currency: "USD", timezone: "America/New_York" },
];

export const CURRENCIES = [
  { code: "ETB", name: "Ethiopian Birr" },
  { code: "USD", name: "US Dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British Pound" },
  { code: "KES", name: "Kenyan Shilling" },
  { code: "UGX", name: "Ugandan Shilling" },
  { code: "TZS", name: "Tanzanian Shilling" },
  { code: "RWF", name: "Rwandan Franc" },
  { code: "DJF", name: "Djiboutian Franc" },
  { code: "NGN", name: "Nigerian Naira" },
  { code: "GHS", name: "Ghanaian Cedi" },
  { code: "ZAR", name: "South African Rand" },
  { code: "AED", name: "UAE Dirham" },
];

export const TIMEZONES = [...new Set(COUNTRIES.map((c) => c.timezone)), "UTC"];

export const BUSINESS_TYPES = [
  { value: "SOLE_PROPRIETORSHIP", label: "Sole proprietorship" },
  { value: "PRIVATE_LIMITED_COMPANY", label: "Private limited company (PLC)" },
  { value: "SHARE_COMPANY", label: "Share company" },
  { value: "PARTNERSHIP", label: "Partnership" },
  { value: "COOPERATIVE", label: "Cooperative" },
  { value: "NON_PROFIT", label: "Non-profit / NGO" },
  { value: "GOVERNMENT", label: "Government entity" },
  { value: "OTHER", label: "Other" },
];

export const INDUSTRIES = [
  { value: "RETAIL", label: "Retail" },
  { value: "ECOMMERCE", label: "E-commerce" },
  { value: "HOSPITALITY", label: "Hospitality & food" },
  { value: "PROFESSIONAL_SERVICES", label: "Professional services" },
  { value: "EDUCATION", label: "Education" },
  { value: "HEALTHCARE", label: "Healthcare" },
  { value: "LOGISTICS", label: "Logistics & delivery" },
  { value: "FINANCIAL_SERVICES", label: "Financial services" },
  { value: "TECHNOLOGY", label: "Technology" },
  { value: "OTHER", label: "Other" },
];

export const RECEIVING_ACCOUNT_TYPES = [
  { value: "BANK_ACCOUNT", label: "Bank account" },
  { value: "MOBILE_WALLET", label: "Mobile money wallet" },
  { value: "OTHER", label: "Other" },
];

// Prices are not published until billing launches (Phase 6).
export const PLANS = [
  {
    value: "STARTER",
    label: "Starter",
    price: "Free trial",
    summary: "Manual verification for small shops.",
    features: ["Dashboard verification", "Receipt uploads", "Up to 3 team members"],
  },
  {
    value: "GROWTH",
    label: "Growth",
    price: "Usage-based",
    summary: "Automate verification with the API.",
    features: ["Everything in Starter", "Developer API & webhooks", "Unlimited team members"],
  },
  {
    value: "ENTERPRISE",
    label: "Enterprise",
    price: "Custom",
    summary: "High volume and custom integrations.",
    features: ["Volume pricing", "Dedicated support", "SLA & compliance review"],
  },
];

export const labelFor = (list, value) =>
  list.find((i) => i.value === value || i.code === value)?.label ??
  list.find((i) => i.code === value)?.name ??
  value;
