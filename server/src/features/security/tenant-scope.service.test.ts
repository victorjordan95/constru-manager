import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { updateClause } from '../clauses/clauses.service';
import { updateProduct } from '../products/products.service';
import { updateQuoteName, updateStatus, shareQuote } from '../quotes/quotes.service';
import { payExpenseLog, payInstallment } from '../finance/finance.service';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('tenant-scoped mutations', () => {
  it('includes organizationId in the final product update', async () => {
    jest.spyOn(prisma.product, 'findFirst').mockResolvedValue({
      id: 'product-1',
      basePrice: 1000,
      markupPercent: new Prisma.Decimal(10),
    } as never);
    const update = jest.spyOn(prisma.product, 'update').mockResolvedValue({ id: 'product-1' } as never);

    await updateProduct('product-1', 'org-1', { name: 'Updated' });

    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'product-1', organizationId: 'org-1', isActive: true },
    }));
  });

  it('includes organizationId in the final clause update', async () => {
    jest.spyOn(prisma.clause, 'findFirst').mockResolvedValue({ id: 'clause-1' } as never);
    const update = jest.spyOn(prisma.clause, 'update').mockResolvedValue({ id: 'clause-1' } as never);

    await updateClause('clause-1', 'org-1', { title: 'Updated' });

    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'clause-1', organizationId: 'org-1' },
    }));
  });

  it('includes organizationId in quote status and name updates', async () => {
    jest.spyOn(prisma.quote, 'findFirst').mockResolvedValue({ id: 'quote-1' } as never);
    const update = jest.spyOn(prisma.quote, 'update').mockResolvedValue({ id: 'quote-1' } as never);
    jest.spyOn(prisma, '$queryRaw').mockResolvedValue([{ id: 'quote-1' }] as never);
    jest.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma)) as never);

    await updateQuoteName('quote-1', 'org-1', { name: 'Updated' });
    await updateStatus('quote-1', 'org-1', { status: 'REJECTED' });

    expect(update).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { id: 'quote-1', organizationId: 'org-1' },
    }));
    expect(update).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { id: 'quote-1', organizationId: 'org-1' },
    }));
  });

  it('includes organizationId when generating a quote public token', async () => {
    jest.spyOn(prisma.quote, 'findFirst').mockResolvedValue({
      id: 'quote-1',
      publicToken: null,
      status: 'PENDING_REVIEW',
      quoteNumber: 1,
      name: null,
      serviceType: null,
      cashDiscountPercent: 5,
      maxInstallments: 3,
      validUntil: null,
      createdAt: new Date(),
      customClausesText: null,
      client: { name: 'Client' },
      organization: { name: 'Org', logoUrl: null, address: null, email: null, phone: null },
      selectedClauses: [],
      activeVersion: {
        id: 'version-1',
        version: 1,
        subtotal: 1000,
        laborCost: 0,
        discount: 0,
        total: 1000,
        createdAt: new Date(),
        items: [],
        sections: [],
      },
    } as never);
    const update = jest.spyOn(prisma.quote, 'update').mockResolvedValue({ id: 'quote-1' } as never);
    jest.spyOn(prisma, '$queryRaw').mockResolvedValue([{ id: 'quote-1' }] as never);
    jest.spyOn(prisma.quotePublicLink, 'findFirst').mockResolvedValue(null as never);
    jest.spyOn(prisma.quotePublicLink, 'updateMany').mockResolvedValue({ count: 0 } as never);
    jest.spyOn(prisma.quotePublicLink, 'create').mockResolvedValue({ id: 'link-1' } as never);
    jest.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma)) as never);

    await shareQuote('quote-1', 'org-1');

    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'quote-1', organizationId: 'org-1' },
    }));
  });

  it('scopes installment payment mutation through the owning organization', async () => {
    jest.spyOn(prisma.installment, 'findFirst')
      .mockResolvedValueOnce({
        id: 'installment-1',
        amount: 500,
        paidAmount: 0,
        status: 'PENDING',
        sale: { id: 'sale-1', total: 500, paidAmount: 0, quote: { client: { name: 'Client' } } },
      } as never)
      .mockResolvedValueOnce({ id: 'installment-1', status: 'PAID' } as never);
    const update = jest.fn().mockResolvedValue({ id: 'installment-1', amount: 500, paidAmount: 500, dueDate: new Date(), paidAt: new Date() });
    const create = jest.fn().mockResolvedValue({ id: 'payment-1', saleId: 'sale-1', installmentId: 'installment-1', amount: 500, paidAt: new Date(), method: null, note: null });
    const saleUpdate = jest.fn().mockResolvedValue({ id: 'sale-1', total: 500, paidAmount: 500 });
    jest.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: any) => Promise<unknown>) => callback({
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'installment-1' }]),
      installment: { findFirst: jest.fn().mockResolvedValue({ id: 'installment-1', amount: 500, paidAmount: 0, dueDate: new Date(), paidAt: null, sale: { id: 'sale-1', total: 500, paidAmount: 0, quote: { client: { name: 'Client' } } } }), update },
      salePayment: { findUnique: jest.fn().mockResolvedValue(null), create },
      cashTransaction: { create },
      sale: { update: saleUpdate },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    })) as never);

    await payInstallment('installment-1', 'org-1');

    expect(prisma.installment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'installment-1', sale: { quote: { organizationId: 'org-1' } } },
    }));
  });

  it('scopes expense log payment mutation through the owning organization', async () => {
    jest.spyOn(prisma.expenseLog, 'findFirst')
      .mockResolvedValueOnce({
        id: 'log-1',
        status: 'PENDING',
        expense: { name: 'Rent', amount: 800, category: 'FIXED' },
      } as never)
      .mockResolvedValueOnce({ id: 'log-1', status: 'PAID' } as never);
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const create = jest.fn().mockResolvedValue({});
    jest.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: any) => Promise<unknown>) => callback({
      expenseLog: { updateMany },
      cashTransaction: { create },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    })) as never);

    await payExpenseLog('log-1', 'org-1');

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'log-1', expense: { organizationId: 'org-1' } }),
    }));
  });
});
