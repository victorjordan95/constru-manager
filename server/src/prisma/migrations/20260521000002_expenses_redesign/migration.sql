-- Add isRecurring column (default true = all existing are recurring)
ALTER TABLE "FixedExpense" ADD COLUMN "isRecurring" BOOLEAN NOT NULL DEFAULT true;

-- Add dueDate column for one-time expenses
ALTER TABLE "FixedExpense" ADD COLUMN "dueDate" TIMESTAMP(3);

-- Make dueDay optional (one-time expenses won't have it)
ALTER TABLE "FixedExpense" ALTER COLUMN "dueDay" DROP NOT NULL;
