import {
  calculateConversionRate,
  calculateQualificationRate,
  calculateLostRate,
  calculateCPL,
  calculateCPA,
  calculateROI,
  calculateAverageSalesCycle,
  calculatePeriodChange,
} from '../../src/utils/kpiFormulas';

describe('Unit Tests: KPI Formula Calculations (Section 6)', () => {
  test('Conversion Rate = Won leads ÷ Total leads × 100 (handles divide-by-zero)', () => {
    expect(calculateConversionRate(15, 60)).toBe(25);
    expect(calculateConversionRate(1, 3)).toBe(33.33);
    expect(calculateConversionRate(0, 50)).toBe(0);
    expect(calculateConversionRate(10, 0)).toBe(0);
  });

  test('Qualification Rate = Qualified leads ÷ Total leads × 100 (handles divide-by-zero)', () => {
    expect(calculateQualificationRate(30, 50)).toBe(60);
    expect(calculateQualificationRate(0, 0)).toBe(0);
  });

  test('Lost Rate = Lost leads ÷ Total leads × 100', () => {
    expect(calculateLostRate(5, 25)).toBe(20);
    expect(calculateLostRate(5, 0)).toBe(0);
  });

  test('Cost per Lead (CPL) = Total spend ÷ Total leads', () => {
    expect(calculateCPL(1500, 30)).toBe(50);
    expect(calculateCPL(1000, 0)).toBe(0);
  });

  test('Cost per Acquisition (CPA) = Total spend ÷ Won leads', () => {
    expect(calculateCPA(1500, 5)).toBe(300);
    expect(calculateCPA(1500, 0)).toBe(0);
  });

  test('ROI = (Revenue won − Spend) ÷ Spend × 100', () => {
    expect(calculateROI(4500, 1500)).toBe(200);
    expect(calculateROI(1000, 2000)).toBe(-50);
    expect(calculateROI(5000, 0)).toBe(0);
  });

  test('Average Sales Cycle = Average days from lead creation to Won', () => {
    expect(calculateAverageSalesCycle([10, 14, 18])).toBe(14);
    expect(calculateAverageSalesCycle([])).toBe(0);
  });

  test('Period-over-period change = (Current − Previous) ÷ Previous × 100', () => {
    expect(calculatePeriodChange(120, 100)).toBe(20);
    expect(calculatePeriodChange(80, 100)).toBe(-20);
    expect(calculatePeriodChange(50, 0)).toBe(100);
    expect(calculatePeriodChange(0, 0)).toBe(0);
  });
});
