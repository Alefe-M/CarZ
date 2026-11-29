/** Slugs usados por rotas fixas do Next. Uma garagem não pode usar estes endereços. */
export const RESERVED_GARAGE_SLUGS = ["login", "api", "nova-garagem", "garagens", "_next", "static"] as const;

export function isReservedGarageSlug(slug: string): boolean {
  return (RESERVED_GARAGE_SLUGS as readonly string[]).includes(slug);
}

/** Gera um slug a partir do nome: minúsculas, sem acentos, hífens no lugar de espaços. */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
