-- CreateEnum
CREATE TYPE "MessageSource" AS ENUM ('TEXT', 'AUDIO', 'IMAGE', 'MIXED');

-- AlterTable
ALTER TABLE "Debt" ADD COLUMN     "source" "MessageSource" NOT NULL DEFAULT 'TEXT';

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "merchant" TEXT,
ADD COLUMN     "source" "MessageSource" NOT NULL DEFAULT 'TEXT';
