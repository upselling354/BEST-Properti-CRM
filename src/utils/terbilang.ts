/**
 * Utility to convert numbers to Indonesian Spelled-out Words (Terbilang)
 * Example: 5000000 -> "Lima Juta Rupiah"
 */

const SATUAN = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];

export function terbilang(n: number): string {
  if (isNaN(n) || n === 0) return "Nol Rupiah";
  
  let temp = Math.abs(Math.floor(n));
  let result = "";

  if (temp < 12) {
    result = SATUAN[temp];
  } else if (temp < 20) {
    result = terbilang(temp - 10) + " belas";
  } else if (temp < 100) {
    result = terbilang(Math.floor(temp / 10)) + " puluh " + terbilang(temp % 10);
  } else if (temp < 200) {
    result = "seratus " + terbilang(temp - 100);
  } else if (temp < 1000) {
    result = terbilang(Math.floor(temp / 100)) + " ratus " + terbilang(temp % 100);
  } else if (temp < 2000) {
    result = "seribu " + terbilang(temp - 1000);
  } else if (temp < 1000000) {
    result = terbilang(Math.floor(temp / 1000)) + " ribu " + terbilang(temp % 1000);
  } else if (temp < 1000000000) {
    result = terbilang(Math.floor(temp / 1000000)) + " juta " + terbilang(temp % 1000000);
  } else if (temp < 1000000000000) {
    result = terbilang(Math.floor(temp / 1000000000)) + " milyar " + terbilang(temp % 1000000000);
  } else if (temp < 1000000000000000) {
    result = terbilang(Math.floor(temp / 1000000000000)) + " triliun " + terbilang(temp % 1000000000000);
  }

  // Clean up double spaces
  result = result.replace(/\s+/g, " ").trim();
  
  // Capitalize First Letter of Each Word
  const capitalized = result.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  return `${capitalized} Rupiah`;
}

export function formatRupiah(amount: number): string {
  if (isNaN(amount)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(amount);
}

export function getRomanMonth(monthIndex?: number): string {
  const m = monthIndex !== undefined ? monthIndex : new Date().getMonth();
  const romanMonths = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  return romanMonths[m] || "I";
}
