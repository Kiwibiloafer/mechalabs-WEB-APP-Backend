-- AlterTable
ALTER TABLE "users" ADD COLUMN     "agreedToTerms" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "agreedToTermsAt" TIMESTAMP(3);
