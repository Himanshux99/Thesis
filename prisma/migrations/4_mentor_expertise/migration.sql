-- CreateTable
CREATE TABLE "_expertise" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_expertise_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_expertise_B_index" ON "_expertise"("B");

-- AddForeignKey
ALTER TABLE "_expertise" ADD CONSTRAINT "_expertise_A_fkey" FOREIGN KEY ("A") REFERENCES "Domain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_expertise" ADD CONSTRAINT "_expertise_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

