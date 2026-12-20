// Sobe o OPA com as políticas reais de infra/opa, na mesma versão do docker-compose.yml, e consulta
// a decisão com a entrada no formato que o Envoy envia (ADR-0004).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GenericContainer, Wait, type StartedTestContainer } from "testcontainers";

const RAIZ = resolve(process.cwd(), "../..");

// Papéis como o OPA os recebe hoje, em realm_access.roles. A HU-08.5 troca o claim, não os nomes.
export const PAPEIS = ["platform_admin", "gestor_prefeitura", "empresa", "consumidor"] as const;
export type PapelOpa = (typeof PAPEIS)[number];

export interface Opa {
  permite(metodo: string, caminho: string, papel?: PapelOpa): Promise<boolean>;
  // Papéis liberados para a rota. "sem login" entra na lista quando a rota é pública.
  quemPode(metodo: string, caminho: string): Promise<string[]>;
  parar(): Promise<void>;
}

function imagemDoCompose(): string {
  const compose = readFileSync(resolve(RAIZ, "docker-compose.yml"), "utf8");
  const imagem = /image:\s*(openpolicyagent\/opa:\S+)/.exec(compose)?.[1];
  if (!imagem) throw new Error("Imagem do OPA não encontrada no docker-compose.yml.");
  return imagem;
}

function entrada(metodo: string, caminho: string, papel?: PapelOpa): Record<string, unknown> {
  const request = { http: { method: metodo, path: caminho } };
  if (!papel) return { attributes: { request } };
  const payload = {
    sub: "4f1c2b9e-0000-4000-8000-000000000001",
    realm_access: { roles: [papel] },
  };
  const filterMetadata = { "envoy.filters.http.jwt_authn": { payload } };
  return { attributes: { request, metadataContext: { filterMetadata } } };
}

export async function iniciarOpa(): Promise<Opa> {
  const container: StartedTestContainer = await new GenericContainer(imagemDoCompose())
    .withCopyDirectoriesToContainer([{ source: resolve(RAIZ, "infra/opa"), target: "/policies" }])
    .withCommand(["run", "--server", "--addr=:8181", "/policies"])
    .withExposedPorts(8181)
    .withWaitStrategy(Wait.forHttp("/health", 8181))
    .start();
  const url = `http://${container.getHost()}:${container.getMappedPort(8181)}/v1/data/envoy/authz/allow`;

  const permite: Opa["permite"] = async (metodo, caminho, papel) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: entrada(metodo, caminho, papel) }),
    });
    const { result } = (await res.json()) as { result?: boolean };
    if (typeof result !== "boolean") throw new Error("O OPA não devolveu uma decisão.");
    return result;
  };

  return {
    permite,
    async quemPode(metodo, caminho) {
      const liberados: string[] = [];
      if (await permite(metodo, caminho)) liberados.push("sem login");
      for (const papel of PAPEIS) {
        if (await permite(metodo, caminho, papel)) liberados.push(papel);
      }
      return liberados;
    },
    async parar() {
      await container.stop();
    },
  };
}
