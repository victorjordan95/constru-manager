import { getInstallmentStatus, getUpcomingInstallments } from './finance.service';
import { prisma } from '../../lib/prisma';

afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

describe('installment calendar-day status', () => {
  const dueDate = new Date('2026-09-05T00:00:00.000Z');

  it('remains pending until the due date ends in Brasília', () => {
    // 23:59 on Sep 5 in Brasília is already Sep 6 in UTC.
    expect(getInstallmentStatus(10000, 3000, dueDate, new Date('2026-09-06T02:59:59Z'))).toBe('PENDING');
  });

  it('becomes overdue at midnight of the next day in Brasília', () => {
    expect(getInstallmentStatus(10000, 3000, dueDate, new Date('2026-09-06T03:00:00Z'))).toBe('OVERDUE');
  });

  it('keeps fully paid installments paid after their due date', () => {
    expect(getInstallmentStatus(10000, 10000, dueDate, new Date('2026-09-06T00:00:00Z'))).toBe('PAID');
  });

  it('uses the Brasília day for the upcoming window late in the evening', async () => {
    jest.useFakeTimers().setSystemTime(Date.parse('2026-09-06T01:00:00Z'));
    const findMany = jest.spyOn(prisma.installment, 'findMany').mockResolvedValue([]);
    await getUpcomingInstallments('org');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ dueDate: { gte: dueDate, lte: new Date('2026-09-20T00:00:00Z') } }),
    }));
  });

  it('includes installments due today in the upcoming query', async () => {
    jest.useFakeTimers().setSystemTime(Date.parse('2026-09-05T12:00:00Z'));
    const findMany = jest.spyOn(prisma.installment, 'findMany').mockResolvedValue([]);
    await getUpcomingInstallments('org');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ dueDate: { gte: dueDate, lte: new Date('2026-09-20T00:00:00Z') } }),
    }));
  });
});
