/** 金额以「分」存整数，展示时才格式化为千分位字符串。 */
export function formatFen(fen: number): string {
  const rounded = Math.round(fen);
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);
  const yuan = Math.floor(abs / 100);
  const cents = abs % 100;
  return `${sign}${yuan.toLocaleString("en-US")}.${String(cents).padStart(2, "0")}`;
}

export function formatYuan(fen: number): string {
  return `${formatFen(fen)} 元`;
}
