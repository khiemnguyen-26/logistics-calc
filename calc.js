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

// Cộng sai số nhỏ để 28000 / 0,07 ra đúng 400000.
const floorDiv = (a, b) => Math.floor(a / b + 1e-9);

// Một khối: mọi kiện cùng hướng, xếp thẳng hàng.
function bestBlock([L, W, H], turns) {
  let best = { count: 0 };
  for (const turn of turns) {
    const grid = [floorDiv(L, turn[0]), floorDiv(W, turn[1]), floorDiv(H, turn[2])];
    const count = grid[0] * grid[1] * grid[2];
    if (count > best.count) best = { count, turn, grid };
  }
  return best;
}

// Một loại kiện: thử một khối, rồi thử chia sàn theo chiều dài hoặc chiều rộng thành hai khối khác hướng.
function fitOneType(item, container, upright) {
  const { l, w, h } = item;
  const turns = upright
    ? [[l, w, h], [w, l, h]]
    : [[l, w, h], [l, h, w], [w, l, h], [w, h, l], [h, l, w], [h, w, l]];
  const single = bestBlock(container.size, turns);
  let bySpace = single.count, blocks = single.count ? [single] : [];
  for (const axis of [0, 1]) {
    for (const turn of turns) {
      const max = floorDiv(container.size[axis], turn[axis]);
      if (max > 2000) continue; // kiện quá nhỏ: chia khối gần như không có lợi mà lại chậm
      for (let n = 1; n <= max; n++) {
        const first = [...container.size], rest = [...container.size];
        first[axis] = n * turn[axis];
        rest[axis] = container.size[axis] - first[axis];
        const x = bestBlock(first, [turn]), y = bestBlock(rest, turns);
        if (x.count && y.count && x.count + y.count > bySpace) {
          bySpace = x.count + y.count;
          blocks = [x, y];
          blocks.axis = axis;
        }
      }
    }
  }
  const byWeight = floorDiv(container.maxKg, item.kg);
  return {
    count: Math.min(bySpace, byWeight),
    limit: byWeight < bySpace ? "tải trọng" : "không gian",
    blocks: [...blocks],
    split: blocks.length < 2 ? null : blocks.axis === 0 ? "chiều dài" : "chiều rộng",
  };
}

if (typeof module !== "undefined") module.exports = { CONTAINERS, parseNumber, totals, fitOneType };
