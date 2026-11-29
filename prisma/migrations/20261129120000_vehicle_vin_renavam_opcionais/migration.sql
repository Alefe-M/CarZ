-- Veículos de troca podem ser cadastrados sem chassi (VIN) ou RENAVAM.
-- Valores fictícios deixam de ser gravados; ausência é representada por NULL.
ALTER TABLE "vehicles" ALTER COLUMN "vin" DROP NOT NULL;
ALTER TABLE "vehicles" ALTER COLUMN "renavam" DROP NOT NULL;
