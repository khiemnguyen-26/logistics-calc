const test = require("node:test");
const assert = require("node:assert");
const { CONTAINERS, parseNumber, totals, fitOneType, canLoad, palletPositions, rowCapacity, fobToCif, fieldProblem } = require("../calc.js");

const box = { l: 60, w: 40, h: 40, kg: 15, qty: 100 };

test("CBM và chargeable weight", () => {
  const t = totals([box]);
  assert.strictEqual(t.cbm, 9.6);
  assert.strictEqual(t.air, 1600);
  assert.strictEqual(t.express, 1920);
  assert.strictEqual(t.lcl, 9.6);
});

test("xếp 20 feet theo hướng tốt nhất", () => {
  // Một khối: 60 x 40 x 40 ra 9 x 5 x 5 = 225.
  // Chia nhiều khối: 52 kiện mỗi lớp x 5 lớp = 260, khớp đáp án công bố của Stowtix và LoadOptima.
  const f = fitOneType(box, CONTAINERS[0], true);
  assert.strictEqual(f.count, 260);
  assert.strictEqual(f.blocks.reduce((n, b) => n + b.count, 0), 260);
});

test("hàng nặng bị giới hạn bởi tải trọng", () => {
  const f = fitOneType({ ...box, kg: 1000 }, CONTAINERS[0], false);
  assert.strictEqual(f.count, 28);
  assert.strictEqual(f.limit, "tải trọng");
});

test("kiện lớn hơn container", () => {
  assert.strictEqual(fitOneType({ ...box, l: 2000, w: 2000 }, CONTAINERS[0], false).count, 0);
});

test("từ chối số không hợp lệ", () => {
  assert.throws(() => totals([{ ...box, l: 0 }]));
  assert.throws(() => totals([{ ...box, qty: 1.5 }]));
});

test("đọc số có dấu phẩy, từ chối kiểu hàng nghìn", () => {
  assert.strictEqual(parseNumber("60,5"), 60.5);
  assert.strictEqual(parseNumber("60.5"), 60.5);
  assert.strictEqual(parseNumber("1500"), 1500);
  assert.strictEqual(parseNumber("0,125"), 0.125);
  for (const bad of ["1.500", "1,500", "1.500,5", "-5", "1e308", "", "abc"]) assert.ok(Number.isNaN(parseNumber(bad)), bad);
});

test("các khối nằm trong container và không chồng nhau", () => {
  const c = CONTAINERS[1], { blocks } = fitOneType({ ...box, l: 60.5, w: 40.3, h: 35.7 }, c, false);
  const r = blocks.map((b) => [b.x, b.y, b.x + b.turn[0] * b.grid[0], b.y + b.turn[1] * b.grid[1], b.turn[2] * b.grid[2]]);
  r.forEach((p, i) => {
    assert.ok(p[2] <= c.size[0] + 0.01 && p[3] <= c.size[1] + 0.01 && p[4] <= c.size[2] + 0.01);
    r.slice(i + 1).forEach((q) => assert.ok(p[2] <= q[0] + 0.01 || q[2] <= p[0] + 0.01 || p[3] <= q[1] + 0.01 || q[3] <= p[1] + 0.01));
  });
});

test("ví dụ trong sách Supply Chain Analytics, mục 9.2.1", () => {
  assert.strictEqual(totals([{ l: 175, w: 120, h: 150, kg: 335, qty: 1 }]).air, 525);
  assert.strictEqual(totals([{ l: 100, w: 80, h: 50, kg: 500, qty: 1 }]).lcl, 0.5);
});

// Đáp án in trong Introduction to Materials Management, chương 12.
test("số vị trí pallet: ví dụ trang 303 và bài 12.1", () => {
  const a = palletPositions([{ cartons: 13000, perPallet: 30 }], 3);
  assert.deepStrictEqual([a.pallets, a.positions], [434, 145]);
  assert.strictEqual(palletPositions([{ cartons: 5000, perPallet: 30 }], 3).positions, 56);
});

test("nhiều SKU, cube utilization và kệ: ví dụ trang 304 và bài 12.5", () => {
  const run = (pallets) => palletPositions(pallets.map((n) => ({ cartons: n, perPallet: 1 })), 3);
  const a = run([4, 6, 14, 8, 5]);
  assert.deepStrictEqual(a.rows.map((r) => r.positions), [2, 2, 5, 3, 2]);
  assert.deepStrictEqual([a.pallets, a.positions, Math.round(a.utilization * 100)], [37, 14, 88]);
  const b = run([13, 4, 10, 13, 14]);
  assert.deepStrictEqual([b.positions, Math.round(b.utilization * 100), b.withRacks], [21, 86, 18]);
});

test("sức chứa dãy pallet: ví dụ trang 303 và bài 12.3", () => {
  const run = (feet) => rowCapacity({ length: feet * 12 * 2.54, side: 40 * 2.54, gap: 2 * 2.54, rows: 2, levels: 3 });
  assert.deepStrictEqual(run(120), { perRow: 34, positions: 68, pallets: 204 });
  assert.strictEqual(run(200).pallets, 342);
  assert.strictEqual(rowCapacity({ length: 1000, side: 100, gap: 0, rows: 1, levels: 1 }).pallets, 10);
});

test("pallet: từ chối dữ liệu không hợp lệ", () => {
  for (const s of [{ cartons: 0, perPallet: 30 }, { cartons: 10.5, perPallet: 30 }, { cartons: NaN, perPallet: 30 }]) assert.throws(() => palletPositions([s], 3));
  assert.throws(() => rowCapacity({ length: 1000, side: 100, gap: NaN, rows: 1, levels: 1 }));
  assert.throws(() => rowCapacity({ length: 1000, side: 100, gap: 5, rows: 1.5, levels: 1 }));
});

test("fieldProblem nêu đúng lý do ô nhập sai", () => {
  for (const ok of ["60", "60,5", " 60.5 "]) assert.strictEqual(fieldProblem(ok), "");
  assert.strictEqual(fieldProblem("0", { zero: true }), "");
  assert.match(fieldProblem(""), /chưa nhập/);
  assert.match(fieldProblem("0"), /lớn hơn 0/);
  for (const s of ["13.000", "1,500", "1.500.000"]) assert.match(fieldProblem(s), /hàng nghìn/);
  for (const s of ["abc", "-5", "9".repeat(400)]) assert.match(fieldProblem(s), /không phải số/);
  assert.match(fieldProblem("2,5", { integer: true }), /số nguyên/);
});

// Slide môn học, chương Bảo hiểm: C = 250.000, F = 50.000, R = 0,5%, bảo hiểm đúng giá CIF.
test("FOB sang CIF: ví dụ có đáp án trong slide", () => {
  const r = fobToCif({ qty: 1, fob: 250000, freightRate: 50000, freightQty: 1, insurance: 0.5, cover: 100 });
  assert.strictEqual(r.cif.toFixed(2), "301507.54");
  assert.strictEqual(r.premium.toFixed(2), "1507.54");
});

test("FOB sang CIF: mức 110%, cước theo container, trả chậm", () => {
  const r = fobToCif({ qty: 100, fob: 1000, freightRate: 1200, freightQty: 5, insurance: 0.5, cover: 110, interest: 12, months: 1 });
  assert.strictEqual(r.cfr, 106000);
  assert.ok(Math.abs(r.cif - 106000 / 0.9945) < 1e-6);
  assert.ok(Math.abs(r.premium - r.insured * 0.005) < 1e-6);
  assert.ok(Math.abs(r.cfr + r.premium - r.cif) < 1e-6);
  assert.ok(Math.abs(r.cifDeferred - r.cif * 1.01) < 1e-6);
});

test("FOB sang CIF: từ chối dữ liệu không hợp lệ", () => {
  const ok = { qty: 1, fob: 1, freightRate: 0, freightQty: 1, insurance: 0, cover: 110 };
  assert.strictEqual(fobToCif(ok).cif, 1);
  for (const bad of [{ qty: 0 }, { fob: NaN }, { freightRate: -1 }, { insurance: 95 }, { months: NaN }]) assert.throws(() => fobToCif({ ...ok, ...bad }));
});

test("ô tỷ lệ % nhận ba số lẻ, ô khác vẫn chặn kiểu hàng nghìn", () => {
  assert.strictEqual(parseNumber("1,125", true), 1.125);
  assert.strictEqual(fieldProblem("1,125", { small: true }), "");
  assert.match(fieldProblem("1,125"), /hàng nghìn/);
  assert.match(fieldProblem("1.500.000", { small: true }), /hàng nghìn/);
});

test("số quá lớn bị từ chối, cước bằng 0 được chấp nhận", () => {
  assert.match(fieldProblem("9".repeat(200)), /quá lớn/);
  assert.strictEqual(fieldProblem("1000000000000"), "");
  assert.strictEqual(fobToCif({ qty: 2, fob: 50, freightRate: 0, freightQty: 0, insurance: 0, cover: 110 }).cif, 100);
});

// Đề 63 (lời giải công bố): CIF trả chậm 2 tháng 605, F = 45, r = 0,25%, lãi 6%/năm. FOB trả ngay 552,8.
test("lãi trả chậm tính trên FOB", () => {
  const de63 = { qty: 1, fob: 558.3375 / 1.01, freightRate: 45, freightQty: 1, insurance: 0.25, cover: 110, interest: 6, months: 2 };
  assert.strictEqual(de63.fob.toFixed(1), "552.8");
  const r = fobToCif({ ...de63, interestOn: "fob" });
  assert.strictEqual(r.cifDeferred.toFixed(2), "605.00");
  assert.ok(Math.abs(r.fob + r.interest + r.freight + r.premium - r.cifDeferred) < 1e-9);
  assert.ok(fobToCif(de63).cifDeferred > r.cifDeferred);
  assert.strictEqual(fobToCif({ ...de63, months: 0, interestOn: "fob" }).cif, fobToCif({ ...de63, months: 0 }).cif);
});

test("được lật kiện không bao giờ xếp ít hơn không được lật", () => {
  const sizes = [[86, 16, 47], [24.9, 110, 20.5], [41.3, 101.7, 60.7], [93, 71, 10], [94, 69, 9]];
  for (const [l, w, h] of sizes) for (const c of CONTAINERS) {
    const item = { l, w, h, kg: 1, qty: 1 };
    assert.ok(fitOneType(item, c, false).count >= fitOneType(item, c, true).count, `${l}x${w}x${h} ${c.name}`);
  }
});

test("canLoad khớp với fitOneType", () => {
  for (const [l, w, h, kg] of [[60, 40, 40, 15], [2000, 40, 40, 15], [200, 100, 250, 15], [60, 40, 40, 27000], [235, 235, 239, 1]])
    for (const c of CONTAINERS) for (const upright of [true, false]) {
      const item = { l, w, h, kg, qty: 1 };
      assert.strictEqual(canLoad(item, c, upright), fitOneType(item, c, upright).count > 0);
    }
});
