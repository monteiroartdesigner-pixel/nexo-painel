"""Testes automáticos do NEXO System e do NEXO Prospect.

Abrem as duas páginas num navegador de verdade (Microsoft Edge sem janela, via Playwright),
com o Supabase FALSO: nenhuma chamada sai para a internet, nenhum login ou senha real é usado
e todos os dados abaixo são inventados.

Rodar (da pasta painel):
    testes/.venv/Scripts/python.exe -m unittest discover -s testes -v
Instalar do zero:
    uv venv --python 3.11 testes/.venv
    uv pip install --python testes/.venv/Scripts/python.exe playwright
"""
import datetime
import functools
import http.server
import json
import os
import pathlib
import re
import threading
import time
import unittest
import urllib.parse

from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parents[1]
SUPA = "https://rtjcvvjmmljizkjnztlb.supabase.co"
CHAVE_SESSAO = "sb-rtjcvvjmmljizkjnztlb-auth-token"
LINK_RUIM = "javascript:alert(document.domain)"

AG_ONCA, AG_PROSP = "00000000-0000-4000-a000-00000000f101", "00000000-0000-4000-a000-00000000f201"


# ---------------------------------------------------------------- dados inventados
# ---------------- Master de clientes (assets/master-clientes.js): tudo inventado
MC_CLIENTES = []   # cada teste do Master de clientes enche com mc_exemplo()
MC_ENVIOS = []     # nexo_master_sdr_envios: empresas com o WhatsApp configurado


def mc_envio(i, nome, liberado=False, modo="autonomo", numero="5541900000001", ativo=True, excluida=False, provedor="ycloud"):
    return {"empresa_id": i, "nome": nome, "excluida": excluida, "ativo": ativo, "modo": modo, "provedor": provedor, "numero": numero,
            "envio_liberado": liberado, "envio_liberado_em": "2026-11-25T21:00:00Z" if liberado else None}


MC_PLANOS = [
    {"chave": "interno", "nome": "Interno", "preco_centavos": 0, "dias_teste": 0, "ativo": True},
    {"chave": "inicial", "nome": "Inicial", "preco_centavos": 20000, "preco_anual_centavos": 200000, "dias_teste": 3, "ativo": True},
    {"chave": "profissional", "nome": "Profissional", "preco_centavos": 40000, "preco_anual_centavos": 400000, "dias_teste": 3, "ativo": True},
    {"chave": "completo", "nome": "Completo", "preco_centavos": 80000, "preco_anual_centavos": None, "dias_teste": 3, "ativo": True}]


def mc_dia(n):
    """Meio-dia de daqui a n dias (horário de Brasília)."""
    hoje = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).date()
    return f"{hoje + datetime.timedelta(days=n)}T15:00:00+00:00"


def mc_cli(i, nome, sit, logins=None, convites=None, faturas=None, **extra):
    if sit is None:
        situacao = {"tem_assinatura": False, "acesso": "total", "status": None, "plano": None}
    else:
        situacao = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "plano": "profissional", "plano_nome": "Profissional",
                    "preco_centavos": 40000, "periodo_ate": None, "teste_ate": None, "carencia_dias": 5, "liberado": False,
                    "bloqueado_nexo": False, "bloqueado_em": None, "era_vitalicio": False, "plano_pedido": None, **sit}
        situacao.setdefault("status_gravado", situacao["status"])
    if logins is None:
        logins = [{"user_id": "u-" + i, "email": f"dono@{i}.exemplo", "nome": None, "papel": "dono", "ultimo_login": "2026-11-20T11:05:00Z"}]
    return {"id": i, "nome": nome, "slug": i, "status": "ativa", "origem": "cadastro", "criado_em": "2026-10-02T12:00:00Z", "whatsapp": "41900000000",
            "responsavel": None, "tem_vendas": True, "situacao": situacao, "excluida_em": None,
            "logins": logins, "convites": convites or [], "faturas": faturas or [], **extra}


def mc_exemplo():
    return [
        mc_cli("clinica", "Clínica Exemplo", {"periodo_ate": mc_dia(3), "plano": "completo", "plano_nome": "Completo", "preco_centavos": 80000}),
        mc_cli("loja", "Loja Modelo", {"periodo_ate": mc_dia(40)}),
        mc_cli("oficina", "Oficina Teste", {"status": "vencida", "status_gravado": "ativa", "acesso": "leitura", "periodo_ate": mc_dia(-7)},
               logins=[{"user_id": "u-d", "email": "oficina@teste.exemplo", "nome": "Dono Teste", "papel": "dono", "ultimo_login": "2026-11-20T11:05:00Z"},
                       {"user_id": "u-e", "email": "atendente@teste.exemplo", "nome": None, "papel": "editor", "ultimo_login": None}],
               faturas=[{"valor_centavos": 40000, "status": "paga", "meio": "por_fora", "provedor": "manual", "pago_em": "2026-10-18T12:00:00Z",
                         "criado_em": "2026-10-18T12:00:00Z", "meses": 1}]),
        mc_cli("studio", "Studio Amostra", {"status": "vitalicia", "liberado": True, "plano": "completo", "plano_nome": "Completo"}),
        mc_cli("demo", "Escritório <img src=x onerror=alert(1)> Demo",
               {"status": "suspensa", "acesso": "leitura", "periodo_ate": mc_dia(-15), "bloqueado_nexo": True, "bloqueado_em": mc_dia(-2)}),
        mc_cli("academia", "Academia Ficção", {"status": "teste", "teste_ate": mc_dia(20), "dias_teste_restantes": 20}, logins=[],
               convites=[{"id": "cv-9", "email": "academia@ficcao.exemplo", "papel": "admin", "criado_em": "2026-11-24T12:00:00Z"}]),
        mc_cli("semplano", "Sem Plano Ltda", None, logins=[]),
        mc_cli("antigo", "Cliente Antigo", {"status": "cancelada", "acesso": "bloqueado"}, status="excluida", excluida_em="2026-11-10T12:00:00Z"),
    ]


MC_RPCS = ("nexo_master_clientes", "nexo_master_planos", "nexo_master_novo_cliente", "nexo_master_bloquear", "nexo_master_liberar",
           "nexo_master_registrar_pagamento", "nexo_master_sdr_envios", "nexo_master_sdr_envio", "nexo_master_salvar_empresa")


def mc_rpc(nome, args):
    """O banco falso do Master de clientes: guarda o efeito das ações para a tela redesenhar."""
    if nome == "nexo_master_clientes":
        return json.loads(json.dumps(MC_CLIENTES))
    if nome == "nexo_master_planos":
        return MC_PLANOS
    if nome == "nexo_master_sdr_envios":
        if FALHAR.get("sem_envios"):
            raise PermissionError("Could not find the function public.nexo_master_sdr_envios in the schema cache")
        return json.loads(json.dumps(MC_ENVIOS))
    if nome == "nexo_master_sdr_envio":
        if FALHAR.get("numero_mudou"):
            raise PermissionError("pedido_invalido: o número desta empresa mudou; atualize a tela e confira")
        next(e for e in MC_ENVIOS if e["empresa_id"] == args["p_empresa"])["envio_liberado"] = args["p_liberado"]
        return {"ok": True, "envio_liberado": args["p_liberado"]}
    if nome == "nexo_master_novo_cliente":
        d = args["p_dados"]
        if d["email"].startswith("repetido"):
            raise PermissionError("pedido_invalido: este e-mail já é login de Loja Modelo")
        MC_CLIENTES.append(mc_cli("novo", d["nome"], {"status": "teste", "teste_ate": mc_dia(3)}, logins=[],
                                  convites=[{"id": "cv-n", "email": d["email"].lower(), "papel": "admin"}]))
        return {"ok": True, "empresa": "novo", "login": "convite"}
    if nome == "nexo_master_salvar_empresa" and any(c["id"] == args["p_id"] for c in MC_CLIENTES):
        next(c for c in MC_CLIENTES if c["id"] == args["p_id"]).update(args["p_dados"])
        return {"ok": True, "id": args["p_id"]}
    c = next(c for c in MC_CLIENTES if c["id"] == args["p_empresa"])
    if nome == "nexo_master_bloquear":
        c["situacao"].update({"status": "suspensa", "status_gravado": "suspensa", "acesso": "leitura", "bloqueado_nexo": True, "bloqueado_em": mc_dia(0)})
    elif nome == "nexo_master_liberar":
        if FALHAR.get("liberar") and not args.get("p_ate"):
            raise PermissionError("data_vencida: informe até quando liberar")
        c["situacao"].update({"status": "ativa", "status_gravado": "ativa", "acesso": "total", "bloqueado_nexo": False,
                              "periodo_ate": args.get("p_ate") or mc_dia(30)})
    elif nome == "nexo_master_registrar_pagamento":
        c["situacao"].update({"status": "ativa", "status_gravado": "ativa", "acesso": "total", "periodo_ate": mc_dia(30 * args["p_meses"])})
        return {"ok": True, "pago_ate": c["situacao"]["periodo_ate"]}
    return {"ok": True}


def contexto(com_onca=True, master=False):
    empresas = [{"id": "emp-p", "nome": "NEXO Inteligência (teste)", "slug": "nexo-inteligencia", "status": "ativa",
                 "papel": "dono", "agentes": [{"id": AG_PROSP, "nome": "Prospect", "slug": "prospect", "nivel": 1, "ativo": True}]}]
    if com_onca:
        empresas.insert(0, {"id": "emp-v", "nome": "NEXO VÁRZEA (teste)", "slug": "nexo-varzea", "status": "ativa",
                            "papel": "dono", "agentes": [{"id": AG_ONCA, "nome": "Onça", "slug": "onca", "nivel": 2, "ativo": True}]})
    if PAPEL_PROSPECT:
        empresas[-1]["papel"] = PAPEL_PROSPECT[0]
    return {"email": "teste@exemplo.com", "plataforma": master, "empresas": empresas}


LEADS = [
    {"id": "l1", "nome": "Liga Teste de Futebol", "status": "abordar", "nota": 80, "cidade": "Curitiba", "estado": "PR",
     "whatsapp": "5541999990000", "fonte_url": "https://exemplo.com/liga", "mensagem": "Oi! Mensagem de teste."},
    {"id": "l2", "nome": "Liga Com Link Malicioso", "status": "novo", "nota": 50, "cidade": "Curitiba",
     "fonte_url": LINK_RUIM},
    {"id": "l3", "nome": "Time Em Conversa", "status": "conversando", "nota": 60, "instagram": "timeteste"},
]

EMPRESAS_P = [
    {"id": "e1", "nome": "Clínica Teste", "status": "qualificado", "pontuacao": 80, "cidade": "Curitiba", "estado": "PR", "pais": "BR",
     "segmento": "clínica", "whatsapp": "5541999990000", "site": LINK_RUIM, "fonte_url": LINK_RUIM,
     "campanhas": [{"id": "c1", "nome": "Sites", "prioridade": "alta"}]},
]


TAREFAS = []   # cada teste que precisa de tarefa preenche e limpa
CONTEUDOS = []  # peças do System (Aprovar)
PUBLICADOS = []  # arquivo completo (nexo_publicados)
HISTORICO = []   # recusadas e com falha (nexo_conteudos_historico)
INTEGRACOES = []  # nexo_integracoes (redes conectadas)
PLANOS_PUB = []  # planos no cadastro público
VITRINE = []     # nexo_planos_vitrine: planos só para olhar na tela de entrada
FALHAR = {}      # funções que o banco recusa neste teste
FICHA_EXTRA = {}  # campos que a ficha do primeiro lead devolve a mais/a menos neste teste (ex.: whatsapp None)
SDR_CFG = {}     # nexo_sdr_config: cada teste monta
ROD = {}         # nexo_rodizio_ver: vazio = ferramenta indisponível (como antes da atualização do banco)
VEND = {}        # nexo_vendedora_inicio
PAPEL_PROSPECT = []   # troca o papel do login na empresa do Prospect


def rod_exemplo(ligado=True):
    def v(i, nome, acesso="criado", status="ativa", contatos=1, abordados=0, whatsapp=None):
        return {"id": i, "nome": nome, "email": f"{nome.split()[0].lower()}@exemplo.com", "whatsapp": whatsapp, "status": status, "acesso": acesso,
                "contatos": contatos, "abordados": abordados}
    return {"ligado": ligado, "proxima": "v2", "na_fila": 0, "sem_dona_nao_abordadas": 2, "limite_usuarios": 10, "logins_usados": 4,
            "vendedoras": [v("v1", "Ana", contatos=2, abordados=1, whatsapp="5541900000001"), v("v2", "Bia", "aguardando", contatos=1),
                           v("v3", "Cris <img src=x onerror=alert(1)>", "sem_acesso", contatos=0)],
            "atribuicoes": {"l1": {"vendedora": "v1", "nome": "Ana"}, "l2": {"vendedora": "v2", "nome": "Bia"}, "l3": {"vendedora": None, "nome": None}} if ligado else {}}


def vend_exemplo():
    def c(i, nome, status, **x):
        return {"id": i, "nome": nome, "cidade": "Curitiba", "estado": "PR", "segmento": "padaria", "whatsapp": "5541900000007", "instagram": None, "site": None,
                "email": None, "status": status, "fonte_url": None, "recebido_em": "2026-11-26T12:00:00Z", "mensagem": f"Oi, {nome}! Mensagem pronta de teste.",
                "oportunidade": None, "retorno": None, "anotacoes": [], **x}
    return {"nome": "Ana", "empresa": "Loja Exemplo", "pausada": False,
            "contatos": [c("m1", "Padaria Um", "qualificado"), c("m2", "Oficina <img src=x onerror=alert(1)>", "qualificado", whatsapp=None, instagram="oficinateste", mensagem=None, site=LINK_RUIM),
                         c("m3", "Mercado Três", "abordado", anotacoes=[{"em": "2026-11-26T13:00:00Z", "texto": "Pediu catálogo"}]), c("m4", "Hotel Quatro", "cliente")]}


def rod_rpc(nome, args):
    if FALHAR.get("rodizio"):
        raise PermissionError(FALHAR["rodizio"])
    if nome == "nexo_rodizio_ver":
        return json.loads(json.dumps(ROD)) if ROD else None
    if nome == "nexo_vendedora_inicio":
        return json.loads(json.dumps(VEND))
    if nome == "nexo_vendedora_mudar":
        next(c for c in VEND["contatos"] if c["id"] == args["p_lead"])["status"] = args["p_status"]
    if nome == "nexo_rodizio_salvar_vendedora" and not args.get("p_id"):
        d = args["p_dados"]
        ROD["vendedoras"].append({"id": "vn", "nome": d["nome"], "email": d["email"].lower(), "whatsapp": d["whatsapp"], "status": "ativa", "acesso": "aguardando", "contatos": 0, "abordados": 0})
        return {"ok": True, "id": "vn", "acesso": "aguardando"}
    if nome == "nexo_rodizio_ligar":
        ROD["ligado"] = True
    if nome == "nexo_rodizio_desligar":
        ROD["ligado"] = False
    return {"ok": True, "repartidos": 2}

CANAIS = {"dados": {}, "passos": {}, "atualizado_em": None}   # nexo_canais_cadastro / nexo_canais_salvar
CADASTRO = {}   # nexo_meu_cadastro: cada teste monta (vazio = banco sem a função)
LINKS = {}      # nexo_meus_links: {"lista": [...]} (vazio = banco sem a função)
CONFERENCIA = {}   # nexo_busca_conferencia: cada teste monta (vazio = banco sem a função)


def sdr_cfg_inicial():
    return {"empresa_id": "emp-p", "ativo": False, "modo": "sombra", "provedor": None, "phone_number_id": None, "instance_id": None,
            "persona_prompt": "", "llm_provedor": None, "llm_modelo": None, "gestor_whatsapp": None, "horario": None,
            "max_msgs_hora": 30, "max_novas_conversas_dia": 20, "so_responde_quem_escreveu": True, "aceite_autonomo_em": None,
            "aceite_abordagem_em": None, "webhook_gerado": False,
            "credenciais": {"whatsapp_business": {"salva": False}, "llm": {"salva": False}}}


def sdr_cfg_pronto():
    c = sdr_cfg_inicial()
    c.update({"provedor": "cloud_api", "phone_number_id": "1055", "llm_provedor": "anthropic", "llm_modelo": "claude-sonnet-5-5",
              "persona_prompt": "Você é a consultora comercial da Empresa: curta e natural.", "gestor_whatsapp": "5541999991111"})
    c["credenciais"] = {"whatsapp_business": {"salva": True, "final": "••••1234", "status": "pendente"}, "llm": {"salva": True, "final": "••••9876", "status": "pendente"}}
    return c


CONVERSAS_SDR = []   # nexo_sdr_conversas: cada teste monta
MENSAGENS_SDR = {}   # conversa -> mensagens


def conv_sdr(i, nome, estado_ia="ia_ativa", temp="frio", aguardando=False, lead_id=None, resumo=None):
    return {"id": f"cv{i}", "telefone": f"554199999000{i}", "lead_id": lead_id, "lead_nome": nome, "estado_ia": estado_ia, "temperatura": temp,
            "resumo_transbordo": resumo, "dor_interesse": "Agenda só no WhatsApp" if resumo else None, "motivo_transbordo": "pediu valores" if resumo else None,
            "transferido_em": None, "nao_lida_humano": aguardando, "ultima_msg_em": "2026-11-24T12:00:00Z", "janela_24h_ate": None,
            "ultima_msg": f"última mensagem de {nome}", "link_whatsapp": f"https://wa.me/554199999000{i}"}


SUPORTE = {"whatsapp": "5541998460993"}  # nexo_suporte (o Master troca)
SITUACAO = {}  # situação do plano por empresa (vazio = sem assinatura = tudo liberado)
SEM_VENDAS = {}   # {"ligado": True}: o login não tem nenhuma empresa com a área de Vendas
PLANOS_CLIENTE = [
    {"chave": "inicial", "nome": "Inicial", "descricao": "Vendas", "preco_centavos": 20000, "recursos": ["prospect"], "dias_teste": 3},
    {"chave": "profissional", "nome": "Profissional", "descricao": "Inicial + Marketing", "preco_centavos": 40000, "recursos": ["prospect"], "dias_teste": 3},
    {"chave": "completo", "nome": "Completo", "descricao": "<b>Tudo</b>", "preco_centavos": 80000, "recursos": ["prospect"], "dias_teste": 3}]
MEU_PLANO = {}   # nexo_meu_plano: cada teste monta
MINHAS_FATURAS = []   # nexo_minhas_faturas
MASTER_USUARIOS = [
    {"id": "u1", "email": "dono@cliente.com", "nome": "<img src=x onerror=alert(2)>Ana", "ultimo_login": "2026-11-19T12:00:00Z", "confirmado": True,
     "master": False, "empresas": [{"id": "emp-c", "nome": "Clínica", "papel": "dono"}]},
    {"id": "u9", "email": "ricardo@nexo.com", "nome": None, "ultimo_login": None, "confirmado": False, "master": True, "empresas": []}]

SIT_INTERNO = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "status_gravado": "ativa", "plano": "interno",
               "plano_nome": "Interno", "recursos": ["prospect"], "limites": {}, "teste_ate": None, "periodo_ate": None, "carencia_dias": 5}
MASTER_EMPRESAS = [
    {"id": "emp-v", "nome": "NEXO VÁRZEA (teste)", "slug": "nexo-varzea", "status": "ativa", "origem": "interna", "membros": 1, "agentes": 1,
     "situacao": SIT_INTERNO},
    {"id": "emp-c", "nome": "<img src=x onerror=alert(1)> Clínica", "slug": "clinica", "status": "ativa", "origem": "master", "membros": 0,
     "agentes": 0, "situacao": {**SIT_INTERNO, "plano": "inicial", "plano_nome": "Inicial", "status": "teste", "status_gravado": "teste",
                                 "dias_teste_restantes": 2, "teste_ate": "2026-11-20T02:59:00Z"}},
]
MASTER_PLANOS = [
    {"chave": "interno", "nome": "Interno", "descricao": "Casa", "preco_centavos": 0, "recursos": ["prospect"], "limites": {}, "dias_teste": 0,
     "publico": False, "ativo": True, "ordem": 0, "empresas": 1},
    {"chave": "inicial", "nome": "Inicial", "descricao": "Prospect", "preco_centavos": None, "recursos": ["prospect"],
     "limites": {"usuarios": 2}, "dias_teste": 3, "publico": False, "ativo": True, "ordem": 1, "empresas": 1},
]


def rpc_falso(nome, args, com_onca=True, master=False):
    if nome == "nexo_contexto":
        c = contexto(com_onca, master)
        if SEM_VENDAS:
            c["empresas"] = [e for e in c["empresas"] if e["slug"] != "nexo-inteligencia"]
        return c
    if nome.startswith("nexo_master_") and not master:
        raise PermissionError("sem_permissao")
    if MC_CLIENTES and nome in MC_RPCS:
        return mc_rpc(nome, args)
    if nome == "nexo_master_indicadores":
        return {"empresas": 2, "empresas_por_origem": {"interna": 1, "master": 1}, "assinaturas_por_status": {"ativa": 1, "teste": 1},
                "receita_mensal_centavos": 0, "testes_acabando": 1, "faturas_abertas_centavos": 0, "usuarios": 1}
    if nome == "nexo_master_empresas":
        return MASTER_EMPRESAS
    if nome == "nexo_master_planos":
        return MASTER_PLANOS
    if nome == "nexo_master_usuarios":
        return MASTER_USUARIOS
    if nome == "nexo_minhas_faturas":
        return MINHAS_FATURAS
    if nome == "nexo_meu_plano":
        return MEU_PLANO
    if nome == "nexo_pedir_plano":
        return {}
    if nome.startswith("nexo_master_salvar_"):
        return {"ok": True}
    if nome == "nexo_resumo":
        return {"papel": "dono", "controle": {}, "conteudos": {}, "leads": {"total": len(LEADS)}, "identidade": {},
                "agente": {"nome": "Onça", "nivel_autonomia": 2},
                "funcoes": [{"acao": "pesquisar", "nome": "Pesquisar clientes", "descricao": "Teste", "nivel_minimo": 1,
                             "ligada": True, "exige_aprovacao": False, "sensivel": False}]}
    if nome == "nexo_leads":
        return LEADS
    if nome == "nexo_prospect_empresas":
        return EMPRESAS_P
    if nome == "nexo_prospect_excluir_empresa":
        return {"ok": True}
    if nome == "nexo_prospect_campanhas":
        return [{"id": "c1", "nome": "Sites", "servico": "Sites", "status": "ativa", "modo": "manual", "idioma": "pt", "paises": ["BR"],
                 "empresas": 1, "prioritarias": 1, "buscas_7d": 0, "fontes": ["busca_web"]}]
    if nome == "nexo_prospect_indicadores":
        return {"empresas": 1, "com_contato": 1, "qualificadas": 1, "prioritarias": 1, "abordadas": 0, "responderam": 0, "propostas": 0,
                "contratos": 0, "propostas_valor": {}, "receita": {}, "pesquisas": {"buscas": 0}, "por_nicho": [], "por_pais": {"BR": 1}}
    if nome == "nexo_prospect_ficha":
        e = {**EMPRESAS_P[0], **FICHA_EXTRA}
        return {"empresa": e, "campanhas": [{**e["campanhas"][0], "oportunidade": "Teste", "evidencias": [{"o_que": "Evidência", "onde": LINK_RUIM}]}],
                "historico": [], "tarefas": []}
    if nome == "nexo_prospect_contato":
        if FALHAR.get("contato"):
            raise PermissionError(FALHAR["contato"])
        if args.get("p_whatsapp"):
            FICHA_EXTRA["whatsapp"] = "5545999123456"
        if args.get("p_instagram"):
            FICHA_EXTRA["instagram"] = "clinicateste"
        return {"ok": True}
    if nome == "nexo_prospect_tarefas":
        return TAREFAS
    if nome == "nexo_situacao":
        return SITUACAO.get(args.get("p_empresa"), {"tem_assinatura": False, "acesso": "total"})
    if nome == "nexo_conteudos":
        if FALHAR.get("nexo_conteudos"):
            raise PermissionError("recurso_fora_do_plano: marketing_instagram")
        return CONTEUDOS
    if nome == "nexo_publicados":
        return PUBLICADOS
    if nome == "nexo_conteudos_historico":
        return HISTORICO
    if nome == "nexo_integracoes":
        return INTEGRACOES
    if nome in ("nexo_marcar_pedido", "nexo_decidir_conteudo"):
        return {"ok": True}
    if nome == "nexo_pedir_ideias":
        return {"id": "ped-novo"}
    if nome == "nexo_sdr_conversas":
        est = args.get("p_estado")
        return [c for c in CONVERSAS_SDR if not est or c["estado_ia"] == est]
    if nome == "nexo_sdr_mensagens":
        return MENSAGENS_SDR.get(args["p_conversa"], [])
    if nome == "nexo_sdr_assumir":
        c = next(c for c in CONVERSAS_SDR if c["id"] == args["p_conversa"])
        c["estado_ia"] = "atendimento_humano"; c["nao_lida_humano"] = False
        return {"ok": True, "link_whatsapp": c["link_whatsapp"]}
    if nome == "nexo_sdr_remover":
        c = next(c for c in CONVERSAS_SDR if c["id"] == args["p_conversa"])
        if args.get("p_remover", True):
            c["removida_em"] = "2026-11-27T12:00:00Z"; c["nao_lida_humano"] = False
            if c["estado_ia"] == "ia_ativa":
                c["estado_ia"] = "atendimento_humano"
        else:
            c["removida_em"] = None
        return {"ok": True, "mudou": True}
    if nome == "nexo_sdr_devolver_ia":
        c = next(c for c in CONVERSAS_SDR if c["id"] == args["p_conversa"])
        c["estado_ia"] = "ia_ativa"; c["temperatura"] = "morno"; c["nao_lida_humano"] = False
        return {"ok": True}
    if nome == "nexo_meu_cadastro" and CADASTRO:
        return json.loads(json.dumps(CADASTRO))
    if nome == "nexo_meu_cadastro_salvar" and CADASTRO:
        if FALHAR.get("cadastro"):
            raise PermissionError(FALHAR["cadastro"])
        antes = CADASTRO["dados"]; anteriores = list(antes.get("empresa_anteriores") or [])
        nome_antes = antes.get("empresa_nome") if antes.get("tipo_conta") else CADASTRO.get("empresa_conta")
        if nome_antes and nome_antes != args["p_dados"].get("empresa_nome") and args["p_dados"].get("tipo_conta") == "empresa":
            anteriores = (anteriores + [nome_antes])[-5:]   # como o banco faz
        CADASTRO["dados"] = {**args["p_dados"], **({"empresa_anteriores": anteriores} if anteriores else {})}; CADASTRO["atualizado_em"] = "2026-11-30T15:00:00Z"
        return {"ok": True}
    if nome == "nexo_busca_conferencia" and CONFERENCIA:
        return json.loads(json.dumps(CONFERENCIA))
    if nome == "nexo_meus_links" and LINKS:
        return json.loads(json.dumps(LINKS["lista"]))
    if nome == "nexo_meu_link_salvar" and LINKS:
        if FALHAR.get("links"):
            raise PermissionError(FALHAR["links"])
        novo = {"id": args.get("p_id") or f"ln{len(LINKS['lista']) + 1}", "nome": args["p_nome"], "url": args["p_url"], "quando": args.get("p_quando")}
        LINKS["lista"] = [novo if l["id"] == novo["id"] else l for l in LINKS["lista"]] if args.get("p_id") else LINKS["lista"] + [novo]
        return {"ok": True, "id": novo["id"]}
    if nome == "nexo_meu_link_excluir" and LINKS:
        LINKS["lista"] = [l for l in LINKS["lista"] if l["id"] != args["p_id"]]
        for k in (k for e in EMPRESAS_P for k in e.get("campanhas", []) if k.get("link_id") == args["p_id"]):
            k.update({"link_id": None, "link_origem": None, "link_chamada": None})
        return {"ok": True}
    if nome == "nexo_prospect_link_do_lead" and LINKS:
        for k in (k for e in EMPRESAS_P if e["id"] == args["p_empresa"] for k in e.get("campanhas", []) if k["id"] == args["p_campanha"]):
            k.update({"link_id": args.get("p_link"), "link_origem": "pessoa", "link_chamada": None})
        return {"ok": True}
    if nome == "nexo_canais_cadastro":
        return {"empresa_id": "emp-p", **json.loads(json.dumps(CANAIS))}
    if nome == "nexo_canais_salvar":
        CANAIS["dados"] = {k: v for k, v in (args.get("p_dados") or {}).items() if v != ""}
        CANAIS["passos"] = args.get("p_passos") or {}
        CANAIS["atualizado_em"] = "2026-11-24T15:00:00Z"
        return {"ok": True}
    if nome.startswith("nexo_rodizio_") or nome.startswith("nexo_vendedora_"):
        return rod_rpc(nome, args)
    if nome == "nexo_sdr_config":
        return json.loads(json.dumps(SDR_CFG))
    if nome == "nexo_sdr_salvar":
        SDR_CFG.update({k: v for k, v in (args.get("p_cfg") or {}).items() if not k.startswith("aceite_")})
        return {"ok": True}
    if nome == "nexo_sdr_salvar_credencial":
        SDR_CFG["credenciais"][args["p_tipo"]] = {"salva": True, "final": "••••" + args["p_segredo"][-4:], "status": "pendente"}
        return {"ok": True, "final": "••••" + args["p_segredo"][-4:]}
    if nome == "nexo_sdr_gerar_webhook":
        SDR_CFG["webhook_gerado"] = True
        return {"ok": True, "token": "ab" * 32, "aviso": "Copie agora: este token não aparece de novo."}
    if nome == "nexo_suporte":
        return SUPORTE
    if nome == "nexo_planos_publicos":
        return PLANOS_PUB
    if nome == "nexo_planos_vitrine":
        return json.loads(json.dumps(VITRINE))
    if nome == "nexo_aceitar_convites":
        return {"aceitos": 0}
    if nome == "nexo_membros":
        return {"membros": [{"user_id": "u1", "email": "dono@cliente.com", "papel": "dono"}, {"user_id": "u2", "email": "<b>x</b>@cliente.com", "papel": "editor"}],
                "convites": [{"id": "cv1", "email": "futuro@cliente.com", "papel": "leitor"}], "limite_usuarios": 5}
    if nome == "nexo_convidar":
        return {"ok": True, "situacao": "convite"}
    if nome in ("nexo_atividades", "nexo_ideias", "nexo_links", "nexo_categorias_lead", "nexo_integracoes"):
        return []
    return {}


# ---------------------------------------------------------------- servidor local da pasta painel
class _Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def setUpModule():
    global SERVIDOR, BASE, PW, NAV
    SERVIDOR = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Silencioso, directory=str(RAIZ)))
    threading.Thread(target=SERVIDOR.serve_forever, daemon=True).start()
    BASE = f"http://127.0.0.1:{SERVIDOR.server_address[1]}"
    PW = sync_playwright().start()
    NAV = PW.chromium.launch(channel="msedge", headless=True)


def tearDownModule():
    NAV.close(); PW.stop(); SERVIDOR.shutdown()


class Pagina:
    """Abre uma página com o Supabase falso e junta todos os erros de JavaScript."""

    def __init__(self, logado=True, com_onca=True, local=None, master=False, largura=1280, agente_navegador=None):
        self.ctx = NAV.new_context(viewport={"width": largura, "height": 900}, user_agent=agente_navegador)
        self.erros = []
        if logado:
            sessao = {"access_token": "teste.teste.teste", "token_type": "bearer", "expires_in": 3600,
                      "expires_at": int(time.time()) + 3600, "refresh_token": "teste",
                      "user": {"id": "u-teste", "aud": "authenticated", "role": "authenticated", "email": "teste@exemplo.com"}}
            local = {**(local or {}), CHAVE_SESSAO: json.dumps(sessao)}
        if local:
            self.ctx.add_init_script("(() => { const d = %s; for (const k in d) localStorage.setItem(k, d[k]); })()" % json.dumps(local))
        self.chamadas = []
        self.args = []

        def supa(route, req):
            m = re.search(r"/rest/v1/rpc/(\w+)", req.url)
            if m:
                args = json.loads(req.post_data or "{}")
                self.chamadas.append(m.group(1))
                self.args.append((m.group(1), args))
                try:
                    corpo = rpc_falso(m.group(1), args, com_onca, master)
                except PermissionError as e:
                    return route.fulfill(status=403, content_type="application/json", body=json.dumps({"code": "42501", "message": str(e)}))
                return route.fulfill(status=200, content_type="application/json", body=json.dumps(corpo))
            return route.fulfill(status=200, content_type="application/json", body="{}")

        self.ctx.route(SUPA + "/**", supa)
        self.page = self.ctx.new_page()
        self.page.on("pageerror", lambda e: self.erros.append(str(e)))
        self.page.on("console", lambda m: m.type == "error" and self.erros.append("console: " + m.text))

    def abrir(self, caminho, espera=900):
        self.page.goto(BASE + caminho)
        self.page.wait_for_timeout(espera)
        return self.page

    def fechar(self):
        self.ctx.close()


# ---------------------------------------------------------------- testes
class Estatico(unittest.TestCase):
    """Conferências no código, sem abrir o navegador."""

    def setUp(self):
        self.sys = (RAIZ / "marketing.html").read_text(encoding="utf-8")
        self.pro = (RAIZ / "index.html").read_text(encoding="utf-8")
        self.js = {p.name: p.read_text(encoding="utf-8") for p in (RAIZ / "assets").glob("*.js")}

    def test_biblioteca_supabase_com_integridade(self):
        for nome, h in (("System", self.sys), ("Prospect", self.pro)):
            tags = re.findall(r'<script[^>]+supabase-js[^>]*>', h)
            self.assertEqual(len(tags), 1, nome)
            self.assertIn('integrity="sha384-', tags[0], nome)
            self.assertIn('crossorigin="anonymous"', tags[0], nome)

    def test_politica_de_conteudo(self):
        for nome, h in (("System", self.sys), ("Prospect", self.pro)):
            self.assertIn('http-equiv="Content-Security-Policy"', h, nome)
            self.assertIn("object-src 'none'", h, nome)

    def test_nenhum_link_externo_sem_filtro(self):
        tudo = self.sys + self.pro + "".join(self.js.values())
        self.assertEqual(re.findall(r'href="\$\{esc\([^)]*\)\}"', tudo), [], "use hrefSeguro() em links que vêm de fora")

    def test_base_carrega_antes_dos_outros_scripts(self):
        for nome, h in (("System", self.sys), ("Prospect", self.pro)):
            srcs = re.findall(r'<script src="([^"]+)"', h)
            i_supa = next(i for i, s in enumerate(srcs) if "supabase-js" in s)
            i_base = next(i for i, s in enumerate(srcs) if "assets/base.js" in s)
            self.assertEqual(i_base, i_supa + 1, nome)
            for i, s in enumerate(srcs):
                if i > i_base or "aparencia.js" in s:
                    continue
                self.assertTrue("supabase-js" in s or "base.js" in s, f"{nome}: {s} carrega antes da base")

    def test_sem_duplicacoes_antigas(self):
        self.assertNotIn('data-sec="prospect"', self.sys)
        self.assertNotIn('data-aba="leads"', self.sys)
        self.assertNotIn("async function prospect(el)", self.sys)
        for nome, h in (("System", self.sys), ("Prospect", self.pro)):
            self.assertNotRegex(h, r"const SUPABASE_KEY|function esc\(|const esc =", f"{nome} repete a base")


class LoginSemEmpresa(unittest.TestCase):
    """Quem entra sem empresa com a área de Vendas lê o que fazer, sem nome de empresa da casa (25/11/2026)."""

    def tearDown(self):
        SEM_VENDAS.clear()

    def test_mensagem_diz_o_que_fazer(self):
        SEM_VENDAS["ligado"] = True
        for com_onca in (False, True):   # sem empresa nenhuma; e com empresa que só tem Marketing
            p = Pagina(com_onca=com_onca)
            try:
                pg = p.abrir("/index.html", 1500)
                txt = pg.inner_text("#main")
                self.assertIn("Sem acesso à área de Vendas", txt)
                self.assertIn("O login teste@exemplo.com ainda não está liberado no Nexo Prospect.", txt)
                self.assertIn("atualize a página", txt)
                self.assertNotIn("NEXO Inteligência", txt)
                self.assertTrue(pg.is_visible("#sair"), "dá para sair e entrar com outro e-mail")
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()


class AppInstalavel(unittest.TestCase):
    """Botão "Baixar app" e balãozinho de clientes para responder (pedido do Ricardo, 25/11/2026)."""

    UA_IPHONE = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
                 "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")
    UA_ANDROID = ("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) "
                  "Chrome/128.0 Mobile Safari/537.36")
    # guarda o que a página mandou para o ícone do aparelho
    ICONE = "window.__icone = []; navigator.setAppBadge = async n => { __icone.push(n); }; navigator.clearAppBadge = async () => { __icone.push(0); };"
    INSTALADO = ("const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode: standalone/.test(q) "
                 "? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q);")

    def setUp(self):
        TAREFAS.clear(); CONVERSAS_SDR.clear(); SITUACAO.clear()

    tearDown = setUp

    def tarefa(self, i, empresa, dias, feita=False):
        agora = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3)))
        dia = (agora + datetime.timedelta(days=dias)).date().isoformat()
        return {"id": f"t{i}", "empresa": empresa, "empresa_nome": f"Empresa {empresa}", "titulo": "Retorno", "vence_em": dia,
                "feita": feita, "whatsapp": None}

    def com_whatsapp(self):
        SITUACAO["emp-p"] = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "plano": "completo", "plano_nome": "Completo",
                             "recursos": ["prospect", "prospect_sdr_whatsapp"], "limites": {}, "periodo_ate": None, "teste_ate": None}

    def abrir(self, *scripts, **opcoes):
        p = Pagina(**opcoes)
        p.ctx.add_init_script(";\n".join((self.ICONE,) + scripts))
        return p, p.abrir("/index.html", 1800)

    def botao(self, pg, onde=".side-f"):
        return pg.locator(f"{onde} [data-app]")

    def test_arquivo_de_instalacao(self):
        m = json.loads((RAIZ / "manifest.webmanifest").read_text(encoding="utf-8"))
        self.assertEqual((m["name"], m["display"], m["start_url"], m["scope"]), ("NEXO Prospect", "standalone", "./", "./"))
        for ico in m["icons"]:
            dados = (RAIZ / ico["src"]).read_bytes()
            tamanho = f'{int.from_bytes(dados[16:20], "big")}x{int.from_bytes(dados[20:24], "big")}'
            self.assertEqual(tamanho, ico["sizes"], ico["src"])
        self.assertIn("maskable", [i["purpose"] for i in m["icons"]])
        html = (RAIZ / "index.html").read_text(encoding="utf-8")
        self.assertIn('<link rel="manifest" href="manifest.webmanifest">', html)
        self.assertTrue((RAIZ / "assets/app/apple-touch-icon.png").is_file())

    def test_o_navegador_aceita_instalar(self):
        p, pg = self.abrir()
        try:
            cdp = p.ctx.new_cdp_session(pg)
            man = cdp.send("Page.getAppManifest")
            self.assertTrue(man["url"].endswith("/manifest.webmanifest"), man["url"])
            self.assertEqual(man["errors"], [])
            erros = [e["errorId"] for e in cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]]
            self.assertEqual([e for e in erros if e != "in-incognito"], [], "o navegador de teste abre em modo anônimo")
        finally:
            p.fechar()

    def test_balao_conta_cada_cliente_uma_vez(self):
        self.com_whatsapp()
        TAREFAS.extend([self.tarefa(1, "e1", -2), self.tarefa(2, "e1", 0), self.tarefa(3, "e2", 0),
                        self.tarefa(4, "e3", 3), self.tarefa(5, "e4", -1, feita=True)])
        CONVERSAS_SDR.extend([conv_sdr(1, "Já tem retorno", "atendimento_humano", "quente", True, lead_id="e1"),
                              conv_sdr(2, "Só no WhatsApp", "atendimento_humano", "quente", True),
                              conv_sdr(3, "Com a IA", "ia_ativa", "morno", False),
                              conv_sdr(4, "Já li", "atendimento_humano", "morno", False)])
        p, pg = self.abrir()
        try:
            b = self.botao(pg)
            self.assertEqual(b.locator("[data-app-balao]").inner_text(), "3")
            self.assertEqual(b.locator("[data-app-rotulo]").inner_text(), "Baixar app")
            self.assertEqual(b.get_attribute("title"),
                             "3 clientes para responder: 2 com retorno vencido ou de hoje e 2 esperando no WhatsApp")
            self.assertEqual(pg.evaluate("window.__icone.at(-1)"), 3, "o mesmo número vai para o ícone do aparelho")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_pendencia_o_botao_fica_sem_balao(self):
        p, pg = self.abrir()
        try:
            b = self.botao(pg)
            self.assertTrue(b.is_visible())
            self.assertFalse(b.locator("[data-app-balao]").is_visible())
            self.assertEqual(pg.evaluate("window.__icone.at(-1)"), 0)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_numero_acompanha_a_releitura_das_tarefas(self):
        p, pg = self.abrir()
        try:
            TAREFAS.append(self.tarefa(1, "e1", 0))
            pg.evaluate("appAtualizar()"); pg.wait_for_timeout(500)
            self.assertEqual(self.botao(pg).locator("[data-app-balao]").inner_text(), "1")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_instala_com_um_clique_quando_o_navegador_oferece(self):
        p, pg = self.abrir()
        try:
            pg.evaluate("""() => { window.__pediu = 0; const ev = new Event('beforeinstallprompt', { cancelable: true });
                ev.prompt = async () => { window.__pediu++; }; window.dispatchEvent(ev); }""")
            self.botao(pg).click(); pg.wait_for_timeout(300)
            self.assertEqual(pg.evaluate("window.__pediu"), 1)
            self.assertFalse(pg.is_visible("#modal.on"), "com o convite do navegador não precisa de passo a passo")
            self.botao(pg).click(); pg.wait_for_timeout(400)
            self.assertIn("Instalar no computador", pg.inner_text("#modal"), "o convite só vale uma vez: depois vem o passo a passo")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_no_celular_mostra_o_passo_a_passo_certo_sem_estourar_a_tela(self):
        TAREFAS.append(self.tarefa(1, "e1", 0))
        for agente, titulo, passo in ((self.UA_IPHONE, "Instalar no iPhone ou iPad", "Adicionar à Tela de Início"),
                                      (self.UA_ANDROID, "Instalar no celular", "Instalar app")):
            p, pg = self.abrir(largura=360, agente_navegador=agente)
            try:
                b = self.botao(pg, ".topm")
                self.assertTrue(b.is_visible(), titulo)
                self.assertEqual(b.locator("[data-app-balao]").inner_text(), "1")
                self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 360)
                b.click(); pg.wait_for_timeout(400)
                txt = pg.inner_text("#modal")
                self.assertIn(titulo, txt)
                self.assertIn(passo, txt)
                self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 360)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_instalado_o_botao_leva_para_quem_responder(self):
        TAREFAS.append(self.tarefa(1, "e1", 0))
        p, pg = self.abrir(self.INSTALADO)
        try:
            b = self.botao(pg)
            self.assertEqual(b.locator("[data-app-rotulo]").inner_text(), "Para responder")
            b.click(); pg.wait_for_timeout(500)
            self.assertTrue(pg.evaluate("location.hash").startswith("#/tarefas"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_instalado_com_conversa_esperando_abre_as_conversas(self):
        self.com_whatsapp()
        CONVERSAS_SDR.append(conv_sdr(1, "Quer preço", "atendimento_humano", "quente", True))
        p, pg = self.abrir(self.INSTALADO)
        try:
            self.botao(pg).click(); pg.wait_for_timeout(500)
            self.assertTrue(pg.evaluate("location.hash").startswith("#/conversas"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_instalado_sem_pendencia_o_botao_some(self):
        p, pg = self.abrir(self.INSTALADO)
        try:
            self.assertFalse(self.botao(pg).is_visible())
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_iphone_instalado_pede_a_permissao_do_numero_no_icone(self):
        aviso = ("window.__pediu = 0; window.Notification = { permission: 'default', requestPermission: async () => { __pediu++; "
                 "window.Notification.permission = 'granted'; return 'granted'; } }")
        p, pg = self.abrir(self.INSTALADO, aviso, largura=390, agente_navegador=self.UA_IPHONE)
        try:
            b = self.botao(pg, ".topm")
            self.assertEqual(b.locator("[data-app-rotulo]").inner_text(), "Número no ícone")
            b.click(); pg.wait_for_timeout(500)
            self.assertEqual(pg.evaluate("window.__pediu"), 1)
            self.assertFalse(b.is_visible(), "permitido e sem pendência: o botão some")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class FilaDeEnvio(unittest.TestCase):
    """Fila "Para enviar": mensagem pronta, um toque para abrir o WhatsApp e a pessoa confirma se saiu (25/11/2026)."""

    def emp(self, i, nome, nota, status="abordar", whatsapp="5562988881111", msg="Olá! Vi o seu consultório.", **extra):
        return {"id": f"f{i}", "nome": nome, "status": status, "pontuacao": nota, "cidade": "Goiânia", "estado": "GO", "pais": "BR",
                "segmento": "consultório", "whatsapp": whatsapp,
                "campanhas": [{"id": "c1", "nome": "Médicos", "prioridade": "alta", "mensagem_pt": msg}], **extra}

    def setUp(self):
        self.antes = list(EMPRESAS_P)
        EMPRESAS_P[:] = [
            self.emp(1, "Consultório Nota Menor", 50, status="qualificado", whatsapp="62977770000"),
            self.emp(2, "<img src=x onerror=alert(1)> Clínica Nota Maior", 80, msg="Oi, Dra.! Tudo bem?\nPosso ligar & explicar? <b>10 min</b>"),
            self.emp(3, "Já Abordada", 90, status="abordado"),
            self.emp(4, "Sem WhatsApp", 90, whatsapp=None),
            self.emp(5, "Sem Mensagem", 90, msg=None),
            self.emp(6, "Com Dúvida", 90, classificacao={"pergunta": "É consultório?", "resposta": None}),
            self.emp(7, "Não Contatar", 90, status="nao_contatar")]

    def tearDown(self):
        EMPRESAS_P[:] = self.antes

    def abrir(self, **opcoes):
        p = Pagina(**opcoes)
        p.ctx.route("https://wa.me/**", lambda r: r.fulfill(status=200, content_type="text/html", body="ok"))   # nada sai para a internet
        return p, p.abrir("/index.html#/enviar", 1800)

    def nomes(self, pg):
        return [h.inner_text() for h in pg.query_selector_all(".fila-card h2")]

    def test_so_entra_quem_pode_receber_a_primeira_mensagem(self):
        p, pg = self.abrir()
        try:
            self.assertEqual(self.nomes(pg), ["<img src=x onerror=alert(1)> Clínica Nota Maior", "Consultório Nota Menor"])
            self.assertEqual(pg.evaluate("document.querySelectorAll('.fila-lista img').length"), 0, "texto de fora não vira HTML")
            self.assertEqual(pg.inner_text('#nav a[href="#/enviar"] .cnt'), "2")
            self.assertIn("O painel não envia nada sozinho", pg.inner_text("#main"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_o_link_abre_o_whatsapp_com_a_mensagem_e_nada_muda_sem_confirmar(self):
        p, pg = self.abrir()
        try:
            links = pg.eval_on_selector_all("a.fila-enviar", "as => as.map(a => a.href)")
            self.assertTrue(links[1].startswith("https://wa.me/5562977770000?text="), "número sem o 55 ganha o 55")
            self.assertEqual(urllib.parse.unquote(links[0].split("?text=")[1]), "Oi, Dra.! Tudo bem?\nPosso ligar & explicar? <b>10 min</b>")
            pg.click('[data-fila-abrir="f2"]'); pg.wait_for_timeout(900)
            self.assertIn("Enviou a mensagem?", pg.inner_text('[data-fila="f2"]'))
            self.assertNotIn("nexo_prospect_mudar_empresa", p.chamadas, "abrir o WhatsApp não marca nada")
            pg.click('[data-fila-nao="f2"]'); pg.wait_for_timeout(300)
            self.assertTrue(pg.is_visible('[data-fila-abrir="f2"]'))
            self.assertNotIn("nexo_prospect_mudar_empresa", p.chamadas)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sim_enviei_marca_abordado_e_tira_da_fila(self):
        p, pg = self.abrir()
        try:
            pg.click('[data-fila-abrir="f2"]'); pg.wait_for_timeout(900)
            pg.click('[data-fila-sim="f2"]'); pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_prospect_mudar_empresa"]
            self.assertEqual(args, [{"p_empresa": "f2", "p_status": "abordado", "p_nota": None}])
            self.assertEqual(self.nomes(pg), ["Consultório Nota Menor"])
            self.assertEqual(pg.inner_text(".fila-hoje"), "1 enviada hoje")
            self.assertEqual(pg.inner_text('#nav a[href="#/enviar"] .cnt'), "1")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_avisa_quando_ja_sao_muitos_envios_no_dia(self):
        hoje = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).date().isoformat()
        p, pg = self.abrir(local={"prospect.enviadas.emp-p": json.dumps({"dia": hoje, "n": 10})})
        try:
            self.assertIn("Por hoje já está bom.", pg.inner_text("#main"))
            self.assertEqual(pg.inner_text(".fila-hoje"), "10 enviadas hoje")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_fila_vazia_explica_quando_chegam_mais(self):
        EMPRESAS_P[:] = [self.emp(3, "Já Abordada", 90, status="abordado")]
        p, pg = self.abrir()
        try:
            txt = pg.inner_text("#main")
            self.assertIn("Nenhuma mensagem para enviar agora", txt)
            self.assertIn("06:10, 12:10 e 18:10", txt)
            self.assertIsNone(pg.query_selector('#nav a[href="#/enviar"] .cnt'))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_no_celular_cabe_na_tela(self):
        p, pg = self.abrir(largura=360, agente_navegador=AppInstalavel.UA_ANDROID)
        try:
            self.assertEqual(len(self.nomes(pg)), 2)
            self.assertTrue(pg.is_visible('#bottom a[href="#/enviar"]'))
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 360)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class FiltroDeLinks(unittest.TestCase):
    def test_url_segura(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/marketing.html")
            casos = {"javascript:alert(1)": "", " JaVaScRiPt:x": "", "data:text/html,x": "", "vbscript:x": "", "//evil.com": "",
                     "": "", None: "", "https://exemplo.com/a b": "https://exemplo.com/a%20b", "http://x.com": "http://x.com/"}
            for entrada, esperado in casos.items():
                self.assertEqual(pg.evaluate("v => urlSegura(v)", entrada), esperado, repr(entrada))
            self.assertEqual(pg.evaluate("hrefSeguro('javascript:x')"), "#")
        finally:
            p.fechar()


class System(unittest.TestCase):
    def test_login_abre_sem_erros(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertTrue(pg.is_visible("#email"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_todas_as_abas_abrem_sem_erros(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            abas = pg.eval_on_selector_all(".menu [data-aba]", "bs => bs.filter(b => b.offsetParent).map(b => b.dataset.aba)")   # o Master fica escondido para cliente
            self.assertGreaterEqual(len(abas), 8)
            self.assertNotIn("leads", abas)
            for aba in abas:
                pg.click(f'.menu [data-aba="{aba}"]')
                pg.wait_for_timeout(350)
                sec = pg.eval_on_selector(f'[data-sec="{aba}"]', "s => [s.classList.contains('oculto'), s.innerHTML.trim().length]")
                self.assertEqual(sec[0], False, f"{aba} continua escondida")
                self.assertGreater(sec[1], 0, f"{aba} ficou vazia")
            self.assertEqual(p.erros, [], "erros de JavaScript nas abas")
        finally:
            p.fechar()

    def test_aba_antiga_salva_volta_para_equipe(self):
        p = Pagina(local={"nexo.aba": "prospect"})
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertFalse(pg.eval_on_selector('[data-sec="equipe"]', "s => s.classList.contains('oculto')"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_atalho_de_leads_leva_ao_prospect(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.evaluate("abrirAba('leads')")
            pg.wait_for_url(re.compile(r"/#/leads$"), timeout=5000)
        finally:
            p.fechar()


class Prospect(unittest.TestCase):
    MODULOS = ["inicio", "cadastro", "plano", "links", "crm", "campanhas", "enviar", "tarefas", "ajuda"]   # a ordem do menu em grupos

    def test_login_abre_sem_erros(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/", 1500)
            self.assertTrue(pg.is_visible("#lEmail"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_todos_os_modulos_abrem_sem_erros(self):
        p = Pagina()
        try:
            pg = p.abrir("/", 1500)
            nav = pg.eval_on_selector_all("#nav a", "as => as.map(a => a.getAttribute('href'))")
            self.assertEqual(nav, [f"#/{m}" for m in self.MODULOS])
            for m in self.MODULOS:
                pg.evaluate(f"location.hash = '#/{m}'")
                pg.wait_for_timeout(500)
            self.assertEqual(p.erros, [], "erros de JavaScript nos módulos")
        finally:
            p.fechar()

    def test_leads_do_instagram_nao_aparecem_no_prospect(self):
        """25/11/2026, Ricardo: o Prospect é independente do Marketing. Os leads do Instagram (Várzea) ficam só lá."""
        p = Pagina()
        try:
            pg = p.abrir("/#/leads", 1800)
            self.assertNotIn("Leads Instagram", pg.inner_text("#nav"))
            self.assertNotIn("nexo_leads", p.chamadas, "o Prospect nem pede os leads do Várzea")
            self.assertEqual(pg.evaluate("location.hash"), "#/leads")
            self.assertIn("Início", pg.inner_text("#main h1") + pg.inner_text("#nav a[aria-current=page]"), "rota desconhecida cai no Início")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_acesso_a_onca_nao_mostra_leads_instagram(self):
        p = Pagina(com_onca=False)
        try:
            pg = p.abrir("/", 1500)
            nav = pg.eval_on_selector_all("#nav a", "as => as.map(a => a.getAttribute('href'))")
            self.assertNotIn("#/leads", nav)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_ficha_nao_cria_link_malicioso(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1500)
            pg.evaluate("abrirFicha && abrirFicha('e1')") if pg.evaluate("typeof abrirFicha") == "function" else pg.click("text=Clínica Teste")
            pg.wait_for_timeout(800)
            self.assertIn("nexo_prospect_ficha", p.chamadas)
            self.assertEqual(pg.eval_on_selector_all("a[href^='javascript' i]", "as => as.length"), 0)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class Aparencia(unittest.TestCase):
    """Visual NEXO: botão de paleta, três modos e cor de destaque, nos dois painéis."""

    def test_visual_carrega_depois_do_estilo_da_pagina(self):
        for nome in ("marketing.html", "index.html"):
            h = (RAIZ / nome).read_text(encoding="utf-8")
            self.assertGreater(h.find("visual.css"), h.find("</style>"), f"{nome}: visual.css precisa vir depois do <style>")

    def test_paleta_troca_modo_e_cor(self):
        for url in ("/marketing.html", "/"):
            p = Pagina()
            try:
                pg = p.abrir(url, 1500)
                botoes = [b for b in pg.query_selector_all(".ap-rapido") if b.is_visible()]
                self.assertEqual(len(botoes), 1, f"{url}: um botão de paleta visível")
                botoes[0].click()
                pg.click('.ap-modo[data-tema="claro"]')
                pg.click('.ap-cor[aria-label="Roxo"]')
                self.assertEqual(pg.evaluate("document.documentElement.dataset.tema"), "claro")
                self.assertEqual(pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--onca').trim()"), "#8b5cf6")
                self.assertEqual(pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--onca-txt').trim()"), "#ffffff")
                self.assertEqual(pg.evaluate("getComputedStyle(document.body).backgroundColor"), "rgb(243, 244, 247)")
                pg.reload(); pg.wait_for_timeout(800)
                self.assertEqual(pg.evaluate("document.documentElement.dataset.tema"), "claro", f"{url}: modo salvo no aparelho")
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_equipe_mostra_onca_inteira_com_a_cor_dela(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            cartoes = pg.eval_on_selector_all(".est", "es => es.map(e => [e.style.getPropertyValue('--cor'), e.querySelector('.onca').getAttribute('src')])")
            self.assertEqual(len(cartoes), 7)
            for cor, src in cartoes:
                self.assertRegex(cor, r"^#[0-9a-f]{6}$")
                self.assertNotIn("rosto", src)
            quebradas = pg.evaluate("[...document.querySelectorAll('.est .onca')].filter(i => i.complete && !i.naturalWidth).length")
            self.assertEqual(quebradas, 0)
        finally:
            p.fechar()

    def test_assinatura_nexo_sempre_na_base(self):
        for url, logado in (("/marketing.html", True), ("/", True), ("/marketing.html", False), ("/", False)):
            p = Pagina(logado=logado)
            try:
                pg = p.abrir(url, 1500)
                vis = pg.evaluate("[...document.querySelectorAll('.assinatura-nexo')].filter(a => a.offsetParent).map(a => [a.getAttribute('aria-label'), a.querySelector('img').getAttribute('src'), a.querySelector('img').naturalWidth])")
                self.assertEqual(len(vis), 1, f"{url} logado={logado}: uma assinatura visível")
                self.assertRegex(vis[0][0], r"(?i)desenvolvido por nexo, gest(ã|a)o e sistemas")
                self.assertTrue(vis[0][1].endswith("nexo-assinatura.webp"), "a arte original da assinatura")
                self.assertGreater(vis[0][2], 0, "a imagem da assinatura carrega")
            finally:
                p.fechar()


class Master(unittest.TestCase):
    """Etapa 4: a aba Master só para o administrador da plataforma."""

    def abrir_master(self, p):
        pg = p.abrir("/marketing.html", 1500)
        pg.click('.menu [data-aba="master"]')
        pg.wait_for_timeout(600)
        return pg

    def test_busca_de_emergencia_no_topo_do_master(self):
        p = Pagina(master=True)
        pedidos = []
        p.page.on("request", lambda r: "/functions/v1/nexo-rodada" in r.url and pedidos.append(r.post_data))
        try:
            pg = self.abrir_master(p)
            pg.click("#mEmergencia"); pg.wait_for_timeout(500)
            self.assertEqual([json.loads(x) for x in pedidos], [{"acao": "buscar"}])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_excluir_cliente_pede_o_nome_e_nao_aparece_na_casa(self):
        p = Pagina(master=True)
        try:
            pg = self.abrir_master(p)
            self.assertEqual(pg.eval_on_selector_all('[data-m-excluir="emp-v"]', "x => x.length"), 0, "a casa não tem Excluir")
            pg.click('[data-m-excluir="emp-c"]'); pg.wait_for_timeout(200)
            pg.fill('.m-janela input[name="confirmacao"]', "outro nome")
            pg.click('.m-janela [type=submit]'); pg.wait_for_timeout(300)
            self.assertNotIn("nexo_master_excluir_cliente", p.chamadas, "nome errado não chama o banco")
            nome = next(e["nome"] for e in MASTER_EMPRESAS if e["id"] == "emp-c")
            pg.fill('.m-janela input[name="confirmacao"]', nome)
            pg.click('.m-janela [type=submit]'); pg.wait_for_timeout(500)
            args = [a for n, a in p.args if n == "nexo_master_excluir_cliente"]
            self.assertEqual(args, [{"p_empresa": "emp-c", "p_confirmacao": nome}])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_excluida_so_no_filtro_e_com_restaurar(self):
        MASTER_EMPRESAS.append({**MASTER_EMPRESAS[1], "id": "emp-x", "nome": "Padaria Excluída", "status": "excluida",
                                "excluida_em": "2026-11-18T22:00:00Z", "membros": 0})
        p = Pagina(master=True)
        try:
            pg = self.abrir_master(p)
            self.assertNotIn("Padaria Excluída", pg.inner_text(".m-lista"), "fora do filtro Excluídas não aparece")
            pg.click('[data-m-filtro="excluidas"]'); pg.wait_for_timeout(400)
            self.assertIn("Padaria Excluída", pg.inner_text(".m-lista"))
            self.assertIn("Excluída em", pg.inner_text(".m-lista"))
            pg.click('[data-m-restaurar="emp-x"]'); pg.wait_for_timeout(200)
            pg.click('.m-janela [type=submit]'); pg.wait_for_timeout(500)
            self.assertEqual([a for n, a in p.args if n == "nexo_master_restaurar_cliente"], [{"p_empresa": "emp-x"}])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()
            MASTER_EMPRESAS.pop()

    def test_cliente_comum_nao_ve_o_master(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertFalse(pg.is_visible('.menu [data-aba="master"]'))
            self.assertNotIn("nexo_master_empresas", p.chamadas)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_aba_master_salva_no_aparelho_nao_abre_para_cliente(self):
        p = Pagina(local={"nexo.aba": "master"})
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertTrue(pg.is_visible('[data-sec="equipe"]'))
            self.assertFalse(pg.is_visible('[data-sec="master"]'))
        finally:
            p.fechar()

    def test_master_mostra_indicadores_empresas_e_planos(self):
        p = Pagina(master=True)
        try:
            pg = self.abrir_master(p)
            sec = pg.inner_text('[data-sec="master"]')
            self.assertEqual(pg.inner_text("#tituloAba"), "Master", "o título fica no cabeçalho da aba")
            for txt in ("Empresas", "Planos", "NEXO VÁRZEA (teste)", "Teste grátis", "a definir"):
                self.assertIn(txt, sec)
            self.assertEqual(pg.evaluate("document.querySelectorAll('[data-sec=master] img[src=x]').length"), 0, "nome com HTML não vira imagem")
            self.assertEqual(len(pg.query_selector_all(".m-emp")), 2)
            self.assertEqual(len(pg.query_selector_all("form.m-plano")), 2)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_master_salva_plano_com_preco_em_centavos(self):
        p = Pagina(master=True)
        try:
            pg = self.abrir_master(p)
            f = 'form[data-m-salvar-plano="inicial"]'
            pg.fill(f + " [name=preco]", "97,50")
            pg.fill(f + " [name=lim_usuarios]", "")
            pg.check(f + " input[value=marketing_instagram]")
            pg.click(f + " [type=submit]")
            pg.wait_for_timeout(500)
            args = [a for n, a in p.args if n == "nexo_master_salvar_plano"][-1]
            self.assertEqual(args["p_chave"], "inicial")
            self.assertEqual(args["p_dados"]["preco_centavos"], 9750)
            self.assertEqual(args["p_dados"]["recursos"], ["prospect", "marketing_instagram"])
            self.assertNotIn("usuarios", args["p_dados"]["limites"], "limite vazio = sem limite")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_master_cria_plano_novo(self):
        p = Pagina(master=True)
        try:
            pg = self.abrir_master(p)
            pg.click("#mNovoPlano")
            pg.fill(".m-janela [name=nome]", "Teste Pagamento")
            pg.fill(".m-janela [name=preco]", "1,00")
            pg.click(".m-janela [type=submit]"); pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_master_salvar_plano"][-1]
            self.assertEqual(args["p_chave"], "teste_pagamento")
            self.assertEqual((args["p_dados"]["preco_centavos"], args["p_dados"]["publico"], args["p_dados"]["ativo"]), (100, False, True))
            self.assertIn("prospect", args["p_dados"]["recursos"])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()
    def test_master_cria_empresa_e_define_plano(self):
        p = Pagina(master=True)
        try:
            pg = self.abrir_master(p)
            pg.click("#mNova")
            pg.fill(".m-janela [name=nome]", "Clínica Sorriso")
            pg.fill(".m-janela [name=slug]", "clinica-sorriso")
            pg.fill(".m-janela [name=whatsapp]", "(41) 99999-0000")
            pg.click(".m-janela [type=submit]")
            pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_master_salvar_empresa"][-1]
            self.assertIsNone(args["p_id"])
            self.assertEqual(args["p_dados"]["slug"], "clinica-sorriso")
            pg.click('[data-m-plano="emp-c"]')
            pg.select_option(".m-janela [name=status]", "ativa")
            pg.fill(".m-janela [name=periodo_ate]", "2026-12-18")
            pg.click(".m-janela [type=submit]")
            pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_master_salvar_assinatura"][-1]
            self.assertEqual(args["p_empresa"], "emp-c")
            self.assertEqual(args["p_dados"]["status"], "ativa")
            self.assertTrue(args["p_dados"]["periodo_ate"].startswith("2026-12-19T02:59"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class RodadasDaEquipe(unittest.TestCase):
    """Vendas mostra se a rodada das 06:10/12:10/18:10 chegou; o master tem os botões (18/11/2026)."""
    ST = {"rodadas": [
        {"horario": "2026-11-18T21:10:00Z", "estado": "atrasada", "gravado_em": None, "empresas_novas": 0, "leads_novos": None},
        {"horario": "2026-11-18T15:10:00Z", "estado": "gravada", "gravado_em": "2026-11-18T16:27:00Z", "empresas_novas": 8, "leads_novos": 7}],
        "pedidos": []}

    def abrir(self, master):
        global rpc_falso
        orig, st = rpc_falso, {**self.ST, "master": master}

        def com_rodadas(nome, args, *a, **k):
            return st if nome == "nexo_rodada_status" else orig(nome, args, *a, **k)
        rpc_falso = com_rodadas
        self.addCleanup(lambda: globals().__setitem__("rpc_falso", orig))
        p = Pagina()
        self.addCleanup(p.fechar)
        pedidos = []
        p.page.on("request", lambda r: "/functions/v1/nexo-rodada" in r.url and pedidos.append(r.post_data))
        pg = p.abrir("/", 1800)
        return p, pg, pedidos

    def test_cliente_ve_a_rodada_sem_os_botoes(self):
        p, pg, _ = self.abrir(False)
        txt = pg.inner_text(".rd-lista")
        self.assertIn("Não chegou", txt)
        self.assertIn("8 empresas novas para você", txt)
        self.assertNotIn("do Várzea", txt)   # leads da casa só o master vê
        self.assertEqual(pg.eval_on_selector_all("[data-rodada]", "x => x.length"), 0)
        self.assertEqual(pg.eval_on_selector_all(".btn.emergencia", "x => x.length"), 0, "cliente não vê a busca de emergência")
        self.assertEqual(p.erros, [])

    def test_selo_da_automacao_nao_diz_sem_erro_com_rodada_vermelha(self):
        p, pg, _ = self.abrir(False)
        selo = pg.inner_text(".card-h:has(h2:text-is('Automação')) .badge")
        self.assertIn("rodada não chegou", selo)
        self.assertNotIn("sem erro", selo)
        self.assertIn("bad", pg.get_attribute(".card-h:has(h2:text-is('Automação')) .badge", "class"))
        self.assertEqual(p.erros, [])

    def test_selo_da_automacao_continua_verde_com_as_rodadas_em_dia(self):
        em_dia = {"rodadas": [{"horario": "2026-11-18T15:10:00Z", "estado": "gravada", "gravado_em": "2026-11-18T16:27:00Z", "empresas_novas": 8, "leads_novos": 7}], "pedidos": []}
        original = self.ST
        self.ST = em_dia
        try:
            p, pg, _ = self.abrir(False)
            self.assertIn("Rodando sem erro", pg.inner_text(".card-h:has(h2:text-is('Automação')) .badge"))
        finally:
            self.ST = original

    def test_master_tem_busca_de_emergencia_no_topo(self):
        p, pg, pedidos = self.abrir(True)
        pg.click(".page-h .btn.emergencia"); pg.wait_for_timeout(500)
        self.assertEqual([json.loads(x) for x in pedidos], [{"acao": "buscar"}])
        self.assertEqual(p.erros, [])

    def test_master_dispara_gravar_agora(self):
        p, pg, pedidos = self.abrir(True)
        self.assertIn("7 leads do Várzea", pg.inner_text(".rd-lista"))
        pg.click('[data-rodada="gravar"]'); pg.wait_for_timeout(500)
        self.assertEqual(len(pedidos), 1)
        self.assertEqual(json.loads(pedidos[0]), {"acao": "gravar"})
        self.assertEqual(p.erros, [])


class AnexosPedirPeca(unittest.TestCase):
    """Pedir peça com fotos e vídeos (assets/anexos.js, 19/11/2026)."""

    def test_foto_e_video_sobem_e_entram_no_pedido(self):
        import tempfile
        global rpc_falso
        orig = rpc_falso
        pedidos = [{"id": "p-velho", "texto": "Semifinal", "quantidade": 2, "status": "pronto", "criado_em": "2026-11-18T12:00:00Z",
                    "anexos": [{"id": "x1", "caminho": "emp-v/a/1.jpg", "tipo": "foto", "legenda": "<b>gol</b>", "ordem": 1}],
                    "pecas": [{"id": "c1", "pauta": "A virada", "formato": "carrossel", "status": "revisar", "anexo_base": "x1"}]}]

        def com_anexos(nome, args, *a, **k):
            if nome == "nexo_ideias":
                return pedidos
            if nome == "nexo_pedir_ideias":
                return {"ok": True, "id": "p-novo"}
            if nome == "nexo_anexar_ideia":
                return {"ok": True, "anexos": len(args["p_anexos"])}
            return orig(nome, args, *a, **k)
        rpc_falso = com_anexos
        pasta = tempfile.mkdtemp()
        foto, video = pathlib.Path(pasta, "jogo.png"), pathlib.Path(pasta, "lance.mp4")
        import base64
        foto.write_bytes(base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="))
        video.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 64)
        try:
            p = Pagina()
            try:
                pg = p.abrir("/marketing.html", 1500)
                pg.click('.menu [data-aba="ideias"]'); pg.wait_for_timeout(500)
                self.assertTrue(pg.is_visible("#axZona"), "o bloco de anexos aparece")
                self.assertIn("&lt;b&gt;gol&lt;/b&gt;", pg.inner_html(".ax-tiras"), "legenda do anexo vai escapada")
                self.assertIn("Feita a partir da", pg.inner_text(".ax-origem"))
                pg.set_input_files("#axArq", [str(foto), str(video)])
                for _ in range(50):
                    if pg.eval_on_selector_all(".ax-item.pronto", "x => x.length") == 2:
                        break
                    pg.wait_for_timeout(100)
                self.assertEqual(pg.eval_on_selector_all(".ax-item.pronto", "x => x.length"), 2, pg.inner_text("#axGrade"))
                self.assertIn("recebeu 1 foto e 1 vídeo", pg.inner_text("#axFalaTxt"))
                pg.fill(".ax-item input >> nth=0", "torcida")
                self.assertFalse(pg.is_disabled("#idPedir"))
                pg.click("#idPedir"); pg.wait_for_timeout(600)
                ligados = [a for n, a in p.args if n == "nexo_anexar_ideia"]
                self.assertEqual(len(ligados), 1)
                self.assertEqual(ligados[0]["p_pedido"], "p-novo")
                cams = [x["caminho"] for x in ligados[0]["p_anexos"]]
                self.assertTrue(cams[0].startswith("emp-v/") and cams[0].endswith(".jpg"), cams)
                self.assertTrue(cams[1].endswith(".mp4"), cams)
                self.assertEqual(ligados[0]["p_anexos"][0]["legenda"], "torcida")
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()
        finally:
            rpc_falso = orig

    def test_arquivo_de_outro_tipo_e_recusado(self):
        import tempfile
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="ideias"]'); pg.wait_for_timeout(500)
            arq = pathlib.Path(tempfile.mkdtemp(), "planilha.xlsx"); arq.write_bytes(b"PK")
            pg.set_input_files("#axArq", [str(arq)]); pg.wait_for_timeout(300)
            self.assertIn("só fotos", pg.inner_text("#axErro"))
            self.assertEqual(pg.eval_on_selector_all(".ax-item", "x => x.length"), 0)
        finally:
            p.fechar()


class NomeNoTopo(unittest.TestCase):
    """O nome no topo não repete a empresa quando o nome de exibição já a traz (19/11/2026)."""

    def test_nome_da_empresa_nao_repete(self):
        global rpc_falso
        orig = rpc_falso

        def com_nome(nome, args, *a, **k):
            r = orig(nome, args, *a, **k)
            if nome == "nexo_resumo":
                r = {**r, "identidade": {"nome_exibicao": "Onça · NEXO VÁRZEA (teste)"}}
            return r
        rpc_falso = com_nome
        try:
            p = Pagina()
            try:
                pg = p.abrir("/marketing.html", 1500)
                self.assertEqual(pg.inner_text("#nomeEmpresa").upper(), "NEXO VÁRZEA (TESTE) · ONÇA")
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()
        finally:
            rpc_falso = orig


class PaginasLegais(unittest.TestCase):
    """Privacidade e Termos (exigidos pelo Google e pela Meta) e o link no rodapé de todas as telas."""

    def test_links_no_rodape_e_paginas_abrem(self):
        for url, logado in (("/marketing.html", False), ("/", True)):
            p = Pagina(logado=logado)
            try:
                pg = p.abrir(url, 1500)
                hrefs = pg.eval_on_selector_all(".legal-links a", "as => as.filter(a => a.offsetParent).map(a => a.href)")
                self.assertTrue(any(h.endswith("/privacidade.html") for h in hrefs), url)
                self.assertTrue(any(h.endswith("/termos.html") for h in hrefs), url)
            finally:
                p.fechar()
        p = Pagina(logado=False)
        try:
            for pagina, texto in (("/privacidade.html", "Uso Limitado"), ("/termos.html", "Teste grátis e pagamento")):
                pg = p.abrir(pagina, 600)
                self.assertIn(texto, pg.inner_text("main"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

class AvisoMensalidade(unittest.TestCase):
    """Faixa vermelha no topo: 2 dias, 1 dia, vence hoje e vencida (pedido do Ricardo, 19/11/2026)."""

    def tearDown(self):
        SITUACAO.clear()

    def faixa(self, situacao):
        import datetime
        SITUACAO.update({"emp-v": {"tem_assinatura": True, "plano": "inicial", "plano_nome": "Inicial", **situacao}})
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1800)
            el = pg.query_selector(".plano-faixa")
            r = (el.get_attribute("class"), el.inner_text()) if el else (None, "")
            self.assertEqual(p.erros, [])
            return r
        finally:
            p.fechar()

    def em(self, dias):
        import datetime
        # meio da tarde em Brasília daqui a N dias (15:00 BRT = 18:00 UTC)
        d = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).date() + datetime.timedelta(days=dias)
        return f"{d.isoformat()}T18:00:00Z"

    def test_dois_um_e_zero_dias(self):
        for dias, texto in ((2, "vence em 2 dias"), (1, "vence amanhã"), (0, "vence hoje")):
            cls, txt = self.faixa({"status": "ativa", "acesso": "total", "periodo_ate": self.em(dias)})
            self.assertIn("urgente", cls or "", f"{dias} dias: faixa vermelha")
            self.assertIn(texto, txt)
            self.assertIn("Pagar agora", txt)

    def test_tres_dias_ainda_nao_avisa(self):
        cls, _ = self.faixa({"status": "ativa", "acesso": "total", "periodo_ate": self.em(3)})
        self.assertIsNone(cls, "com 3 dias ainda não aparece faixa")

    def test_vencida_continua_vermelha(self):
        cls, txt = self.faixa({"status": "vencida", "acesso": "aviso", "periodo_ate": self.em(-1)})
        self.assertIn("urgente", cls)
        self.assertIn("venceu", txt)

    def test_teste_gratis_acabando(self):
        cls, txt = self.faixa({"status": "teste", "acesso": "total", "dias_teste_restantes": 1, "teste_ate": self.em(1)})
        self.assertIn("urgente", cls)
        self.assertIn("termina amanhã", txt)

    def test_vitalicio_nunca_avisa(self):
        cls, _ = self.faixa({"status": "vitalicia", "acesso": "total", "periodo_ate": None})
        self.assertIsNone(cls)

class EmpresaEmVendas(unittest.TestCase):
    """Master enxerga todas as empresas: Vendas abre a NEXO, nunca a de um cliente por acaso (bug de 19/11/2026: abria a de um cliente)."""

    CTX_MASTER = {"email": "ricardo@nexo.com", "plataforma": True, "empresas": [
        {"id": "emp-g", "nome": "CLIENTE DE TESTE", "slug": "cliente-de-teste-00000", "status": "ativa", "papel": "plataforma",
         "agentes": [{"id": "ag-cliente", "nome": "Prospect", "slug": "prospect", "nivel": 1, "ativo": True}]},
        {"id": "emp-p", "nome": "NEXO Inteligência e Automação", "slug": "nexo-inteligencia", "status": "ativa", "papel": "plataforma",
         "agentes": [{"id": AG_PROSP, "nome": "Prospect", "slug": "prospect", "nivel": 1, "ativo": True}]}]}

    def abrir(self, ctx_json):
        p = Pagina(master=True)
        p.ctx.route("**/rest/v1/rpc/nexo_contexto", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(ctx_json)))
        return p, p.abrir("/", 2000)

    def tearDown(self):
        MC_CLIENTES.clear()

    def test_master_abre_a_nexo_e_ve_o_cliente_pela_ficha(self):
        MC_CLIENTES.extend([mc_cli("emp-g", "CLIENTE DE TESTE", {"status": "vitalicia"})])
        p, pg = self.abrir(self.CTX_MASTER)
        try:
            self.assertEqual(pg.evaluate("window.__prospect.estado.agente"), AG_PROSP, "abre a NEXO, não a do cliente")
            self.assertIsNone(pg.query_selector(".aviso-cliente"))
            self.assertIsNone(pg.query_selector("#selEmpresaP"), "o seletor de empresa saiu")
            pg.click('#nav a[href="#/master"]'); pg.wait_for_timeout(700)
            pg.click('[data-mc-ficha="emp-g"]'); pg.wait_for_timeout(300)
            with pg.expect_navigation():
                pg.click('#drawer [data-mc="ver"]')
            pg.wait_for_timeout(1500)
            self.assertEqual(pg.evaluate("window.__prospect.estado.agente"), "ag-cliente")
            self.assertIn("CLIENTE DE TESTE", pg.inner_text(".aviso-cliente"), "aviso claro de que é empresa de cliente")
            with pg.expect_navigation():
                pg.click("#voltarNexo")
            pg.wait_for_timeout(1500)
            self.assertEqual(pg.evaluate("window.__prospect.estado.agente"), AG_PROSP)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_cliente_so_tem_a_propria_empresa_e_nao_ve_seletor(self):
        ctx = {"email": "dono@cliente.exemplo", "plataforma": False, "empresas": [{**self.CTX_MASTER["empresas"][0], "papel": "dono"}]}
        p, pg = self.abrir(ctx)
        try:
            self.assertEqual(pg.evaluate("window.__prospect.estado.agente"), "ag-cliente")
            self.assertIsNone(pg.query_selector('#nav a[href="#/master"]'), "cliente não vê o Master")
            self.assertIsNone(pg.query_selector(".aviso-cliente"))
        finally:
            p.fechar()

class MasterDeClientes(unittest.TestCase):
    """O Master dentro do Prospect: lista, ficha, bloquear, liberar, pagamento por fora e cliente novo (25/11/2026)."""

    def setUp(self):
        MC_CLIENTES.extend(mc_exemplo())

    def tearDown(self):
        MC_CLIENTES.clear(); MC_ENVIOS.clear(); FALHAR.clear()

    def abrir(self, largura=1440):
        p = Pagina(master=True)
        p.page.set_viewport_size({"width": largura, "height": 900})
        return p, p.abrir("/index.html#/master", 1800)

    def args(self, p, nome):
        return [a for n, a in p.args if n == nome]

    def linha(self, pg, i):
        return pg.inner_text(f'tr[data-mc-abrir="{i}"]')

    def ficha(self, pg, i):
        pg.click(f'[data-mc-ficha="{i}"]'); pg.wait_for_timeout(350)
        return pg.inner_text("#drawer")

    def enviar(self, pg, espera=800):
        pg.click("#mcForm [type=submit]"); pg.wait_for_timeout(espera)

    def test_o_botao_ver_o_painel_fica_no_topo_da_ficha_sem_precisar_rolar(self):
        MC_CLIENTES[:] = mc_exemplo()
        for largura, altura in ((1366, 600), (390, 760)):
            p, pg = self.abrir(largura)
            try:
                pg.set_viewport_size({"width": largura, "height": altura})
                pg.evaluate("mcFicha('academia')"); pg.wait_for_timeout(500)
                caixa = pg.locator('#drawer [data-mc="ver"]').bounding_box()
                self.assertTrue(0 <= caixa["y"] and caixa["y"] + caixa["height"] < altura / 2, f"{largura}x{altura}: {caixa}")
                self.assertEqual(pg.evaluate("""() => { const b = document.querySelector('#drawer [data-mc="ver"]'), r = b.getBoundingClientRect();
                    return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }"""), True)
            finally:
                p.fechar()

    def test_lista_diz_a_situacao_de_cada_um(self):
        p, pg = self.abrir()
        try:
            for i, textos in {"clinica": ["Vence em 3 dias", "dono@clinica.exemplo", "800,00/mês"], "loja": ["Em dia"],
                              "oficina": ["Atrasado há 7 dias", "travado", "+1 login"], "studio": ["Vitalício", "não vence", "sem cobrança"],
                              "demo": ["Bloqueado", "Liberar"], "academia": ["Em teste", "academia@ficcao.exemplo", "convite"],
                              "semplano": ["Sem plano", "sem login"]}.items():
                for x in textos:
                    self.assertIn(x, self.linha(pg, i), i)
            self.assertIsNone(pg.query_selector('tr[data-mc-abrir="antigo"]'), "excluído fica só no filtro Excluídos")
            self.assertIsNone(pg.query_selector('[data-mc-bloquear="semplano"]'))
            self.assertEqual(pg.inner_text('[data-mc-filtro="todos"]').split()[-1], "7")
            self.assertEqual(pg.evaluate("document.querySelectorAll('#main img[src=x]').length"), 0, "nome com HTML aparece como texto")
            pg.click('[data-mc-filtro="excluido"]'); pg.wait_for_timeout(200)
            self.assertIn("Restaurar", self.linha(pg, "antigo"))
            pg.click('[data-mc-filtro="todos"]')
            pg.fill("#mcBusca", "atendente@"); pg.wait_for_timeout(200)
            self.assertEqual(pg.eval_on_selector_all("tr[data-mc-abrir]", "l => l.map(x => x.dataset.mcAbrir)"), ["oficina"])
            pg.fill("#mcBusca", "clinica ex"); pg.wait_for_timeout(200)
            self.assertEqual(pg.eval_on_selector_all("tr[data-mc-abrir]", "l => l.map(x => x.dataset.mcAbrir)"), ["clinica"], "busca sem acento")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_whatsapp_com_link_na_lista_e_na_ficha(self):
        mc = {c["id"]: c for c in MC_CLIENTES}
        mc["clinica"]["whatsapp"] = "81992000000"      # sem o 55, como vem do cadastro
        mc["loja"]["whatsapp"] = "5545999000000"       # já com o 55
        mc["oficina"]["whatsapp"] = None
        mc["demo"]["whatsapp"] = "123"                 # número incompleto não vira link
        p, pg = self.abrir()
        try:
            link = lambda i: pg.eval_on_selector(f'tr[data-mc-abrir="{i}"] a[data-mc-zap]', "a => [a.href, a.target, a.textContent.trim()]")
            self.assertEqual(link("clinica"), ["https://wa.me/5581992000000", "_blank", "(81) 99200-0000"])
            self.assertEqual(link("loja")[0], "https://wa.me/5545999000000")
            for i in ("oficina", "demo"):
                self.assertIsNone(pg.query_selector(f'tr[data-mc-abrir="{i}"] a[data-mc-zap]'), i)
            self.assertIn("sem WhatsApp", self.linha(pg, "oficina"))
            texto = self.ficha(pg, "clinica")
            self.assertIn("(81) 99200-0000", texto)
            self.assertEqual(pg.eval_on_selector("#drawer a[data-mc-zap]", "a => a.href"), "https://wa.me/5581992000000")
            self.assertIsNotNone(pg.query_selector('#drawer [data-mc="copiarfone"]'))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_ficha_sem_numero_deixa_cadastrar_sem_mexer_no_resto(self):
        next(c for c in MC_CLIENTES if c["id"] == "oficina")["whatsapp"] = None
        p, pg = self.abrir()
        try:
            self.assertIn("Sem WhatsApp no cadastro", self.ficha(pg, "oficina"))
            pg.click('#drawer [data-mc="fone"]'); pg.wait_for_timeout(250)
            pg.fill("#mcForm [name=whatsapp]", "999")
            self.enviar(pg, 300)
            self.assertIn("DDD", pg.inner_text("#mcForm .mc-erro"))
            self.assertEqual(self.args(p, "nexo_master_salvar_empresa"), [], "número incompleto não é salvo")
            pg.fill("#mcForm [name=whatsapp]", "(45) 99900-0000")
            self.enviar(pg, 900)
            self.assertEqual(self.args(p, "nexo_master_salvar_empresa"),
                             [{"p_id": "oficina", "p_dados": {"whatsapp": "5545999000000"}}])
            self.assertEqual(pg.eval_on_selector("#drawer a[data-mc-zap]", "a => a.href"), "https://wa.me/5545999000000")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_cliente_comum_nao_ve_nem_chama_o_master(self):
        p = Pagina()
        try:
            pg = p.abrir("/index.html#/master", 1800)
            self.assertIsNone(pg.query_selector('#nav a[href="#/master"]'))
            self.assertIsNone(pg.query_selector("#mcNovo"))
            self.assertEqual([n for n in p.chamadas if n.startswith("nexo_master_")], [])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_bloquear_pede_confirmacao(self):
        p, pg = self.abrir()
        try:
            pg.click('[data-mc-bloquear="loja"]'); pg.wait_for_timeout(200)
            self.assertIn("acesso volta sozinho", pg.inner_text("#modal"))
            pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
            self.assertEqual(self.args(p, "nexo_master_bloquear"), [], "cancelar não bloqueia")
            pg.click('[data-mc-bloquear="loja"]'); pg.click("#mOk"); pg.wait_for_timeout(900)
            self.assertEqual(self.args(p, "nexo_master_bloquear"), [{"p_empresa": "loja"}])
            self.assertIn("Bloqueado", self.linha(pg, "loja"))
            pg.click('[data-mc-bloquear="studio"]'); pg.wait_for_timeout(200)
            self.assertIn("só você libera", pg.inner_text("#modal"), "vitalício avisa que não paga")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_liberar_com_data_antiga_pede_a_data(self):
        FALHAR["liberar"] = True
        p, pg = self.abrir()
        try:
            pg.click('[data-mc-liberar="demo"]'); pg.click("#mOk"); pg.wait_for_timeout(900)
            self.assertIn("já passou", pg.inner_text("#modal"))
            self.enviar(pg)
            self.assertTrue(self.args(p, "nexo_master_liberar")[-1]["p_ate"].endswith("T02:59:00.000Z"), "até o fim do dia escolhido")
            self.assertIn("Em dia", self.linha(pg, "demo"))
            self.assertEqual([e for e in p.erros if "403" not in e], [])
        finally:
            p.fechar()

    def test_atrasado_ganha_mais_prazo(self):
        p, pg = self.abrir()
        try:
            self.ficha(pg, "oficina")
            pg.click('#drawer section [data-mc="liberar"]'); pg.wait_for_timeout(200)
            self.assertIn("Nenhum pagamento é anotado", pg.inner_text("#modal"))
            self.enviar(pg)
            self.assertEqual(len(self.args(p, "nexo_master_liberar")), 1)
            self.assertIn("Em dia", pg.inner_text("#drawer"), "a ficha aberta se atualiza")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_registrar_pagamento(self):
        p, pg = self.abrir()
        try:
            txt = self.ficha(pg, "oficina")
            for x in ("Atrasado há 7 dias", "Pago por fora", "atendente@teste.exemplo", "Venceu em"):
                self.assertIn(x, txt)
            pg.click('#drawer [data-mc="pagamento"]'); pg.wait_for_timeout(200)
            self.assertIn("não cobra nem movimenta dinheiro", pg.inner_text("#modal"))
            self.assertEqual(pg.input_value("#mcForm [name=valor]"), "400,00")
            pg.check('#mcForm [name=meses][value="12"]')
            self.assertEqual(pg.input_value("#mcForm [name=valor]"), "4000,00")
            pg.fill("#mcForm [name=valor]", "abc"); self.enviar(pg, 300)
            self.assertIn("Confira o valor", pg.inner_text(".mc-erro"))
            self.assertEqual(self.args(p, "nexo_master_registrar_pagamento"), [])
            pg.fill("#mcForm [name=valor]", "R$ 3.900,50")
            pg.evaluate("() => { const b = document.querySelector('#mcForm [type=submit]'); b.click(); b.click(); }")
            pg.wait_for_timeout(1200)
            self.assertEqual(self.args(p, "nexo_master_registrar_pagamento"),
                             [{"p_empresa": "oficina", "p_meses": 12, "p_valor_centavos": 390050}], "clique duplo manda uma vez só")
            self.assertIn("Pago até", pg.inner_text("#toast"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_vitalicio_e_sem_plano_nao_tem_pagamento(self):
        p, pg = self.abrir()
        try:
            self.ficha(pg, "studio")
            self.assertIsNone(pg.query_selector('#drawer [data-mc="pagamento"]'))
            self.assertIsNone(pg.query_selector('#drawer [data-mc="data"]'))
            pg.click('#drawer [data-mc="fechar"]'); pg.wait_for_timeout(400)
            self.ficha(pg, "semplano")
            self.assertIsNone(pg.query_selector('#drawer [data-mc="pagamento"]'))
            self.assertIsNone(pg.query_selector('#drawer [data-mc="bloquear"]'))
            self.assertIn("Escolher plano", pg.inner_text("#drawer"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_logins_nova_senha_e_tirar_acesso(self):
        p, pg = self.abrir()
        try:
            pedidos = []
            pg.on("request", lambda r: "/auth/v1/recover" in r.url and pedidos.append(r.post_data))
            self.ficha(pg, "oficina")
            self.assertEqual(len(pg.query_selector_all("#drawer [data-mc-tirar]")), 1, "o dono não pode ser retirado")
            pg.click('#drawer [data-mc-senha="atendente@teste.exemplo"]'); pg.wait_for_timeout(200)
            self.assertEqual(pedidos, [], "só manda depois de confirmar")
            pg.click("#mOk"); pg.wait_for_timeout(900)
            self.assertEqual(len(pedidos), 1)
            self.assertIn("atendente@teste.exemplo", pedidos[0])
            pg.click("#drawer [data-mc-tirar]"); pg.click("#mOk"); pg.wait_for_timeout(900)
            self.assertEqual(self.args(p, "nexo_remover_acesso"), [{"p_empresa": "oficina", "p_user": "u-e", "p_convite": None}])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_trocar_plano_de_bloqueado_nao_libera(self):
        p, pg = self.abrir()
        try:
            self.ficha(pg, "demo")
            pg.click('#drawer [data-mc="plano"]'); pg.wait_for_timeout(200)
            self.assertIn("não libera o acesso", pg.inner_text("#modal"))
            pg.select_option("#mcForm [name=plano]", "inicial"); self.enviar(pg)
            self.assertEqual(self.args(p, "nexo_master_salvar_assinatura")[-1]["p_dados"], {"plano": "inicial", "liberado": False})
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_trocar_para_vitalicio_e_mudar_data(self):
        p, pg = self.abrir()
        try:
            self.ficha(pg, "loja")
            pg.click('#drawer [data-mc="plano"]'); pg.wait_for_timeout(200)
            pg.select_option("#mcForm [name=cobranca]", "vitalicia"); self.enviar(pg)
            self.assertEqual(self.args(p, "nexo_master_salvar_assinatura")[-1]["p_dados"],
                             {"plano": "profissional", "liberado": True, "status": "vitalicia"})
            pg.click('#drawer [data-mc="data"]'); pg.wait_for_timeout(200)
            pg.fill("#mcForm [name=ate]", "2020-01-01"); self.enviar(pg, 300)
            self.assertIn("de hoje em diante", pg.inner_text(".mc-erro"))
            pg.fill("#mcForm [name=ate]", mc_dia(60)[:10]); self.enviar(pg)
            self.assertEqual(list(self.args(p, "nexo_master_salvar_assinatura")[-1]["p_dados"]), ["periodo_ate"])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_novo_cliente_exige_plano_e_mostra_o_convite(self):
        p, pg = self.abrir()
        try:
            pg.click("#mcNovo"); pg.wait_for_timeout(200)
            pg.fill("#mcForm [name=nome]", "Ótica Boa Visão")
            pg.fill("#mcForm [name=email]", "repetido@x.com")
            self.enviar(pg, 300)
            self.assertIn("Escolha o plano", pg.inner_text(".mc-erro"))
            self.assertEqual(self.args(p, "nexo_master_novo_cliente"), [])
            pg.select_option("#mcForm [name=plano]", "inicial"); self.enviar(pg)
            self.assertIn("já é login de Loja Modelo", pg.inner_text(".mc-erro"))
            pg.fill("#mcForm [name=email]", "Nova@X.com"); self.enviar(pg, 1200)
            m = pg.inner_text("#modal")
            self.assertIn("não manda e-mail", m)
            self.assertIn("?convite=nova%40x.com", m)
            self.assertIn("Ótica Boa Visão", pg.inner_text("#mcLista"))
            pg.click("#mcDepois"); pg.wait_for_timeout(400)
            self.assertIn("Ótica Boa Visão", pg.inner_text("#drawer"), "abre a ficha do cliente novo")
            self.assertEqual([e for e in p.erros if "403" not in e], [])
        finally:
            p.fechar()

    def test_excluir_exige_o_nome(self):
        p, pg = self.abrir()
        try:
            self.ficha(pg, "loja")
            pg.click('#drawer [data-mc="excluir"]'); pg.wait_for_timeout(200)
            pg.fill("#mcForm [name=nome]", "loja"); self.enviar(pg, 300)
            self.assertIn("não confere", pg.inner_text(".mc-erro"))
            self.assertEqual(self.args(p, "nexo_master_excluir_cliente"), [])
            pg.fill("#mcForm [name=nome]", "Loja Modelo"); self.enviar(pg)
            self.assertEqual(self.args(p, "nexo_master_excluir_cliente"), [{"p_empresa": "loja", "p_confirmacao": "Loja Modelo"}])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_celular_sem_rolagem_para_o_lado(self):
        p, pg = self.abrir(390)
        try:
            largo = ("() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll("
                     "'#main .card, #drawer.on, #drawer.on .drawer-b, #modal.on')].map(e => e.scrollWidth - e.clientWidth)]")

            def cabe(onde):
                m = pg.evaluate(largo)
                self.assertLessEqual(m[0], 390, onde)
                self.assertTrue(all(x <= 1 for x in m[1:]), f"{onde}: {m}")

            cabe("lista")
            self.assertIsNotNone(pg.query_selector('#bottom a[href="#/master"]'), "o Master está na barra do celular")
            self.ficha(pg, "oficina"); cabe("ficha")
            pg.click('#drawer [data-mc="pagamento"]'); pg.wait_for_timeout(300); cabe("janela")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    # ---- envio automático da IA, liberado por empresa (25/11/2026)
    def envios(self):
        MC_ENVIOS.extend([mc_envio("casa", "NEXO Exemplo", liberado=True), mc_envio("loja", "Loja Modelo", numero="5541900000002"),
                          mc_envio("semnum", "Sem Número <img src=x onerror=alert(1)>", numero=None, modo="sombra", ativo=False),
                          mc_envio("velho", "Cliente Antigo", excluida=True)])

    def linha_envio(self, pg, i):
        return pg.inner_text(f'[data-mc-envio-linha="{i}"]')

    def test_envio_da_ia_mostra_quem_esta_liberado(self):
        self.envios()
        p, pg = self.abrir()
        try:
            self.assertIn("Envio automático da IA", pg.inner_text("#mcEnvios"))
            for i, textos in {"casa": ["NEXO Exemplo", "Liberado", "Bloquear envio", "Autônomo", "5541900000001"],
                              "loja": ["Não liberado", "Liberar envio"], "semnum": ["Falta o número", "Desligado"], "velho": ["Excluído"]}.items():
                for x in textos:
                    self.assertIn(x, self.linha_envio(pg, i), i)
            for i in ("semnum", "velho"):
                self.assertIsNone(pg.query_selector(f'[data-mc-envio="{i}"]'), i + " não tem botão de liberar")
            self.assertEqual(pg.evaluate("document.querySelectorAll('#main img[src=x]').length"), 0)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_liberar_envio_pede_confirmacao_e_manda_o_numero_conferido(self):
        self.envios()
        p, pg = self.abrir()
        try:
            pg.click('[data-mc-envio="loja"]'); pg.wait_for_timeout(200)
            t = pg.inner_text("#modal")
            self.assertIn("5541900000002", t); self.assertIn("mensagens de verdade", t)
            pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
            self.assertEqual(self.args(p, "nexo_master_sdr_envio"), [], "cancelar não libera")
            pg.click('[data-mc-envio="loja"]'); pg.click("#mOk"); pg.wait_for_timeout(900)
            self.assertEqual(self.args(p, "nexo_master_sdr_envio"), [{"p_empresa": "loja", "p_liberado": True, "p_numero": "5541900000002"}])
            self.assertIn("Bloquear envio", self.linha_envio(pg, "loja"))
            pg.click('[data-mc-envio="casa"]'); pg.wait_for_timeout(200)
            self.assertIn("deixa de enviar", pg.inner_text("#modal"))
            pg.click("#mOk"); pg.wait_for_timeout(900)
            self.assertEqual(self.args(p, "nexo_master_sdr_envio")[-1], {"p_empresa": "casa", "p_liberado": False, "p_numero": "5541900000001"})
            self.assertIn("Não liberado", self.linha_envio(pg, "casa"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_numero_que_mudou_avisa_e_nao_marca_como_liberado(self):
        self.envios(); FALHAR["numero_mudou"] = True
        p, pg = self.abrir()
        try:
            pg.click('[data-mc-envio="loja"]'); pg.click("#mOk"); pg.wait_for_timeout(900)
            self.assertIn("mudou", pg.inner_text("#toast"))
            self.assertIn("Não liberado", self.linha_envio(pg, "loja"))
            self.assertEqual(p.chamadas.count("nexo_master_sdr_envios"), 2, "a lista é buscada de novo")
        finally:
            p.fechar()

    def test_sem_a_atualizacao_do_banco_o_master_continua_normal(self):
        FALHAR["sem_envios"] = True
        p, pg = self.abrir()
        try:
            self.assertIn("Loja Modelo", self.linha(pg, "loja"))
            self.assertEqual(pg.inner_text("#mcEnvios").strip(), "")
        finally:
            p.fechar()

    def test_envio_da_ia_cabe_no_celular(self):
        self.envios()
        p, pg = self.abrir(390)
        try:
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 390)
            self.assertLessEqual(pg.evaluate("Math.max(...[...document.querySelectorAll('#mcEnvios, #mcEnvios *')].map(e => e.getBoundingClientRect().right))"), 390)
        finally:
            p.fechar()


class Rodizio(unittest.TestCase):
    """Rodízio entre vendedoras, tela de quem administra (26/11/2026). Opcional: desligado ou indisponível, nada muda."""

    def setUp(self):
        self.antes = list(EMPRESAS_P)
        EMPRESAS_P[:] = [{**self.antes[0], "id": i, "nome": f"Empresa {i}", "status": "abordar"} for i in ("l1", "l2", "l3")]

    def tearDown(self):
        EMPRESAS_P[:] = self.antes
        ROD.clear(); PAPEL_PROSPECT.clear(); FALHAR.clear()

    def abrir(self, rota="/index.html#/rodizio", largura=1440, ligado=True):
        ROD.update(rod_exemplo(ligado))
        p = Pagina()
        p.page.set_viewport_size({"width": largura, "height": 900})
        return p, p.abrir(rota, 1800)

    def args(self, p, nome):
        return [a for n, a in p.args if n == nome]

    def test_sem_a_ferramenta_nada_muda(self):
        p = Pagina()
        try:
            pg = p.abrir("/index.html#/crm", 1800)
            self.assertIsNone(pg.query_selector('#nav a[href="#/rodizio"]'))
            self.assertIsNone(pg.query_selector(".rod-abas"))
            self.assertIsNone(pg.query_selector(".rod-selo"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_desligado_mostra_o_menu_mas_clientes_continua_igual(self):
        p, pg = self.abrir("/index.html#/crm", ligado=False)
        try:
            self.assertIsNotNone(pg.query_selector('#nav a[href="#/rodizio"]'))
            self.assertIsNone(pg.query_selector(".rod-abas"))
            self.assertIsNone(pg.query_selector(".rod-selo"))
        finally:
            p.fechar()

    def test_editor_e_leitor_nao_veem_nem_chamam(self):
        for papel in ("editor", "leitor"):
            PAPEL_PROSPECT[:] = [papel]
            p, pg = self.abrir("/index.html#/crm")
            try:
                self.assertIsNone(pg.query_selector('#nav a[href="#/rodizio"]'), papel)
                self.assertEqual([n for n in p.chamadas if n.startswith("nexo_rodizio_")], [], papel)
            finally:
                p.fechar()

    def test_cada_vendedora_tem_as_acoes_da_situacao_dela(self):
        p, pg = self.abrir()
        try:
            self.assertIn("Rodízio ligado", pg.inner_text("#main"))
            acoes = lambda i: pg.eval_on_selector_all(f'[data-rod-linha="{i}"] [data-rod]', "l => l.map(x => x.dataset.rod)")
            self.assertEqual(acoes("v1"), ["link", "senha", "editar", "pausar", "excluir"])
            self.assertEqual(acoes("v2"), ["link", "editar", "pausar", "excluir"])
            self.assertEqual(acoes("v3"), ["editar", "pausar", "excluir"])
            self.assertIn("Próxima da vez: Bia", pg.inner_text("#main"))
            self.assertEqual(pg.evaluate("document.querySelectorAll('#main img[src=x]').length"), 0)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_criar_vendedora_mostra_a_mensagem_com_o_link(self):
        p, pg = self.abrir()
        try:
            pg.click("#rodNova"); pg.wait_for_timeout(200)
            pg.click("#rodForm [type=submit]"); pg.wait_for_timeout(200)
            self.assertIn("Informe o nome", pg.inner_text("#modal"))
            self.assertEqual(self.args(p, "nexo_rodizio_salvar_vendedora"), [])
            pg.fill("#rodForm [name=nome]", "Duda"); pg.fill("#rodForm [name=email]", "Duda@Exemplo.com"); pg.fill("#rodForm [name=whatsapp]", "(41) 90000-0009")
            pg.click("#rodForm [type=submit]"); pg.wait_for_timeout(900)
            a = self.args(p, "nexo_rodizio_salvar_vendedora")[-1]
            self.assertEqual((a["p_empresa"], a["p_id"], a["p_dados"]["nome"]), ("emp-p", None, "Duda"))
            self.assertIn("?convite=duda%40exemplo.com", pg.inner_text("#rodMsg"))
            href = pg.get_attribute("#modal a.btn.pri", "href")
            self.assertTrue(href.startswith("https://wa.me/5541900000009?text="), href)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_ligar_pergunta_se_reparte_e_desligar_confirma(self):
        p, pg = self.abrir(ligado=False)
        try:
            pg.click("#rodLigar"); pg.wait_for_timeout(200)
            self.assertIn("as 2 empresas", pg.inner_text("#modal"))
            pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
            self.assertEqual(self.args(p, "nexo_rodizio_ligar"), [])
            pg.click("#rodLigar"); pg.click("#rodForm [type=submit]"); pg.wait_for_timeout(900)
            self.assertEqual(self.args(p, "nexo_rodizio_ligar"), [{"p_empresa": "emp-p", "p_repartir": True}])
            pg.click("#rodDesligar"); pg.wait_for_timeout(200)
            self.assertIn("voltam a ser as de sempre", pg.inner_text("#modal"))
            pg.click("#mOk"); pg.wait_for_timeout(900)
            self.assertEqual(len(self.args(p, "nexo_rodizio_desligar")), 1)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_pausar_e_excluir_pedem_confirmacao(self):
        p, pg = self.abrir()
        try:
            pg.click('[data-rod="pausar"][data-id="v1"]'); pg.wait_for_timeout(200)
            pg.check("#rodForm [name=repartir]"); pg.click("#rodForm [type=submit]"); pg.wait_for_timeout(900)
            self.assertEqual(self.args(p, "nexo_rodizio_pausar"), [{"p_empresa": "emp-p", "p_id": "v1", "p_pausar": True, "p_repartir": True}])
            pg.click('[data-rod="excluir"][data-id="v2"]'); pg.wait_for_timeout(200)
            pg.fill("#rodForm [name=nome]", "outra"); pg.click("#rodForm [type=submit]"); pg.wait_for_timeout(300)
            self.assertIn("não confere", pg.inner_text("#modal"))
            self.assertEqual(self.args(p, "nexo_rodizio_excluir"), [])
            pg.fill("#rodForm [name=nome]", "bia"); pg.click("#rodForm [type=submit]"); pg.wait_for_timeout(900)
            self.assertEqual(self.args(p, "nexo_rodizio_excluir"), [{"p_empresa": "emp-p", "p_id": "v2", "p_confirmacao": "bia"}])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_recusa_do_banco_aparece_em_portugues(self):
        p, pg = self.abrir()
        try:
            pg.click("#rodNova"); pg.fill("#rodForm [name=nome]", "Duda"); pg.fill("#rodForm [name=email]", "duda@exemplo.com")
            FALHAR["rodizio"] = "pedido_invalido: o plano permite 5 logins e todos estão em uso"
            pg.click("#rodForm [type=submit]"); pg.wait_for_timeout(700)
            self.assertIn("O plano permite 5 logins", pg.inner_text("#modal"))
        finally:
            p.fechar()

    def test_clientes_mostra_para_quem_caiu_e_filtra_por_vendedora(self):
        p, pg = self.abrir("/index.html#/crm")
        try:
            abas = " ".join(pg.inner_text(".rod-abas").split())
            for t in ("Todas 3", "Ana 2", "Bia 1", "+ Vendedora"):
                self.assertIn(t, abas)
            self.assertIn("para Ana", pg.inner_text('#crmCorpo [data-id="l1"]').replace("PARA ANA", "para Ana"))
            todos = pg.eval_on_selector_all("#crmCorpo [data-id]", "l => l.map(x => x.dataset.id)")
            self.assertEqual(sorted(todos), ["l1", "l2", "l3"])
            pg.click('[data-rod-aba="v2"]'); pg.wait_for_timeout(200)
            self.assertEqual(pg.eval_on_selector_all("#crmCorpo [data-id]", "l => l.map(x => x.dataset.id)"), ["l2"])
            pg.click('[data-rod-aba=""]'); pg.wait_for_timeout(200)
            pg.click('#crmCorpo [data-id="l1"] .nm'); pg.wait_for_timeout(900)
            pg.select_option("#rodPassar", "v2"); pg.wait_for_timeout(700)
            self.assertEqual(self.args(p, "nexo_rodizio_passar"), [{"p_empresa": "emp-p", "p_lead": "l1", "p_id": "v2"}])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_cabe_no_celular(self):
        p, pg = self.abrir(largura=390)
        try:
            for onde in ("rodizio", "crm"):
                pg.evaluate(f"location.hash = '#/{onde}'"); pg.wait_for_timeout(600)
                self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 390, onde)
        finally:
            p.fechar()


class TelaDaVendedora(unittest.TestCase):
    """A vendedora só faz prospecção: Meus contatos e Ajuda, sem chamar nada das outras telas."""

    def setUp(self):
        PAPEL_PROSPECT[:] = ["vendedora"]; VEND.update(vend_exemplo())

    def tearDown(self):
        VEND.clear(); PAPEL_PROSPECT.clear(); FALHAR.clear()

    def abrir(self, rota="/index.html", largura=1440):
        p = Pagina()
        p.page.set_viewport_size({"width": largura, "height": 900})
        return p, p.abrir(rota, 1800)

    def args(self, p, nome):
        return [a for n, a in p.args if n == nome]

    def test_so_meus_contatos_e_ajuda_e_nenhuma_funcao_das_outras_telas(self):
        for rota in ("/index.html", "/index.html#/campanhas", "/index.html#/master", "/index.html#/plano"):
            p, pg = self.abrir(rota)
            try:
                self.assertEqual(pg.eval_on_selector_all("#nav a span", "l => l.map(x => x.textContent)"), ["Meus contatos", "Ajuda"], rota)
                self.assertIn("Olá, Ana", pg.inner_text("#main"), rota)
                # além das dela: o contexto e o que a tela de entrada já chama para qualquer pessoa (convite e planos públicos)
                livres = {"nexo_contexto", "nexo_aceitar_convites", "nexo_planos_publicos", "nexo_planos_vitrine"}
                outras = [n for n in p.chamadas if n not in livres and not n.startswith("nexo_vendedora_")]
                self.assertEqual(outras, [], rota)
                self.assertTrue(pg.eval_on_selector("#btnEquipeP", "e => e.classList.contains('oculto')"))
                self.assertEqual(p.erros, [], rota)
            finally:
                p.fechar()

    def test_cartao_tem_mensagem_whatsapp_e_nao_aceita_link_malicioso(self):
        p, pg = self.abrir()
        try:
            self.assertIn("Você tem 4 empresas, 2 para abordar", pg.inner_text("#main"))
            href = pg.get_attribute('[data-vd-wa="m1"]', "href")
            self.assertTrue(href.startswith("https://wa.me/5541900000007?text=Oi"), href)
            self.assertIsNone(pg.query_selector('[data-vd-wa="m2"]'))
            self.assertIn("Sem WhatsApp salvo", pg.inner_text('[data-vd="m2"]'))
            self.assertEqual(pg.evaluate("document.querySelectorAll('#main img[src=x]').length"), 0)
            self.assertEqual(pg.evaluate("[...document.querySelectorAll('#main a')].filter(a => a.href.startsWith('javascript:')).length"), 0)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_marcar_anotar_e_nao_contatar(self):
        p, pg = self.abrir()
        try:
            pg.click('[data-vd-abordado="m1"]'); pg.wait_for_timeout(700)
            self.assertEqual(self.args(p, "nexo_vendedora_mudar"), [{"p_lead": "m1", "p_status": "abordado", "p_nota": None}])
            self.assertIsNone(pg.query_selector('[data-vd="m1"]'), "saiu de A abordar")
            pg.click('[data-vd-anotar="m2"]'); pg.wait_for_timeout(200)
            pg.click("#vdForm [type=submit]"); pg.wait_for_timeout(200)
            self.assertIn("Escreva a anotação", pg.inner_text("#modal"))
            pg.fill("#vdForm [name=texto]", "Ligar semana que vem"); pg.click("#vdForm [type=submit]"); pg.wait_for_timeout(700)
            self.assertEqual(self.args(p, "nexo_vendedora_anotar"), [{"p_lead": "m2", "p_texto": "Ligar semana que vem", "p_retorno": None}])
            pg.select_option('[data-vd-sit="m2"]', "nao_contatar"); pg.wait_for_timeout(200)
            pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
            self.assertEqual(len(self.args(p, "nexo_vendedora_mudar")), 1, "cancelar não muda")
            pg.click('[data-vd-filtro="abordado"]'); pg.wait_for_timeout(200)
            self.assertIn("1 anotação", pg.inner_text('[data-vd="m3"]'))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_rodizio_desligado_explica(self):
        FALHAR["rodizio"] = "rodizio_desligado"
        p, pg = self.abrir()
        try:
            self.assertIn("O rodízio está desligado", pg.inner_text("#main"))
        finally:
            p.fechar()

    def test_ajuda_e_celular(self):
        p, pg = self.abrir(largura=390)
        try:
            self.assertEqual(pg.evaluate("document.querySelectorAll('.ap-rapido').length"), 0, "sem o botão de cores")
            self.assertTrue(pg.evaluate("[...document.querySelectorAll('[data-marca]')].some(b => b.disabled && b.getBoundingClientRect().width > 0)"), "o logo continua à vista")
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 390)
            self.assertLessEqual(pg.evaluate("Math.max(...[...document.querySelectorAll('#main .card, #main .btn')].map(e => e.getBoundingClientRect().right))"), 390)
            pg.evaluate("location.hash = '#/ajuda'"); pg.wait_for_timeout(500)
            t = pg.inner_text("#main")
            self.assertIn("Abrir WhatsApp", t); self.assertNotIn("Buscas", t)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class ClienteBloqueado(unittest.TestCase):
    """O que o cliente vê quando a NEXO bloqueia: pagar e voltar; vitalício fala com a NEXO (25/11/2026)."""

    SIT = {"tem_assinatura": True, "acesso": "leitura", "status": "suspensa", "status_gravado": "suspensa", "plano": "inicial",
           "plano_nome": "Inicial", "preco_centavos": 20000, "recursos": ["prospect"], "bloqueado_nexo": True, "bloqueado_em": "2026-11-24T12:00:00Z",
           "era_vitalicio": False}

    def tearDown(self):
        SITUACAO.clear(); MEU_PLANO.clear(); MINHAS_FATURAS.clear()

    def abrir(self, papel="dono", pode_pedir=True, **sit):
        SITUACAO["emp-p"] = {**self.SIT, **sit}
        MEU_PLANO.update({"pode_pedir": pode_pedir, "pagamento_ligado": True, "planos": PLANOS_CLIENTE, "situacao": SITUACAO["emp-p"]})
        p = Pagina(com_onca=False)
        if papel != "dono":
            c = contexto(False)
            c["empresas"][0]["papel"] = papel
            p.ctx.route("**/rest/v1/rpc/nexo_contexto", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(c)))
        return p, p.abrir("/index.html", 2000)

    def test_dono_ve_o_bloqueio_vai_ao_meu_plano_e_pode_pagar(self):
        p, pg = self.abrir()
        try:
            trava = pg.inner_text(".plano-trava")
            self.assertIn("Seu acesso está bloqueado", trava)
            self.assertIn("volta sozinho", trava)
            pg.click(".plano-trava a"); pg.wait_for_timeout(900)
            txt = pg.inner_text("#mpHost")
            self.assertIn("Acesso bloqueado. Pague abaixo para voltar", txt)
            self.assertIn("Bloqueado", txt)
            self.assertIsNotNone(pg.query_selector('[data-mp-pagar="inicial"]'), "o botão de pagar a mensalidade aparece")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_vitalicio_bloqueado_nao_tem_botao_de_pagar(self):
        p, pg = self.abrir(era_vitalicio=True)
        try:
            self.assertIn("Fale com a NEXO", pg.inner_text(".plano-trava"))
            pg.click(".plano-trava a"); pg.wait_for_timeout(900)
            self.assertIn("Fale com a NEXO", pg.inner_text("#mpHost"))
            self.assertEqual(len(pg.query_selector_all("[data-mp-pagar], [data-mp-plano]")), 0)
            self.assertNotIn("Pagar agora", pg.inner_text("#main"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_quem_nao_paga_e_mandado_ao_dono(self):
        p, pg = self.abrir(papel="editor", pode_pedir=False)
        try:
            self.assertIn("dono da conta", pg.inner_text(".plano-trava"))
            self.assertNotIn("e pagar", pg.inner_text(".plano-trava a"))
            pg.click(".plano-trava a"); pg.wait_for_timeout(900)
            self.assertEqual(len(pg.query_selector_all("[data-mp-pagar]")), 0)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_pagamento_por_fora_aparece_com_esse_nome(self):
        MINHAS_FATURAS.append({"competencia": "2026-11-01", "plano_nome": "Inicial", "valor_centavos": 20000, "status": "paga",
                               "pago_em": "2026-11-25T12:00:00Z", "meio": "por_fora", "meses": 1})
        p, pg = self.abrir()
        try:
            pg.click(".plano-trava a"); pg.wait_for_timeout(900)
            self.assertIn("Pago por fora em 25/11/2026", pg.inner_text(".mp-faturas"))
        finally:
            p.fechar()


class MeuPlano(unittest.TestCase):
    """Aba Meu plano (Marketing) e o Master com pedidos, vitalício e usuários (19/11/2026)."""

    def tearDown(self):
        MEU_PLANO.clear()

    def abrir_plano(self, p):
        pg = p.abrir("/marketing.html", 1500)
        pg.click('.menu [data-aba="plano"]'); pg.wait_for_timeout(500)
        return pg

    def test_cliente_ve_os_planos_e_pede_troca(self):
        MEU_PLANO.update({"pode_pedir": True, "planos": PLANOS_CLIENTE, "situacao": {"tem_assinatura": True, "acesso": "total", "status": "teste",
                          "plano": "inicial", "plano_nome": "Inicial", "preco_centavos": 20000, "dias_teste_restantes": 2, "teste_ate": "2026-11-21T13:00:00Z"}})
        p = Pagina()
        try:
            pg = self.abrir_plano(p)
            sec = '[data-sec="plano"]'
            self.assertIn("Inicial", pg.inner_text(sec + " .mp-atual"))
            self.assertIn("faltam 2 dias", pg.inner_text(sec + " .mp-atual"))
            self.assertEqual(pg.eval_on_selector_all(sec + " .ct-v-plano h3", "hs => hs.map(h => h.textContent)"), ["Inicial", "Profissional", "Completo"])
            self.assertIn("Seu plano atual", pg.inner_text(sec + " .mp-este"))
            self.assertIsNone(pg.query_selector(sec + " .ct-v-desc b"), "descrição do plano sai como texto, nunca como HTML")
            pg.on("dialog", lambda d: d.accept())
            pg.click(sec + ' [data-mp-plano="completo"]'); pg.wait_for_timeout(500)
            args = [a for n, a in p.args if n == "nexo_pedir_plano"][-1]
            self.assertEqual(args, {"p_empresa": "emp-v", "p_plano": "completo"})
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_leitor_so_ve_e_vitalicio_aparece(self):
        MEU_PLANO.update({"pode_pedir": False, "planos": PLANOS_CLIENTE, "situacao": {"tem_assinatura": True, "acesso": "total", "status": "vitalicia",
                          "plano": "completo", "plano_nome": "Completo", "preco_centavos": 80000}})
        p = Pagina()
        try:
            pg = self.abrir_plano(p)
            txt = pg.inner_text('[data-sec="plano"]')
            self.assertIn("Vitalício", txt)
            self.assertIn("sem mensalidade", txt)
            self.assertIn("Só o dono ou um administrador", txt)
            self.assertIsNone(pg.query_selector("[data-mp-plano]"), "quem não é dono nem admin não pede troca")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_a_migracao_avisa(self):
        p = Pagina()
        try:
            p.ctx.route("**/rest/v1/rpc/nexo_meu_plano", lambda r: r.fulfill(status=404, content_type="application/json",
                        body='{"code":"PGRST202","message":"Could not find the function public.nexo_meu_plano"}'))
            pg = self.abrir_plano(p)
            self.assertIn("20261119140000", pg.inner_text('[data-sec="plano"]'))
        finally:
            p.fechar()

    def test_pagar_abre_o_checkout_da_infinitepay(self):
        MEU_PLANO.update({"pode_pedir": True, "pagamento_ligado": True, "planos": PLANOS_CLIENTE, "situacao": {"tem_assinatura": True, "acesso": "total",
                          "status": "teste", "plano": "inicial", "plano_nome": "Inicial", "preco_centavos": 20000, "dias_teste_restantes": 2}})
        p = Pagina()
        try:
            pedidos = []
            def servidor(r):
                pedidos.append((r.request.headers.get("authorization", ""), json.loads(r.request.post_data or "{}")))
                r.fulfill(status=200, content_type="application/json", body='{"link":"https://checkout.infinitepay.io/teste-nexo"}')
            p.ctx.route("**/functions/v1/nexo-pagamento", servidor)
            p.ctx.route("https://checkout.infinitepay.io/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<h1>Checkout InfinitePay</h1>"))
            pg = self.abrir_plano(p)
            sec = '[data-sec="plano"]'
            self.assertIn("Pagar mensalidade", pg.inner_text(sec + " .mp-este"), "no teste grátis o plano atual já pode ser pago")
            self.assertIn("Pix ou cartão", pg.inner_text(sec))
            self.assertIsNone(pg.query_selector(sec + " [data-mp-plano]"), "com o pagamento ligado não tem pedido de troca")
            with pg.expect_navigation():
                pg.click(sec + ' [data-mp-pagar="completo"]')
            self.assertEqual(pg.url, "https://checkout.infinitepay.io/teste-nexo")
            self.assertEqual(pedidos[0][1], {"acao": "pagar", "empresa": "emp-v", "plano": "completo", "ciclo": "mensal"})
            self.assertTrue(pedidos[0][0].startswith("Bearer "), "vai com o login de quem está pagando")
        finally:
            p.fechar()

    def test_erro_do_pagamento_aparece_e_o_botao_volta(self):
        MEU_PLANO.update({"pode_pedir": True, "pagamento_ligado": True, "planos": PLANOS_CLIENTE, "situacao": {"tem_assinatura": True, "acesso": "total",
                          "status": "ativa", "plano": "inicial", "plano_nome": "Inicial", "preco_centavos": 20000, "periodo_ate": "2099-01-01T00:00:00Z"}})
        p = Pagina()
        try:
            p.ctx.route("**/functions/v1/nexo-pagamento", lambda r: r.fulfill(status=503, content_type="application/json",
                        body='{"erro":"INFINITEPAY_NOT_ENABLED","mensagem":"O checkout da InfinitePay está desligado na conta da NEXO."}'))
            pg = self.abrir_plano(p)
            sec = '[data-sec="plano"]'
            self.assertIn("Seu plano atual", pg.inner_text(sec + " .mp-este"), "pago até longe: não pede mensalidade agora")
            pg.click(sec + ' [data-mp-pagar="completo"]'); pg.wait_for_timeout(500)
            self.assertIn("checkout da InfinitePay está desligado", pg.inner_text("#toast"))
            self.assertEqual(pg.inner_text(sec + ' [data-mp-pagar="completo"]'), "Assinar e pagar")
        finally:
            p.fechar()

    def test_volta_do_checkout_confere_e_abre_meu_plano(self):
        MEU_PLANO.update({"pode_pedir": True, "pagamento_ligado": True, "planos": PLANOS_CLIENTE, "situacao": {"tem_assinatura": True, "acesso": "total",
                          "status": "ativa", "plano": "completo", "plano_nome": "Completo", "preco_centavos": 80000, "periodo_ate": "2026-12-19T12:00:00Z"}})
        p = Pagina()
        try:
            pedidos = []
            def servidor(r):
                pedidos.append(json.loads(r.request.post_data or "{}"))
                r.fulfill(status=200, content_type="application/json", body='{"resultado":"pago","pago_ate":"2026-12-19T12:00:00Z"}')
            p.ctx.route("**/functions/v1/nexo-pagamento", servidor)
            pg = p.abrir("/marketing.html?pagamento=volta&order_nsu=ABCDEFGHIJKLMNOPQRSTUVWXYZ12&transaction_nsu=T-1&slug=fat9&capture_method=pix", 2500)
            self.assertEqual(pedidos[0], {"acao": "conferir", "order_nsu": "ABCDEFGHIJKLMNOPQRSTUVWXYZ12", "transaction_nsu": "T-1", "slug": "fat9"})
            self.assertIn("Pagamento confirmado", pg.inner_text("#toast"))
            self.assertTrue(pg.is_visible('[data-sec="plano"]'), "abre a aba Meu plano")
            self.assertNotIn("order_nsu", pg.url, "o endereço fica limpo")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_master_filtra_pedidos_libera_vitalicio_e_ve_usuarios(self):
        MASTER_EMPRESAS.append({"id": "emp-x", "nome": "Loja Pedido", "slug": "loja", "status": "ativa", "origem": "cadastro", "membros": 1, "agentes": 0,
                                "dono_email": "loja@cliente.com", "situacao": {**SIT_INTERNO, "plano": "inicial", "plano_nome": "Inicial", "status": "teste",
                                "status_gravado": "teste", "plano_pedido": "inicial", "pedido_em": "2026-11-19T12:00:00Z"}})
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(600)
            pg.click('[data-m-filtro="pedidos"]'); pg.wait_for_timeout(300)
            nomes = pg.eval_on_selector_all(".m-lista .m-emp-txt b", "bs => bs.map(b => b.textContent)")
            self.assertEqual(nomes, ["Loja Pedido"])
            self.assertIn("Dono: loja@cliente.com", pg.inner_text(".m-lista"))
            self.assertIn("Pediu o plano Inicial", pg.inner_text(".m-lista"))
            usu = pg.inner_text(".m-usuarios")
            self.assertIn("dono@cliente.com", usu); self.assertIn("nunca entrou", usu); self.assertIn("e-mail não confirmado", usu)
            self.assertIsNone(pg.query_selector(".m-usuarios img"), "nome do usuário sai como texto")
            pg.click('[data-m-filtro="todas"]'); pg.wait_for_timeout(300)
            pg.on("dialog", lambda d: d.accept())
            pg.click('[data-m-plano="emp-c"]')
            pg.select_option(".m-janela [name=status]", "vitalicia")
            pg.click(".m-janela [type=submit]"); pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_master_salvar_assinatura"][-1]
            self.assertEqual((args["p_empresa"], args["p_dados"]["status"]), ("emp-c", "vitalicia"))
            self.assertEqual(p.erros, [])
        finally:
            MASTER_EMPRESAS.pop()
            p.fechar()

class Retorno(unittest.TestCase):
    """Lead que pediu retorno: data marcada e destaque no CRM."""

    def tearDown(self):
        TAREFAS.clear()

    def test_card_de_quem_pediu_retorno_fica_em_destaque(self):
        import datetime
        ontem = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
        TAREFAS.append({"id": "t1", "titulo": "Retorno pedido pelo lead: ligar depois das 14h", "vence_em": ontem, "feita": False,
                        "empresa": "e1", "empresa_nome": "Clínica Teste", "empresa_status": "qualificado"})
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1800)
            card = pg.query_selector('.kc[data-id="e1"]')
            self.assertIsNotNone(card)
            self.assertIn("retorno", card.get_attribute("class"))
            self.assertIn("bad", card.get_attribute("class"), "retorno atrasado fica vermelho")
            self.assertIn("retorno atrasado", card.inner_text().lower())   # a faixa aparece em maiúsculas
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    @staticmethod
    def dia(n):
        agora = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3)))
        return (agora + datetime.timedelta(days=n)).date().isoformat()

    def tarefa_retorno(self, dias, texto="Retorno pedido pelo lead: depois do dia 10"):
        TAREFAS.append({"id": "t1", "titulo": texto, "vence_em": self.dia(dias), "feita": False,
                        "empresa": "e1", "empresa_nome": "Clínica Teste", "empresa_status": "qualificado"})

    def test_no_dia_pisca_mesmo_com_movimento_reduzido(self):
        """No dia combinado o card sobe, ganha o selo FALAR HOJE e pisca; o brilho não depende de animação de movimento."""
        self.tarefa_retorno(0)
        EMPRESAS_P.insert(0, {"id": "e9", "nome": "Lead Normal", "status": "qualificado", "pontuacao": 90, "cidade": "Curitiba", "estado": "PR",
                              "pais": "BR", "segmento": "loja", "whatsapp": "5541999991111", "campanhas": [{"id": "c1", "nome": "Sites", "prioridade": "alta"}]})
        p = Pagina()
        try:
            p.page.emulate_media(reduced_motion="reduce")
            pg = p.abrir("/#/crm", 1800)
            card = pg.query_selector('.kc[data-id="e1"]')
            self.assertIn("retorno", card.get_attribute("class"))
            self.assertIn("warn", card.get_attribute("class"))
            self.assertIn("FALAR HOJE", card.inner_text())
            self.assertEqual(card.evaluate("e => getComputedStyle(e).animationName"), "ret-pulso", "com 'reduzir movimento' ligado o brilho continua")
            primeiro = pg.query_selector('[data-col="qualificado"] .kc')
            self.assertEqual(primeiro.get_attribute("data-id"), "e1", "o retorno do dia sobe ao topo da coluna")
            pg.goto(BASE + "/#/inicio"); pg.wait_for_timeout(1200)
            selo = pg.query_selector('.card .li .badge.pisca')
            self.assertIsNotNone(selo, "Foco de hoje mostra o selo piscando")
            self.assertEqual(selo.inner_text().strip(), "FALAR HOJE")
            self.assertEqual(selo.evaluate("e => getComputedStyle(e).animationName"), "ret-brilho")
            self.assertEqual(p.erros, [])
        finally:
            EMPRESAS_P.pop(0)
            p.fechar()

    def test_antes_do_dia_fica_quieto(self):
        """Retorno marcado para daqui a dias: só uma etiqueta discreta, sem destaque, sem piscar e sem subir ao topo."""
        self.tarefa_retorno(9)
        EMPRESAS_P.insert(0, {"id": "e9", "nome": "Lead Normal", "status": "qualificado", "pontuacao": 90, "cidade": "Curitiba", "estado": "PR",
                              "pais": "BR", "segmento": "loja", "whatsapp": "5541999991111", "campanhas": [{"id": "c1", "nome": "Sites", "prioridade": "alta"}]})
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1800)
            card = pg.query_selector('.kc[data-id="e1"]')
            self.assertNotIn("retorno", card.get_attribute("class").split())
            self.assertIsNone(card.query_selector(".ret-faixa"))
            self.assertEqual(card.evaluate("e => getComputedStyle(e).animationName"), "none")
            etiqueta = card.query_selector(".ret-tag")
            self.assertIsNotNone(etiqueta)
            self.assertRegex(etiqueta.inner_text(), r"Retorno \d\d/\d\d")
            primeiro = pg.query_selector('[data-col="qualificado"] .kc')
            self.assertEqual(primeiro.get_attribute("data-id"), "e9", "retorno de data futura não passa na frente de quem precisa de ação")
            pg.goto(BASE + "/#/inicio"); pg.wait_for_timeout(1200)
            self.assertIsNone(pg.query_selector(".badge.pisca"), "Foco de hoje não mostra retorno de outro dia")
            self.assertEqual(p.erros, [])
        finally:
            EMPRESAS_P.pop(0)
            p.fechar()

    def test_ficha_marca_retorno_com_data(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1800)
            pg.click('.kc[data-id="e1"]')
            pg.wait_for_timeout(600)
            pg.click('[data-reg="retorno"]')
            pg.click('[data-dias="7"]')
            pg.fill("#retObs", "quer ver com o sócio")
            pg.click("#mSalvar")
            pg.wait_for_timeout(700)
            reg = [a for n, a in p.args if n == "nexo_prospect_registrar"][-1]
            tar = [a for n, a in p.args if n == "nexo_prospect_salvar_tarefa"][-1]
            self.assertEqual(reg["p_tipo"], "resposta")
            self.assertIn("Pediu retorno para", reg["p_texto"])
            self.assertEqual(tar["p_titulo"], "Retorno pedido pelo lead: quer ver com o sócio")
            import datetime
            self.assertEqual(tar["p_vence_em"], (datetime.date.today() + datetime.timedelta(days=7)).isoformat())
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class ExcluirContato(unittest.TestCase):
    """O xizinho de excluir contato, em Clientes e em Para enviar (08/12/2026)."""

    @staticmethod
    def extra(**x):
        return {"id": "e7", "nome": "Padaria Teste", "status": "qualificado", "pontuacao": 50, "cidade": "Toledo", "estado": "PR", "pais": "BR",
                "segmento": "padaria", "whatsapp": "5541999992222",
                "campanhas": [{"id": "c1", "nome": "Sites", "prioridade": "media", "mensagem_pt": "Olá, equipe Padaria Teste, tudo bem?"}], **x}

    def test_xizinho_pede_confirmacao_e_exclui(self):
        EMPRESAS_P.append(self.extra())
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1800)
            x = pg.query_selector('.kc[data-id="e7"] .kc-x')
            self.assertIsNotNone(x, "o card tem o xizinho")
            x.click(); pg.wait_for_timeout(300)
            self.assertIn("Excluir contato?", pg.inner_text("#modal"))
            self.assertIn("Padaria Teste", pg.inner_text("#modal"))
            self.assertIn("Não contatar", pg.inner_text("#modal"), "avisa que o robô pode achar de novo")
            self.assertNotIn("nexo_prospect_excluir_empresa", p.chamadas, "só pergunta; ainda não apagou")
            self.assertIsNone(pg.query_selector("#drawer.on"), "o xizinho não abre a ficha")
            pg.click("#mOk"); pg.wait_for_timeout(800)
            self.assertEqual([a for n, a in p.args if n == "nexo_prospect_excluir_empresa"], [{"p_empresa": "e7"}])
            self.assertIsNone(pg.query_selector('.kc[data-id="e7"]'), "o card some")
            self.assertIsNotNone(pg.query_selector('.kc[data-id="e1"]'), "os outros ficam")
            self.assertEqual(p.erros, [])
        finally:
            EMPRESAS_P.pop(); p.fechar()

    def test_cancelar_nao_apaga(self):
        EMPRESAS_P.append(self.extra())
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1800)
            pg.click('.kc[data-id="e7"] .kc-x'); pg.wait_for_timeout(300)
            pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
            self.assertNotIn("nexo_prospect_excluir_empresa", p.chamadas)
            self.assertIsNotNone(pg.query_selector('.kc[data-id="e7"]'))
            self.assertEqual(p.erros, [])
        finally:
            EMPRESAS_P.pop(); p.fechar()

    def test_nao_contatar_nao_tem_xizinho(self):
        EMPRESAS_P.append(self.extra(id="e6", nome="Pediu Para Parar", status="nao_contatar"))
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1800)
            self.assertIsNotNone(pg.query_selector('.kc[data-id="e6"]'))
            self.assertIsNone(pg.query_selector('.kc[data-id="e6"] .kc-x'), "quem pediu para parar fica protegido")
            self.assertIsNotNone(pg.query_selector('.kc[data-id="e1"] .kc-x'))
            self.assertEqual(p.erros, [])
        finally:
            EMPRESAS_P.pop(); p.fechar()

    def test_xizinho_em_para_enviar(self):
        EMPRESAS_P.append(self.extra())
        p = Pagina()
        try:
            pg = p.abrir("/#/enviar", 1800)
            x = pg.query_selector('.fila-card[data-fila="e7"] .kc-x')
            self.assertIsNotNone(x)
            x.click(); pg.wait_for_timeout(300)
            pg.click("#mOk"); pg.wait_for_timeout(800)
            self.assertEqual([a for n, a in p.args if n == "nexo_prospect_excluir_empresa"], [{"p_empresa": "e7"}])
            self.assertIsNone(pg.query_selector('.fila-card[data-fila="e7"]'))
            self.assertEqual(p.erros, [])
        finally:
            EMPRESAS_P.pop(); p.fechar()


class PlanoDaEmpresa(unittest.TestCase):
    """O que não está no plano não aparece; no lugar fica o convite para ativar."""

    INICIAL = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "plano": "inicial", "plano_nome": "Inicial",
               "recursos": ["prospect"], "limites": {}}

    def tearDown(self):
        SITUACAO.clear()

    def test_sem_assinatura_tudo_liberado(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertEqual(pg.evaluate("document.querySelectorAll('.trancado').length"), 0)
            pg = p.abrir("/", 1500)
            self.assertEqual(pg.evaluate("document.querySelectorAll('.trancado').length"), 0)
            self.assertIsNone(pg.query_selector(".plano-trava"))
        finally:
            p.fechar()

    def test_plano_inicial_tranca_marketing_e_ia(self):
        SITUACAO.update({"emp-v": self.INICIAL, "emp-p": self.INICIAL})
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertIn("trancado", pg.get_attribute('.menu [data-aba="ideias"]', "class"))
            pg.click('.menu [data-aba="ideias"]'); pg.wait_for_timeout(300)
            txt = pg.inner_text('[data-sec="ideias"]')
            self.assertIn("disponível no plano profissional", txt.lower())
            self.assertNotIn("nexo_ideias", [n for n, a in p.args][-1:], "a função trancada não é carregada")
            pg = p.abrir("/#/crm", 1500)
            self.assertIsNone(pg.query_selector(".plano-trava"), "CRM está no plano Inicial")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_teste_vencido_tranca_e_mostra_faixa(self):
        SITUACAO.update({"emp-p": {**self.INICIAL, "status": "teste_vencido", "acesso": "leitura"}})
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1500)
            self.assertIn("Seu teste grátis acabou", pg.inner_text("#main"))
            self.assertIsNotNone(pg.query_selector(".plano-faixa.urgente"), "faixa vermelha")
            self.assertIsNone(pg.query_selector(".kanban"), "o CRM não aparece")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class CopiaAoAbrir(unittest.TestCase):
    """Tocar em Instagram, WhatsApp ou e-mail na ficha deixa a mensagem sugerida copiada."""

    def test_instagram_da_ficha_copia_a_mensagem(self):
        e = EMPRESAS_P[0]
        antes = (e.get("instagram"), [dict(c) for c in e["campanhas"]])
        e["instagram"] = "https://www.instagram.com/clinicateste/"
        e["campanhas"][0]["mensagem_pt"] = "Oi! Vi o perfil de vocês e tenho uma ideia."
        p = Pagina()
        try:
            p.ctx.grant_permissions(["clipboard-read", "clipboard-write"])
            pg = p.abrir("/#/crm", 1800)
            pg.click('.kc[data-id="e1"]')
            pg.wait_for_timeout(700)
            link = pg.query_selector('a[data-copia][href="https://www.instagram.com/clinicateste/"]')
            self.assertIsNotNone(link, "Instagram abre o perfil (ig.me não abre no computador)")
            with pg.expect_popup() as janela:
                link.click()
            janela.value.close()
            pg.wait_for_timeout(300)
            self.assertEqual(pg.evaluate("navigator.clipboard.readText()"), "Oi! Vi o perfil de vocês e tenho uma ideia.")
            wa = pg.get_attribute("a[data-copia][href^='https://wa.me/']", "href")
            self.assertIn("text=Oi", wa, "WhatsApp abre com a mensagem preenchida")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()
            e["instagram"], e["campanhas"] = antes[0], antes[1]
            if antes[0] is None:
                e.pop("instagram", None)


class ArquivoDePublicados(unittest.TestCase):
    """Aprovar: publicados saem da fila e ficam no arquivo."""

    def tearDown(self):
        CONTEUDOS.clear(); PUBLICADOS.clear()

    def test_publicados_vao_para_o_arquivo(self):
        base = {"formato": "post", "origem": "agente", "midias": [], "legenda": "Legenda"}
        CONTEUDOS.extend([
            {**base, "id": "c1", "pauta": "Peça esperando", "status": "revisar", "agendado_para": "2026-11-20T21:00:00Z"},
            {**base, "id": "c2", "pauta": "Peça publicada antiga", "status": "publicado", "agendado_para": "2026-11-10T21:00:00Z", "permalink": "https://www.instagram.com/p/abc/"},
            {**base, "id": "c3", "pauta": "Peça publicada nova", "status": "publicado", "agendado_para": "2026-11-15T21:00:00Z"},
        ])
        PUBLICADOS.extend(x for x in CONTEUDOS if x["status"] == "publicado")   # o arquivo completo vem de nexo_publicados
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="aprovar"]'); pg.wait_for_timeout(300)
            sec = '[data-sec="aprovar"]'
            fila = pg.eval_on_selector_all(sec + " article h3", "hs => hs.map(h => h.textContent)")
            self.assertEqual(fila, ["Peça esperando"], "publicadas não ficam na fila")
            pg.click(sec + ' [data-vista="arquivo"]'); pg.wait_for_timeout(200)
            arq = pg.eval_on_selector_all(sec + " article h3", "hs => hs.map(h => h.textContent)")
            self.assertEqual(arq, ["Peça publicada nova", "Peça publicada antiga"], "arquivo do mais recente para o mais antigo")
            self.assertIsNotNone(pg.query_selector(sec + ' a[href="https://www.instagram.com/p/abc/"]'))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class Suporte(unittest.TestCase):
    """Suporte flutuante: responde pelas respostas prontas e leva ao WhatsApp que o Master troca."""

    def tearDown(self):
        SUPORTE.clear(); SUPORTE["whatsapp"] = "5541998460993"

    def test_system_responde_e_leva_ao_whatsapp(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click("#spAbrir"); pg.wait_for_timeout(300)
            self.assertIn("onça Pintada", pg.inner_text("#spConversa"))
            pg.fill("#spTxt", "como faço para aprovar uma peça?"); pg.press("#spTxt", "Enter"); pg.wait_for_timeout(200)
            ultima = pg.eval_on_selector_all(".sp-msg.ela", "ms => ms[ms.length - 1].innerText")
            self.assertIn("Publicar", ultima)
            pg.click(".sp-msg.ela:last-child .sp-ir"); pg.wait_for_timeout(300)
            self.assertEqual(pg.inner_text("#tituloAba"), "Aprovar", "o botão leva para a aba certa")
            self.assertTrue(pg.is_hidden("#spPainel"))
            pg.click("#spAbrir"); pg.fill("#spTxt", "xyzw qwerty"); pg.press("#spTxt", "Enter"); pg.wait_for_timeout(200)
            self.assertIn("não sei", pg.eval_on_selector_all(".sp-msg.ela", "ms => ms[ms.length - 1].innerText"))
            self.assertIsNotNone(pg.query_selector('.sp-msg.ela:last-child a.sp-zap[href^="https://wa.me/5541998460993"]'))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_numero_o_botao_do_whatsapp_some(self):
        SUPORTE["whatsapp"] = ""
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click("#spAbrir"); pg.fill("#spTxt", "xyzw"); pg.press("#spTxt", "Enter"); pg.wait_for_timeout(200)
            self.assertIsNone(pg.query_selector(".sp-zap"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_prospect_tem_a_faro(self):
        p = Pagina()
        try:
            pg = p.abrir("/", 2000)
            pg.click("#spAbrir"); pg.wait_for_timeout(300)
            self.assertIn("onça Faro", pg.inner_text("#spConversa"))
            pg.click("#spSug button >> nth=1"); pg.wait_for_timeout(200)
            self.assertIn("quem envia é você", pg.eval_on_selector_all(".sp-msg.ela", "ms => ms[ms.length - 1].innerText"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_master_troca_o_numero(self):
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(500)
            self.assertIn("(41) 99846-0993", pg.inner_text('[data-sec="master"]'))
            pg.click("#mSuporte"); pg.fill('input[name="whatsapp"]', "41 91234-5678"); pg.click('.m-janela [type="submit"]'); pg.wait_for_timeout(400)
            self.assertIn(("nexo_master_salvar_suporte", {"p_whatsapp": "41 91234-5678"}), p.args)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class PecaSemArte(unittest.TestCase):
    """Aprovar: peça sem arte diz o porquê e o que fazer (antes: só "sem mídia")."""

    def tearDown(self):
        CONTEUDOS.clear()

    def test_explica_cada_caso(self):
        base = {"origem": "agente", "midias": [], "legenda": "x", "status": "revisar", "agendado_para": "2026-11-20T21:00:00Z"}
        CONTEUDOS.extend([
            {**base, "id": "a", "pauta": "Travada", "formato": "carrossel", "motivo": "número não aprovado: 200",
             "checagem": {"problemas": [{"tipo": "número não aprovado", "trecho": "200"}]}},
            {**base, "id": "b", "pauta": "Reel", "formato": "reel", "motivo": None,
             "arte": {"cenas": [{"tempo": "0-3s", "fala": "WhatsApp não é sistema.", "imagem": "Close no celular"}]}},
            {**base, "id": "c", "pauta": "Ajuste", "formato": "reel", "motivo": "ajustar: fazer a artes"},
        ])
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="aprovar"]'); pg.wait_for_timeout(300)
            txt = lambda i: pg.inner_text(f'article[data-id="{i}"] .sem-arte')
            self.assertIn("Arte travada", txt("a")); self.assertIn('"200"', txt("a"))
            self.assertIn("Reel é vídeo", txt("b")); self.assertIn("Ver roteiro (1 cena)", txt("b"))
            self.assertIn("Ajuste pedido", txt("c"))
            self.assertNotIn("sem mídia", pg.inner_text('[data-sec="aprovar"]'))
            self.assertIsNone(pg.query_selector('article[data-id="a"] [data-dec="aprovado"]'), "sem arte não tem Aprovar")
            self.assertIsNotNone(pg.query_selector('article[data-id="a"] [data-dec="ajustar"]'))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class Conta(unittest.TestCase):
    """Criar conta, esqueci a senha, equipe e arquivo completo."""

    def tearDown(self):
        PLANOS_PUB.clear(); PUBLICADOS.clear(); CONTEUDOS.clear(); FALHAR.clear()

    def test_login_tem_esqueci_e_criar_conta(self):
        for url in ("/marketing.html", "/"):
            p = Pagina(logado=False)
            try:
                pg = p.abrir(url, 1500)
                self.assertTrue(pg.is_visible("[data-esqueci]"), url)
                self.assertTrue(pg.is_visible("[data-criar]"), url)
                pg.click("[data-esqueci]")
                self.assertTrue(pg.is_visible(".ct-janela input[type=email]"))
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_cadastro_fechado_sem_plano_publico(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/", 1500)
            pg.click("[data-criar]"); pg.wait_for_timeout(400)
            self.assertIn("ainda não está aberto", pg.inner_text(".ct-janela"))
        finally:
            p.fechar()

    def test_cadastro_guarda_dados_e_pede_confirmacao(self):
        PLANOS_PUB.append({"chave": "inicial", "nome": "Inicial", "descricao": "Prospect", "preco_centavos": 9700, "recursos": ["prospect"], "dias_teste": 3})
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click("[data-criar]"); pg.wait_for_timeout(400)
            self.assertIn("R$ 97,00/mês", pg.inner_text(".ct-janela").replace(" ", " "))
            pg.fill(".ct-janela [name=responsavel]", "Ana"); pg.fill(".ct-janela [name=empresa]", "Clínica Sorriso")
            pg.fill(".ct-janela [name=whatsapp]", "41999990000"); pg.fill(".ct-janela [name=email]", "ana@clinica.com")
            pg.fill(".ct-janela [name=senha]", "senha-de-teste-123")
            pg.click(".ct-janela [type=submit]"); pg.wait_for_timeout(800)
            self.assertIn("Quase lá", pg.inner_text(".ct-janela"))
            pend = pg.evaluate("JSON.parse(localStorage.getItem('nexo.cadastro.pendente'))")
            self.assertEqual(pend, {"empresa": "Clínica Sorriso", "responsavel": "Ana", "whatsapp": "41999990000", "plano": "inicial"})
            self.assertNotIn("senha", str(pend), "a senha nunca fica guardada no aparelho")
        finally:
            p.fechar()

    def test_planos_aparecem_na_tela_de_entrada(self):
        PLANOS_PUB.extend([
            {"chave": "inicial", "nome": "Inicial", "descricao": "Prospect", "preco_centavos": 20000, "recursos": ["prospect"], "dias_teste": 3},
            {"chave": "completo", "nome": "Completo", "descricao": "Tudo", "preco_centavos": 80000, "recursos": ["prospect"], "dias_teste": 3}])
        for url in ("/marketing.html", "/"):
            p = Pagina(logado=False)
            try:
                pg = p.abrir(url, 1800)
                self.assertFalse(pg.is_visible(".ct-vitrine .ct-v-grade"), "os planos ficam fechados até o clique")
                self.assertIn("Teste 3 dias grátis", pg.inner_text(".ct-v-abrir"))
                pg.click(".ct-v-abrir"); pg.wait_for_timeout(300)
                self.assertTrue(pg.is_visible(".ct-vitrine .ct-v-grade"), "o clique abre a aba dos planos")
                cards = pg.eval_on_selector_all(".ct-vitrine .ct-v-plano h3", "hs => hs.map(h => h.textContent)")
                self.assertEqual(cards, ["Inicial", "Completo"], url)
                self.assertIn("3 dias grátis", pg.inner_text(".ct-vitrine"))
                self.assertIn("R$ 800,00", pg.inner_text(".ct-vitrine").replace("\xa0", " "))
                pg.click('.ct-vitrine [data-plano="completo"]'); pg.wait_for_timeout(400)
                self.assertTrue(pg.is_checked('.ct-janela input[name=plano][value="completo"]'), "abre o cadastro com o plano escolhido")
                self.assertEqual(p.erros, [], url)
            finally:
                p.fechar()

    def test_sem_plano_publico_a_vitrine_nao_aparece(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertIsNone(pg.query_selector(".ct-vitrine"))
        finally:
            p.fechar()

    def test_master_abre_equipe_e_convida(self):
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(600)
            pg.click('[data-m-equipe="emp-v"]'); pg.wait_for_timeout(500)
            txt = pg.inner_text(".ct-janela")
            self.assertIn("dono@cliente.com", txt); self.assertIn("futuro@cliente.com", txt)
            self.assertEqual(pg.evaluate("document.querySelectorAll('.ct-janela b b').length"), 0, "e-mail com HTML não vira negrito")
            pg.on("dialog", lambda d: d.accept())
            pg.fill(".ct-janela [name=email]", "novo@cliente.com"); pg.select_option(".ct-janela [name=papel]", "leitor")
            pg.click(".ct-janela [type=submit]"); pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_convidar"][-1]
            self.assertEqual(args, {"p_empresa": "emp-v", "p_email": "novo@cliente.com", "p_papel": "leitor"})
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_arquivo_completo_vem_de_nexo_publicados(self):
        base = {"formato": "post", "origem": "agente", "midias": [], "status": "publicado"}
        PUBLICADOS.extend([{**base, "id": f"p{i}", "pauta": f"Antiga {i}", "agendado_para": f"2026-10-{10 + i}T21:00:00Z"} for i in range(5)])
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="aprovar"]'); pg.wait_for_timeout(300)
            pg.click('[data-sec="aprovar"] [data-vista="arquivo"]'); pg.wait_for_timeout(500)
            self.assertIn("nexo_publicados", p.chamadas)
            self.assertEqual(len(pg.query_selector_all('[data-sec="aprovar"] article')), 5)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_system_abre_mesmo_com_marketing_fora_do_plano(self):
        FALHAR["nexo_conteudos"] = True
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertTrue(pg.is_visible('[data-sec="equipe"]'), "o painel abre normalmente")
            self.assertEqual([e for e in p.erros if "console" not in e], [])
        finally:
            p.fechar()


class ConviteSemEmail(unittest.TestCase):
    """O NEXO não manda e-mail de convite: o dono envia pelo WhatsApp ou e-mail dele, e o link abre a conta de convidado."""

    def test_convite_pendente_tem_whatsapp_email_e_copiar(self):
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(600)
            pg.click('[data-m-equipe="emp-v"]'); pg.wait_for_timeout(500)
            wa = pg.get_attribute('.ct-pend a[href^="https://wa.me/"]', "href")
            mail = pg.get_attribute('.ct-pend a[href^="mailto:"]', "href")
            self.assertIn("convite%3Dfuturo%2540cliente.com", wa, "o link do convite leva o e-mail")
            self.assertTrue(mail.startswith("mailto:futuro@cliente.com?subject="))
            self.assertIsNotNone(pg.query_selector('.ct-pend [data-copiar-convite="futuro@cliente.com"]'))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_link_do_convite_abre_conta_de_convidado(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/?convite=ana%40cliente.com", 1800)
            self.assertIn("Criar sua conta", pg.inner_text(".ct-janela"))
            self.assertEqual(pg.input_value(".ct-janela [name=email]"), "ana@cliente.com")
            pg.fill(".ct-janela [name=nome]", "Ana"); pg.fill(".ct-janela [name=senha]", "senha-de-teste-123")
            pg.click(".ct-janela [type=submit]"); pg.wait_for_timeout(800)
            self.assertIn("Quase lá", pg.inner_text(".ct-janela"))
            self.assertIsNone(pg.evaluate("localStorage.getItem('nexo.cadastro.pendente')"), "convidado não cria empresa")
        finally:
            p.fechar()

    def test_cadastro_fechado_ainda_deixa_convidado_criar_conta(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click("[data-criar]"); pg.wait_for_timeout(400)
            pg.click(".ct-janela [data-convidado]"); pg.wait_for_timeout(300)
            self.assertIn("Criar sua conta", pg.inner_text(".ct-janela"))
        finally:
            p.fechar()


class AbaAgenteSimples(unittest.TestCase):
    """Aba Agente em 4 passos com um botão só, que grava apenas o que mudou."""

    def abrir(self, p):
        pg = p.abrir("/marketing.html", 1500)
        pg.click('.menu [data-aba="agente"]'); pg.wait_for_timeout(400)
        return pg

    def test_quatro_passos_e_titulo_da_aba(self):
        p = Pagina()
        try:
            pg = self.abrir(p)
            self.assertEqual(pg.inner_text("#tituloAba"), "Identidade")
            self.assertEqual(len(pg.query_selector_all(".ag-passo")), 4)
            self.assertEqual(len(pg.query_selector_all('[data-sec="agente"] button[type=submit]')), 1, "um botão Salvar só")
            self.assertFalse(pg.is_visible("#idLogo"), "logo e cores ficam em Mais opções")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_estilo_por_toque_e_salva_so_o_que_mudou(self):
        p = Pagina()
        try:
            pg = self.abrir(p)
            pg.click('[data-tom="Descontraído"]'); pg.click('[data-tom="Direto"]')
            self.assertEqual(pg.input_value("#idPers"), "Descontraído, direto.")
            self.assertIn("mudanças sem salvar", pg.inner_text("#agMud"))
            pg.click("#agSalvar"); pg.wait_for_timeout(600)
            chamadas = [n for n, a in p.args]
            self.assertIn("nexo_salvar_identidade", chamadas)
            self.assertNotIn("nexo_salvar_agente", chamadas, "nome e nível não mudaram")
            self.assertNotIn("nexo_salvar_instrucoes", chamadas, "instruções não mudaram")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


if __name__ == "__main__":
    unittest.main(verbosity=2)


class MarketingAuditoria(unittest.TestCase):
    """Auditoria do Marketing (21/11/2026): estados claros, marca, motivo da recusa, histórico e redes."""

    def tearDown(self):
        CONTEUDOS.clear(); HISTORICO.clear(); INTEGRACOES.clear()

    def test_cartao_mostra_marca_e_estado_claro(self):
        base = {"formato": "carrossel", "origem": "agente", "midias": [], "legenda": "L"}
        CONTEUDOS.extend([{**base, "id": "a", "pauta": "Peça prospect", "status": "revisar", "marca": "prospect", "agendado_para": "2026-12-20T21:00:00Z"},
                          {**base, "id": "b", "pauta": "Peça que falhou", "status": "erro", "marca": "varzea", "agendado_para": "2026-12-21T21:00:00Z",
                           "motivo": "Meta 400 (código 9007)"}])
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="aprovar"]'); pg.wait_for_timeout(300)
            a = pg.inner_text('article[data-id="a"]'); b = pg.inner_text('article[data-id="b"]')
            self.assertIn("NEXO Prospect", a); self.assertIn("aguardando aprovação", a)
            self.assertIn("NEXO VÁRZEA", b); self.assertIn("falhou", b); self.assertIn("9007", b)
            self.assertIn("1", pg.inner_text('[data-vista="historico"]'), "a aba mostra quantas falharam")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_recusar_pede_o_motivo_com_um_clique(self):
        CONTEUDOS.append({"id": "a", "pauta": "Dor: o juiz pago do bolso", "formato": "carrossel", "origem": "agente", "midias": [],
                          "status": "revisar", "agendado_para": "2026-12-20T21:00:00Z"})
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="aprovar"]'); pg.wait_for_timeout(300)
            pg.click('article[data-id="a"] [data-dec="recusado"]'); pg.wait_for_timeout(200)
            self.assertIn("juiz pago do bolso", pg.inner_text("dialog.mk-dialogo"))
            pg.check('dialog.mk-dialogo input[value="assunto repetido"]')
            pg.fill('dialog.mk-dialogo [name=mkd]', "já falamos do juiz")
            pg.click('dialog.mk-dialogo button[value="ok"]'); pg.wait_for_timeout(400)
            args = [a for n, a in p.args if n == "nexo_decidir_conteudo"][-1]
            self.assertEqual((args["p_decisao"], args["p_obs"]), ("recusado", "assunto repetido: já falamos do juiz"))
            self.assertIsNone(pg.query_selector("dialog.mk-dialogo"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_voltar_nao_recusa(self):
        CONTEUDOS.append({"id": "a", "pauta": "Peça", "formato": "post", "origem": "agente", "midias": [], "status": "revisar",
                          "agendado_para": "2026-12-20T21:00:00Z"})
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="aprovar"]'); pg.wait_for_timeout(300)
            pg.click('article[data-id="a"] [data-dec="recusado"]'); pg.wait_for_timeout(200)
            pg.click('dialog.mk-dialogo button[value="cancelar"]'); pg.wait_for_timeout(300)
            self.assertNotIn("nexo_decidir_conteudo", p.chamadas)
        finally:
            p.fechar()

    def test_historico_de_recusadas_e_falhas(self):
        HISTORICO.extend([
            {"id": "h1", "pauta": "Story: falhou", "formato": "story", "status": "erro", "marca": "varzea", "motivo": "Meta 400", "tentativas": 3, "atualizado_em": "2026-11-20T21:00:00Z"},
            {"id": "h2", "pauta": "Dor: o juiz", "formato": "carrossel", "status": "cancelado", "marca": "varzea", "motivo": "recusado no painel: assunto repetido", "atualizado_em": "2026-11-19T21:00:00Z"},
            {"id": "h3", "pauta": "<img src=x onerror=alert(1)>", "formato": "post", "status": "cancelado", "motivo": "recusado no painel: ", "atualizado_em": "2026-11-18T21:00:00Z"}])
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="aprovar"]'); pg.wait_for_timeout(300)
            pg.click('[data-sec="aprovar"] [data-vista="historico"]'); pg.wait_for_timeout(500)
            txt = pg.inner_text('[data-sec="aprovar"]')
            self.assertIn("nexo_conteudos_historico", p.chamadas)
            self.assertIn("Motivo: assunto repetido", txt); self.assertIn("3 tentativas", txt); self.assertIn("Sem motivo escrito", txt)
            self.assertEqual(pg.evaluate("document.querySelectorAll('[data-sec=aprovar] img[src=x]').length"), 0, "pauta com HTML não vira imagem")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_inicio_mostra_redes_e_so_o_master_testa(self):
        INTEGRACOES.extend([
            {"tipo": "instagram", "status": "conectado", "conta": "@nexo.rm", "ultimo_teste_em": "2026-11-21T14:28:00Z", "ultimo_teste_ok": True,
             "checagem": {"passos": [{"chave": "app_meta", "ok": True, "detalhe": "token válido no app NEXO Agente (não vence)"}]}},
            {"tipo": "facebook_pagina", "status": "conectado", "conta": "Página", "ultimo_teste_em": "2026-11-21T14:28:00Z", "ultimo_teste_ok": False,
             "ultimo_erro": "a Página não está ligada"},
            {"tipo": "telegram", "status": "desconectado"}])
        for master in (False, True):
            p = Pagina(master=master)
            try:
                pg = p.abrir("/marketing.html", 1500)
                pg.click('.menu [data-aba="inicio"]'); pg.wait_for_timeout(600)
                box = pg.inner_text("[data-mk-redes]")
                self.assertIn("Redes conectadas", box); self.assertIn("@nexo.rm", box); self.assertIn("conectada", box)
                self.assertIn("com erro", box); self.assertIn("token não vence", box); self.assertNotIn("Telegram", box)
                self.assertIn("Última sincronização", box)
                self.assertEqual(pg.query_selector("[data-mk-testar]") is not None, master)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_pedir_peca_com_marca(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="ideias"]'); pg.wait_for_timeout(500)
            pg.fill("#idTexto", "campanha do NEXO Prospect")
            pg.select_option("#idMarca", "prospect")
            pg.click("#idPedir"); pg.wait_for_timeout(500)
            args = [a for n, a in p.args if n == "nexo_marcar_pedido"]
            self.assertEqual(args, [{"p_pedido": "ped-novo", "p_marca": "prospect"}])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_pedir_sem_marca_nao_chama_o_banco_a_mais(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="ideias"]'); pg.wait_for_timeout(500)
            pg.click("#idPedir"); pg.wait_for_timeout(500)
            self.assertIn("nexo_pedir_ideias", p.chamadas)
            self.assertNotIn("nexo_marcar_pedido", p.chamadas)
        finally:
            p.fechar()


class MasterExcluiUsuario(unittest.TestCase):
    """Master: excluir a conta de login (23/11/2026). O banco confere as travas; o painel mostra e pede o e-mail."""

    def setUp(self):
        self.guardado = list(MASTER_USUARIOS)
        MASTER_USUARIOS.clear()
        MASTER_USUARIOS.extend([
            {"id": "t1", "email": "teste@cadastro.com", "nome": None, "ultimo_login": None, "confirmado": False, "master": False, "sport": False,
             "eu": False, "motivo_nao_exclui": None, "empresas": []},
            {"id": "s1", "email": "time@sport.com", "nome": None, "ultimo_login": "2026-11-20T12:00:00Z", "confirmado": True, "master": False, "sport": True,
             "eu": False, "motivo_nao_exclui": "Tem conta no NEXO SPORT: apagar o login levaria o Sport junto.", "empresas": []},
            {"id": "m1", "email": "eu@nexo.com", "nome": None, "ultimo_login": "2026-11-23T12:00:00Z", "confirmado": True, "master": True, "sport": False,
             "eu": True, "motivo_nao_exclui": "É a sua conta.", "empresas": []}])

    def tearDown(self):
        MASTER_USUARIOS.clear(); MASTER_USUARIOS.extend(self.guardado)

    def test_lista_mostra_quem_nao_tem_empresa_e_so_oferece_excluir_a_quem_pode(self):
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(700)
            txt = pg.inner_text(".m-usuarios")
            self.assertIn("teste@cadastro.com", txt); self.assertIn("cadastro que não terminou", txt)
            self.assertIn("NEXO SPORT", txt); self.assertIn("apagar o login levaria o Sport junto", txt)
            self.assertEqual(len(pg.query_selector_all("[data-m-excluir-us]")), 1, "só quem pode ser excluído tem o botão")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_exclui_pedindo_o_email(self):
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(700)
            pg.click('[data-m-excluir-us="t1"]'); pg.wait_for_timeout(300)
            self.assertIn("Não tem como desfazer", pg.inner_text(".m-janela"))
            pg.fill(".m-janela [name=confirmacao]", "outro@email.com")
            pg.click(".m-janela [type=submit]"); pg.wait_for_timeout(400)
            self.assertNotIn("nexo_master_excluir_usuario", p.chamadas, "e-mail errado não chega ao banco")
            pg.fill(".m-janela [name=confirmacao]", "TESTE@cadastro.com")
            pg.click(".m-janela [type=submit]"); pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_master_excluir_usuario"][-1]
            self.assertEqual(args, {"p_user": "t1", "p_confirmacao": "TESTE@cadastro.com"})
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class VendasEquipeDeOncas(unittest.TestCase):
    """Vendas: faixa "Quem trabalha aqui" com as onças de cada aba, só com o que a tela já tem (23/11/2026)."""

    def test_cada_aba_mostra_as_oncas_certas(self):
        esperado = {"inicio": ("Faro", "Lupa"), "crm": ("Faro", "Lupa"), "tarefas": ("Faro",), "campanhas": ("Faro",)}
        p = Pagina()
        try:
            for rota, nomes in esperado.items():
                pg = p.abrir(f"/#/{rota}", 1500)
                faixa = pg.inner_text(".vq")
                self.assertIn("quem trabalha aqui", faixa.lower(), rota)
                for n in nomes:
                    self.assertIn(n, faixa, f"{rota}: {n}")
                self.assertEqual(len(pg.query_selector_all(".vq .vq-onca")), len(nomes), rota)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_fala_usa_os_dados_da_tela_sem_inventar(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1500)
            faixa = pg.inner_text(".vq")
            self.assertIn("Achei 1 empresa", faixa)          # EMPRESAS_P tem 1 empresa com contato
            self.assertIn("1 tem contato público", faixa)
            self.assertIn("1 está com nota 70 ou mais", faixa)   # pontuacao 80
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_faixa_continua_depois_de_trocar_kanban_e_tabela(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1500)
            pg.click('[data-v="tabela"]'); pg.wait_for_timeout(400)
            self.assertEqual(len(pg.query_selector_all(".vq")), 1)
            pg.click('[data-v="kanban"]'); pg.wait_for_timeout(400)
            self.assertEqual(len(pg.query_selector_all(".vq")), 1, "uma faixa só, sem duplicar")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_ajuda_nao_tem_faixa(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/ajuda", 1500)
            self.assertIsNone(pg.query_selector(".vq"))
        finally:
            p.fechar()


class ProdutosSeparados(unittest.TestCase):
    """Marketing e Prospect são produtos separados (23/11/2026): cada um com o seu nome e sem o seletor um do outro; o login é um só."""

    def test_marketing_tem_nome_proprio_e_so_um_atalho_para_o_prospect(self):
        p = Pagina()
        try:
            pg = p.abrir("/marketing.html", 1500)
            self.assertIn("NEXO Marketing", pg.inner_text(".areas.produto"))
            self.assertEqual(len(pg.query_selector_all(".areas a.pro")), 0, "não existe mais a aba Vendas dentro do Marketing")
            self.assertNotIn("Vendas", pg.inner_text(".areas"))
            self.assertIsNone(pg.query_selector("#irOutroProduto"), "sem ligação com o Prospect (25/11/2026)")
            self.assertIn("marketing", pg.inner_text("#btnMarca").lower(), "o nome ao lado do logo é o do produto")
            pg.click('.menu [data-aba="inicio"]'); pg.wait_for_timeout(500)
            self.assertNotIn("Leads em Clientes", pg.inner_text('[data-sec="inicio"]'), "leads são do Prospect")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_prospect_tem_nome_proprio_e_nenhum_atalho_para_o_marketing(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1500)
            self.assertIn("NEXO Prospect", pg.inner_text(".side .areas.produto"))
            self.assertNotIn("Vendas", pg.inner_text(".side .areas"))
            self.assertNotIn("Marketing", pg.inner_text(".side .areas"))
            self.assertIsNone(pg.query_selector("[data-outro-produto]"), "independente do Marketing (25/11/2026), mesmo para quem tem a Onça")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()
        p = Pagina(com_onca=False)
        try:
            pg = p.abrir("/#/inicio", 1500)
            self.assertIsNone(pg.query_selector("[data-outro-produto]"), "sem o Marketing não aparece atalho nenhum")
        finally:
            p.fechar()

    def test_kanban_do_prospect_tem_a_etapa_lead_quente(self):
        EMPRESAS_P.append({"id": "q1", "nome": "Clínica Quente", "status": "quente", "pontuacao": 90, "cidade": "Curitiba", "estado": "PR", "pais": "BR",
                           "segmento": "clínica", "whatsapp": "5541999990001", "campanhas": [{"id": "c1", "nome": "Sites", "prioridade": "alta"}]})
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1600)
            col = pg.query_selector('section[data-col="quente"]')
            self.assertIsNotNone(col, "existe a coluna Lead quente")
            self.assertIn("Lead quente", col.inner_text())
            self.assertIn("Clínica Quente", col.inner_text())
            ordem = pg.eval_on_selector_all(".kanban section[data-col]", "xs => xs.map(x => x.dataset.col)")
            self.assertEqual(ordem.index("quente"), ordem.index("respondeu") + 1, "entre Respondeu e Proposta")
            self.assertEqual(ordem.index("proposta"), ordem.index("quente") + 1)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar(); EMPRESAS_P[:] = [e for e in EMPRESAS_P if e["id"] != "q1"]


class EnderecosSeparados(unittest.TestCase):
    """nexoprospect.com é o NEXO Prospect e nexoprospect.com/marketing é o NEXO Marketing (23/11/2026)."""

    def test_endereco_antigo_do_prospect_leva_para_a_raiz_e_guarda_a_rota(self):
        p = Pagina()
        try:
            p.page.goto(BASE + "/prospect/#/crm")
            p.page.wait_for_url(re.compile(r"/#/crm$"), timeout=5000)
            self.assertNotIn("/prospect", p.page.url)
        finally:
            p.fechar()

    def test_volta_do_login_da_meta_e_do_google_vai_para_o_marketing(self):
        p = Pagina()
        try:
            p.page.goto(BASE + "/?conexao=ok&servico=google#integracoes")
            p.page.wait_for_url(re.compile(r"/marketing\?conexao=ok&servico=google#integracoes$"), timeout=5000)
        finally:
            p.fechar()

    def test_so_a_raiz_aparece_no_google(self):
        raiz = (RAIZ / "index.html").read_text(encoding="utf-8"); mk = (RAIZ / "marketing.html").read_text(encoding="utf-8")
        self.assertIn('content="index,follow"', raiz)
        self.assertIn('rel="canonical" href="https://nexoprospect.com/"', raiz)
        self.assertIn('content="noindex,nofollow"', mk)
        self.assertNotIn("canonical", mk)
        self.assertNotIn("application/ld+json", mk)
        self.assertIn("Disallow: /marketing", (RAIZ / "robots.txt").read_text(encoding="utf-8"))


class WhatsappSdrConfig(unittest.TestCase):
    """Tela WhatsApp e SDR (F3, 24/11/2026): só configura; segredo nunca volta ao navegador; ligar só com tudo pronto."""

    PLANO = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "recursos": ["prospect", "prospect_sdr_whatsapp"], "limites": {}}

    def setUp(self):
        SDR_CFG.clear(); SDR_CFG.update(sdr_cfg_inicial())
        SITUACAO.clear(); SITUACAO["emp-p"] = dict(self.PLANO)

    def tearDown(self):
        SITUACAO.clear(); SDR_CFG.clear()

    def test_menu_so_aparece_para_quem_tem_o_recurso(self):
        SITUACAO["emp-p"] = {**self.PLANO, "recursos": ["prospect"]}
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1500)
            self.assertNotIn("WhatsApp e SDR", pg.inner_text("#nav"))
        finally:
            p.fechar()
        SITUACAO["emp-p"] = dict(self.PLANO)
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1500)
            self.assertIn("WhatsApp e SDR", pg.inner_text("#nav"))
        finally:
            p.fechar()

    def test_tela_diz_o_que_falta_e_o_campo_do_token_e_so_de_escrita(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            txt = pg.inner_text("#main")
            self.assertIn("WhatsApp e SDR", txt); self.assertIn("Desligado", txt)
            self.assertIn("Esta tela só configura", txt)
            self.assertIn("Falta para ligar", txt); self.assertIn("Guardar o token do WhatsApp", txt)
            self.assertEqual(pg.get_attribute("#sdrTokWa", "type"), "password")
            self.assertTrue(pg.is_disabled('#sdrLlm option[value="openai"]') or pg.get_attribute('#sdrLlm option[value="openai"]', "disabled") is not None, "só a Anthropic funciona por enquanto")
            self.assertEqual(pg.get_attribute("#sdrChaveIa", "type"), "password")
            self.assertTrue(pg.is_disabled("#sdrLigar"), "não liga sem tudo pronto")
            self.assertIn("/functions/v1/nexo-sdr-webhook", pg.input_value("#sdrUrl"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_guardar_token_vai_para_o_banco_e_o_segredo_nao_fica_na_tela(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            pg.fill("#sdrTokWa", "EAAG-segredo-9999"); pg.click('[data-sdr-cred="sdrTokWa"]'); pg.wait_for_timeout(700)
            args = [a for n, a in p.args if n == "nexo_sdr_salvar_credencial"][-1]
            self.assertEqual(args["p_tipo"], "whatsapp_business"); self.assertEqual(args["p_segredo"], "EAAG-segredo-9999")
            self.assertEqual(pg.input_value("#sdrTokWa"), "", "o campo é limpo")
            self.assertNotIn("EAAG-segredo-9999", pg.content(), "o segredo não está em lugar nenhum da página")
            self.assertIn("••••9999", pg.inner_text("#main"), "só o final aparece")
            self.assertNotIn("Guardar o token do WhatsApp", pg.inner_text("#main"), "a pendência some")
            pg.fill("#sdrChaveIa", "sk-ant-chave-1234"); pg.click('[data-sdr-cred="sdrChaveIa"]'); pg.wait_for_timeout(700)
            self.assertEqual([a for n, a in p.args if n == "nexo_sdr_salvar_credencial"][-1]["p_tipo"], "llm")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_token_do_webhook_aparece_so_uma_vez(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            pg.click("#sdrGerar"); pg.wait_for_timeout(600)
            self.assertEqual(pg.input_value("#sdrTokenValor"), "ab" * 32)
            self.assertIn("?t=" + "ab" * 32, pg.input_value("#sdrUrlCompleta"), "o endereço completo leva o token")
            self.assertTrue(pg.input_value("#sdrUrlCompleta").startswith("https://"))
            self.assertIn("não aparecem de novo", pg.inner_text("#sdrTokenNovo"))
            pg = p.abrir("/#/whatsapp", 1800); pg.reload(); pg.wait_for_timeout(1500)
            self.assertNotIn("ab" * 32, pg.content(), "depois de recarregar o token não volta")
            self.assertIn("Já existe um token", pg.inner_text("#main"))
        finally:
            p.fechar()

    def test_modo_autonomo_e_ia_puxar_conversa_exigem_confirmacao(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            pg.select_option("#sdrModo", "autonomo")
            self.assertTrue(pg.is_visible("#sdrAceiteAutBox"))
            pg.click("#sdrSalvar"); pg.wait_for_timeout(400)
            self.assertNotIn("nexo_sdr_salvar", p.chamadas, "sem a confirmação nada vai ao banco")
            self.assertIn("confirmação", pg.inner_text("#toast"))
            pg.check("#sdrAceiteAut"); pg.click("#sdrSalvar"); pg.wait_for_timeout(600)
            cfg = [a for n, a in p.args if n == "nexo_sdr_salvar"][-1]["p_cfg"]
            self.assertEqual(cfg["modo"], "autonomo"); self.assertTrue(cfg["aceite_autonomo"])
            pg.uncheck("#sdrSoResp")
            self.assertTrue(pg.is_visible("#sdrAceiteAbBox"))
            n0 = len([1 for n, a in p.args if n == "nexo_sdr_salvar"])
            pg.click("#sdrSalvar"); pg.wait_for_timeout(400)
            self.assertEqual(len([1 for n, a in p.args if n == "nexo_sdr_salvar"]), n0, "puxar conversa sem a confirmação dos contatos não salva")
        finally:
            p.fechar()

    def test_ligar_so_quando_tudo_esta_pronto_e_manda_ativo(self):
        SDR_CFG.update(sdr_cfg_pronto())
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            self.assertIn("Tudo pronto para ligar", pg.inner_text("#main"))
            self.assertFalse(pg.is_disabled("#sdrLigar"))
            pg.click("#sdrLigar"); pg.wait_for_timeout(700)
            cfg = [a for n, a in p.args if n == "nexo_sdr_salvar"][-1]["p_cfg"]
            self.assertTrue(cfg["ativo"]); self.assertEqual(cfg["modo"], "sombra"); self.assertTrue(cfg["so_responde_quem_escreveu"])
            self.assertIn("Ligado · modo sombra", pg.inner_text("#main"))
            pg.click("#sdrDesligar"); pg.wait_for_timeout(700)
            self.assertFalse([a for n, a in p.args if n == "nexo_sdr_salvar"][-1]["p_cfg"]["ativo"])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_leitor_ve_mas_nao_edita(self):
        global contexto
        original = contexto
        contexto = lambda com_onca=True, master=False: {**original(com_onca, master), "empresas": [{**e, "papel": "leitor"} for e in original(com_onca, master)["empresas"]]}
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            self.assertIn("Só o dono ou o administrador", pg.inner_text("#main"))
            for sel in ("#sdrTokWa", "#sdrPersona", "#sdrSalvar", "#sdrGerar", "#sdrModo"):
                self.assertTrue(pg.is_disabled(sel), sel)
        finally:
            p.fechar(); contexto = original


class ConversasSdr(unittest.TestCase):
    """Aba Conversas (F5, 24/11/2026): quem espera uma pessoa, resumo da IA, sugestões não enviadas, assumir e devolver."""

    PLANO = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "recursos": ["prospect", "prospect_sdr_whatsapp"], "limites": {}}

    def setUp(self):
        SITUACAO.clear(); SITUACAO["emp-p"] = dict(self.PLANO)
        CONVERSAS_SDR[:] = [
            conv_sdr(1, "Clínica Alfa", "atendimento_humano", "quente", True, lead_id="q1", resumo="Quer proposta de agenda online."),
            conv_sdr(2, "Clínica Beta", "ia_ativa", "morno"),
            conv_sdr(3, "Clínica Gama", "encerrada", "frio")]
        MENSAGENS_SDR.clear()
        MENSAGENS_SDR["cv1"] = [
            {"id": 1, "direcao": "entrada", "autor": "lead", "texto": "Quanto custa a agenda online?", "status": None, "criado_em": "2026-11-24T11:50:00Z"},
            {"id": 2, "direcao": "saida", "autor": "ia", "texto": "Vou chamar alguém da equipe para te passar os valores.", "status": "sugerida", "criado_em": "2026-11-24T11:51:00Z"}]

    def tearDown(self):
        SITUACAO.clear(); CONVERSAS_SDR.clear(); MENSAGENS_SDR.clear()

    def test_aba_so_aparece_com_o_recurso_e_mostra_o_numero_de_quem_espera(self):
        SITUACAO["emp-p"] = {**self.PLANO, "recursos": ["prospect"]}
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1500)
            self.assertNotIn("Conversas", pg.inner_text("#nav"))
        finally:
            p.fechar()
        SITUACAO["emp-p"] = dict(self.PLANO)
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1800)
            self.assertIn("Conversas", pg.inner_text("#nav"))
            self.assertEqual(pg.inner_text('#nav a[href="#/conversas"] .cnt'), "1", "um lead quente aguardando")
            self.assertTrue(pg.title().startswith("(1) "), "o título da aba avisa")
        finally:
            p.fechar()

    def test_lista_mostra_primeiro_quem_aguarda_e_abre_o_resumo_e_a_transcricao(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/conversas", 1800)
            txt = pg.inner_text("#main")
            self.assertIn("Aguardando você", txt); self.assertIn("Clínica Alfa", txt)
            self.assertNotIn("Clínica Beta", pg.inner_text(".cv-lista"), "a aba inicial é só de quem aguarda")
            pg.click('[data-cv-aba="todas"]'); pg.wait_for_timeout(200)
            nomes = pg.eval_on_selector_all(".cv-item b", "xs => xs.map(x => x.textContent)")
            self.assertEqual(nomes[0], "Clínica Alfa"); self.assertEqual(len(nomes), 3)
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            det = pg.inner_text("#cvDet")
            self.assertIn("Resumo da IA", det); self.assertIn("Quer proposta de agenda online.", det); self.assertIn("Agenda só no WhatsApp", det)
            self.assertIn("Quanto custa a agenda online?", det)
            self.assertIn("Sugestão da IA, não enviada", det)
            self.assertIn("+55 41 99999-0001", det)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_assumir_pausa_a_ia_abre_o_whatsapp_e_apaga_o_alerta(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/conversas", 1800)
            pg.evaluate("window.__abertas = []; window.open = (u) => { window.__abertas.push(u); return null; }")
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            pg.click("#cvAssumir"); pg.wait_for_timeout(700)
            self.assertEqual([u for u in pg.evaluate("window.__abertas") if u], ["https://wa.me/5541999990001"])   # (o Playwright chama window.open uma vez com null ao avaliar)
            self.assertIn("nexo_sdr_assumir", p.chamadas)
            self.assertEqual(len(pg.query_selector_all('#nav a[href="#/conversas"] .cnt')), 0, "o número some da aba")
            self.assertFalse(pg.title().startswith("("))
        finally:
            p.fechar()

    def test_devolver_para_a_ia_pede_confirmacao_e_chama_o_banco(self):
        CONVERSAS_SDR[0]["nao_lida_humano"] = False
        p = Pagina()
        try:
            pg = p.abrir("/#/conversas", 1800)
            pg.click('[data-cv-aba="voce"]'); pg.wait_for_timeout(200)
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            pg.once("dialog", lambda d: d.dismiss())
            pg.click("#cvDevolver"); pg.wait_for_timeout(400)
            self.assertNotIn("nexo_sdr_devolver_ia", p.chamadas, "cancelar não chama o banco")
            pg.once("dialog", lambda d: d.accept())
            pg.click("#cvDevolver"); pg.wait_for_timeout(700)
            args = [a for n, a in p.args if n == "nexo_sdr_devolver_ia"][-1]
            self.assertEqual(args["p_conversa"], "cv1")
            self.assertEqual(CONVERSAS_SDR[0]["estado_ia"], "ia_ativa")
        finally:
            p.fechar()

    def test_remover_da_lista_pede_confirmacao_tira_a_conversa_e_apaga_o_alerta(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/conversas", 1800)
            self.assertEqual(pg.eval_on_selector_all('[data-cv-aba="removidas"]', "xs => xs.length"), 0, "sem removidas, a aba não aparece")
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            pg.click("#cvRemover"); pg.wait_for_timeout(300)
            self.assertIn("Nada é apagado", pg.inner_text("#modal"))
            self.assertTrue(pg.evaluate("!!document.activeElement.closest('#modal')"), "pelo teclado, o foco entra na janela")
            pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
            self.assertNotIn("nexo_sdr_remover", p.chamadas, "cancelar não chama o banco")
            pg.click("#cvRemover"); pg.wait_for_timeout(300); pg.click("#mOk"); pg.wait_for_timeout(800)
            args = [a for n, a in p.args if n == "nexo_sdr_remover"][-1]
            self.assertEqual((args["p_conversa"], args["p_remover"]), ("cv1", True))
            self.assertNotIn("Clínica Alfa", pg.inner_text(".cv-lista"))
            self.assertEqual(len(pg.query_selector_all('#nav a[href="#/conversas"] .cnt')), 0, "não conta mais como aguardando")
            self.assertIn("Escolha uma conversa", pg.inner_text("#cvDet"))
            self.assertEqual(pg.inner_text('[data-cv-aba="todas"] b'), "2")
            self.assertEqual(pg.inner_text('[data-cv-aba="removidas"] b'), "1")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_aba_removidas_traz_a_conversa_de_volta(self):
        CONVERSAS_SDR[1]["removida_em"] = "2026-11-27T11:00:00Z"
        p = Pagina()
        try:
            pg = p.abrir("/#/conversas", 1800)
            pg.click('[data-cv-aba="removidas"]'); pg.wait_for_timeout(200)
            self.assertEqual(pg.eval_on_selector_all(".cv-item b", "xs => xs.map(x => x.textContent)"), ["Clínica Beta"])
            pg.click('[data-cv-abrir="cv2"]'); pg.wait_for_timeout(500)
            det = pg.inner_text("#cvDet")
            self.assertIn("volta sozinha", det)
            for sumiu in ("#cvAssumir", "#cvDevolver", "#cvRemover"):
                self.assertIsNone(pg.query_selector(sumiu), sumiu)
            pg.click("#cvVoltar"); pg.wait_for_timeout(800)
            args = [a for n, a in p.args if n == "nexo_sdr_remover"][-1]
            self.assertEqual((args["p_conversa"], args["p_remover"]), ("cv2", False))
            self.assertEqual(pg.eval_on_selector_all('[data-cv-aba="removidas"]', "xs => xs.length"), 0)
            self.assertEqual(pg.inner_text('[data-cv-aba="todas"] b'), "3")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_no_celular_o_botao_de_remover_cabe_na_tela(self):
        p = Pagina()
        try:
            p.page.set_viewport_size({"width": 390, "height": 844})
            pg = p.abrir("/#/conversas", 1800)
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            direita = pg.evaluate("document.querySelector('#cvRemover').getBoundingClientRect().right")
            self.assertLessEqual(direita, 390)
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 390)
        finally:
            p.fechar()

    def test_copiar_a_sugestao_e_o_selo_no_card_do_kanban(self):
        EMPRESAS_P.append({"id": "q1", "nome": "Clínica Alfa", "status": "quente", "pontuacao": 90, "cidade": "Curitiba", "estado": "PR", "pais": "BR",
                           "segmento": "clínica", "whatsapp": "5541999990001", "campanhas": [{"id": "c1", "nome": "Sites", "prioridade": "alta"}]})
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 2000)
            card = pg.query_selector('.kc[data-id="q1"]')
            self.assertIsNotNone(card); self.assertIn("Aguardando você", card.inner_text())
            self.assertIn("aguardando", card.get_attribute("class"))
            pg = p.abrir("/#/conversas", 1800)
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            self.assertEqual(len(pg.query_selector_all("[data-cv-copiar]")), 1)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar(); EMPRESAS_P[:] = [e for e in EMPRESAS_P if e["id"] != "q1"]

    def test_leitor_ve_mas_nao_assume_nem_devolve(self):
        global contexto
        original = contexto
        contexto = lambda com_onca=True, master=False: {**original(com_onca, master), "empresas": [{**e, "papel": "leitor"} for e in original(com_onca, master)["empresas"]]}
        p = Pagina()
        try:
            pg = p.abrir("/#/conversas", 1800)
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            self.assertIn("Resumo da IA", pg.inner_text("#cvDet"))
            self.assertEqual(len(pg.query_selector_all("#cvAssumir, #cvDevolver")), 0)
            self.assertIsNone(pg.query_selector("#cvRemover"), "leitor não remove")
        finally:
            p.fechar(); contexto = original

    # 30/11/2026: layout estilo WhatsApp (pedido do Ricardo): barrinha com círculo, nome e número
    def foto(self, pg, nome):
        if os.environ.get("NEXO_FOTOS"):
            pg.screenshot(path=os.path.join(os.environ["NEXO_FOTOS"], nome + ".png"))

    def conversa_cheia(self):
        CONVERSAS_SDR[1].update({"nome_contato": "Ana Exemplo", "lead_nome": None})
        CONVERSAS_SDR[2].update({"nome_contato": None, "lead_nome": None})
        MENSAGENS_SDR["cv1"] = [{"id": i, "direcao": "entrada" if i % 2 else "saida", "autor": "lead" if i % 2 else "humano", "texto": f"Mensagem número {i} " + "texto " * (i % 7),
                                 "status": None if i % 2 else "enviada", "criado_em": f"2026-11-{24 if i < 12 else 25}T15:{i:02d}:00Z"} for i in range(1, 31)]
        MENSAGENS_SDR["cv1"].append({"id": 99, "direcao": "saida", "autor": "ia", "texto": "Sugestão com um endereço comprido https://exemplo.com.br/" + "y" * 140, "status": "sugerida", "criado_em": "2026-11-25T16:00:00Z"})

    def test_barrinha_mostra_nome_numero_e_circulo_no_lugar_da_foto(self):
        self.conversa_cheia()
        p = Pagina(largura=1440)
        try:
            pg = p.abrir("/#/conversas", 1800)
            pg.click('[data-cv-aba="todas"]'); pg.wait_for_timeout(200)
            self.assertEqual(pg.eval_on_selector_all(".cv-item b", "xs => xs.map(x => x.textContent)"), ["Clínica Alfa", "Ana Exemplo", "+55 41 99999-0003"])
            self.assertEqual(pg.eval_on_selector_all(".cv-item .cv-av", "xs => xs.map(x => x.textContent.trim())"), ["CA", "AE", ""])
            self.assertIsNotNone(pg.query_selector('[data-cv-abrir="cv3"] .cv-av svg'), "sem nome: o boneco")
            self.assertIsNone(pg.query_selector('[data-cv-abrir="cv3"] .cv-num'), "o número não aparece duas vezes")
            self.assertEqual(pg.inner_text('[data-cv-abrir="cv2"] .cv-num'), "+55 41 99999-0002")
            pg.click('[data-cv-abrir="cv2"]'); pg.wait_for_timeout(500)
            self.assertEqual(pg.inner_text(".cv-cab h2"), "Ana Exemplo")
            self.assertEqual(pg.inner_text(".cv-cab .cv-sub"), "+55 41 99999-0002")
            self.assertEqual(pg.inner_text(".cv-cab .cv-av"), "AE")
            CONVERSAS_SDR[0]["nome_contato"] = "Carla"
            pg.evaluate("cvAtualizar()"); pg.wait_for_timeout(800)
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            self.assertIn("no WhatsApp: Carla", pg.inner_text(".cv-cab .cv-sub"), "cliente da lista com outro nome no WhatsApp")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_baloes_dos_dois_lados_com_hora_e_separacao_por_dia(self):
        self.conversa_cheia()
        p = Pagina(largura=1440)
        try:
            pg = p.abrir("/#/conversas", 1800)
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(600)
            self.assertEqual(pg.eval_on_selector_all(".cv-dia", "xs => xs.map(x => x.textContent)"), ["24/11/2026", "25/11/2026"])
            lados = pg.evaluate("() => { const f = document.querySelector('.cv-fio').getBoundingClientRect(); return ['.cv-msg.lead', '.cv-msg.nos'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left - f.left, f.right - r.right]; }); }")
            self.assertLess(lados[0][0], lados[0][1], "o contato fica à esquerda"); self.assertGreater(lados[1][0], lados[1][1], "a equipe fica à direita")
            self.assertEqual(pg.inner_text(".cv-msg.lead .cv-meta"), "12:01")
            self.assertEqual(pg.query_selector_all(".cv-msg.lead .cv-rot"), [], "no WhatsApp o balão do contato não tem rótulo")
            self.assertIn("Você", pg.inner_text(".cv-msg.nos .cv-rot"))
            cores = pg.evaluate("() => [getComputedStyle(document.querySelector('#cvAssumir')).backgroundColor, getComputedStyle(document.querySelector('#cvAssumir')).backgroundImage, getComputedStyle(document.querySelector('.cv-cab h2')).fontFamily]")
            self.assertEqual(cores[:2], ["rgb(0, 168, 132)", "none"], "botão verde do WhatsApp"); self.assertNotIn("Syne", cores[2])
            fim = "() => { const f = document.querySelector('.cv-fio'); return f.scrollHeight - f.scrollTop - f.clientHeight; }"
            self.assertLessEqual(pg.evaluate(fim), 2, "abre na mensagem mais nova")
            pg.evaluate("document.querySelector('.cv-fio').scrollTop = 40")
            pg.evaluate("cvAtualizar()"); pg.wait_for_timeout(900)
            self.assertEqual(pg.evaluate("document.querySelector('.cv-fio').scrollTop"), 40, "a atualização automática não tira a pessoa de onde está lendo")
            self.foto(pg, "wa-escuro-1440")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_no_celular_abre_so_a_conversa_e_a_seta_volta_para_a_lista(self):
        self.conversa_cheia()
        for tema in ("escuro", "claro", "cafe"):
            p = Pagina(largura=390, local={"nexo.tema": tema})
            try:
                p.page.set_viewport_size({"width": 390, "height": 844})
                pg = p.abrir("/#/conversas", 1800)
                pg.click('[data-cv-aba="todas"]'); pg.wait_for_timeout(200)
                self.assertTrue(pg.is_visible(".cv-lista")); self.assertFalse(pg.is_visible(".cv-det"))
                self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 390)
                self.foto(pg, f"wa-{tema}-lista-390")
                pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(900)
                self.assertFalse(pg.is_visible(".cv-lista")); self.assertTrue(pg.is_visible(".cv-cab")); self.assertTrue(pg.is_visible("#cvVoltaLista"))
                self.assertTrue(pg.is_visible("#cvAssumir"))
                sobra = pg.evaluate("() => [document.documentElement.scrollWidth - 390, ...[...document.querySelectorAll('.cv-det, .cv-fio, .cv-cab, .cv-rodape')].map(e => e.scrollWidth - e.clientWidth)]")
                self.assertLessEqual(max(sobra), 1, (tema, sobra))
                self.foto(pg, f"wa-{tema}-conversa-390")
                pg.click("#cvVoltaLista"); pg.wait_for_timeout(400)
                self.assertTrue(pg.is_visible(".cv-lista")); self.assertFalse(pg.is_visible(".cv-det"))
                self.assertEqual(pg.evaluate("document.activeElement.dataset.cvAbrir"), "cv1")
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()
        for tema in ("claro", "cafe"):
            p = Pagina(largura=1440, local={"nexo.tema": tema})
            try:
                pg = p.abrir("/#/conversas", 1800)
                pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(600)
                self.assertTrue(pg.is_visible(".cv-lista")); self.assertFalse(pg.is_visible("#cvVoltaLista"))
                self.foto(pg, f"wa-{tema}-1440")
            finally:
                p.fechar()

    def test_nome_do_perfil_nunca_vira_html(self):
        CONVERSAS_SDR[0].update({"lead_nome": None, "nome_contato": '<img src=x onerror=alert(1)> "<b>x</b>'})
        p = Pagina()
        try:
            pg = p.abrir("/#/conversas", 1800)
            pg.click('[data-cv-abrir="cv1"]'); pg.wait_for_timeout(500)
            self.assertIsNone(pg.query_selector(".cv-grade img")); self.assertEqual(len(pg.query_selector_all(".cv-item b b, .cv-cab b")), 0)
            self.assertIn("<img src=x", pg.inner_text(".cv-cab h2"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_conversas_explica_o_que_vai_aparecer(self):
        CONVERSAS_SDR.clear()
        p = Pagina()
        try:
            pg = p.abrir("/#/conversas", 1800)
            self.assertIn("Ainda não chegou nenhuma conversa", pg.inner_text("#main"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class ContatoNaFicha(unittest.TestCase):
    """Salvar à mão o WhatsApp (e o Instagram) que o Ricardo achou no perfil, no site ou no Google (25/11/2026)."""

    def setUp(self):
        FICHA_EXTRA.clear(); FALHAR.pop("contato", None)
        FICHA_EXTRA.update({"whatsapp": None, "instagram": None})

    def tearDown(self):
        FICHA_EXTRA.clear(); FALHAR.pop("contato", None)

    def abrir_ficha(self, p):
        pg = p.abrir("/#/crm", 1800)
        pg.click('.kc[data-id="e1"]')
        pg.wait_for_timeout(700)
        return pg

    def test_botao_aparece_so_quando_falta_contato(self):
        p = Pagina()
        try:
            pg = self.abrir_ficha(p)
            self.assertIn("Salvar WhatsApp", pg.inner_text("[data-add-contato]"))
            self.assertIn("Sem contato comercial público", pg.inner_text(".next"))
            FICHA_EXTRA.update({"whatsapp": "5541999990000"})
            pg.evaluate("abrirFicha('e1')"); pg.wait_for_timeout(700)
            self.assertIn("Adicionar Instagram", pg.inner_text("[data-add-contato]"))
            FICHA_EXTRA.update({"instagram": "clinicateste"})
            pg.evaluate("abrirFicha('e1')"); pg.wait_for_timeout(700)
            self.assertIsNone(pg.query_selector("[data-add-contato]"), "com os dois contatos o botão some")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_salva_whatsapp_e_instagram_juntos_e_a_ficha_atualiza(self):
        p = Pagina()
        try:
            pg = self.abrir_ficha(p)
            pg.click("[data-add-contato]")
            self.assertTrue(pg.is_visible("#cWa") and pg.is_visible("#cIg"))
            pg.fill("#cWa", "https://wa.me/5545999123456?text=Oi")
            pg.fill("#cIg", "https://www.instagram.com/ClinicaTeste/")
            pg.click("#mSalvar")
            pg.wait_for_timeout(900)
            args = [a for n, a in p.args if n == "nexo_prospect_contato"][-1]
            self.assertEqual(args, {"p_empresa": "e1", "p_whatsapp": "https://wa.me/5545999123456?text=Oi", "p_instagram": "https://www.instagram.com/ClinicaTeste/"})
            self.assertIn("Contato salvo", pg.inner_text("#toast"))
            self.assertFalse(pg.eval_on_selector("#modal", "m => m.classList.contains('on')"), "a janelinha fecha")
            self.assertIsNotNone(pg.query_selector('[data-copia-num="5545999123456"]'), "a ficha já mostra o botão do número salvo")
            self.assertIn("@clinicateste", pg.inner_text(".next"))
            self.assertIsNone(pg.query_selector("[data-add-contato]"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_so_pede_o_que_falta_e_manda_nulo_no_resto(self):
        FICHA_EXTRA.update({"whatsapp": "5541999990000"})
        p = Pagina()
        try:
            pg = self.abrir_ficha(p)
            pg.click("[data-add-contato]")
            self.assertIsNone(pg.query_selector("#cWa"), "o WhatsApp que já existe não é pedido de novo")
            pg.fill("#cIg", "@clinicateste"); pg.press("#cIg", "Enter")
            pg.wait_for_timeout(900)
            args = [a for n, a in p.args if n == "nexo_prospect_contato"][-1]
            self.assertEqual(args, {"p_empresa": "e1", "p_whatsapp": None, "p_instagram": "@clinicateste"})
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_vazio_nao_chama_o_banco(self):
        p = Pagina()
        try:
            pg = self.abrir_ficha(p)
            pg.click("[data-add-contato]"); pg.click("#mSalvar"); pg.wait_for_timeout(300)
            self.assertIn("Escreva o WhatsApp ou o Instagram", pg.inner_text("#toast"))
            self.assertNotIn("nexo_prospect_contato", p.chamadas)
            self.assertTrue(pg.is_visible("#cWa"), "a janelinha continua aberta")
        finally:
            p.fechar()

    def test_recusa_do_banco_aparece_e_a_janelinha_fica_aberta(self):
        FALHAR["contato"] = "contato_invalido: esse WhatsApp já é de Padaria Alfa"
        p = Pagina()
        try:
            pg = self.abrir_ficha(p)
            pg.click("[data-add-contato]"); pg.fill("#cWa", "45999123456"); pg.click("#mSalvar"); pg.wait_for_timeout(900)
            self.assertIn("Confira o contato.", pg.inner_text("#toast"))
            self.assertIn("já é de Padaria Alfa", pg.inner_text("#toast"))
            self.assertTrue(pg.is_visible("#cWa"))
            self.assertFalse(pg.is_disabled("#mSalvar"), "dá para corrigir e tentar de novo")
        finally:
            p.fechar()

    def test_leitor_nao_ve_o_botao(self):
        global contexto
        original = contexto
        contexto = lambda com_onca=True, master=False: {**original(com_onca, master), "empresas": [{**e, "papel": "leitor"} for e in original(com_onca, master)["empresas"]]}
        p = Pagina()
        try:
            pg = self.abrir_ficha(p)
            self.assertIsNone(pg.query_selector("[data-add-contato]"))
        finally:
            p.fechar(); contexto = original



class ProspectIndependente(unittest.TestCase):
    """25/11/2026, Ricardo: o Prospect é um app independente, sem ligação com o Marketing, e tem o plano e o pagamento dele."""

    def tearDown(self):
        SITUACAO.clear(); MEU_PLANO.clear()

    def test_meu_plano_e_uma_aba_do_prospect(self):
        MEU_PLANO.update({"situacao": {"tem_assinatura": True, "plano": "profissional", "plano_nome": "Profissional", "status": "ativa",
                                       "periodo_ate": "2030-01-10T00:00:00Z", "preco_centavos": 40000},
                          "planos": [{"chave": "inicial", "nome": "Inicial", "preco_centavos": 20000, "descricao": "Prospect e pesquisa com IA"},
                                     {"chave": "profissional", "nome": "Profissional", "preco_centavos": 40000, "descricao": "Mais WhatsApp e SDR"}],
                          "pode_pedir": True, "pagamento_ligado": False})
        p = Pagina()
        try:
            pg = p.abrir("/#/plano", 1800)
            texto = pg.inner_text("#main")
            self.assertIn("Meu plano", texto)
            self.assertIn("Profissional", texto)
            self.assertIn("Seu plano atual", texto)
            self.assertNotIn("Marketing", texto)
            self.assertIn("nexo_meu_plano", p.chamadas)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_meu_plano_pede_a_troca_do_plano(self):
        MEU_PLANO.update({"situacao": {"tem_assinatura": True, "plano": "inicial", "plano_nome": "Inicial", "status": "ativa", "preco_centavos": 20000},
                          "planos": [{"chave": "inicial", "nome": "Inicial", "preco_centavos": 20000},
                                     {"chave": "profissional", "nome": "Profissional", "preco_centavos": 40000}],
                          "pode_pedir": True, "pagamento_ligado": False})
        p = Pagina()
        try:
            pg = p.abrir("/#/plano", 1800)
            pg.on("dialog", lambda d: d.accept())
            pg.click('[data-mp-plano="profissional"]'); pg.wait_for_timeout(600)
            pedido = [a for n, a in p.args if n == "nexo_pedir_plano"][-1]
            self.assertEqual(pedido["p_plano"], "profissional")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_volta_do_pagamento_cai_no_prospect_e_abre_meu_plano(self):
        """A função de pagamento devolve o cliente para nexoprospect.com/?pagamento=volta: a raiz agora é o Prospect."""
        MEU_PLANO.update({"situacao": {"tem_assinatura": True, "plano": "inicial", "plano_nome": "Inicial", "status": "ativa"},
                          "planos": [{"chave": "inicial", "nome": "Inicial", "preco_centavos": 20000}], "pode_pedir": True, "pagamento_ligado": True})
        p = Pagina()
        chamadas = []
        p.page.on("request", lambda r: "/functions/v1/nexo-pagamento" in r.url and chamadas.append(r.post_data))
        try:
            pg = p.abrir("/?pagamento=volta&order_nsu=ped1&transaction_nsu=tr1&slug=sl1", 1800)
            self.assertEqual(len(chamadas), 1, "o Prospect confere o pagamento na volta")
            self.assertEqual(json.loads(chamadas[0])["acao"], "conferir")
            self.assertEqual(pg.evaluate("location.hash"), "#/plano")
        finally:
            p.fechar()

    def test_recurso_fora_do_plano_leva_para_o_meu_plano_do_prospect(self):
        SITUACAO["emp-p"] = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "plano": "inicial", "plano_nome": "Inicial",
                             "recursos": ["prospect_ia"], "limites": {}}   # sem o recurso "prospect": as abas ficam trancadas
        p = Pagina()
        try:
            pg = p.abrir("/#/crm", 1800)
            self.assertEqual(pg.get_attribute("#main .plano-trava a.btn", "href"), "#/plano")
            self.assertIn("plano Inicial", pg.inner_text("#main .plano-trava"))
            self.assertNotIn("Marketing", pg.inner_text("#main .plano-trava"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_whatsapp_e_sdr_so_aparece_no_plano_que_tem_o_recurso(self):
        SITUACAO["emp-p"] = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "plano": "inicial", "plano_nome": "Inicial",
                             "recursos": ["prospect", "prospect_ia"], "limites": {}}
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1800)
            self.assertNotIn("WhatsApp e SDR", pg.inner_text("#nav"))
            SITUACAO["emp-p"]["recursos"] = ["prospect", "prospect_ia", "prospect_sdr_whatsapp"]
            pg = p.abrir("/?recarrega=1#/inicio", 1800)
            self.assertIn("WhatsApp e SDR", pg.inner_text("#nav"))
        finally:
            p.fechar()

    def test_cadastro_fechado_nao_promete_teste_gratis(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/", 1800)
            self.assertNotIn("grátis", pg.inner_text("[data-criar]").lower())
            self.assertNotIn("Teste grátis", pg.inner_text("body"))
            pg.click("[data-criar]"); pg.wait_for_timeout(400)
            self.assertIn("só por convite", pg.inner_text(".ct-janela"))
            self.assertTrue(pg.is_visible(".ct-janela [data-convidado]"), "quem recebeu convite continua entrando")
        finally:
            p.fechar()

    def test_link_do_varzea_nao_leva_para_o_marketing(self):
        h = (RAIZ / "index.html").read_text(encoding="utf-8")
        self.assertNotIn('href="marketing"', h)
        self.assertNotIn('location.href = "marketing"', h)
        self.assertNotIn("marketing#plano", (RAIZ / "assets/plano.js").read_text(encoding="utf-8"))

    def test_entrada_do_prospect_mostra_o_video_de_apresentacao_e_o_marketing_segue_com_as_cenas(self):
        """24/11/2026, Ricardo: "colocar o vídeo criado aqui no login". Um MP4 só (narração Thales + legendas), que não baixa antes do play."""
        p = Pagina(logado=False)
        try:
            pedidos = []
            p.page.on("request", lambda r: ("prospect-apresentacao.mp4" in r.url or "/assets/explicador/" in r.url and r.url.endswith(".mp3")) and pedidos.append(r.url))
            pg = p.abrir("/", 1800)
            self.assertIn("NEXO Prospect em Ação", pg.inner_text(".exp-topo"))
            self.assertEqual(pg.eval_on_selector_all(".exp video", "v => v.length"), 1)
            self.assertEqual(pg.get_attribute(".exp video", "preload"), "none", "não baixa o vídeo antes do play")
            self.assertTrue(pg.get_attribute(".exp video source", "src").endswith("assets/prospect-apresentacao.mp4"))
            self.assertIn("poster", " ".join(pg.eval_on_selector(".exp video", "v => v.getAttributeNames()")))
            self.assertIsNotNone(pg.query_selector(".exp video[controls]"))
            self.assertIn("dados de exemplo", pg.inner_text(".exp").lower())
            self.assertEqual(pg.eval_on_selector_all(".exp-cap, .exp-cena", "x => x.length"), 0, "o player de cenas saiu da entrada do Prospect")
            texto = pg.inner_text(".exp")
            for fora in ("Pedir peça", "Conteúdo", "Atendimento", "Equipe ao vivo", "Instagram"):
                self.assertNotIn(fora, texto)
            self.assertEqual(pedidos, [], "nada de vídeo nem de áudio é pedido sem o play")
            self.assertEqual(p.erros, [])
            pg = p.abrir("/marketing.html", 1800)
            texto = pg.inner_text(".exp")
            for cena in ("Pedir peça", "Conteúdo", "Atendimento"):
                self.assertIn(cena, texto, "o Marketing continua com o vídeo completo")
            self.assertIn("marketing", pg.inner_text(".exp-topo").lower())
        finally:
            p.fechar()

    def test_busca_nova_vem_marcada_nos_tres_horarios(self):
        """24/11/2026: a IMMUNE WELL ficou um dia sem empresa porque as buscas nasciam só com o turno da manhã."""
        p = Pagina()
        try:
            pg = p.abrir("/#/campanhas", 1800)
            pg.click("text=Nova busca"); pg.wait_for_timeout(500)
            pg.fill("#aNome", "Busca de teste"); pg.fill("#aServ", "Serviço de teste")
            for _ in range(3):
                pg.click("#aSeg"); pg.wait_for_timeout(300)
            marcados = pg.eval_on_selector_all("[data-turno]", "b => b.filter(x => x.getAttribute('aria-pressed') === 'true').map(x => x.dataset.turno)")
            self.assertEqual(marcados, ["manha", "tarde", "noite"])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_arquivos_do_video_de_apresentacao_do_prospect_existem(self):
        v = RAIZ / "assets" / "prospect-apresentacao.mp4"
        self.assertTrue(v.exists() and 1_000_000 < v.stat().st_size < 12_000_000, "MP4 leve (até 12 MB) para a tela de entrada")
        self.assertTrue((RAIZ / "assets" / "prospect-apresentacao-poster.jpg").exists())
        self.assertFalse((RAIZ / "assets" / "explicador" / "prospect").exists(), "as cenas antigas do Prospect saíram")

class LiberadoTudo(unittest.TestCase):
    """24/11/2026, Ricardo: cliente liberado (vitalício ou com data) tem acesso a tudo, menos o Master."""

    def test_vitalicio_marca_liberar_tudo_e_manda_liberado_true(self):
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(600)
            pg.on("dialog", lambda d: d.accept())
            pg.click('[data-m-plano="emp-c"]')
            self.assertFalse(pg.is_checked(".m-janela [name=liberado]"), "teste comum não libera tudo")
            pg.select_option(".m-janela [name=status]", "vitalicia")
            self.assertTrue(pg.is_checked(".m-janela [name=liberado]"), "vitalício marca sozinho")
            pg.click(".m-janela [type=submit]"); pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_master_salvar_assinatura"][-1]
            self.assertTrue(args["p_dados"]["liberado"])
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_data_em_pago_ate_marca_e_o_master_pode_desmarcar(self):
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(600)
            pg.click('[data-m-plano="emp-c"]')
            pg.select_option(".m-janela [name=status]", "ativa")
            pg.fill(".m-janela [name=periodo_ate]", "2026-12-18")
            self.assertTrue(pg.is_checked(".m-janela [name=liberado]"), "data em 'Pago até' marca sozinho")
            pg.uncheck(".m-janela [name=liberado]")
            pg.click(".m-janela [type=submit]"); pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_master_salvar_assinatura"][-1]
            self.assertEqual(args["p_dados"]["status"], "ativa")
            self.assertFalse(args["p_dados"]["liberado"], "quem paga e o Master não quer liberar tudo fica no plano")
        finally:
            p.fechar()

    def test_meu_plano_diz_que_esta_liberado(self):
        for situacao, esperado in (({"status": "vitalicia", "liberado": True}, "Todas as funções liberadas"),
                                   ({"status": "ativa", "liberado": True, "periodo_ate": "2027-11-25T02:59:00Z"}, "Liberado até 24/11/2027")):
            MEU_PLANO.clear()
            MEU_PLANO.update({"pode_pedir": True, "pagamento_ligado": False, "planos": PLANOS_CLIENTE,
                              "situacao": {"tem_assinatura": True, "acesso": "total", "plano": "completo", "plano_nome": "Completo", "preco_centavos": 80000, **situacao}})
            p = Pagina()
            try:
                pg = p.abrir("/#/plano", 1800)
                self.assertIn(esperado, pg.inner_text("#main"))
                self.assertEqual(p.erros, [])
            finally:
                p.fechar(); MEU_PLANO.clear()


class PlanosListaFuncoes(unittest.TestCase):
    """24/11/2026 (pedido do Ricardo): cada plano lista o que tem ligado e desligado, embaixo do botão."""

    def setUp(self):
        MEU_PLANO.clear()
        MEU_PLANO.update({"pode_pedir": True, "pagamento_ligado": True, "planos": [
            {"chave": "inicial", "nome": "Inicial", "preco_centavos": 20000, "recursos": ["prospect", "prospect_ia"],
             "limites": {"usuarios": 2, "empresas_mes": 200, "pesquisas_mes": 5, "campanhas_ativas": 2}},
            {"chave": "profissional", "nome": "Profissional", "preco_centavos": 40000, "recursos": ["prospect", "prospect_ia", "prospect_sdr_whatsapp"],
             "limites": {"usuarios": 1, "empresas_mes": 1000}},
            {"chave": "completo", "nome": "Completo", "preco_centavos": 80000, "recursos": ["prospect", "prospect_ia", "prospect_sdr_whatsapp"],
             "limites": {"usuarios": 10, "empresas_mes": 2000, "campanhas_ativas": 15}}],
            "situacao": {"tem_assinatura": True, "acesso": "total", "status": "ativa", "plano": "inicial", "plano_nome": "Inicial", "preco_centavos": 20000}})

    def tearDown(self):
        MEU_PLANO.clear()

    def test_cada_plano_mostra_ligado_e_desligado_e_os_limites_embaixo_do_botao(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/plano", 1800)
            cards = pg.query_selector_all("#main .ct-v-plano")
            self.assertEqual(len(cards), 3)
            inicial, profissional, completo = (c.inner_text() for c in cards)
            self.assertIn("WhatsApp e SDR: não incluído", inicial)
            self.assertIn("Pesquisa com IA: a Faro pesquisa", inicial)
            self.assertIn("Até 2 usuários", inicial); self.assertIn("Até 200 empresas pesquisadas por mês", inicial)
            self.assertIn("WhatsApp e SDR: a IA atende no WhatsApp", profissional)
            self.assertNotIn("não incluído", profissional)
            self.assertIn("Até 1 usuário", profissional, "singular")
            self.assertIn("Pesquisas com IA por mês sem limite", completo, "limite vazio = sem limite")
            self.assertIn("Até 15 buscas ativas", completo)
            # a lista fica DEPOIS do botão (pedido do Ricardo): o botão vem antes da lista no cartão
            ordem = pg.eval_on_selector("#main .ct-v-plano", "c => { const b = c.querySelector('.btn'), l = c.querySelector('.mp-lista'); return !!(b && l && (b.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)); }")
            self.assertTrue(ordem)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_o_campo_limites_a_lista_mostra_so_as_funcoes(self):
        for pl in MEU_PLANO["planos"]: pl.pop("limites")
        p = Pagina()
        try:
            pg = p.abrir("/#/plano", 1800)
            t = pg.inner_text("#main .ct-v-plano")
            self.assertIn("Vendas: clientes, buscas", t)
            self.assertNotIn("sem limite", t); self.assertNotIn("Até", t)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class ConectarCanais(unittest.TestCase):
    """24/11/2026 (pedido do Ricardo): cadastro do cliente + guia, uma etapa por vez, salva sozinho, diz o que falta. Nunca pede senha nem código.
    A função é global: serve para qualquer empresa com WhatsApp e SDR; o Master preenche pelo seletor de empresa."""

    PLANO = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "recursos": ["prospect", "prospect_sdr_whatsapp"], "limites": {}}
    COMPLETO = {"dono_nome": "Maria Exemplo", "dono_email": "contato@empresa-exemplo.com.br", "dono_celular": "(45) 99111-2222", "empresa_nome": "Empresa Exemplo",
                "instagram_arroba": "@empresa.exemplo", "instagram_profissional": "sim", "whatsapp_numero": "(45) 9952-5268", "whatsapp_business": "sim",
                "lead_quente_whatsapp": "(45) 99999-0000"}

    def setUp(self):
        SITUACAO.clear(); SITUACAO["emp-p"] = dict(self.PLANO)
        CANAIS.update({"dados": {}, "passos": {}, "atualizado_em": None})

    def tearDown(self):
        SITUACAO.clear(); CANAIS.update({"dados": {}, "passos": {}, "atualizado_em": None})

    def salvas(self, p):
        return [a for n, a in p.args if n == "nexo_canais_salvar"]

    def test_menu_so_aparece_para_quem_tem_o_recurso(self):
        SITUACAO["emp-p"] = {**self.PLANO, "recursos": ["prospect"]}
        p = Pagina()
        try:
            self.assertNotIn("Conectar canais", p.abrir("/#/inicio", 1500).inner_text("#nav"))
        finally:
            p.fechar()
        SITUACAO["emp-p"] = dict(self.PLANO)
        p = Pagina()
        try:
            self.assertIn("Conectar canais", p.abrir("/#/inicio", 1500).inner_text("#nav"))
        finally:
            p.fechar()

    def test_comeca_na_primeira_etapa_com_progresso_o_que_falta_e_sem_campo_de_senha(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            txt = pg.inner_text("#main")
            self.assertIn("etapa 1 de 4", txt.lower()); self.assertIn("0 de 4 etapas", txt)
            self.assertIn("Nunca coloque senha ou código aqui", txt)
            self.assertEqual(len(pg.query_selector_all(".cn-chip")), 4)
            self.assertIn("Falta preencher: Perfil do Instagram (@) e mais 1", pg.inner_text("#cnProximo"))
            self.assertTrue(pg.is_visible("#cn_instagram_arroba"))
            self.assertIsNone(pg.query_selector("#cn_whatsapp_numero"), "só os campos da etapa de agora")
            self.assertIsNone(pg.query_selector("#cn_dono_nome"), "os dados da pessoa agora ficam em Meu cadastro")
            self.assertIn("Antes, complete o Meu cadastro", pg.inner_text("#cnCadastro"))
            self.assertEqual(pg.get_attribute("#cnCadastro a", "href"), "#/cadastro")
            self.assertIsNone(pg.query_selector("#main input[type=password]"), "nenhum campo de senha")
            self.assertEqual(pg.inner_text("#cnEstado").strip(), "Salva sozinho enquanto você preenche.")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_continuar_com_campo_faltando_mostra_no_proprio_campo_e_nao_avanca(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            pg.fill("#cn_instagram_arroba", "@maria.exemplo")
            pg.click("#cnContinuar"); pg.wait_for_timeout(400)
            self.assertIn("etapa 1 de 4", pg.inner_text("#main").lower(), "não avançou")
            self.assertEqual(pg.inner_text('[data-erro="instagram_profissional"]').strip(), "Preencha este campo.")
        finally:
            p.fechar()

    def test_salva_sozinho_sem_clicar_em_nada_e_so_manda_valores_validos(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            pg.fill("#cn_instagram_arroba", "@maria.exemplo")
            pg.click('.cn-chip[data-etapa="1"]'); pg.wait_for_timeout(300)
            pg.fill("#cn_whatsapp_numero", "123")
            self.assertIn("use o DDD", pg.inner_text('[data-erro="whatsapp_numero"]'))
            pg.wait_for_timeout(1500)
            a = self.salvas(p)[-1]
            self.assertEqual(a["p_dados"], {"instagram_arroba": "@maria.exemplo"}, "número pela metade não vai para o banco")
            self.assertIn("Salvo", pg.inner_text("#cnEstado"))
            self.assertNotIn("senha", json.dumps(a).lower())
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_continuar_salva_avanca_e_marca_a_etapa_como_feita(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            pg.fill("#cn_instagram_arroba", self.COMPLETO["instagram_arroba"])
            pg.select_option("#cn_instagram_profissional", "sim"); pg.wait_for_timeout(300)
            self.assertIn("Falta preencher: Número do WhatsApp", pg.inner_text("#cnProximo"), "o aviso do que falta já pula para a próxima etapa")
            pg.click("#cnContinuar"); pg.wait_for_timeout(900)
            self.assertIn("etapa 2 de 4", pg.inner_text("#main").lower())
            self.assertTrue(pg.is_visible("#cn_whatsapp_numero"))
            self.assertEqual(self.salvas(p)[-1]["p_dados"]["instagram_arroba"], self.COMPLETO["instagram_arroba"])
            self.assertIn("✓", pg.inner_text('.cn-chip[data-etapa="0"]'))
            self.assertIn("1 de 4 etapas", pg.inner_text("#main"))
            pg.click("#cnVoltar"); pg.wait_for_timeout(400)
            self.assertEqual(pg.input_value("#cn_instagram_arroba"), self.COMPLETO["instagram_arroba"], "voltar mantém o que foi preenchido")
        finally:
            p.fechar()

    def test_reabrir_volta_para_a_primeira_etapa_que_falta(self):
        CANAIS["dados"] = {k: self.COMPLETO[k] for k in ("instagram_arroba", "instagram_profissional")}
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            self.assertIn("etapa 2 de 4", pg.inner_text("#main").lower())
            self.assertTrue(pg.is_visible("#cn_whatsapp_numero"))
        finally:
            p.fechar()

    def test_avisos_quando_o_instagram_nao_e_profissional_ou_o_whatsapp_nao_e_business(self):
        CANAIS["dados"] = dict(self.COMPLETO, instagram_profissional="nao", whatsapp_business="nao")
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            pg.click('.cn-chip[data-etapa="0"]'); pg.wait_for_timeout(300)
            self.assertIn("Troque o Instagram para conta profissional", pg.inner_text("#main"))
            pg.click('.cn-chip[data-etapa="1"]'); pg.wait_for_timeout(300)
            self.assertIn("Instale o WhatsApp Business", pg.inner_text("#main"))
            pg.select_option("#cn_whatsapp_business", "sim"); pg.wait_for_timeout(400)
            self.assertNotIn("Instale o WhatsApp Business", pg.inner_text("#main"), "o aviso some quando a resposta muda")
        finally:
            p.fechar()

    def test_mais_dados_ficam_recolhidos_mas_abrem_sozinhos_quando_ja_tem_valor(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            pg.click('.cn-chip[data-etapa="1"]'); pg.wait_for_timeout(300)
            self.assertFalse(pg.is_visible("#cn_whatsapp_versao"), "dados extras recolhidos")
            pg.click(".cn-mais summary"); pg.wait_for_timeout(200)
            self.assertTrue(pg.is_visible("#cn_whatsapp_versao"))
        finally:
            p.fechar()
        CANAIS["dados"] = {"whatsapp_versao": "2.26"}
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            pg.click('.cn-chip[data-etapa="1"]'); pg.wait_for_timeout(300)
            self.assertTrue(pg.is_visible("#cn_whatsapp_versao"), "abre sozinho quando já tem algo")
        finally:
            p.fechar()

    def test_guia_marca_passos_salva_e_mostra_tudo_pronto(self):
        CANAIS["dados"] = dict(self.COMPLETO)
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            pg.click('.cn-chip[data-etapa="3"]'); pg.wait_for_timeout(300)
            txt = pg.inner_text("#main")
            self.assertEqual(len(pg.query_selector_all(".cn-passo")), 5)
            for palavra in ("Criar ou entrar na conta da Meta", "Conectar o Instagram", "Conectar o WhatsApp"):
                self.assertIn(palavra, txt)
            self.assertIsNone(pg.query_selector("#cnContinuar"), "a última etapa não tem Continuar")
            pg.check('[data-cn-passo="conta_meta"]'); pg.wait_for_timeout(700)
            self.assertTrue(self.salvas(p)[-1]["p_passos"]["conta_meta"])
            for k in ("portfolio", "instagram", "whatsapp", "teste"):
                pg.check(f'[data-cn-passo="{k}"]'); pg.wait_for_timeout(500)
            self.assertIn("Tudo pronto", pg.inner_text("#main"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_gera_o_perfil_da_ia_so_com_o_que_foi_preenchido(self):
        CANAIS["dados"] = dict(self.COMPLETO, produtos="Produtos de limpeza", nunca_dizer="promessa de resultado ou desconto")
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            pg.click('.cn-chip[data-etapa="2"]'); pg.wait_for_timeout(300)
            self.assertFalse(pg.is_visible("#cnPersona"))
            pg.click("#cnGerar"); pg.wait_for_timeout(200)
            t = pg.input_value("#cnPersona")
            self.assertIn("assistente virtual da Empresa Exemplo", t)
            self.assertIn("Produtos e serviços: Produtos de limpeza", t)
            self.assertIn("NUNCA diga: promessa de resultado ou desconto.", t)
            self.assertNotIn("Preços que podem ser informados", t, "campo vazio não vira linha")
            self.assertIn("você é uma assistente virtual", t)
        finally:
            p.fechar()

    def test_texto_do_cliente_nunca_vira_html(self):
        CANAIS["dados"] = {"empresa_nome": "<b>Imune</b>", "instagram_arroba": "<img src=x onerror=alert(1)>"}
        p = Pagina()
        try:
            pg = p.abrir("/#/canais", 1800)
            self.assertEqual(pg.input_value("#cn_instagram_arroba"), "<img src=x onerror=alert(1)>")
            self.assertIsNone(pg.query_selector("#main img")); self.assertIsNone(pg.query_selector("#main .cn b:text('Imune')"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class MeuCadastro(unittest.TestCase):
    """30/11/2026 (pedido do Ricardo): aba Meu cadastro no começo do menu; os dados entram nas mensagens na hora de enviar."""

    PRONTO = {"tipo_conta": "empresa", "dono_nome": "João da Silva", "dono_celular": "(45) 99999-0000", "empresa_nome": "Oficina Alfa"}
    MSG = "Olá, tudo bem? Aqui é da Oficina Alfa. Vi o perfil de vocês. Posso mostrar?"
    SAI = "Olá, tudo bem? Aqui é João, da Oficina Alfa. Vi o perfil de vocês. Posso mostrar?"

    def setUp(self):
        SITUACAO.clear(); FALHAR.clear()
        CADASTRO.clear(); CADASTRO.update({"dados": {}, "empresa_conta": "Oficina Alfa", "atualizado_em": None})
        self.empresas = json.loads(json.dumps(EMPRESAS_P))
        EMPRESAS_P[0]["email"] = "contato@clinica.exemplo"
        EMPRESAS_P[0]["campanhas"] = [{"id": "c1", "nome": "Sites", "prioridade": "alta", "idioma": "pt", "mensagem_pt": self.MSG}]

    def tearDown(self):
        CADASTRO.clear(); FALHAR.clear(); SITUACAO.clear(); EMPRESAS_P[:] = self.empresas

    def salvas(self, p):
        return [a for n, a in p.args if n == "nexo_meu_cadastro_salvar"]

    def test_fica_logo_depois_do_inicio_e_o_inicio_chama_para_preencher(self):
        for largura in (1440, 390):
            p = Pagina(largura=largura)
            try:
                pg = p.abrir("/#/inicio", 1800)
                menu = pg.eval_on_selector_all("#nav a", "xs => xs.map(x => x.getAttribute('href'))")
                self.assertEqual(menu[:4], ["#/inicio", "#/cadastro", "#/plano", "#/links"])
                self.assertIn("Faça o seu cadastro", pg.inner_text(".cad-chamada"))
                pg.click(".cad-chamada a"); pg.wait_for_timeout(700)
                self.assertTrue(pg.evaluate("location.hash").startswith("#/cadastro"))
                self.assertTrue(pg.is_visible("#cad_dono_nome"))
                self.assertEqual(pg.input_value("#cad_empresa_nome"), "Oficina Alfa", "o nome da conta vem sugerido")
                self.assertIsNone(pg.query_selector("#main input[type=password]"))
                self.assertTrue(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), f"estoura em {largura}")
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_mostra_o_que_falta_no_proprio_campo_e_so_salva_completo(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/cadastro", 1800)
            pg.click("#cadSalvar"); pg.wait_for_timeout(300)
            self.assertEqual(pg.inner_text('[data-erro="dono_nome"]').strip(), "Preencha este campo.")
            self.assertEqual(pg.evaluate("document.activeElement.id"), "cad_dono_nome")
            self.assertEqual(pg.get_attribute("#cad_dono_nome", "aria-invalid"), "true")
            pg.fill("#cad_dono_nome", "João da Silva"); pg.fill("#cad_dono_celular", "123")
            pg.click("#cadSalvar"); pg.wait_for_timeout(300)
            self.assertIn("use o DDD", pg.inner_text('[data-erro="dono_celular"]'))
            self.assertEqual(self.salvas(p), [])
            pg.fill("#cad_dono_celular", "(45) 99999-0000"); pg.click("#cadSalvar"); pg.wait_for_timeout(600)
            self.assertEqual(self.salvas(p)[-1]["p_dados"], self.PRONTO)
            self.assertEqual(pg.inner_text("#cadEstado"), "Cadastro salvo.")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_a_previa_muda_enquanto_digita_e_o_inicio_mostra_como_se_apresenta(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/cadastro", 1800)
            pg.fill("#cad_dono_nome", "João da Silva"); pg.fill("#cad_dono_celular", "(45) 99999-0000")
            self.assertEqual(pg.inner_text("#cadPreviaTexto"), self.SAI)
            self.assertIn("Clínica Teste", pg.inner_text("#cadPreviaRotulo"))
            pg.fill("#cad_nome_mensagem", "Joca")
            self.assertIn("Aqui é Joca, da Oficina Alfa.", pg.inner_text("#cadPreviaTexto"))
            pg.fill("#cad_nome_mensagem", "")
            pg.click("#cadSalvar"); pg.wait_for_timeout(600)
            pg.evaluate("location.hash = '#/inicio'"); pg.wait_for_timeout(700)
            self.assertIn("Suas mensagens se apresentam como João, da Oficina Alfa.", pg.inner_text(".cad-chamada"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_conta_propria_esconde_os_dados_de_empresa(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/cadastro", 1800)
            pg.click('[data-tipo="pessoa"]'); pg.wait_for_timeout(200)
            self.assertIsNone(pg.query_selector("#cad_empresa_nome")); self.assertIsNone(pg.query_selector("#cad_cnpj"))
            pg.fill("#cad_dono_nome", "Bia Souza"); pg.fill("#cad_dono_celular", "45988887777"); pg.click("#cadSalvar"); pg.wait_for_timeout(600)
            self.assertEqual(self.salvas(p)[-1]["p_dados"], {"tipo_conta": "pessoa", "dono_nome": "Bia Souza", "dono_celular": "45988887777"})
        finally:
            p.fechar()

    def test_os_dados_entram_em_tudo_que_envia_ou_copia(self):
        CADASTRO["dados"] = dict(self.PRONTO)
        p = Pagina()
        try:
            pg = p.abrir("/#/enviar", 1800)
            self.assertEqual(pg.inner_text(".fila-msg").strip(), self.SAI)
            self.assertIn(urllib.parse.quote(self.SAI, safe="!'()*"), pg.get_attribute(".fila-enviar", "href"))
            pg.click("[data-fila-ficha]"); pg.wait_for_timeout(900)
            links = pg.eval_on_selector_all("#drawer a[data-copia]", "xs => xs.map(x => x.href)")
            wa = next(h for h in links if h.startswith("https://wa.me/"))
            self.assertEqual(urllib.parse.unquote(wa.split("?text=")[1]), self.SAI)
            email = urllib.parse.unquote(next(h for h in links if h.startswith("mailto:")).split("?body=")[1])
            self.assertEqual(email, self.SAI + "\n\nJoão da Silva\nOficina Alfa\n(45) 99999-0000")
            self.assertIn(self.SAI, pg.inner_text("#fAba"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_a_funcao_no_banco_o_painel_continua_como_antes(self):
        CADASTRO.clear()
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1800)
            self.assertIsNone(pg.query_selector(".cad-chamada"))
            pg.evaluate("location.hash = '#/enviar'"); pg.wait_for_timeout(700)
            self.assertEqual(pg.inner_text(".fila-msg").strip(), self.MSG, "a mensagem sai como está no banco")
            pg.evaluate("location.hash = '#/cadastro'"); pg.wait_for_timeout(700)
            self.assertIn("Não deu para abrir o cadastro agora", pg.inner_text("#main"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_erro_ao_salvar_avisa_e_nao_perde_o_que_foi_digitado(self):
        FALHAR["cadastro"] = "sem_permissao"
        p = Pagina()
        try:
            pg = p.abrir("/#/cadastro", 1800)
            pg.fill("#cad_dono_nome", "João da Silva"); pg.fill("#cad_dono_celular", "(45) 99999-0000"); pg.click("#cadSalvar"); pg.wait_for_timeout(700)
            self.assertIn("papel não permite", pg.inner_text("#toast"))
            self.assertEqual(pg.input_value("#cad_dono_nome"), "João da Silva")
            self.assertTrue(pg.is_enabled("#cadSalvar"))
        finally:
            p.fechar()

    def test_pontuacao_sobrando_no_nome_nao_entra_na_mensagem(self):
        """30/11/2026: o nome foi salvo como "NEXO ... Sistemas," e as mensagens saíam com "Sistemas,."."""
        sem_apresentacao = "Olá, tudo bem? Vi o perfil de vocês. Posso mostrar?"
        EMPRESAS_P[0]["campanhas"][0]["mensagem_pt"] = sem_apresentacao
        for sobra in (",", " |", " - ", ";"):
            CADASTRO["dados"] = {**{k: v for k, v in self.PRONTO.items() if k != "tipo_conta"}, "empresa_nome": "Oficina Alfa" + sobra, "nome_mensagem": "João,"}
            p = Pagina()
            try:
                pg = p.abrir("/#/inicio", 1800)
                self.assertIn("Suas mensagens se apresentam como João, da Oficina Alfa.", pg.inner_text(".cad-chamada"), sobra)
                pg.evaluate("location.hash = '#/enviar'"); pg.wait_for_timeout(700)
                self.assertEqual(pg.inner_text(".fila-msg").strip(), "Olá, tudo bem? Aqui é João, da Oficina Alfa. Vi o perfil de vocês. Posso mostrar?", sobra)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()
        p = Pagina()
        try:
            pg = p.abrir("/#/cadastro", 1800)
            ponto = pg.evaluate("a => cadPessoalizar(a, { dono_nome: 'João Silva', dono_celular: '45999990000', empresa_nome: 'Alfa Ltda.,' }, 'Conta')", sem_apresentacao)
            self.assertIn("da Alfa Ltda. Vi o perfil", ponto); self.assertNotIn("..", ponto)
            troca = pg.evaluate("() => cadTrocarNome('Aqui é da Oficina Alfa, tudo bem?', { tipo_conta: 'empresa', empresa_nome: 'Oficina Alfa', empresa_anteriores: ['Oficina Alfa,'] }, 'Oficina Alfa')")
            self.assertEqual(troca, "Aqui é da Oficina Alfa, tudo bem?", "a vírgula da frase não pode sumir")
            pg.fill("#cad_empresa_nome", "Oficina Alfa,"); pg.click("#cadSalvar"); pg.wait_for_timeout(500)
            if pg.is_visible("#modal.on"):
                pg.click("#modal .modal-f .btn:not([data-fechar])"); pg.wait_for_timeout(700)
            self.assertEqual(self.salvas(p)[-1]["p_dados"]["empresa_nome"], "Oficina Alfa")
            self.assertEqual(self.salvas(p)[-1]["p_dados"]["nome_mensagem"], "João")
        finally:
            p.fechar()

    def test_texto_digitado_nunca_vira_html(self):
        CADASTRO["dados"] = {"tipo_conta": "empresa", "dono_nome": "<img src=x onerror=alert(1)>", "dono_celular": "45999990000", "empresa_nome": "<b>Alfa</b>"}
        p = Pagina()
        try:
            pg = p.abrir("/#/cadastro", 1800)
            self.assertEqual(pg.input_value("#cad_dono_nome"), "<img src=x onerror=alert(1)>")
            self.assertIsNone(pg.query_selector("#main .cad img"))
            pg.evaluate("location.hash = '#/inicio'"); pg.wait_for_timeout(700)
            self.assertIsNone(pg.query_selector(".cad-chamada img")); self.assertIsNone(pg.query_selector(".cad-chamada b b"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


    def test_empresa_no_campo_do_nome_nao_repete_e_o_status_pede_para_salvar(self):
        CADASTRO["dados"] = {**self.PRONTO, "nome_mensagem": "João, da Oficina Alfa"}
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1800)
            self.assertIn("Suas mensagens se apresentam como João, da Oficina Alfa.", pg.inner_text(".cad-chamada"))
            self.assertNotIn("Alfa, da Oficina", pg.inner_text(".cad-chamada"))
        finally:
            p.fechar()
        CADASTRO["dados"] = {k: v for k, v in self.PRONTO.items() if k != "tipo_conta"}   # veio do Conectar canais: nunca salvo aqui
        p = Pagina()
        try:
            pg = p.abrir("/#/cadastro", 1800)
            self.assertEqual(pg.inner_text("#cadEstado"), "Confira os dados e clique em Salvar cadastro.")
            pg.click("#cadSalvar"); pg.wait_for_timeout(600)
            self.assertEqual(pg.inner_text("#cadEstado"), "Cadastro salvo.")
        finally:
            p.fechar()


class MeusLinks(unittest.TestCase):
    """30/11/2026 (pedido do Ricardo): aba Meus links com pré-save; o link do produto vai junto com a mensagem; nome novo da empresa."""

    MSG = "Olá, tudo bem? Aqui é da Oficina Alfa. Vi o perfil de vocês. Posso mostrar?"
    PORT = "https://exemplo.com.br/portfolio"
    AGENDA = "https://exemplo.com.br/agenda"
    FRASE = "Deixo aqui alguns sites que já fiz:"
    COM_LINK = MSG + "\n\n" + FRASE + "\n" + PORT

    def setUp(self):
        SITUACAO.clear(); FALHAR.clear(); CADASTRO.clear(); PAPEL_PROSPECT.clear()
        LINKS.clear(); LINKS["lista"] = [{"id": "ln1", "nome": "Portfólio de sites", "url": self.PORT, "quando": "quem quer ver sites já feitos"},
                                         {"id": "ln2", "nome": "Agenda online", "url": self.AGENDA, "quando": None}]
        self.empresas = json.loads(json.dumps(EMPRESAS_P))
        EMPRESAS_P[0]["email"] = "contato@clinica.exemplo"
        EMPRESAS_P[0]["campanhas"] = [{"id": "c1", "nome": "Sites", "prioridade": "alta", "idioma": "pt", "mensagem_pt": self.MSG,
                                       "link_id": "ln1", "link_origem": "ia", "link_chamada": self.FRASE}]

    def tearDown(self):
        LINKS.clear(); FALHAR.clear(); SITUACAO.clear(); CADASTRO.clear(); PAPEL_PROSPECT.clear(); EMPRESAS_P[:] = self.empresas

    def chamadas(self, p, nome):
        return [a for n, a in p.args if n == nome]

    def sem_estouro(self, pg, onde):
        sobra = pg.evaluate("() => [document.documentElement.scrollWidth - window.innerWidth, ...[...document.querySelectorAll("
                            "'#main .card, #drawer.on .drawer-b, #modal.on, #modal.on .modal-b')].map(e => e.scrollWidth - e.clientWidth)]")
        self.assertLessEqual(max(sobra), 1, f"{onde}: {sobra}")

    def foto(self, pg, nome):
        pasta = os.environ.get("NEXO_FOTOS")
        if pasta:
            pg.screenshot(path=os.path.join(pasta, nome + ".png"))

    def test_aba_com_a_lista_no_computador_e_no_celular(self):
        LINKS["lista"][1]["url"] = "https://exemplo.com.br/um-endereco-bem-comprido-" + "x" * 120
        for largura in (1440, 390):
            p = Pagina(largura=largura)
            try:
                pg = p.abrir("/#/links", 1800)
                self.assertEqual(pg.eval_on_selector_all(".ml-item h2", "xs => xs.map(x => x.textContent)"), ["Portfólio de sites", "Agenda online"])
                self.assertEqual(pg.inner_text(".ml-item:first-child .ml-url"), "exemplo.com.br/portfolio")
                self.assertIn("Quando usar: quem quer ver sites já feitos", pg.inner_text(".ml-lista"))
                self.assertIn("Ela nunca cria endereço", pg.inner_text(".ml"))
                self.sem_estouro(pg, f"aba {largura}")
                self.foto(pg, f"links-aba-{largura}")
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_pre_save_mostra_como_sai_e_so_grava_depois_de_confirmar(self):
        for largura in (1440, 390):
            LINKS["lista"] = LINKS["lista"][:2]
            p = Pagina(largura=largura)
            try:
                pg = p.abrir("/#/links", 1800)
                pg.click("#mlNovo"); pg.wait_for_timeout(250)
                pg.click("#mlForm button[type=submit]"); pg.wait_for_timeout(200)
                self.assertIn("nome do produto", pg.inner_text('[data-ml-erro="nome"]'))
                self.assertEqual(pg.evaluate("document.activeElement.id"), "ml_nome")
                pg.fill("#ml_nome", "agenda ONLINE"); pg.fill("#ml_url", "javascript:alert(1)")
                pg.click("#mlForm button[type=submit]"); pg.wait_for_timeout(200)
                self.assertIn("Já existe um link com esse nome", pg.inner_text('[data-ml-erro="nome"]'))
                self.assertIn("Confira o link", pg.inner_text('[data-ml-erro="url"]'))
                pg.fill("#ml_nome", "Catálogo de peças"); pg.fill("#ml_url", "exemplo.com.br/catalogo"); pg.fill("#ml_quando", "quem pergunta por peças")
                self.sem_estouro(pg, f"formulário {largura}")
                pg.click("#mlForm button[type=submit]"); pg.wait_for_timeout(250)
                self.assertEqual(pg.inner_text("#modal h2"), "Confira antes de salvar")
                previa = pg.inner_text("#mlPrevia")
                self.assertIn("Aqui é da Oficina Alfa.", previa)
                self.assertTrue(previa.rstrip().endswith("Veja aqui:\nhttps://exemplo.com.br/catalogo"), previa)
                self.sem_estouro(pg, f"pré-save {largura}")
                self.foto(pg, f"links-presave-{largura}")
                self.assertEqual(self.chamadas(p, "nexo_meu_link_salvar"), [], "conferir não grava")
                pg.click("#mlVoltar"); pg.wait_for_timeout(200)
                self.assertEqual([pg.input_value(x) for x in ("#ml_nome", "#ml_url", "#ml_quando")], ["Catálogo de peças", "exemplo.com.br/catalogo", "quem pergunta por peças"])
                pg.click("#mlForm button[type=submit]"); pg.wait_for_timeout(200); pg.click("#mlGravar"); pg.wait_for_timeout(900)
                gravado = self.chamadas(p, "nexo_meu_link_salvar")
                self.assertEqual(len(gravado), 1)
                self.assertEqual({k: gravado[0][k] for k in ("p_id", "p_nome", "p_url", "p_quando")},
                                 {"p_id": None, "p_nome": "Catálogo de peças", "p_url": "https://exemplo.com.br/catalogo", "p_quando": "quem pergunta por peças"})
                self.assertEqual(len(pg.query_selector_all(".ml-item")), 3)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_editar_passa_pelo_pre_save_e_excluir_pede_confirmacao(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/links", 1800)
            pg.click('[data-ml="ln1"] [data-ml-editar]'); pg.wait_for_timeout(250)
            self.assertEqual(pg.inner_text("#modal h2"), "Editar link")
            self.assertEqual(pg.input_value("#ml_url"), "exemplo.com.br/portfolio")
            pg.fill("#ml_nome", "Sites prontos"); pg.click("#mlForm button[type=submit]"); pg.wait_for_timeout(250)
            pg.click("#mlGravar"); pg.wait_for_timeout(900)
            self.assertEqual(self.chamadas(p, "nexo_meu_link_salvar")[-1]["p_id"], "ln1")
            self.assertIn("Sites prontos", pg.inner_text(".ml-lista"))
            pg.click('[data-ml="ln2"] [data-ml-excluir]'); pg.wait_for_timeout(250)
            self.assertIn("Os contatos e as mensagens não são apagados", pg.inner_text("#modal"))
            self.assertEqual(self.chamadas(p, "nexo_meu_link_excluir"), [])
            pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
            self.assertEqual(self.chamadas(p, "nexo_meu_link_excluir"), [], "cancelar não apaga")
            pg.click('[data-ml="ln2"] [data-ml-excluir]'); pg.wait_for_timeout(250)
            pg.click("#modal .btn.danger"); pg.wait_for_timeout(1500)
            self.assertEqual(self.chamadas(p, "nexo_meu_link_excluir")[-1]["p_id"], "ln2")
            self.assertEqual(len(pg.query_selector_all(".ml-item")), 1)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_erro_ao_salvar_avisa_e_deixa_tentar_de_novo(self):
        FALHAR["links"] = "sem_permissao"
        p = Pagina()
        try:
            pg = p.abrir("/#/links", 1800)
            pg.click("#mlNovo"); pg.fill("#ml_nome", "Catálogo"); pg.fill("#ml_url", "exemplo.com.br/c")
            pg.click("#mlForm button[type=submit]"); pg.wait_for_timeout(200); pg.click("#mlGravar"); pg.wait_for_timeout(700)
            self.assertIn("papel não permite", pg.inner_text("#toast"))
            self.assertTrue(pg.is_enabled("#mlGravar"))
        finally:
            p.fechar()

    def test_o_link_vai_junto_em_tudo_que_envia_ou_copia(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/enviar", 1800)
            self.assertEqual(pg.inner_text(".fila-msg").strip(), self.COM_LINK)
            self.assertIn(urllib.parse.quote(self.COM_LINK, safe="!'()*"), pg.get_attribute(".fila-enviar", "href"))
            pg.click("[data-fila-ficha]"); pg.wait_for_timeout(900)
            links = pg.eval_on_selector_all("#drawer a[data-copia]", "xs => xs.map(x => x.href)")
            wa = next(h for h in links if h.startswith("https://wa.me/"))
            self.assertEqual(urllib.parse.unquote(wa.split("?text=")[1]), self.COM_LINK)
            email = urllib.parse.unquote(next(h for h in links if h.startswith("mailto:")).split("?body=")[1])
            self.assertIn(self.FRASE + "\n" + self.PORT, email)
            self.assertEqual(email.count(self.PORT), 1)
            self.assertIn(self.PORT, pg.inner_text("#fAba"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_na_ficha_a_pessoa_troca_ou_tira_o_link(self):
        for largura in (1440, 390):
            EMPRESAS_P[0]["campanhas"][0].update({"link_id": "ln1", "link_origem": "ia", "link_chamada": self.FRASE})
            p = Pagina(largura=largura)
            try:
                pg = p.abrir("/#/enviar", 1800)
                pg.click("[data-fila-ficha]"); pg.wait_for_timeout(900)
                self.assertEqual(pg.input_value("[data-ml-sel]"), "ln1")
                self.assertIn("Escolhido pela IA.", pg.inner_text(".ml-sel"))
                self.sem_estouro(pg, f"ficha {largura}")
                pg.locator(".ml-sel").scroll_into_view_if_needed(); self.foto(pg, f"links-ficha-{largura}")
                pg.select_option("[data-ml-sel]", "ln2"); pg.wait_for_timeout(1200)
                a = self.chamadas(p, "nexo_prospect_link_do_lead")[-1]
                self.assertEqual({k: a[k] for k in ("p_empresa", "p_campanha", "p_link")}, {"p_empresa": "e1", "p_campanha": "c1", "p_link": "ln2"})
                self.assertIn("Escolhido por você.", pg.inner_text(".ml-sel"))
                texto = pg.inner_text("#fAba")
                self.assertIn("Veja aqui:\n" + self.AGENDA, texto); self.assertNotIn(self.PORT, texto)
                pg.select_option("[data-ml-sel]", ""); pg.wait_for_timeout(1200)
                self.assertIsNone(self.chamadas(p, "nexo_prospect_link_do_lead")[-1]["p_link"])
                texto = pg.inner_text("#fAba")
                self.assertNotIn(self.AGENDA, texto); self.assertNotIn("Veja aqui:", texto)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_mensagem_sem_escolha_sai_sem_link_e_avisa_na_ficha(self):
        EMPRESAS_P[0]["campanhas"][0].update({"link_id": None, "link_origem": None, "link_chamada": None})
        p = Pagina()
        try:
            pg = p.abrir("/#/enviar", 1800)
            self.assertEqual(pg.inner_text(".fila-msg").strip(), self.MSG)
            pg.click("[data-fila-ficha]"); pg.wait_for_timeout(900)
            self.assertIn("Ainda sem escolha", pg.inner_text("[data-ml-sel]"))
            self.assertIn("A IA ainda vai escolher", pg.inner_text(".ml-sel"))
            EMPRESAS_P[0]["campanhas"][0]["link_origem"] = "ia"   # a IA olhou e não achou link que combine
            pg.reload(); pg.wait_for_timeout(1800)
            pg.evaluate("location.hash = '#/enviar'"); pg.wait_for_timeout(700)
            pg.click("[data-fila-ficha]"); pg.wait_for_timeout(900)
            self.assertIn("A IA não viu link que combine", pg.inner_text(".ml-sel"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_nome_novo_da_empresa_tem_pre_save_e_vale_nas_mensagens_prontas(self):
        pronto = {"tipo_conta": "empresa", "dono_nome": "João da Silva", "dono_celular": "(45) 99999-0000", "empresa_nome": "Oficina Alfa"}
        for novo, largura in (("Alfa Motores", 1440), ("Grupo Oficina Alfa", 390)):
            CADASTRO.clear(); CADASTRO.update({"dados": dict(pronto), "empresa_conta": "Oficina Alfa", "atualizado_em": "2026-11-30T10:00:00Z"})
            p = Pagina(largura=largura)
            try:
                pg = p.abrir("/#/cadastro", 1800)
                pg.fill("#cad_empresa_nome", novo); pg.click("#cadSalvar"); pg.wait_for_timeout(300)
                self.assertEqual(pg.inner_text("#modal h2"), "Confira antes de salvar")
                self.assertIn("da Oficina Alfa.", pg.inner_text("#cadAntes"))
                self.assertIn(f"da {novo}.", pg.inner_text("#cadDepois"))
                self.sem_estouro(pg, f"nome {largura}")
                self.foto(pg, f"nome-presave-{largura}")
                self.assertEqual(self.chamadas(p, "nexo_meu_cadastro_salvar"), [], "conferir não grava")
                pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
                self.assertEqual(self.chamadas(p, "nexo_meu_cadastro_salvar"), [], "cancelar não grava")
                self.assertEqual(pg.input_value("#cad_empresa_nome"), novo, "o que foi digitado continua no campo")
                pg.click("#cadSalvar"); pg.wait_for_timeout(300); pg.click("#modal .modal-f .btn:not([data-fechar])"); pg.wait_for_timeout(900)
                self.assertEqual(self.chamadas(p, "nexo_meu_cadastro_salvar")[-1]["p_dados"]["empresa_nome"], novo)
                pg.click("#cadSalvar"); pg.wait_for_timeout(600)
                self.assertFalse(pg.is_visible("#modal.on"), "sem mudar o nome de novo, não pede conferência")
                pg.evaluate("location.hash = '#/enviar'"); pg.wait_for_timeout(700)
                sai = pg.inner_text(".fila-msg")
                self.assertIn(f"Aqui é João, da {novo}.", sai); self.assertEqual(sai.count(novo), 1, sai)
                self.assertIn(self.PORT, sai)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_regras_da_troca_de_nome(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/inicio", 1500)
            casos = [  # (mensagem, empresa nova, nome da conta, nomes anteriores, tipo, esperado)
                ("Aqui é da Alfa. Tudo bem?", "Alfa Motores", "Alfa", [], "empresa", "Aqui é da Alfa Motores. Tudo bem?"),
                ("Aqui é da Alfa Motores.", "Alfa Motores", "Alfa", [], "empresa", "Aqui é da Alfa Motores."),
                ("Aqui é da Oficina Alfa Ltda.", "Alfa", "Oficina Alfa Ltda", [], "empresa", "Aqui é da Alfa."),
                ("Aqui é da OFICINA ALFA.", "Grupo Oficina Alfa", "Oficina Alfa", [], "empresa", "Aqui é da Grupo Oficina Alfa."),
                ("Somos a Velha Casa e a Casa do Meio.", "Casa Nova", "Casa do Meio", ["Velha Casa"], "empresa", "Somos a Casa Nova e a Casa Nova."),
                ("A Alfaiataria é nossa vizinha.", "Beta", "Alfa", [], "empresa", "A Alfaiataria é nossa vizinha."),
                ("Aqui é da ABC.", "Beta Ltda", "ABC", [], "empresa", "Aqui é da ABC."),
                ("Aqui é da Oficina Alfa.", "Beta", "Oficina Alfa", [], "pessoa", "Aqui é da Oficina Alfa."),
                ("Aqui é da Oficina Alfa.", "Beta", "Oficina Alfa", [], None, "Aqui é da Oficina Alfa."),
            ]
            for msg, nova, conta, antigos, tipo, esperado in casos:
                sai = pg.evaluate("a => cadTrocarNome(a[0], { tipo_conta: a[4], empresa_nome: a[1], empresa_anteriores: a[3] }, a[2])", [msg, nova, conta, antigos, tipo])
                self.assertEqual(sai, esperado, (msg, nova, conta, tipo))
            junta = "a => mlJuntar(a[0], { url: 'https://exemplo.com.br/portfolio' }, a[1], a[2])"
            self.assertEqual(pg.evaluate(junta, ["Oi!", "", "pt"]), "Oi!\n\nVeja aqui:\nhttps://exemplo.com.br/portfolio")
            self.assertEqual(pg.evaluate(junta, ["Hi!", None, "en"]), "Hi!\n\nTake a look here:\nhttps://exemplo.com.br/portfolio")
            for ja_tem in ("Veja https://exemplo.com.br/portfolio", "Veja exemplo.com.br/portfolio", ""):
                self.assertEqual(pg.evaluate(junta, [ja_tem, "", "pt"]), ja_tem)
        finally:
            p.fechar()

    def test_sem_a_funcao_no_banco_o_painel_continua_como_antes(self):
        LINKS.clear()
        p = Pagina()
        try:
            pg = p.abrir("/#/enviar", 1800)
            self.assertEqual(pg.inner_text(".fila-msg").strip(), self.MSG)
            pg.click("[data-fila-ficha]"); pg.wait_for_timeout(900)
            self.assertIsNone(pg.query_selector("[data-ml-sel]")); self.assertIsNone(pg.query_selector(".ml-dica"))
            pg.evaluate("fecharGaveta(); location.hash = '#/links'"); pg.wait_for_timeout(700)
            self.assertIn("Não deu para abrir os links agora", pg.inner_text("#main"))
            self.assertIsNone(pg.query_selector("#mlNovo"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_nenhum_link_a_ficha_convida_a_cadastrar(self):
        LINKS["lista"] = []; EMPRESAS_P[0]["campanhas"][0].update({"link_id": None, "link_origem": None, "link_chamada": None})
        p = Pagina()
        try:
            pg = p.abrir("/#/links", 1800)
            self.assertIn("Nenhum link ainda", pg.inner_text("#main"))
            pg.evaluate("location.hash = '#/enviar'"); pg.wait_for_timeout(700)
            pg.click("[data-fila-ficha]"); pg.wait_for_timeout(900)
            pg.click(".ml-dica a"); pg.wait_for_timeout(700)
            self.assertTrue(pg.evaluate("location.hash").startswith("#/links"))
            self.assertFalse(pg.is_visible("#drawer.on"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_quem_so_le_nao_muda_nada(self):
        PAPEL_PROSPECT.append("leitor")
        p = Pagina()
        try:
            pg = p.abrir("/#/links", 1800)
            self.assertEqual(len(pg.query_selector_all(".ml-item")), 2)
            self.assertIsNone(pg.query_selector("#mlNovo")); self.assertIsNone(pg.query_selector("[data-ml-editar]")); self.assertIsNone(pg.query_selector("[data-ml-excluir]"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_texto_do_link_nunca_vira_html_nem_endereco_perigoso(self):
        LINKS["lista"] = [{"id": "ln1", "nome": "<img src=x onerror=alert(1)>", "url": LINK_RUIM, "quando": "<b>x</b>"}]
        p = Pagina()
        try:
            pg = p.abrir("/#/links", 1800)
            self.assertIsNone(pg.query_selector(".ml-lista img")); self.assertIsNone(pg.query_selector(".ml-lista b"))
            self.assertEqual(pg.get_attribute(".ml-item .ml-url", "href"), "#")
            pg.evaluate("location.hash = '#/enviar'"); pg.wait_for_timeout(700)
            pg.click("[data-fila-ficha]"); pg.wait_for_timeout(900)
            self.assertIsNone(pg.query_selector("#drawer .ml-sel img"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class MenuEmGrupos(unittest.TestCase):
    """30/11/2026 (pedido do Ricardo): menu em grupos, Meu plano logo abaixo do Meu cadastro e Clientes em destaque."""

    TUDO = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "recursos": ["prospect", "prospect_sdr_whatsapp"], "limites": {}}

    def setUp(self):
        SITUACAO.clear(); SITUACAO["emp-p"] = dict(self.TUDO)

    def tearDown(self):
        SITUACAO.clear()

    def test_ordem_grupos_e_destaque_no_computador(self):
        for altura, tema in ((900, "escuro"), (900, "claro"), (700, "cafe")):
            p = Pagina(largura=1440, master=True, local={"nexo.tema": tema})
            try:
                p.page.set_viewport_size({"width": 1440, "height": altura})
                pg = p.abrir("/#/inicio", 2000)
                nomes = pg.eval_on_selector_all("#nav a span", "l => l.map(x => x.textContent)")
                esperado = ["Início", "Meu cadastro", "Meu plano", "Meus links", "Clientes", "Buscas", "Para enviar", "Conversas", "Tarefas", "WhatsApp e SDR", "Conectar canais", "Master", "Ajuda"]
                self.assertEqual([n for n in nomes if n != "Rodízio"], esperado)
                self.assertEqual(pg.eval_on_selector_all(".nav-grupo", "l => l.map(x => x.textContent)"), ["Minha conta", "Prospecção", "WhatsApp", "Administração"])
                alturas = pg.evaluate("() => [...document.querySelectorAll('#nav a')].map(a => [a.getAttribute('href'), a.getBoundingClientRect().height])")
                forte = dict(alturas)["#/crm"]
                self.assertTrue(all(forte >= h + 8 for r, h in alturas if r != "#/crm"), alturas)
                if os.environ.get("NEXO_FOTOS"):
                    pg.screenshot(path=os.path.join(os.environ["NEXO_FOTOS"], f"menu-{tema}-{altura}.png"))
                pg.click('#nav a[href="#/crm"]'); pg.wait_for_timeout(500)
                self.assertEqual(pg.get_attribute('#nav a[href="#/crm"]', "aria-current"), "page")
                pg.evaluate("document.querySelector('.side').scrollTop = 9999")
                self.assertLessEqual(pg.evaluate("document.querySelector('.side-f').getBoundingClientRect().bottom"), altura + 1, "o rodapé do menu continua alcançável")
                if os.environ.get("NEXO_FOTOS"):
                    pg.screenshot(path=os.path.join(os.environ["NEXO_FOTOS"], f"menu-{tema}-{altura}-clientes.png"))
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_no_celular_clientes_vem_logo_depois_do_inicio_em_destaque(self):
        for tema in ("escuro", "claro", "cafe"):
            p = Pagina(largura=390, local={"nexo.tema": tema})
            try:
                p.page.set_viewport_size({"width": 390, "height": 844})
                pg = p.abrir("/#/inicio", 2000)
                rotas = pg.eval_on_selector_all("#bottom a", "xs => xs.map(x => x.getAttribute('href'))")
                self.assertEqual(rotas[:6], ["#/inicio", "#/crm", "#/campanhas", "#/enviar", "#/conversas", "#/tarefas"])
                self.assertEqual(sorted(rotas), sorted(pg.eval_on_selector_all("#nav a", "xs => xs.map(x => x.getAttribute('href'))")), "as mesmas abas nos dois menus")
                self.assertIn("nav-forte", pg.get_attribute('#bottom a[href="#/crm"]', "class"))
                for rota in ("#/crm", "#/enviar", "#/conversas"):
                    pg.evaluate("r => { location.hash = r; }", rota); pg.wait_for_timeout(500)
                    self.assertGreaterEqual(pg.evaluate("document.querySelector('#bottom a.nav-forte').getBoundingClientRect().left"), 0, f"Clientes à vista em {rota}")
                self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 390)
                if os.environ.get("NEXO_FOTOS"):
                    pg.screenshot(path=os.path.join(os.environ["NEXO_FOTOS"], f"menu-{tema}-390.png"))
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()


class AvisoDeBusca(unittest.TestCase):
    """30/11/2026 (pedido do Ricardo): se a busca das 06:10, 12:10 ou 18:10 não rodar, o aplicativo avisa."""

    def conferencia(self, previstas=7, feitas=0, contas=(), master=True, pedido=None, horas_atras=1):
        quando = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=horas_atras)
        return {"horario": quando.isoformat(), "turno": "tarde", "minhas": {"previstas": previstas, "feitas": feitas},
                "contas": [{"nome": n, "previstas": 2} for n in contas], "master": master, "pedido_em": pedido}

    def setUp(self):
        SITUACAO.clear(); FALHAR.clear(); CONFERENCIA.clear()

    def tearDown(self):
        CONFERENCIA.clear()

    def foto(self, pg, nome):
        if os.environ.get("NEXO_FOTOS"):
            pg.screenshot(path=os.path.join(os.environ["NEXO_FOTOS"], nome + ".png"))

    def abrir(self, largura=1440, tema=None, caminho="/#/inicio"):
        p = Pagina(largura=largura, master=True, local={"nexo.tema": tema} if tema else None)
        self.pedidos_rodada = []
        def rodada(route, req):
            self.pedidos_rodada.append(req.post_data)
            route.fulfill(status=200, content_type="application/json", body='{"acao":"buscar","disparado":true}')
        p.ctx.route("**/functions/v1/nexo-rodada", rodada)
        return p, p.abrir(caminho, 1800)

    def test_aviso_vermelho_quando_as_suas_buscas_nao_rodam_no_computador_e_no_celular(self):
        CONFERENCIA.update(self.conferencia(contas=("Cliente Um", "Cliente Dois", "Cliente Três", "Cliente Quatro", "Cliente Cinco")))
        for largura, tema in ((1440, "escuro"), (390, "claro"), (390, "cafe")):
            p, pg = self.abrir(largura, tema)
            try:
                if largura == 390:
                    p.page.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)
                texto = pg.inner_text("#abFaixa")
                self.assertIn("não foi feita", texto); self.assertIn("Nenhuma das suas 7 buscas deste horário rodou.", texto)
                self.assertIn("Cliente Um, Cliente Dois, Cliente Três e mais 2", texto)
                self.assertIsNotNone(pg.query_selector("#abFaixa .ab-aviso.grave"))
                self.assertTrue(pg.is_visible("#abBuscar"))
                self.assertTrue(pg.title().startswith("⚠ ") or " ⚠ " in pg.title(), pg.title())
                menu = "#bottom" if largura == 390 else "#nav"
                self.assertEqual(pg.inner_text(f'{menu} a[href="#/campanhas"] .ab-cnt'), "!")
                self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), largura)
                self.foto(pg, f"aviso-{tema}-{largura}")
                cores = pg.evaluate("() => [...document.querySelectorAll('#abFaixa .btn.ghost')].map(b => getComputedStyle(b).color)")
                self.assertTrue(cores and all(c == 'rgb(255, 255, 255)' for c in cores), (tema, cores))
                for rota in ("links", "conversas", "crm"):   # telas que se redesenham: o aviso continua
                    pg.evaluate("r => { location.hash = '#/' + r; }", rota); pg.wait_for_timeout(700)
                    self.assertTrue(pg.is_visible("#abFaixa"), rota)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_o_botao_pede_confirmacao_e_depois_mostra_que_a_busca_foi_pedida(self):
        CONFERENCIA.update(self.conferencia())
        p, pg = self.abrir()
        try:
            pg.click("#abBuscar"); pg.wait_for_timeout(300)
            self.assertIn("usa o limite do seu plano", pg.inner_text("#modal"))
            pg.click("#modal [data-fechar]"); pg.wait_for_timeout(300)
            self.assertEqual(self.pedidos_rodada, [], "cancelar não pede busca")
            pg.click("#abBuscar"); pg.wait_for_timeout(300)
            CONFERENCIA["pedido_em"] = datetime.datetime.now(datetime.timezone.utc).isoformat()   # o banco passa a mostrar o pedido
            pg.click("#mOk"); pg.wait_for_timeout(1500)
            self.assertEqual([json.loads(x) for x in self.pedidos_rodada], [{"acao": "buscar"}])
            self.assertIn("Busca pedida às", pg.inner_text("#abFaixa"))
            self.assertIsNone(pg.query_selector("#abBuscar"), "não deixa pedir duas vezes seguidas")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_pedido_antigo_sem_resultado_libera_o_botao_de_novo(self):
        CONFERENCIA.update(self.conferencia(pedido=(datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=50)).isoformat()))
        p, pg = self.abrir()
        try:
            self.assertIn("ainda não trouxe resultado", pg.inner_text("#abFaixa")); self.assertTrue(pg.is_visible("#abBuscar"))
        finally:
            p.fechar()

    def test_so_clientes_sem_busca_o_aviso_e_amarelo_e_quando_resolve_ele_some(self):
        CONFERENCIA.update(self.conferencia(feitas=7, contas=("Cliente Seis",)))
        p, pg = self.abrir()
        try:
            self.assertIn("não rodou para 1 cliente", pg.inner_text("#abFaixa")); self.assertIn("As suas rodaram.", pg.inner_text("#abFaixa"))
            self.assertIsNone(pg.query_selector("#abFaixa .ab-aviso.grave"))
            CONFERENCIA["contas"] = []
            pg.evaluate("abAtualizar()"); pg.wait_for_timeout(900)
            self.assertIsNone(pg.query_selector("#abFaixa")); self.assertIsNone(pg.query_selector("#nav .ab-cnt"))
            self.assertNotIn("⚠", pg.title())
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sem_falha_sem_busca_prevista_ou_sem_a_funcao_nao_aparece_nada(self):
        for caso in (self.conferencia(feitas=2), self.conferencia(previstas=0), {}):
            CONFERENCIA.clear(); CONFERENCIA.update(caso)
            p, pg = self.abrir()
            try:
                self.assertIsNone(pg.query_selector("#abFaixa"), caso); self.assertIsNone(pg.query_selector(".ab-cnt"), caso)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_agora_nao_esconde_ate_a_proxima_busca_e_o_sinal_fica_no_menu(self):
        CONFERENCIA.update(self.conferencia())
        p, pg = self.abrir()
        try:
            pg.click("#abDepois"); pg.wait_for_timeout(300)
            self.assertIsNone(pg.query_selector("#abFaixa")); self.assertIsNotNone(pg.query_selector("#nav .ab-cnt"))
            CONFERENCIA.update(self.conferencia(horas_atras=0.1))   # outro horário falhou
            pg.evaluate("abAtualizar()"); pg.wait_for_timeout(900)
            self.assertTrue(pg.is_visible("#abFaixa"))
        finally:
            p.fechar()

    def test_cliente_ve_o_aviso_sem_botao_e_sem_nomes_de_outras_contas(self):
        CONFERENCIA.update(self.conferencia(previstas=1, master=False, contas=("Nome Que Não Pode Aparecer",)))
        p, pg = self.abrir()
        try:
            texto = pg.inner_text("#abFaixa")
            self.assertIn("A sua busca deste horário não rodou.", texto); self.assertIn("Avise pelo Suporte.", texto)
            self.assertNotIn("Nome Que Não Pode Aparecer", texto); self.assertIsNone(pg.query_selector("#abBuscar"))
        finally:
            p.fechar()

    def test_nome_de_cliente_nunca_vira_html(self):
        CONFERENCIA.update(self.conferencia(feitas=7, contas=("<img src=x onerror=alert(1)>",)))
        p, pg = self.abrir()
        try:
            self.assertIsNone(pg.query_selector("#abFaixa img")); self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_aviso_do_computador_uma_vez_por_horario(self):
        CONFERENCIA.update(self.conferencia())
        p = Pagina(largura=1440, master=True)
        p.ctx.add_init_script("window.__avisos = []; window.Notification = class { constructor(t, o) { window.__avisos.push([t, o.body]); } close() {} static permission = 'granted'; static requestPermission() { return Promise.resolve('granted'); } };")
        try:
            pg = p.abrir("/#/inicio", 1800)
            pg.evaluate("abAtualizar()"); pg.wait_for_timeout(700)
            pg.evaluate("location.hash = '#/crm'"); pg.wait_for_timeout(700)
            avisos = pg.evaluate("window.__avisos")
            self.assertEqual(len(avisos), 1, avisos); self.assertIn("não foi feita", avisos[0][1])
        finally:
            p.fechar()


class SessaoEncerrada(unittest.TestCase):
    """30/11/2026: o Ricardo saiu em um lugar e o painel aberto no outro parou de responder, sem avisar."""

    def abrir(self):
        SITUACAO.clear()
        p = Pagina(logado=False)
        sessao = {"access_token": "teste.teste.teste", "token_type": "bearer", "expires_in": 3600, "expires_at": int(time.time()) + 3600,
                  "refresh_token": "teste", "user": {"id": "u-teste", "aud": "authenticated", "role": "authenticated", "email": "teste@exemplo.com"}}
        # grava a sessão só na primeira vez: depois de sair, recarregar não a devolve
        p.ctx.add_init_script("if (!sessionStorage.getItem('ja')) { sessionStorage.setItem('ja', '1'); localStorage.setItem(%s, %s); }" % (json.dumps(CHAVE_SESSAO), json.dumps(json.dumps(sessao))))
        pg = p.abrir("/#/inicio", 1800)
        self.assertTrue(pg.is_visible("#telaApp"))
        return p, pg

    def test_sessao_encerrada_volta_para_a_entrada_e_diz_o_motivo(self):
        p, pg = self.abrir()
        try:
            pg.evaluate("() => { sb.auth.signOut(); }"); pg.wait_for_timeout(2500)
            self.assertTrue(pg.is_visible("#lEmail")); self.assertFalse(pg.is_visible("#telaApp"))
            self.assertEqual(pg.inner_text("#lErro"), "Sua sessão acabou. Entre de novo.")
        finally:
            p.fechar()

    def test_pedido_recusado_sem_sessao_tambem_leva_para_a_entrada(self):
        p, pg = self.abrir()
        try:
            pg.evaluate("(k) => localStorage.removeItem(k)", CHAVE_SESSAO)   # a sessão sumiu sem aviso (outra aba)
            p.ctx.route("**/rest/v1/rpc/nexo_prospect_tarefas", lambda r: r.fulfill(status=401, content_type="application/json",
                        body='{"code":"42501","message":"permission denied for function nexo_prospect_tarefas"}'))
            pg.evaluate("() => { rpc('nexo_prospect_tarefas', {}).catch(() => {}); }"); pg.wait_for_timeout(2500)
            self.assertTrue(pg.is_visible("#lEmail"))
            self.assertIn("sessão acabou", pg.inner_text("#lErro"))
        finally:
            p.fechar()

    def test_sair_pelo_botao_nao_mostra_aviso_de_sessao(self):
        p, pg = self.abrir()
        try:
            pg.locator(".side-f [data-sair]").click(); pg.wait_for_timeout(2500)
            self.assertTrue(pg.is_visible("#lEmail"))
            self.assertEqual(pg.inner_text("#lErro").strip(), "")
        finally:
            p.fechar()

    def test_recusa_com_sessao_ativa_continua_no_painel(self):
        p, pg = self.abrir()
        try:
            p.ctx.route("**/rest/v1/rpc/nexo_prospect_tarefas", lambda r: r.fulfill(status=403, content_type="application/json",
                        body='{"code":"42501","message":"permission denied for function nexo_prospect_tarefas"}'))
            pg.evaluate("() => { rpc('nexo_prospect_tarefas', {}).catch(() => {}); }"); pg.wait_for_timeout(1200)
            self.assertTrue(pg.is_visible("#telaApp"))
        finally:
            p.fechar()


class PlanoAnual(unittest.TestCase):
    """24/11/2026 (pedido do Ricardo): plano anual com desconto em cada plano, escolhido em Meu plano; o Master muda o preço."""

    def setUp(self):
        MEU_PLANO.clear()
        MEU_PLANO.update({"pode_pedir": True, "pagamento_ligado": True, "planos": [
            {"chave": "inicial", "nome": "Inicial", "preco_centavos": 20000, "preco_anual_centavos": 200000, "recursos": ["prospect"]},
            {"chave": "profissional", "nome": "Profissional", "preco_centavos": 40000, "preco_anual_centavos": 384000, "recursos": ["prospect"]},
            {"chave": "completo", "nome": "Completo", "preco_centavos": 80000, "preco_anual_centavos": None, "recursos": ["prospect"]}],
            "situacao": {"tem_assinatura": True, "acesso": "total", "status": "ativa", "plano": "inicial", "plano_nome": "Inicial", "preco_centavos": 20000,
                         "periodo_ate": "2099-01-01T00:00:00Z"}})

    def tearDown(self):
        MEU_PLANO.clear()

    def test_seletor_so_aparece_com_pagamento_ligado_e_algum_plano_com_anual(self):
        MEU_PLANO["pagamento_ligado"] = False
        p = Pagina()
        try:
            self.assertIsNone(p.abrir("/#/plano", 1800).query_selector(".mp-ciclo"), "sem pagamento ligado não há anual")
        finally:
            p.fechar()
        MEU_PLANO["pagamento_ligado"] = True
        for pl in MEU_PLANO["planos"]: pl["preco_anual_centavos"] = None
        p = Pagina()
        try:
            self.assertIsNone(p.abrir("/#/plano", 1800).query_selector(".mp-ciclo"), "nenhum plano com preço anual")
        finally:
            p.fechar()

    def test_anual_mostra_preco_do_ano_economia_e_paga_com_o_ciclo(self):
        p = Pagina()
        try:
            pedidos = []
            def servidor(r):
                pedidos.append(json.loads(r.request.post_data or "{}"))
                r.fulfill(status=200, content_type="application/json", body='{"link":"https://checkout.infinitepay.io/anual"}')
            p.ctx.route("**/functions/v1/nexo-pagamento", servidor)
            p.ctx.route("https://checkout.infinitepay.io/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<h1>Checkout</h1>"))
            pg = p.abrir("/#/plano", 1800)
            self.assertEqual(pg.get_attribute('[data-mp-ciclo="mensal"]', "aria-pressed"), "true", "começa no mensal")
            self.assertIn("2 meses grátis", pg.inner_text(".mp-ciclo"))
            pg.click('[data-mp-ciclo="anual"]'); pg.wait_for_timeout(300)
            cards = [c.inner_text().replace(" ", " ") for c in pg.query_selector_all("#main .ct-v-plano")]
            self.assertIn("R$ 2.000,00", cards[0]); self.assertIn("/ano", cards[0])
            self.assertIn("R$ 166,67/mês", cards[0]); self.assertIn("economize R$ 400,00", cards[0]); self.assertIn("2 meses grátis", cards[0])
            self.assertIn("R$ 3.840,00", cards[1]); self.assertIn("economize R$ 960,00", cards[1]); self.assertIn("20% de desconto", cards[1], "desconto que não é número inteiro de meses")
            self.assertIn("Só mensal", cards[2], "plano sem preço anual")
            self.assertIn("12 meses", pg.inner_text("#main"))
            self.assertIn("Pagar o anual", cards[0], "o plano atual também pode virar anual")
            with pg.expect_navigation():
                pg.click('[data-mp-pagar="profissional"]')
            self.assertEqual(pedidos[0]["ciclo"], "anual"); self.assertEqual(pedidos[0]["plano"], "profissional")
        finally:
            p.fechar()

    def test_voltar_ao_mensal_e_lembrar_a_escolha_na_sessao(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/plano", 1800)
            pg.click('[data-mp-ciclo="anual"]'); pg.wait_for_timeout(300)
            pg.click('[data-mp-ciclo="mensal"]'); pg.wait_for_timeout(300)
            c0 = pg.query_selector_all("#main .ct-v-plano")[0].inner_text().replace(" ", " ")
            self.assertIn("R$ 200,00", c0); self.assertIn("/mês", c0); self.assertNotIn("economize", c0)
            pg.click('[data-mp-ciclo="anual"]'); pg.wait_for_timeout(300)
            pg.reload(); pg.wait_for_timeout(1800)
            self.assertEqual(pg.get_attribute('[data-mp-ciclo="anual"]', "aria-pressed"), "true", "a escolha fica na sessão")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_fatura_anual_aparece_com_a_etiqueta(self):
        p = Pagina()
        try:
            p.ctx.route("**/rest/v1/rpc/nexo_minhas_faturas", lambda r: r.fulfill(status=200, content_type="application/json",
                body=json.dumps([{"competencia": "2026-11-01", "plano_nome": "Inicial", "valor_centavos": 200000, "status": "paga", "pago_em": "2026-11-24T15:00:00Z", "meio": "pix", "meses": 12}])))
            self.assertIn("anual", p.abrir("/#/plano", 1800).inner_text(".mp-fat"))
        finally:
            p.fechar()

    def test_master_edita_o_preco_anual(self):
        p = Pagina(master=True)
        try:
            pg = p.abrir("/marketing.html", 1500)
            pg.click('.menu [data-aba="master"]'); pg.wait_for_timeout(900)
            f = 'form[data-m-salvar-plano="inicial"]'
            pg.fill(f + " [name=preco_anual]", "1.920,00")
            pg.click(f + " [type=submit]"); pg.wait_for_timeout(500)
            args = [a for n, a in p.args if n == "nexo_master_salvar_plano"][-1]
            self.assertEqual(args["p_dados"]["preco_anual_centavos"], 192000)
            pg.fill(f + " [name=preco_anual]", "")
            pg.click(f + " [type=submit]"); pg.wait_for_timeout(500)
            args = [a for n, a in p.args if n == "nexo_master_salvar_plano"][-1]
            self.assertEqual(args["p_dados"]["preco_anual_centavos"], "", "vazio apaga o anual")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class VitrineDePlanosNoLogin(unittest.TestCase):
    """24/11/2026 (pedido do Ricardo): os planos aparecem na tela de entrada do Prospect como em Meu plano, só para olhar (cadastro fechado)."""

    def setUp(self):
        VITRINE.clear(); VITRINE.extend([
            {"chave": "inicial", "nome": "Inicial", "descricao": "Vendas: a onça Faro busca empresas.", "preco_centavos": 20000, "preco_anual_centavos": 200000,
             "recursos": ["prospect", "prospect_ia"], "limites": {"usuarios": 1, "empresas_mes": 200}},
            {"chave": "profissional", "nome": "Profissional", "descricao": "Tudo do Inicial + WhatsApp e SDR.", "preco_centavos": 40000, "preco_anual_centavos": 400000,
             "recursos": ["prospect", "prospect_ia", "prospect_sdr_whatsapp"], "limites": {"usuarios": 2}},
            {"chave": "completo", "nome": "Completo", "descricao": "Tudo, com os maiores limites.", "preco_centavos": 80000, "preco_anual_centavos": None,
             "recursos": ["prospect", "prospect_ia", "prospect_sdr_whatsapp"], "limites": {}}])
        PLANOS_PUB.clear()

    def tearDown(self):
        VITRINE.clear(); PLANOS_PUB.clear()

    def test_prospect_mostra_os_tres_planos_com_funcoes_limites_e_sem_compra(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/", 1800)
            self.assertTrue(pg.is_visible(".ct-vitrine.ct-info .ct-v-grade"), "os planos já aparecem abertos")
            cards = [c.inner_text().replace(" ", " ") for c in pg.query_selector_all(".ct-info .ct-v-plano")]
            self.assertEqual(len(cards), 3)
            self.assertIn("R$ 200,00", cards[0]); self.assertIn("/mês", cards[0])
            self.assertIn("WhatsApp e SDR: não incluído", cards[0])
            self.assertIn("Até 1 usuário", cards[0])
            self.assertIn("WhatsApp e SDR: a IA atende", cards[1])
            self.assertIn("Usuários sem limite", cards[2], "limite vazio = sem limite")
            t = pg.inner_text(".ct-info")
            self.assertNotIn("Começar teste grátis", t); self.assertNotIn("Assinar e pagar", t)
            self.assertIn("O acesso é por convite", t)
            self.assertEqual(len(pg.query_selector_all(".ct-info a[href*='instagram.com/nexo.rm']")), 3, "cada plano leva a falar com a NEXO")
            self.assertEqual(pg.inner_text("[data-criar]"), "Criar conta ou usar um convite", "o cadastro segue fechado")
            self.assertEqual(pg.eval_on_selector("#formLogin", "e => getComputedStyle(e).position"), "static", "o login não cobre o plano da direita ao rolar")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_seletor_anual_mostra_o_preco_do_ano_e_a_economia(self):
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/", 1800)
            self.assertIn("2 meses grátis", pg.inner_text(".ct-info .mp-ciclo"))
            pg.click('.ct-info [data-ciclo="anual"]'); pg.wait_for_timeout(300)
            cards = [c.inner_text().replace(" ", " ") for c in pg.query_selector_all(".ct-info .ct-v-plano")]
            self.assertIn("R$ 2.000,00", cards[0]); self.assertIn("/ano", cards[0]); self.assertIn("economize R$ 400,00", cards[0])
            self.assertIn("R$ 4.000,00", cards[1]); self.assertIn("economize R$ 800,00", cards[1])
            self.assertIn("Só mensal", cards[2], "plano sem anual")
            pg.click('.ct-info [data-ciclo="mensal"]'); pg.wait_for_timeout(300)
            self.assertIn("R$ 200,00", pg.query_selector_all(".ct-info .ct-v-plano")[0].inner_text().replace(" ", " "))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_marketing_nao_mostra_os_planos_do_prospect(self):
        p = Pagina(logado=False)
        try:
            self.assertIsNone(p.abrir("/marketing.html", 1800).query_selector(".ct-info"))
        finally:
            p.fechar()

    def test_com_plano_publico_continua_a_vitrine_antiga_com_teste_gratis(self):
        PLANOS_PUB.append({"chave": "inicial", "nome": "Inicial", "descricao": "Prospect", "preco_centavos": 20000, "recursos": ["prospect"], "dias_teste": 3})
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/", 1800)
            self.assertIn("Teste 3 dias grátis", pg.inner_text(".ct-v-abrir"))
            self.assertIsNone(pg.query_selector(".ct-info"), "a vitrine informativa só entra quando o cadastro está fechado")
        finally:
            p.fechar()

    def test_texto_do_plano_nunca_vira_html(self):
        VITRINE[0]["nome"] = "<img src=x onerror=alert(1)>"; VITRINE[0]["descricao"] = "<b>negrito</b>"
        p = Pagina(logado=False)
        try:
            pg = p.abrir("/", 1800)
            self.assertIsNone(pg.query_selector(".ct-info img")); self.assertIsNone(pg.query_selector(".ct-info .ct-v-desc b"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


class WhatsappYcloud(unittest.TestCase):
    """24/11/2026: provedor YCloud (coexistência). O cliente segue usando o WhatsApp Business no celular; a YCloud assina o webhook."""

    PLANO = {"tem_assinatura": True, "acesso": "total", "status": "ativa", "recursos": ["prospect", "prospect_sdr_whatsapp"], "limites": {}}

    def setUp(self):
        SDR_CFG.clear(); SDR_CFG.update(sdr_cfg_inicial())
        SITUACAO.clear(); SITUACAO["emp-p"] = dict(self.PLANO)

    def tearDown(self):
        SITUACAO.clear(); SDR_CFG.clear()

    def test_escolher_ycloud_troca_os_campos_e_tira_o_token_da_meta(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            self.assertTrue(pg.is_visible("#sdrPhone") and pg.is_visible("#sdrTokWa") and pg.is_visible("#sdrGerar"), "Cloud API como sempre")
            pg.select_option("#sdrProv", "ycloud"); pg.wait_for_timeout(300)
            self.assertTrue(pg.is_visible("#sdrNumero"))
            for sel in ("#sdrPhone", "#sdrTokWa", "#sdrGerar"):
                self.assertIsNone(pg.query_selector(sel), f"{sel} é da Cloud API")
            self.assertTrue(pg.input_value("#sdrUrl").endswith("/functions/v1/nexo-sdr-webhook?provedor=ycloud"))
            self.assertIn("WhatsApp Business", pg.inner_text("#sdrProv + small"))
            self.assertIn("aqui não há token para colar", pg.inner_text("#main"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_trocar_o_provedor_nao_perde_o_que_ja_foi_digitado(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            pg.fill("#sdrModelo", "claude-sonnet-5-5"); pg.fill("#sdrGestor", "(45) 99111-2222")
            pg.select_option("#sdrProv", "ycloud"); pg.wait_for_timeout(300)
            self.assertEqual(pg.input_value("#sdrModelo"), "claude-sonnet-5-5")
            self.assertEqual(pg.input_value("#sdrGestor"), "(45) 99111-2222")
        finally:
            p.fechar()

    def test_ycloud_pede_o_numero_da_empresa_e_nao_o_token(self):
        SDR_CFG.update({"provedor": "ycloud", "llm_provedor": "anthropic", "llm_modelo": "claude-sonnet-5-5", "persona_prompt": "Você é a consultora da empresa.",
                        "gestor_whatsapp": "5545991112222", "credenciais": {"llm": {"salva": True, "final": "••••egAA", "status": "pendente"}, "whatsapp_business": {"salva": False}}})
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            faltas = pg.inner_text(".sdr-falta")
            self.assertIn("Informar o número do WhatsApp da empresa", faltas)
            self.assertNotIn("token do WhatsApp", faltas)
            self.assertNotIn("Phone Number ID", faltas)
            self.assertTrue(pg.is_disabled("#sdrLigar"))
        finally:
            p.fechar()

    def test_salvar_manda_o_provedor_e_o_numero_e_o_ligar_abre_com_tudo_pronto(self):
        SDR_CFG.update({"provedor": "ycloud", "instance_id": "5545995255268", "llm_provedor": "anthropic", "llm_modelo": "claude-sonnet-5-5",
                        "persona_prompt": "Você é a consultora da empresa.", "gestor_whatsapp": "5545991112222",
                        "credenciais": {"llm": {"salva": True, "final": "••••egAA", "status": "pendente"}, "whatsapp_business": {"salva": False}}})
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            self.assertIn("Tudo pronto para ligar", pg.inner_text("#main"))
            self.assertEqual(pg.input_value("#sdrNumero"), "5545995255268")
            pg.fill("#sdrNumero", "(45) 99525-5268")
            pg.click("#sdrSalvar"); pg.wait_for_timeout(600)
            args = [a for n, a in p.args if n == "nexo_sdr_salvar"][-1]
            self.assertEqual(args["p_cfg"]["provedor"], "ycloud")
            self.assertEqual(args["p_cfg"]["instance_id"], "(45) 99525-5268")
            self.assertEqual(args["p_cfg"]["modo"], "sombra")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_tela_diz_se_a_nexo_liberou_o_envio_desta_empresa(self):
        pronto = {"provedor": "ycloud", "instance_id": "5541900000009", "ativo": True, "modo": "autonomo"}
        for valor, aviso, selo in [(True, "A NEXO liberou o envio automático", "Ligado · autônomo"),
                                   (False, "ainda não liberou o envio automático", "aguardando liberação"),
                                   (None, "depende da liberação da NEXO", "Ligado · autônomo")]:
            SDR_CFG.update({**pronto, "envio_liberado": valor})
            p = Pagina()
            try:
                pg = p.abrir("/#/whatsapp", 1800)
                txt = pg.inner_text("#main")
                self.assertIn(aviso, txt, str(valor))
                self.assertIn(selo.lower(), txt.lower(), str(valor))
                self.assertNotIn("chave geral", txt)
                self.assertIn("nova liberação", pg.inner_text("#sdrAutYcloud"))
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_ycloud_explica_o_modo_autonomo_e_a_pausa_quando_o_cliente_responde_pelo_celular(self):
        p = Pagina()
        try:
            pg = p.abrir("/#/whatsapp", 1800)
            self.assertIsNone(pg.query_selector("#sdrAutYcloud"), "na Cloud API o texto não aparece")
            pg.select_option("#sdrProv", "ycloud"); pg.wait_for_timeout(300)
            t = pg.inner_text("#sdrAutYcloud")
            self.assertIn("quem escreve primeiro", t)
            self.assertIn("pausa", t)
            self.assertIn("Devolver para IA", t)
            self.assertIn("só sugere", t)
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()
