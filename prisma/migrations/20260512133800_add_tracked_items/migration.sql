-- CreateEnum
CREATE TYPE "TrackedItemKind" AS ENUM ('INSTALLMENT_PURCHASE', 'LOAN', 'SAVINGS_GOAL', 'SUBSCRIPTION');

-- CreateEnum
CREATE TYPE "TrackedItemStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "TrackedItem" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "TrackedItemKind" NOT NULL DEFAULT 'INSTALLMENT_PURCHASE',
    "totalAmount" DECIMAL(14,2),
    "paidAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "installmentAmount" DECIMAL(14,2),
    "totalInstallments" INTEGER,
    "paidInstallments" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" "TrackedItemStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrackedItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackedItemEvent" (
    "id" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "installmentNo" INTEGER,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rawMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrackedItemEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TrackedItem_userId_status_idx" ON "TrackedItem"("userId", "status");

-- CreateIndex
CREATE INDEX "TrackedItemEvent_itemId_occurredAt_idx" ON "TrackedItemEvent"("itemId", "occurredAt");

-- AddForeignKey
ALTER TABLE "TrackedItem" ADD CONSTRAINT "TrackedItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackedItemEvent" ADD CONSTRAINT "TrackedItemEvent_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "TrackedItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
