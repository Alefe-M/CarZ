-- Trilha de auditoria (E3.1). Registros são somente de inserção.

CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "garageId" TEXT,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "audit_logs_garageId_createdAt_idx" ON "audit_logs"("garageId", "createdAt");
CREATE INDEX "audit_logs_entity_entityId_idx" ON "audit_logs"("entity", "entityId");

-- Impede alteração ou remoção de registros de auditoria, mesmo pela aplicação.
CREATE OR REPLACE FUNCTION audit_logs_bloqueia_alteracao() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs é somente de inserção';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_sem_update
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_bloqueia_alteracao();
