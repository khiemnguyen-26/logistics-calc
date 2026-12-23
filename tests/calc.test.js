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
