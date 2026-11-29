import React from "react";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { DashboardShell } from "@/components/layout/DashboardShell";

export const dynamic = "force-dynamic";

/**
 * Layout de servidor da área logada.
 * - Sem sessão válida: redireciona para /login (antes de qualquer HTML da área logada).
 * - Slug que o usuário não pertence (inclusive inexistente): 404.
 */
export default async function DashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ garageSlug: string }>;
}) {
  const { garageSlug } = await params;
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const membership = await prisma.garageMember.findFirst({
    where: { userId, garage: { slug: garageSlug } },
    select: { id: true },
  });
  if (!membership) notFound();

  const usuario = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true },
  });

  return (
    <DashboardShell garageSlug={garageSlug} usuario={usuario ?? { name: "Usuário", email: "" }}>
      {children}
    </DashboardShell>
  );
}
