const test = require("node:test");
const assert = require("node:assert");
const { CONTAINERS, parseNumber, totals, fitOneType } = require("../calc.js");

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
  // Hai khối theo chiều rộng: 40 + 3 x 60 = 220 <= 235 cm, được 9 x 1 x 5 + 14 x 3 x 5 = 255.
  const f = fitOneType(box, CONTAINERS[0], true);
  assert.strictEqual(f.count, 255);
  assert.strictEqual(f.split, "chiều rộng");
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
