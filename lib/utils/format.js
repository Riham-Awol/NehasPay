/**
 * Formatting helpers. Default locale/currency target the Ethiopian market;
 * callers pass organization settings once multi-currency lands.
 */
export function formatCurrency(amount, { currency = "ETB", locale = "en-ET" } = {}) {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
}

export function formatNumber(value, { locale = "en-US" } = {}) {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatDate(date, { locale = "en-US", ...options } = {}) {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", ...options }).format(
    new Date(date),
  );
}

export function initials(name = "") {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}
