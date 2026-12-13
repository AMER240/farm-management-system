-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('MILK', 'EGGS');

-- CreateEnum
CREATE TYPE "ProductionUnit" AS ENUM ('LITER', 'PIECE');

-- CreateTable
CREATE TABLE "ProductionRecord" (
    "id" UUID NOT NULL,
    "animalId" UUID NOT NULL,
    "productType" "ProductType" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit" "ProductionUnit" NOT NULL,
    "recordDate" DATE NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductionRecord_animalId_recordDate_idx" ON "ProductionRecord"("animalId", "recordDate");

-- CreateIndex
CREATE INDEX "ProductionRecord_recordDate_idx" ON "ProductionRecord"("recordDate");

-- AddForeignKey
ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- BE-04 business-rule constraints not expressible in the Prisma schema language
-- ---------------------------------------------------------------------------

ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_quantity_positive" CHECK ("quantity" > 0);
-- The unit is fixed by the product, so totals never mix units.
ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_unit_matches_product"
  CHECK (("productType" = 'MILK' AND "unit" = 'LITER') OR ("productType" = 'EGGS' AND "unit" = 'PIECE'));
-- Eggs are counted in whole pieces.
ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_eggs_whole"
  CHECK ("productType" <> 'EGGS' OR "quantity" = TRUNC("quantity"));
