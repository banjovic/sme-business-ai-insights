import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { predictStockouts, type StockItemWithSales } from "../src/lib/ai/stockout";
import { detectSlowPeriods } from "../src/lib/ai/slowPeriod";
import { detectAnomalousExpenses, type ExpenseForAnomaly } from "../src/lib/ai/anomaly";
import { detectLanguage } from "../src/lib/ai/llmAssistant";

// Fixed evaluation anchor matching the 5-week retail SME testbed (Chapter 4, Table 10)
const AS_OF = new Date("2026-10-14T12:00:00.000Z");

function daysBefore(days: number): Date {
  return new Date(AS_OF.getTime() - days * 86_400_000 + (days === 0 ? 0 : 60_000));
}

function buildTable10Sales() {
  const rice: { quantitySold: number; amount: number; date: Date }[] = [];
  for (let d = 34; d >= 0; d -= 3) rice.push({ quantitySold: 1, amount: 35000, date: daysBefore(d) });

  const oil: { quantitySold: number; amount: number; date: Date }[] = [];
  for (let d = 34; d >= 8; d -= 2) oil.push({ quantitySold: 2, amount: 18400, date: daysBefore(d) });
  for (let d = 6; d >= 0; d -= 1) oil.push({ quantitySold: 2, amount: 18400, date: daysBefore(d) });

  const milk: { quantitySold: number; amount: number; date: Date }[] = [];
  for (let d = 34; d >= 8; d -= 2) milk.push({ quantitySold: 3, amount: 22800, date: daysBefore(d) });
  for (let d = 6; d >= 0; d -= 3) milk.push({ quantitySold: 1, amount: 7600, date: daysBefore(d) });

  const detergent: { quantitySold: number; amount: number; date: Date }[] = [];
  for (let d = 30; d >= 0; d -= 4) detergent.push({ quantitySold: 2, amount: 4200, date: daysBefore(d) });

  return { rice, oil, milk, detergent };
}

describe("Predictive algorithms — Chapter 4 Table 10 verification (N = 58 sales, N = 20 expenses)", () => {
  const { rice, oil, milk, detergent } = buildTable10Sales();

  it("contains 58 total sales transactions across the 4 staple items", () => {
    assert.equal(rice.length + oil.length + milk.length + detergent.length, 58);
  });

  it("predictStockouts flags Cooking Oil (5L) as critical (2.0 days left) and leaves healthy items unflagged", () => {
    const items: StockItemWithSales[] = [
      { id: "oil", name: "Cooking Oil (5L)", quantityOnHand: 4, reorderPoint: 5, sales: oil },
      { id: "rice", name: "Bag of Rice (50kg)", quantityOnHand: 14, reorderPoint: 5, sales: rice },
      { id: "milk", name: "Milk Cartons (Pack of 12)", quantityOnHand: 22, reorderPoint: 6, sales: milk },
      { id: "detergent", name: "Detergent (1kg)", quantityOnHand: 30, reorderPoint: 8, sales: detergent },
    ];

    const results = predictStockouts(items, AS_OF);
    const byId = Object.fromEntries(results.map((r) => [r.itemId, r]));

    assert.equal(byId.oil.dailyVelocity, 2);
    assert.equal(byId.oil.daysOfStockLeft, 2);
    assert.equal(byId.oil.riskLevel, "critical");
    assert.match(byId.oil.message, /Cooking Oil \(5L\) may run out in about 2 day\(s\)/);

    assert.equal(byId.rice.dailyVelocity, 0.43);
    assert.equal(byId.rice.daysOfStockLeft, 32.7);
    assert.equal(byId.rice.riskLevel, "none");

    assert.equal(byId.milk.dailyVelocity, 0.43);
    assert.equal(byId.milk.daysOfStockLeft, 51.3);
    assert.equal(byId.milk.riskLevel, "none");

    assert.equal(byId.detergent.dailyVelocity, 0.57);
    assert.equal(byId.detergent.daysOfStockLeft, 52.5);
    assert.equal(byId.detergent.riskLevel, "none");
  });

  it("predictStockouts triggers warning on reorder-point breach when 7-day sales velocity is zero", () => {
    const [result] = predictStockouts(
      [{ id: "sugar", name: "Sugar (50kg Bag)", quantityOnHand: 3, reorderPoint: 5, sales: [] }],
      AS_OF
    );
    assert.equal(result.dailyVelocity, 0);
    assert.equal(result.daysOfStockLeft, null);
    assert.equal(result.riskLevel, "warning");
  });

  it("detectSlowPeriods flags Milk Cartons at 28.6% of baseline (71% drop) and does not flag steady/fast items", () => {
    const milkRes = detectSlowPeriods("Milk Cartons (Pack of 12)", milk, AS_OF);
    assert.equal(milkRes.recentTotal, 3);
    assert.equal(milkRes.baselineAverage, 10.5);
    assert.equal(milkRes.percentOfBaseline, 28.6);
    assert.equal(milkRes.isSlow, true);
    assert.match(milkRes.message, /71% below their usual pace/);

    const riceRes = detectSlowPeriods("Bag of Rice (50kg)", rice, AS_OF);
    assert.equal(riceRes.recentTotal, 3);
    assert.equal(riceRes.percentOfBaseline, 133.3);
    assert.equal(riceRes.isSlow, false);

    const oilRes = detectSlowPeriods("Cooking Oil (5L)", oil, AS_OF);
    assert.equal(oilRes.recentTotal, 14);
    assert.equal(oilRes.baselineAverage, 7);
    assert.equal(oilRes.percentOfBaseline, 200);
    assert.equal(oilRes.isSlow, false);

    const detRes = detectSlowPeriods("Detergent (1kg)", detergent, AS_OF);
    assert.equal(detRes.recentTotal, 4);
    assert.equal(detRes.baselineAverage, 3);
    assert.equal(detRes.percentOfBaseline, 133.3);
    assert.equal(detRes.isSlow, false);
  });

  it("detectAnomalousExpenses reproduces Transport spike (z = +56.39), cold-start Entry #4 (z = +2.18), and zero false alarms on Rent/Utilities", () => {
    const transportAmounts = [3234, 3212, 3540, 3655, 3071, 3694, 3656, 3622, 16500];
    const transportDays = [32, 28, 24, 20, 16, 12, 8, 4, 2];
    const rentDays = [30, 24, 18, 12, 6];
    const utilitiesAmounts = [4569, 4860, 4750, 4620, 4805, 4758];
    const utilitiesDays = [28, 23, 18, 13, 8, 3];

    const expenses: ExpenseForAnomaly[] = [
      ...transportDays.map((d, i) => ({ id: `t-${i + 1}`, category: "Transport", amount: transportAmounts[i], date: daysBefore(d) })),
      ...rentDays.map((d, i) => ({ id: `r-${i + 1}`, category: "Rent", amount: 45000, date: daysBefore(d) })),
      ...utilitiesDays.map((d, i) => ({ id: `u-${i + 1}`, category: "Utilities", amount: utilitiesAmounts[i], date: daysBefore(d) })),
    ];

    assert.equal(expenses.length, 20);

    const results = detectAnomalousExpenses(expenses);
    const byId = Object.fromEntries(results.map((r) => [r.expenseId, r]));

    // Entry #9: major spike (₦16,500)
    assert.equal(byId["t-9"].isAnomalous, true);
    assert.equal(byId["t-9"].categoryMean, 3460.5);
    assert.equal(byId["t-9"].categoryStdDev, 231.23);
    assert.equal(byId["t-9"].zScore, 56.39);
    assert.match(byId["t-9"].message, /4\.8× the usual amount/);

    // Entry #4: documented cold-start small-sample sensitivity (n = 3)
    assert.equal(byId["t-4"].isAnomalous, true);
    assert.equal(byId["t-4"].categoryMean, 3328.67);
    assert.equal(byId["t-4"].categoryStdDev, 149.7);
    assert.equal(byId["t-4"].zScore, 2.18);

    // Entries #5-#8: stable unflagged spending
    for (const id of ["t-5", "t-6", "t-7", "t-8"]) {
      assert.equal(byId[id].isAnomalous, false, `${id} should not be flagged`);
    }

    // Rent (#4-#5) & Utilities (#4-#6): zero false alarms
    for (const id of ["r-4", "r-5", "u-4", "u-5", "u-6"]) {
      assert.equal(byId[id].isAnomalous, false, `${id} should not be flagged`);
    }
  });
});

describe("Dynamic 5-language classifier (detectLanguage)", () => {
  it("detects Standard English, Nigerian Pidgin, Yoruba, Igbo, and Hausa", () => {
    assert.equal(detectLanguage("Which items are running low on stock this week?"), "english");
    assert.equal(detectLanguage("How market be this week? Wetin dey move pass?"), "pidgin");
    assert.equal(detectLanguage("Bawo ni ọja mi ṣe n lọ ni ọsẹ yii?"), "yoruba");
    assert.equal(detectLanguage("Kedu ka ahịa m dị n'izu a?"), "igbo");
    assert.equal(detectLanguage("Sannu, yaya kasuwanci da riba a wannan mako?"), "hausa");
  });
});
