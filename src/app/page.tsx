import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Raiz do sistema: envia o usuário logado para a primeira garagem da qual ele é membro.
 * Sem garagens, abre o cadastro de nova garagem. Sem sessão, vai para /login.
 */
export default async function HomePage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const membership = await prisma.garageMember.findFirst({
    where: { userId },
    orderBy: { joinedAt: "asc" },
    select: { garage: { select: { slug: true } } },
  });

  if (!membership) redirect("/nova-garagem");

  redirect(`/${membership.garage.slug}`);
}
