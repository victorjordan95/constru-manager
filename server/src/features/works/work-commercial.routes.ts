import { Router, Request, RequestHandler } from 'express'
import { z } from 'zod'
import { authorize } from '../../middlewares/authorize'
import { AuthenticatedRequest } from '../auth/auth.types'
import * as service from './work-commercial.service'

const identity = (req: Request) => {
  const user = (req as AuthenticatedRequest).user
  if (!user.organizationId) service.commercialError('NO_ORGANIZATION', 403)
  return { org: user.organizationId, actor: user.userId }
}
const param = (req: Request, name: string) => String(req.params[name])
function parse<T extends z.ZodType>(schema: T, req: Request): z.infer<T> {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) service.commercialError('VALIDATION_ERROR')
  return parsed.data
}
const handle = (fn: (req: Request) => Promise<unknown>, status = 200): RequestHandler => async (req, res, next) => {
  try { res.status(status).json(await fn(req)) } catch (error) { next(error) }
}
export const commercialRouter = Router()
commercialRouter.get('/linkable-sales', authorize('ADMIN', 'SALES'), handle(req => service.listLinkableSales(identity(req).org)))
commercialRouter.get('/:id/costs', authorize('ADMIN', 'SALES', 'FINANCE'), handle(req => service.getCosts(param(req, 'id'), identity(req).org)))
commercialRouter.post('/:id/budget', authorize('ADMIN', 'SALES'), handle(req => service.addBudget(param(req, 'id'), identity(req).org, identity(req).actor, parse(service.budgetInput, req)), 201))
commercialRouter.post('/:id/budget/revisions', authorize('ADMIN', 'SALES'), handle(req => service.createBudgetRevision(param(req, 'id'), identity(req).org, identity(req).actor, parse(service.budgetRevisionInput, req)), 201))
commercialRouter.delete('/:id/budget/:lineId', authorize('ADMIN', 'SALES'), handle(req => service.removeBudget(param(req, 'id'), param(req, 'lineId'), identity(req).org, identity(req).actor)))
commercialRouter.post('/:id/costs', authorize('ADMIN', 'SALES', 'FINANCE'), handle(req => service.addCost(param(req, 'id'), identity(req).org, identity(req).actor, parse(service.costInput, req)), 201))
commercialRouter.patch('/:id/costs/:costId/receipt', authorize('ADMIN', 'SALES'), handle(req => service.linkCostReceipt(param(req, 'id'), param(req, 'costId'), identity(req).org, identity(req).actor, parse(service.receiptLinkInput, req).receiptFileId)))
commercialRouter.post('/:id/costs/:costId/payments', authorize('ADMIN', 'FINANCE'), handle(req => service.addCostPayment(param(req, 'id'), param(req, 'costId'), identity(req).org, identity(req).actor, parse(service.paymentInput, req)), 201))
commercialRouter.delete('/:id/costs/:costId/payments/:paymentId', authorize('ADMIN', 'FINANCE'), handle(req => service.removeCostPayment(param(req, 'id'), param(req, 'costId'), param(req, 'paymentId'), identity(req).org, identity(req).actor)))
for (const action of ['pay', 'cancel'] as const) commercialRouter.post(`/:id/costs/:costId/${action}`, authorize('ADMIN', 'FINANCE'), handle(req => service.changeCost(param(req, 'id'), param(req, 'costId'), identity(req).org, identity(req).actor, action)))
commercialRouter.get('/:id/closing-check', authorize('ADMIN', 'SALES', 'FINANCE'), handle(req => service.getClosingCheck(param(req, 'id'), identity(req).org)))
commercialRouter.get('/:id/financial-closures', authorize('ADMIN', 'SALES', 'FINANCE'), handle(req => service.listFinancialClosures(param(req, 'id'), identity(req).org)))
commercialRouter.post('/:id/financial-closures', authorize('ADMIN', 'FINANCE'), handle(req => service.createFinancialClosure(param(req, 'id'), identity(req).org, identity(req).actor, parse(service.financialClosureInput, req)), 201))
commercialRouter.post('/:id/financial-closures/reopen', authorize('ADMIN', 'FINANCE'), handle(req => service.reopenFinancialClosure(param(req, 'id'), identity(req).org, identity(req).actor)))
commercialRouter.post('/:id/link-sale', authorize('ADMIN', 'SALES'), handle(req => service.linkWorkSale(param(req, 'id'), identity(req).org, identity(req).actor, parse(service.linkSaleInput, req))))
commercialRouter.get('/:id/change-orders', authorize('ADMIN', 'SALES', 'FINANCE'), handle(req => service.listChangeOrders(param(req, 'id'), identity(req).org)))
commercialRouter.post('/:id/change-orders', authorize('ADMIN', 'SALES'), handle(req => service.addChangeOrder(param(req, 'id'), identity(req).org, identity(req).actor, parse(service.changeInput, req)), 201))
commercialRouter.post('/:id/change-orders/:orderId/share', authorize('ADMIN', 'SALES'), handle(req => service.shareChangeOrder(param(req, 'id'), param(req, 'orderId'), identity(req).org, identity(req).actor)))
commercialRouter.post('/:id/change-orders/:orderId/cancel', authorize('ADMIN', 'SALES'), handle(req => service.cancelChangeOrder(param(req, 'id'), param(req, 'orderId'), identity(req).org, identity(req).actor)))
export const getPublicOrder = handle(req => service.getPublicChangeOrder(param(req, 'token')))
export const decidePublicOrder = handle(req => service.decideChangeOrder(param(req, 'token'), parse(service.decisionInput, req)))
