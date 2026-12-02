-- CreateTable
CREATE TABLE "stats_counters" (
    "day" VARCHAR(10) NOT NULL,
    "field" VARCHAR(160) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "stats_counters_pkey" PRIMARY KEY ("day","field")
);
