# Autorização por rota (ADR-0004, HU-08.3). O Envoy envia a requisição e as claims do JWT validado.
# Nega por padrão: só passa o que estiver listado nas regras abaixo. Cada rota lista seus papéis,
# sem herança (o admin não herda as rotas do gestor). A API confere de novo o papel gravado em
# `profiles` nas rotas marcadas com @Roles.
package envoy.authz

import rego.v1

default allow := false

# Claims do JWT, disponíveis pelo filtro jwt_authn do Envoy.
claims := input.attributes.metadataContext.filterMetadata["envoy.filters.http.jwt_authn"].payload

# Papéis do realm no Keycloak. Requisições sem token não têm papéis. A troca do claim é da HU-08.5.
roles contains role if {
	some role in claims.realm_access.roles
}

method := input.attributes.request.http.method

# Caminho sem query string.
path := split(input.attributes.request.http.path, "?")[0]

# Caminho separado em segmentos. Ex.: ["api", "v1", "admin", "companies"].
segments := [s | some s in split(path, "/"); s != ""]

# O Express casa rotas sem diferenciar maiúsculas e decodifica o caminho. Para que o OPA decida
# sobre o mesmo caminho que a API vai rotear, só caminhos canônicos passam: em minúsculas, sem
# percent-encoding e sem segmentos "." ou "..". As tabelas abaixo comparam segmentos exatos.
canonical_path if {
	path == lower(path)
	not contains(path, "%")
	not "." in segments
	not ".." in segments
}

has_sub if {
	is_string(claims.sub)
	claims.sub != ""
}

# Rotas públicas: abertas com ou sem token.
public_routes := {
	"GET": {["api", "v1", "health"], ["api", "v1", "search"]},
}

allow if {
	canonical_path
	segments in public_routes[method]
}

# Identidade (HU-08.2) e perfil (HU-08.1) do próprio usuário: basta um token válido, mesmo sem
# papel. O primeiro acesso a profiles/me cria o perfil, por isso não pode exigir papel.
own_identity_routes := {
	"GET": {["api", "v1", "auth", "me"], ["api", "v1", "profiles", "me"]},
}

allow if {
	canonical_path
	segments in own_identity_routes[method]
	has_sub
}

# Rotas com papel: método, caminho exato e papéis aceitos.
role_routes := {
	"POST": {["api", "v1", "companies", "claim"]: {"empresa", "consumidor"}},
}

allow if {
	canonical_path
	some role in role_routes[method][segments]
	role in roles
}

# Administração da plataforma: qualquer rota sob /api/v1/admin, só para platform_admin.
allow if {
	canonical_path
	count(segments) > 2
	array.slice(segments, 0, 3) == ["api", "v1", "admin"]
	"platform_admin" in roles
}
