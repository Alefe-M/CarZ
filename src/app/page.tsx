import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Raiz do sistema: envia o usuário logado para a primeira garagem da qual ele é membro.
 * Sem sessão, vai para /login.
 */
export default async function HomePage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const membership = await prisma.garageMember.findFirst({
    where: { userId },
    orderBy: { joinedAt: "asc" },
    select: { garage: { select: { slug: true } } },
  });

  if (!membership) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-100">
        <p>Você ainda não possui garagens cadastradas. Fale com o administrador.</p>
      </main>
    );
  }

  redirect(`/${membership.garage.slug}`);
}
