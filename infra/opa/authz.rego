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

# Rotas com papel: método, caminho e papéis aceitos. O segmento "{uuid}" casa com um UUID em
# minúsculas (o caminho canônico já exige minúsculas); os demais segmentos são exatos.
role_routes := {
	"GET": {["api", "v1", "municipalities", "{uuid}"]: {"gestor_prefeitura", "platform_admin"}},
	"POST": {["api", "v1", "companies", "claim"]: {"empresa", "consumidor"}},
}

uuid_pattern := `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`

segment_matches(pattern, segment) if pattern == segment

segment_matches("{uuid}", segment) if regex.match(uuid_pattern, segment)

route_matches(pattern, segs) if {
	count(pattern) == count(segs)
	every i, expected in pattern {
		segment_matches(expected, segs[i])
	}
}

allow if {
	canonical_path
	some pattern, accepted in role_routes[method]
	route_matches(pattern, segments)
	some role in accepted
	role in roles
}

# Administração da plataforma: qualquer rota sob /api/v1/admin, só para platform_admin.
allow if {
	canonical_path
	count(segments) > 2
	array.slice(segments, 0, 3) == ["api", "v1", "admin"]
	"platform_admin" in roles
}
