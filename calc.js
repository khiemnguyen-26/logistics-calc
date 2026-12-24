// Công thức tính, dùng chung cho trang web và test. Kích thước: cm, khối lượng: kg.
const CONTAINERS = [
  // Kích thước lọt lòng và tải trọng tham khảo; mỗi hãng tàu có thể khác.
  { name: "20' GP", size: [589, 235, 239], maxKg: 28000 },
  { name: "40' GP", size: [1203, 235, 239], maxKg: 26500 },
  { name: "40' HC", size: [1203, 235, 269], maxKg: 26500 },
];

// Nhận cả "60,5" và "60.5". Trả về NaN nếu chuỗi lạ hoặc dễ hiểu nhầm là hàng nghìn ("1.500").
// small: ô luôn là số nhỏ (tỷ lệ %), nên "1,125" chắc chắn là số lẻ.
function parseNumber(text, small = false) {
  const s = String(text).trim();
  if (!/^\d+([.,]\d+)?$/.test(s) || (!small && /^[1-9]\d{0,2}[.,]\d{3}$/.test(s))) return NaN;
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

// Chia sàn thành tối đa hai khối. Nhanh, dùng khi kiện quá nhỏ so với container.
function twoBlocks(size, turns) {
  const place = (b, x, y) => ({ ...b, x, y });
  const single = bestBlock(size, turns);
  let best = { count: single.count, blocks: single.count ? [place(single, 0, 0)] : [] };
  for (const axis of [0, 1]) {
    for (const turn of turns) {
      const max = floorDiv(size[axis], turn[axis]);
      if (max > 2000) continue;
      for (let n = 1; n <= max; n++) {
        const first = [...size], rest = [...size];
        first[axis] = n * turn[axis];
        rest[axis] = size[axis] - first[axis];
        const p = bestBlock(first, [turn]), q = bestBlock(rest, turns);
        if (p.count && q.count && p.count + q.count > best.count) {
          best = {
            count: p.count + q.count,
            blocks: [place(p, 0, 0), axis === 0 ? place(q, first[0], 0) : place(q, 0, first[1])],
          };
        }
      }
    }
  }
  return best;
}

// Chia sàn nhiều lần bằng đường cắt thẳng (guillotine), quy hoạch động trên các vị trí
// là tổng của những cạnh kiện. Trả về null nếu bài quá lớn để tính ngay khi gõ.
function manyBlocks(size, turns) {
  const U = 100; // tính bằng số nguyên 0,1 mm; kiện làm tròn lên, container làm tròn xuống
  const [L, W, H] = size.map((v) => Math.floor(v * U + 1e-6));
  const items = turns
    .map((turn) => ({ turn, a: Math.ceil(turn[0] * U - 1e-6), b: Math.ceil(turn[1] * U - 1e-6), layers: Math.floor(H / Math.ceil(turn[2] * U - 1e-6)) }))
    .filter((i) => i.layers > 0 && i.a <= L && i.b <= W);
  if (!items.length) return { count: 0, blocks: [] };
  const positions = (max, sides) => {
    const ok = new Uint8Array(max + 1), out = [0];
    ok[0] = 1;
    for (let v = 1; v <= max; v++) if (sides.some((d) => d <= v && ok[v - d])) { ok[v] = 1; out.push(v); }
    return out;
  };
  const X = positions(L, [...new Set(items.map((i) => i.a))]);
  const Y = positions(W, [...new Set(items.map((i) => i.b))]);
  if (X.length * Y.length * (X.length + Y.length) > 4e7) return null;
  // Chỉ số của vị trí lớn nhất không vượt quá v.
  const lookup = (points, max) => {
    const t = new Int32Array(max + 1);
    for (let v = 0, k = 0; v <= max; v++) { if (points[k + 1] === v) k++; t[v] = k; }
    return t;
  };
  const ix = lookup(X, L), iy = lookup(Y, W), n = Y.length;
  const value = new Float64Array(X.length * n), choice = new Int32Array(X.length * n);
  for (let i = 1; i < X.length; i++) {
    for (let j = 1; j < n; j++) {
      let best = 0, pick = 0; // pick: 1..6 là một khối; 10 + 2k là cắt dọc, 11 + 2k là cắt ngang
      items.forEach((it, k) => {
        const c = Math.floor(X[i] / it.a) * Math.floor(Y[j] / it.b) * it.layers;
        if (c > best) { best = c; pick = k + 1; }
      });
      for (let k = 1; k < i && 2 * X[k] <= X[i]; k++) {
        const c = value[k * n + j] + value[ix[X[i] - X[k]] * n + j];
        if (c > best) { best = c; pick = 10 + 2 * k; }
      }
      for (let k = 1; k < j && 2 * Y[k] <= Y[j]; k++) {
        const c = value[i * n + k] + value[i * n + iy[Y[j] - Y[k]]];
        if (c > best) { best = c; pick = 11 + 2 * k; }
      }
      value[i * n + j] = best;
      choice[i * n + j] = pick;
    }
  }
  const blocks = [];
  const build = (i, j, x, y) => {
    const pick = choice[i * n + j];
    if (!pick) return;
    if (pick < 10) {
      const it = items[pick - 1], grid = [Math.floor(X[i] / it.a), Math.floor(Y[j] / it.b), it.layers];
      blocks.push({ count: grid[0] * grid[1] * grid[2], turn: it.turn, grid, x: x / U, y: y / U });
    } else if (pick % 2 === 0) {
      const k = (pick - 10) / 2;
      build(k, j, x, y);
      build(ix[X[i] - X[k]], j, x + X[k], y);
    } else {
      const k = (pick - 11) / 2;
      build(i, k, x, y);
      build(i, iy[Y[j] - Y[k]], x, y + Y[k]);
    }
  };
  build(X.length - 1, n - 1, 0, 0);
  return { count: value[value.length - 1], blocks };
}

// Gộp các khối liền nhau, cùng hướng đặt và cùng bề ngang, để phương án dễ đọc hơn.
function mergeBlocks(input) {
  const out = input.map((b) => ({ ...b, grid: [...b.grid] }));
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  for (let i = 0; i < out.length; i++) {
    for (let j = 0; j < out.length; j++) {
      const p = out[i], q = out[j];
      if (i === j || p.turn.some((v, k) => v !== q.turn[k])) continue;
      const alongX = same(p.y, q.y) && p.grid[1] === q.grid[1] && same(p.x + p.turn[0] * p.grid[0], q.x);
      const alongY = same(p.x, q.x) && p.grid[0] === q.grid[0] && same(p.y + p.turn[1] * p.grid[1], q.y);
      if (!alongX && !alongY) continue;
      p.grid[alongX ? 0 : 1] += q.grid[alongX ? 0 : 1];
      p.count += q.count;
      out.splice(j, 1);
      i = -1; // khối vừa lớn lên, xét lại từ đầu
      break;
    }
  }
  return out;
}

const turnsOf = ({ l, w, h }, upright) => upright
  ? [[l, w, h], [w, l, h]]
  : [[l, w, h], [l, h, w], [w, l, h], [w, h, l], [h, l, w], [h, w, l]];

// Container có chứa được ít nhất một kiện không (nhanh hơn nhiều so với tìm cách xếp).
function canLoad(item, container, upright) {
  return floorDiv(container.maxKg, item.kg) > 0 && bestBlock(container.size, turnsOf(item, upright)).count > 0;
}

// Một loại kiện: số kiện tối đa tìm được, giới hạn bởi không gian hoặc tải trọng, kèm vị trí từng khối trên sàn.
function fitOneType(item, container, upright) {
  const { l, w, h } = item;
  const turns = turnsOf(item, upright);
  let best = twoBlocks(container.size, turns);
  const many = manyBlocks(container.size, turns);
  // Sáu hướng cùng lúc quá lớn thì tính riêng từng mặt đáy, để lật được không bao giờ kém hơn không lật.
  const plans = many || upright ? [many] : [[l, w, h], [l, h, w], [w, h, l]].map(([a, b, c]) => manyBlocks(container.size, [[a, b, c], [b, a, c]]));
  for (const p of plans) if (p && p.count > best.count) best = p;
  const byWeight = floorDiv(container.maxKg, item.kg);
  return {
    count: Math.min(best.count, byWeight),
    limit: byWeight < best.count ? "tải trọng" : "không gian",
    blocks: mergeBlocks(best.blocks),
  };
}

const ceilDiv = (a, b) => Math.ceil(a / b - 1e-9);

function requirePositive(values, integers) {
  if (![...values, ...integers].every((v) => Number.isFinite(v) && v > 0) || !integers.every(Number.isInteger)) {
    throw new Error("Mọi ô phải là số lớn hơn 0; số thùng, số tầng và số dãy phải là số nguyên. Không gõ dấu phân cách hàng nghìn.");
  }
}

// Số vị trí pallet cần khi xếp chồng `levels` tầng. Mỗi SKU: { cartons, perPallet }.
function palletPositions(skus, levels) {
  requirePositive([], [levels, ...skus.flatMap((s) => [s.cartons, s.perPallet])]);
  const rows = skus.map((s) => {
    const pallets = ceilDiv(s.cartons, s.perPallet);
    return { pallets, positions: ceilDiv(pallets, levels) };
  });
  const pallets = rows.reduce((n, r) => n + r.pallets, 0);
  const positions = rows.reduce((n, r) => n + r.positions, 0);
  return {
    rows, pallets, positions,
    utilization: pallets / (positions * levels),
    // Có kệ: mỗi pallet lấy ra độc lập, nên các SKU dùng chung được một vị trí.
    withRacks: ceilDiv(pallets, levels),
  };
}

// Sức chứa của các dãy pallet dọc theo tường hoặc lối đi. Kích thước: cm.
function rowCapacity({ length, side, gap, rows, levels }) {
  if (gap !== 0) requirePositive([gap], []);
  requirePositive([length, side], [rows, levels]);
  const perRow = floorDiv(length, side + gap);
  return { perRow, positions: perRow * rows, pallets: perRow * rows * levels };
}

// Giá FOB sang CFR, CIF. insurance, cover, interest tính bằng %; cover là số tiền bảo hiểm so với giá CIF (thường 110).
// interestOn: "cif" cộng lãi vào giá CIF trả ngay; "fob" cộng lãi vào giá FOB trước, rồi mới cộng cước và bảo hiểm.
function fobToCif({ qty, fob, freightRate, freightQty, insurance, cover, interest = 0, months = 0, interestOn = "cif" }) {
  requirePositive([qty, fob, cover], []);
  if (![freightRate, freightQty, insurance, interest, months].every((v) => Number.isFinite(v) && v >= 0)) {
    throw new Error("Cước, số đơn vị tính cước, tỷ lệ phí bảo hiểm, lãi suất và số tháng phải là số không âm.");
  }
  const share = (insurance / 100) * (cover / 100); // phần của giá CIF dùng để trả phí bảo hiểm
  if (share >= 1) throw new Error("Tỷ lệ phí bảo hiểm nhân mức bảo hiểm phải nhỏ hơn 100%.");
  const goods = qty * fob, freight = freightRate * freightQty, credit = ((interest / 100) * months) / 12;
  const fobLate = interestOn === "fob" ? goods * credit : 0;
  const cfr = goods + fobLate + freight, cif = cfr / (1 - share);
  const cifLate = interestOn === "fob" ? 0 : cif * credit;
  return { fob: goods, freight, cfr, premium: cif * share, insured: (cif * cover) / 100, cif, interest: fobLate + cifLate, cifDeferred: cif + cifLate };
}

// Lý do một ô nhập không dùng được, hoặc "" nếu hợp lệ.
function fieldProblem(text, { integer = false, zero = false, small = false } = {}) {
  const s = String(text).trim(), n = parseNumber(s, small);
  if (!s) return "chưa nhập";
  if (Number.isNaN(n) && /^[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) return "không gõ dấu phân cách hàng nghìn";
  if (!Number.isFinite(n)) return "không phải số hợp lệ";
  if (n > 1e12) return "số quá lớn";
  if (n === 0 && !zero) return "phải lớn hơn 0";
  if (integer && !Number.isInteger(n)) return "phải là số nguyên";
  return "";
}

// Chỉ dùng trên trang web: đánh dấu các ô sai và trả về thông báo nêu rõ dòng, tên ô.
function checkInputs(inputs, rowName, options) {
  const problems = [];
  for (const input of inputs) {
    const why = fieldProblem(input.value, options[input.name]);
    input.setAttribute("aria-invalid", why ? "true" : "false");
    if (!why) continue;
    const tr = input.closest("tr"), label = input.getAttribute("aria-label") || input.labels[0].textContent.trim();
    problems.push(`${tr ? `${rowName} ${tr.sectionRowIndex + 1}, ` : ""}${label}: ${why}.`);
  }
  const more = problems.length - 3;
  return problems.slice(0, 3).join(" ") + (more > 0 ? ` Còn ${more} ô khác cần sửa.` : "");
}

// Xóa một dòng rồi đưa con trỏ tới nút Xóa kế bên, để dùng tiếp được bằng bàn phím.
function removeRow(tr) {
  const next = tr.nextElementSibling || tr.previousElementSibling;
  if (!next) return;
  tr.remove();
  next.querySelector("button").focus();
}

if (typeof module !== "undefined") module.exports = { CONTAINERS, parseNumber, totals, fitOneType, canLoad, palletPositions, rowCapacity, fobToCif, fieldProblem };
