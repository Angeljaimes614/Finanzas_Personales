-- AlterTable: campos para guardar el FCM token del device del usuario.
ALTER TABLE "User"
  ADD COLUMN "pushToken" TEXT,
  ADD COLUMN "pushPlatform" TEXT,
  ADD COLUMN "pushTokenAt" TIMESTAMP(3);
