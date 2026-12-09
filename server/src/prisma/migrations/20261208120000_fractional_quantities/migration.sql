-- Quantities with up to 3 decimal places (e.g. 12.5 m²). Every existing integer
-- converts exactly to double precision, so no data changes.
ALTER TABLE "QuoteItem" ALTER COLUMN "quantity" SET DATA TYPE DOUBLE PRECISION;
ALTER TABLE "KitItem" ALTER COLUMN "quantity" SET DATA TYPE DOUBLE PRECISION;
ALTER TABLE "StockMovement" ALTER COLUMN "quantity" SET DATA TYPE DOUBLE PRECISION;
ALTER TABLE "Product" ALTER COLUMN "stockQty" SET DATA TYPE DOUBLE PRECISION;
