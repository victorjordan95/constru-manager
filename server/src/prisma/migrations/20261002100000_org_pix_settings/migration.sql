CREATE TYPE "PixKeyType" AS ENUM ('CPF', 'CNPJ', 'EMAIL', 'PHONE', 'EVP');
ALTER TABLE "Organization"
  ADD COLUMN "pixKeyType" "PixKeyType",
  ADD COLUMN "pixKey" TEXT,
  ADD COLUMN "pixMerchantName" TEXT,
  ADD COLUMN "pixMerchantCity" TEXT;
