-- AlterTable
ALTER TABLE "App" ADD COLUMN     "priceNote" TEXT,
ADD COLUMN     "pricingModel" TEXT NOT NULL DEFAULT 'free';


-- Las apps que ya cobraban en la tienda pasan a «pago único»
UPDATE "App" SET "pricingModel" = 'paid' WHERE "priceCents" > 0;
