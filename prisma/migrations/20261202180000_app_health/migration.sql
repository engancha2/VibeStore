-- AlterTable
ALTER TABLE "App" ADD COLUMN     "healthCheckedAt" TIMESTAMP(3),
ADD COLUMN     "healthError" TEXT,
ADD COLUMN     "healthFailures" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "healthHidden" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ExternalLink" ADD COLUMN     "checkedAt" TIMESTAMP(3),
ADD COLUMN     "failures" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastError" TEXT;

