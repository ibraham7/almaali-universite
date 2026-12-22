-- القرار الملغى قبل موعده يبقى ظاهراً في السجل بدل حذفه.
ALTER TABLE "HrDecision" ADD COLUMN "cancelledAt" TIMESTAMP(3), ADD COLUMN "cancelledByName" TEXT;
