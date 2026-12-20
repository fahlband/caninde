# Testes das regras de autorização. Execute com: opa test infra/opa -v
package envoy.authz_test

import rego.v1

import data.envoy.authz

request(method, path, roles) := {"attributes": {
	"request": {"http": {"method": method, "path": path}},
	"metadataContext": {"filterMetadata": {"envoy.filters.http.jwt_authn": {"payload": {"realm_access": {"roles": roles}}}}},
}}

test_health_publico if {
	authz.allow with input as request("GET", "/api/v1/health", [])
}

test_busca_publica_sem_token if {
	authz.allow with input as request("GET", "/api/v1/search?q=barbearia", [])
}

test_admin_com_papel_platform_admin if {
	authz.allow with input as request("GET", "/api/v1/admin/companies", ["platform_admin"])
}

test_admin_negado_para_empresa if {
	not authz.allow with input as request("GET", "/api/v1/admin/companies", ["empresa"])
}

test_rota_autenticada_para_empresa if {
	authz.allow with input as request("POST", "/api/v1/companies/claim", ["empresa"])
}

test_rota_protegida_sem_papel_negada if {
	not authz.allow with input as request("POST", "/api/v1/companies/claim", [])
}

request_sem_token(method, path) := {"attributes": {"request": {"http": {"method": method, "path": path}}}}

request_com_sub(method, path, sub) := {"attributes": {
	"request": {"http": {"method": method, "path": path}},
	"metadataContext": {"filterMetadata": {"envoy.filters.http.jwt_authn": {"payload": {"sub": sub}}}},
}}

test_auth_me_com_token_sem_papel if {
	authz.allow with input as request_com_sub("GET", "/api/v1/auth/me", "4f1c2b9e-0000-4000-8000-000000000001")
}

test_auth_me_sem_token_negado if {
	not authz.allow with input as request_sem_token("GET", "/api/v1/auth/me")
}

test_auth_me_token_sem_sub_negado if {
	not authz.allow with input as request("GET", "/api/v1/auth/me", [])
}

test_auth_me_so_leitura if {
	not authz.allow with input as request_com_sub("POST", "/api/v1/auth/me", "4f1c2b9e-0000-4000-8000-000000000001")
}

test_profiles_me_com_token_sem_papel if {
	authz.allow with input as request_com_sub("GET", "/api/v1/profiles/me", "4f1c2b9e-0000-4000-8000-000000000001")
}

test_profiles_me_sem_token_negado if {
	not authz.allow with input as request_sem_token("GET", "/api/v1/profiles/me")
}

test_profiles_me_token_sem_sub_negado if {
	not authz.allow with input as request("GET", "/api/v1/profiles/me", [])
}

test_profiles_me_so_leitura if {
	not authz.allow with input as request_com_sub("POST", "/api/v1/profiles/me", "4f1c2b9e-0000-4000-8000-000000000001")
}

# HU-08.3: tabela explícita de rotas, negação por padrão e caminhos disfarçados.

test_admin_negado_para_gestor if {
	not authz.allow with input as request("GET", "/api/v1/admin/companies", ["gestor_prefeitura"])
}

test_admin_negado_sem_token if {
	not authz.allow with input as request_sem_token("GET", "/api/v1/admin/companies")
}

test_admin_raiz_negado if {
	not authz.allow with input as request("GET", "/api/v1/admin", ["consumidor"])
}

test_admin_em_maiusculas_negado if {
	not authz.allow with input as request("GET", "/api/v1/ADMIN/companies", ["consumidor"])
	not authz.allow with input as request("GET", "/api/v1/Admin/companies", ["empresa"])
}

test_admin_com_percent_encoding_negado if {
	not authz.allow with input as request("GET", "/api/v1/%61dmin/companies", ["gestor_prefeitura"])
}

test_caminho_com_ponto_ponto_negado if {
	not authz.allow with input as request("GET", "/api/v1/search/../admin/companies", ["consumidor"])
}

test_reivindicar_para_consumidor if {
	authz.allow with input as request("POST", "/api/v1/companies/claim", ["consumidor"])
}

test_reivindicar_negado_para_gestor if {
	not authz.allow with input as request("POST", "/api/v1/companies/claim", ["gestor_prefeitura"])
}

test_reivindicar_negado_para_admin if {
	not authz.allow with input as request("POST", "/api/v1/companies/claim", ["platform_admin"])
}

test_reivindicar_negado_sem_token if {
	not authz.allow with input as request_sem_token("POST", "/api/v1/companies/claim")
}

test_reivindicar_so_post if {
	not authz.allow with input as request("DELETE", "/api/v1/companies/claim", ["empresa"])
}

test_rota_nao_listada_negada_para_todos if {
	not authz.allow with input as request_sem_token("GET", "/api/v1/rota-nao-listada")
	every role in ["platform_admin", "gestor_prefeitura", "empresa", "consumidor"] {
		not authz.allow with input as request("GET", "/api/v1/rota-nao-listada", [role])
	}
}

test_busca_publica_com_papel if {
	authz.allow with input as request("GET", "/api/v1/search?q=dentista", ["gestor_prefeitura"])
}

test_busca_so_leitura if {
	not authz.allow with input as request("POST", "/api/v1/search", ["consumidor"])
}

test_busca_com_percent_encoding_na_query if {
	authz.allow with input as request_sem_token("GET", "/api/v1/search?q=s%C3%A3o")
}

# Município (HU-08.4): leitura só para gestor e admin da plataforma, sem herança entre papéis.
municipio := "/api/v1/municipalities/4f1c2b9e-0000-4000-8000-000000000009"

test_municipio_para_gestor if {
	authz.allow with input as request("GET", municipio, ["gestor_prefeitura"])
}

test_municipio_para_admin if {
	authz.allow with input as request("GET", municipio, ["platform_admin"])
}

test_municipio_negado_para_empresa_e_consumidor if {
	every role in ["empresa", "consumidor"] {
		not authz.allow with input as request("GET", municipio, [role])
	}
}

test_municipio_negado_sem_token if {
	not authz.allow with input as request_sem_token("GET", municipio)
}

test_municipio_so_leitura if {
	every method in ["POST", "PUT", "PATCH", "DELETE"] {
		every role in ["platform_admin", "gestor_prefeitura"] {
			not authz.allow with input as request(method, municipio, [role])
		}
	}
}

test_municipio_id_em_maiusculas_negado if {
	not authz.allow with input as request(
		"GET",
		"/api/v1/municipalities/4F1C2B9E-0000-4000-8000-000000000009",
		["gestor_prefeitura"],
	)
}

test_municipio_id_que_nao_e_uuid_negado if {
	not authz.allow with input as request("GET", "/api/v1/municipalities/nao-e-uuid", ["platform_admin"])
}

test_municipio_sem_id_e_com_subcaminho_negados if {
	not authz.allow with input as request("GET", "/api/v1/municipalities", ["platform_admin"])
	not authz.allow with input as request("GET", concat("", [municipio, "/companies"]), ["platform_admin"])
}

test_municipio_com_query_string if {
	authz.allow with input as request("GET", concat("", [municipio, "?municipality_id=x"]), ["gestor_prefeitura"])
}
