-- AlterTable
ALTER TABLE "product_locations" ADD COLUMN "sira" INTEGER NOT NULL DEFAULT 0;

-- Mevcut kayıtlara, sitede şu an görünen sıra (marka, ürün adı) ile başlangıç sırası verilir.
UPDATE "product_locations" AS pl
SET "sira" = sub.rn
FROM (
  SELECT pl2."productId", pl2."locationId",
         ROW_NUMBER() OVER (PARTITION BY pl2."locationId" ORDER BY p."marka", p."urunTr") AS rn
  FROM "product_locations" pl2
  JOIN "products" p ON p."id" = pl2."productId"
) AS sub
WHERE pl."productId" = sub."productId" AND pl."locationId" = sub."locationId";
