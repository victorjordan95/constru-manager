import { getInstallmentStatus, getUpcomingInstallments } from './finance.service';
import { prisma } from '../../lib/prisma';

afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

describe('installment calendar-day status', () => {
  const dueDate = new Date('2026-09-05T00:00:00.000Z');

  it('remains pending throughout its UTC due date, like work deadlines', () => {
    expect(getInstallmentStatus(10000, 3000, dueDate, new Date('2026-09-05T23:59:59Z'))).toBe('PENDING');
  });

  it('becomes overdue on the next day', () => {
    expect(getInstallmentStatus(10000, 3000, dueDate, new Date('2026-09-06T00:00:00Z'))).toBe('OVERDUE');
  });

  it('keeps fully paid installments paid after their due date', () => {
    expect(getInstallmentStatus(10000, 10000, dueDate, new Date('2026-09-06T00:00:00Z'))).toBe('PAID');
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
