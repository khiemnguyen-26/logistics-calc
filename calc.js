// Công thức tính, dùng chung cho trang web và test. Kích thước: cm, khối lượng: kg.
const CONTAINERS = [
  // Kích thước lọt lòng và tải trọng tham khảo; mỗi hãng tàu có thể khác.
  { name: "20' GP", size: [589, 235, 239], maxKg: 28000 },
  { name: "40' GP", size: [1203, 235, 239], maxKg: 26500 },
  { name: "40' HC", size: [1203, 235, 269], maxKg: 26500 },
];

// Nhận cả "60,5" và "60.5". Trả về NaN nếu chuỗi lạ hoặc dễ hiểu nhầm là hàng nghìn ("1.500").
function parseNumber(text) {
  const s = String(text).trim();
  if (!/^\d+([.,]\d+)?$/.test(s) || /^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) return NaN;
  return Number(s.replace(",", "."));
}

function totals(items) {
  let cbm = 0, kg = 0, qty = 0;
  for (const it of items) {
    if (![it.l, it.w, it.h, it.kg, it.qty].every((v) => Number.isFinite(v) && v > 0) || !Number.isInteger(it.qty)) {
      throw new Error("Mọi ô phải là số lớn hơn 0, số kiện phải là số nguyên. Không gõ dấu phân cách hàng nghìn.");
    }
    cbm += (it.l * it.w * it.h * it.qty) / 1e6;
    kg += it.kg * it.qty;
    qty += it.qty;
  }
  return {
    cbm, kg, qty,
    air: Math.max(kg, (cbm * 1e6) / 6000),
    express: Math.max(kg, (cbm * 1e6) / 5000),
    lcl: Math.max(cbm, kg / 1000),
  };
}

// Xếp thẳng hàng một loại kiện, mọi kiện cùng một hướng.
function fitOneType(item, container, upright) {
  const { l, w, h } = item;
  const turns = upright
    ? [[l, w, h], [w, l, h]]
    : [[l, w, h], [l, h, w], [w, l, h], [w, h, l], [h, l, w], [h, w, l]];
  const [L, W, H] = container.size;
  const bySpace = Math.max(...turns.map(([a, b, c]) => Math.floor(L / a) * Math.floor(W / b) * Math.floor(H / c)));
  const byWeight = Math.floor(container.maxKg / item.kg);
  return { count: Math.min(bySpace, byWeight), limit: byWeight < bySpace ? "tải trọng" : "không gian" };
}

if (typeof module !== "undefined") module.exports = { CONTAINERS, parseNumber, totals, fitOneType };
