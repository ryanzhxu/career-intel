-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CorridorRoute" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "corridorId" TEXT NOT NULL,
    "routeName" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "requirementsText" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "sourcePublishedAt" DATETIME,
    "effectiveFrom" DATETIME NOT NULL,
    "effectiveTo" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CorridorRoute_corridorId_fkey" FOREIGN KEY ("corridorId") REFERENCES "Corridor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_CorridorRoute" ("corridorId", "createdAt", "effectiveFrom", "effectiveTo", "id", "requirementsText", "routeName", "sourcePublishedAt", "sourceUrl", "summary", "updatedAt") SELECT "corridorId", "createdAt", "effectiveFrom", "effectiveTo", "id", "requirementsText", "routeName", "sourcePublishedAt", "sourceUrl", "summary", "updatedAt" FROM "CorridorRoute";
DROP TABLE "CorridorRoute";
ALTER TABLE "new_CorridorRoute" RENAME TO "CorridorRoute";
CREATE INDEX "CorridorRoute_corridorId_idx" ON "CorridorRoute"("corridorId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
