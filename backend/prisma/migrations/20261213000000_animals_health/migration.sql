-- CreateEnum
CREATE TYPE "AnimalType" AS ENUM ('COW', 'CHICKEN', 'SHEEP', 'GOAT');

-- CreateEnum
CREATE TYPE "AnimalGender" AS ENUM ('FEMALE', 'MALE');

-- CreateEnum
CREATE TYPE "AnimalStatus" AS ENUM ('ACTIVE', 'SICK', 'SOLD', 'DECEASED');

-- CreateTable
CREATE TABLE "Animal" (
    "id" UUID NOT NULL,
    "tagNumber" TEXT NOT NULL,
    "name" TEXT,
    "type" "AnimalType" NOT NULL,
    "birthDate" DATE NOT NULL,
    "gender" "AnimalGender" NOT NULL,
    "status" "AnimalStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Animal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthRecord" (
    "id" UUID NOT NULL,
    "animalId" UUID NOT NULL,
    "diagnosis" TEXT NOT NULL,
    "treatment" TEXT,
    "recordDate" DATE NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Animal_tagNumber_key" ON "Animal"("tagNumber");

-- CreateIndex
CREATE INDEX "Animal_type_idx" ON "Animal"("type");

-- CreateIndex
CREATE INDEX "Animal_status_idx" ON "Animal"("status");

-- CreateIndex
CREATE INDEX "HealthRecord_animalId_recordDate_idx" ON "HealthRecord"("animalId", "recordDate");

-- AddForeignKey
ALTER TABLE "HealthRecord" ADD CONSTRAINT "HealthRecord_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Business constraints (Prisma cannot express CHECK constraints)
ALTER TABLE "Animal" ADD CONSTRAINT "Animal_tagNumber_not_blank" CHECK (char_length(btrim("tagNumber")) > 0);
ALTER TABLE "HealthRecord" ADD CONSTRAINT "HealthRecord_diagnosis_not_blank" CHECK (char_length(btrim("diagnosis")) > 0);
