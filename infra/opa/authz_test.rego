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
