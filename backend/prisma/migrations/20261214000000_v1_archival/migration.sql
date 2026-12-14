-- BE-10: archive (soft delete) lifecycle for Field, CropType, InventoryItem and HealthRecord.
-- archivedAt IS NULL means active. Archived rows keep every relation (plantings, harvests,
-- stock movements, animals), so history stays readable.

-- AlterTable
ALTER TABLE "CropType" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Field" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "HealthRecord" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "InventoryItem" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "CropType_archivedAt_idx" ON "CropType"("archivedAt");

-- CreateIndex
CREATE INDEX "Field_archivedAt_idx" ON "Field"("archivedAt");

-- CreateIndex
CREATE INDEX "InventoryItem_archivedAt_idx" ON "InventoryItem"("archivedAt");
