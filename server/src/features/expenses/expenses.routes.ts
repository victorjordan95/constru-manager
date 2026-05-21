import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { authorize } from '../../middlewares/authorize';
import {
  handleListExpenses,
  handleGetExpense,
  handleCreateExpense,
  handleUpdateExpense,
  handleDeleteExpense,
} from './expenses.controller';

export const expensesRouter = Router();

expensesRouter.use(authenticate, authorize('ADMIN', 'FINANCE'));

expensesRouter.get('/', handleListExpenses);
expensesRouter.get('/:id', handleGetExpense);
expensesRouter.post('/', handleCreateExpense);
expensesRouter.put('/:id', handleUpdateExpense);
expensesRouter.delete('/:id', handleDeleteExpense);
