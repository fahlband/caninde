// Acesso às tabelas users e profiles. users.id e profiles.user_id são o sub do token (ADR-0002).
import { Inject, Injectable } from "@nestjs/common";
import type { Papel } from "@caninde/shared";
import { PrismaService } from "../../common/prisma.service.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";

export interface UserProfile {
  sub: string;
  email: string;
  papel: string;
  municipalityId: string | null;
}

export interface NewProfileData {
  sub: string;
  email: string;
  papel: Papel;
}

@Injectable()
export class ProfilesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaClient) {}

  async findBySub(sub: string): Promise<UserProfile | null> {
    return findProfile(this.prisma, sub);
  }

  // Cria usuário e perfil na mesma transação, sem alterar o que já existe. skipDuplicates gera
  // ON CONFLICT DO NOTHING, que espera a transação concorrente em vez de falhar: acessos
  // simultâneos do mesmo sub terminam com um só perfil. Devolve null quando o e-mail já pertence
  // a outro sub.
  async createIfAbsent({ sub, email, papel }: NewProfileData): Promise<UserProfile | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.user.createMany({ data: [{ id: sub, email }], skipDuplicates: true });
      const user = await tx.user.findUnique({ where: { id: sub }, select: { id: true } });
      if (!user) return null;
      await tx.profile.createMany({ data: [{ userId: sub, papel }], skipDuplicates: true });
      return findProfile(tx, sub);
    });
  }
}

async function findProfile(
  client: Prisma.TransactionClient,
  sub: string,
): Promise<UserProfile | null> {
  const profile = await client.profile.findUnique({
    where: { userId: sub },
    select: { papel: true, municipalityId: true, user: { select: { email: true } } },
  });
  if (!profile) return null;
  const { papel, municipalityId, user } = profile;
  return { sub, email: user.email, papel, municipalityId };
}
