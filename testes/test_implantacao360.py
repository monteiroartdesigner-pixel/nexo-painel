"""Implantação de clientes (onboarding) na Central Nexo 360, Fase 2 (15/12/2026).
Pedido do Ricardo: "outro profissional assume essa conta e encontra tudo o que precisa para continuar o trabalho".
Banco falso que anota cada chamada; nada vai para o Supabase de verdade.
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_implantacao360 -v
"""
import copy
import http.server
import json
import pathlib
import re
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_paineis as t

# 15/12/2026: com os scripts em "defer" o navegador pede ~25 arquivos de uma vez; a fila padrão do servidor de teste (5)
# fazia o Windows recusar conexões (ERR_CONNECTION_REFUSED) e derrubava testes ao acaso. No ar não existe esse limite.
# Vale para a bateria inteira, porque este arquivo é importado na descoberta, antes de o servidor subir.
http.server.ThreadingHTTPServer.request_queue_size = 128

APP = t.RAIZ / "central"
SQL = t.RAIZ.parents[1] / "agente-nexo-varzea" / "supabase" / "migrations" / "20261215140000_nexo360_implantacao.sql"


def setUpModule():
    t.setUpModule()


def tearDownModule():
    t.tearDownModule()


A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
CLIENTES = [{"id": A, "nome": "Oficina Teste", "ramo": "Mecânica", "cidade": "Toledo", "contato": "Dono", "whatsapp": None, "situacao": "ativo",
             "servicos": ["google", "site"], "inicio": "2026-12-01", "entrada": {}, "mensal_centavos": None, "nivel": None, "nota": None,
             "proxima_acao": "Ligar", "proxima_data": "2099-01-01", "reuniao": None, "observacao": None, "lead_id": None},
            {"id": B, "nome": "Loja Nova Teste", "ramo": "Varejo", "cidade": "Cascavel", "contato": None, "whatsapp": None, "situacao": "proposta",
             "servicos": [], "inicio": None, "entrada": {}, "mensal_centavos": None, "nivel": None, "nota": None,
             "proxima_acao": "Mandar proposta", "proxima_data": "2099-01-01", "reuniao": None, "observacao": None, "lead_id": None}]
IMP_A = {"cliente_id": A, "status": "em_implantacao", "responsavel": None, "cadastro": {}, "contrato": {}, "atualizado_em": "2026-12-15T13:00:00Z"}
HIST_A = [{"id": 2, "em": "2026-12-15T13:05:00Z", "autor": "teste@exemplo.com", "tipo": "status", "texto": "Implantação iniciada (Em implantação)", "detalhe": {}},
          {"id": 1, "em": "2026-12-14T12:00:00Z", "autor": "outra@exemplo.com", "tipo": "reuniao", "texto": "Reunião de boas-vindas com o dono", "detalhe": {}}]


class Banco:
    """Estado do banco falso: muda conforme a tela grava, como o de verdade."""

    def __init__(self, sem_banco=False):
        self.sem_banco = sem_banco
        self.clientes = copy.deepcopy(CLIENTES)
        self.imp = {A: copy.deepcopy(IMP_A)}
        self.contatos = {A: []}
        self.docs = {A: []}
        self.hist = {A: copy.deepcopy(HIST_A)}
        self.chamadas = []
        self.uploads = []
        self.assinados = []

    def lista(self):
        return [{**i, "contatos": len(self.contatos.get(c, [])), "aprova": sum("aprova" in x["papeis"] for x in self.contatos.get(c, [])),
                 "contratos": sum(d["categoria"] == "contrato" for d in self.docs.get(c, []))} for c, i in self.imp.items()]

    def responder(self, nome, a):
        self.chamadas.append((nome, a))
        if self.sem_banco and nome.startswith("nexo360_implantac"):
            return 404, {"code": "PGRST202", "message": f"Could not find the function public.{nome}"}
        if nome == "nexo360_painel":
            return 200, {"clientes": self.clientes, "pedidos": []}
        if nome in ("nexo360_posts", "nexo_conteudos", "nexo_prospect_raiox_hoje"):
            return 200, []
        if nome == "nexo360_links":
            return 200, {}
        if nome == "nexo360_implantacoes":
            return 200, self.lista()
        if nome == "nexo360_implantacao":
            c = a["p_cliente"]
            return 200, {"implantacao": self.imp.get(c), "contatos": self.contatos.get(c, []), "documentos": self.docs.get(c, []), "historico": self.hist.get(c, [])}
        if nome == "nexo360_salvar_cliente":
            c = next(x for x in self.clientes if x["id"] == a["p_id"])
            c.update(a["p_dados"])
            return 200, c
        if nome == "nexo360_salvar_implantacao":
            c, d = a["p_cliente"], a["p_dados"]
            i = self.imp.setdefault(c, {"cliente_id": c, "status": "novo", "responsavel": None, "cadastro": {}, "contrato": {}, "atualizado_em": "2026-12-15T14:00:00Z"})
            for k in ("status", "responsavel"):
                if k in d:
                    i[k] = d[k] or None
            for k in ("cadastro", "contrato"):
                if k in d:
                    i[k] = {**i[k], **{x: y for x, y in d[k].items() if y}}
            return 200, i
        if nome == "nexo360_salvar_contato":
            x = {"id": f"ct{len(self.chamadas)}", "cliente_id": a["p_cliente"], **a["p_dados"]}
            self.contatos.setdefault(a["p_cliente"], []).append(x)
            return 200, x
        if nome == "nexo360_registrar_documento":
            d = {"id": f"dc{len(self.chamadas)}", "versao": 1, "enviado_por": "teste@exemplo.com", "enviado_em": "2026-12-15T14:10:00Z",
                 "caminho": None, "link": None, "tamanho": None, **a["p_dados"]}
            self.docs.setdefault(a["p_cliente"], []).insert(0, d)
            return 200, d
        if nome == "nexo360_anotar":
            self.hist.setdefault(a["p_cliente"], []).insert(0, {"id": 99, "em": "2026-12-15T14:20:00Z", "autor": "teste@exemplo.com", "tipo": a["p_tipo"], "texto": a["p_texto"], "detalhe": {}})
            return 200, {"ok": True}
        return None   # o resto (Prospect e Marketing por trás) fica com o banco falso de sempre

    def args(self, nome):
        return [a for n, a in self.chamadas if n == nome]


class Implantacao(unittest.TestCase):
    def pagina(self, banco=None, largura=1280):
        self.banco = banco or Banco()
        p = t.Pagina(master=True, largura=largura)
        self.addCleanup(p.fechar)
        p.ctx.route("https://financeiro.nexoprospect.com/**", lambda r: r.fulfill(status=200, content_type="application/json",
                    headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}, body="{}"))

        def rpc(r):
            nome = re.search(r"/rpc/(\w+)", r.request.url).group(1)
            resposta = self.banco.responder(nome, json.loads(r.request.post_data or "{}"))
            if resposta is None:
                return r.fallback()
            status, corpo = resposta
            r.fulfill(status=status, content_type="application/json", body=json.dumps(corpo))
        p.ctx.route("**/rest/v1/rpc/**", rpc)

        def guarda(r):
            if "/object/sign/" in r.request.url:
                self.banco.assinados.append(r.request.url)
                return r.fulfill(status=200, content_type="application/json", body=json.dumps({"signedURL": "/object/sign/clientes360/x?token=abc"}))
            self.banco.uploads.append(r.request.url)
            r.fulfill(status=200, content_type="application/json", body=json.dumps({"Key": "clientes360/x", "Id": "1"}))
        p.ctx.route("**/storage/v1/object/**", guarda)
        p.page.on("dialog", lambda d: d.accept())
        return p

    def ficha(self, p, aba, cliente=A):
        pg = p.abrir(f"/central/#/cliente/{cliente}", 1500)
        passos = ("cadastro", "contrato", "acessos", "arquivos", "diagnostico", "questionario", "estrategia", "checklist")
        if aba in passos:   # 16/12/2026: as partes da implantação ficam dentro da aba Implantação
            pg.click('.abas [data-aba="implantacao"]')
            pg.wait_for_selector(f'.passos [data-aba="{aba}"]')
            pg.click(f'.passos [data-aba="{aba}"]')
        else:
            pg.click(f'.abas [data-aba="{aba}"]')
        return pg

    # ------------------------------------------------------------------ banco e tela falam a mesma língua
    @unittest.skipUnless(SQL.exists(), "migração do banco fica no repositório do robô")
    def test_campos_da_tela_sao_os_que_o_banco_aceita(self):
        sql = SQL.read_text(encoding="utf-8")
        js = (APP / "implantacao.js").read_text(encoding="utf-8")
        lista = lambda nome: re.findall(r"'(\w+)'", re.search(nome + r" constant text\[\] := array\[(.*?)\];", sql, re.S).group(1))
        cad_js = re.findall(r'\["(\w+)", "', js[js.index("const CAD_EMPRESA"):js.index("let IMP = ")])
        self.assertEqual(sorted(cad_js), sorted(lista("v_cad")))
        con_js = re.findall(r'name="(\w+)"|campo\("[^"]+", "(\w+)"', js[js.index('data-form="imp-contrato"'):js.index("<section", js.index('data-form="imp-contrato"'))])
        self.assertEqual(sorted(a or b for a, b in con_js), sorted(lista("v_con")))
        st_sql = re.findall(r'"(\w+)":"', re.search(r"v_st constant jsonb := '(.*?)';", sql, re.S).group(1))
        st_js = re.findall(r"(\w+): \[\"", js[js.index("const IMP_ST"):js.index("const IMP_FIM")])
        self.assertEqual(st_js, st_sql)
        self.assertNotRegex(sql.lower(), r"\bsenha\b\s+text", "senha de cliente não entra no banco")

    # ------------------------------------------------------------------ tela Implantação e Hoje
    def test_menu_lista_e_hoje_mostram_o_que_falta(self):
        p = self.pagina()
        pg = p.abrir("/central/#/implantacao", 2000)
        pg.wait_for_selector(".cli.imp")
        menu = pg.inner_text("aside nav")
        self.assertIn("Implantação", menu)
        card = pg.inner_text(".cli.imp")
        self.assertIn("Oficina Teste", card)
        self.assertIn("Em implantação", card)
        self.assertIn("1 de 5 itens básicos", card)   # só os serviços estão marcados
        self.assertIn("contrato assinado", card)
        self.assertIn("Sem responsável na NEXO", card)
        pg.click('a[href="#/hoje"]')
        pg.wait_for_selector(".afazer")
        self.assertIn("Implantação: Oficina Teste", pg.inner_text("main"))
        pg.click("[data-abrir-imp]")
        pg.wait_for_selector('[data-form="imp-cadastro"]')
        self.assertEqual(pg.get_attribute('.abas [aria-selected="true"]', "data-aba"), "implantacao")
        self.assertEqual(pg.get_attribute('.passos [aria-current="step"]', "data-aba"), "cadastro")
        self.assertEqual(p.erros, [])

    def test_iniciar_implantacao_de_um_cliente_que_ja_existe(self):
        p = self.pagina()
        pg = p.abrir("/central/#/implantacao", 2000)
        pg.click(".topo [data-imp-novo]")
        opcoes = pg.eval_on_selector_all('#janela select[name="cliente"] option', "l => l.map(o => o.value)")
        self.assertEqual(opcoes, [B], "quem já está em implantação não aparece de novo")
        pg.fill('#janela [name="responsavel"]', "Ricardo")
        pg.click("#janela button.pri")
        pg.wait_for_selector('[data-form="imp-cadastro"]')
        self.assertEqual(self.banco.args("nexo360_salvar_implantacao")[-1], {"p_cliente": B, "p_dados": {"status": "novo", "responsavel": "Ricardo"}})
        self.assertTrue(pg.evaluate("location.hash").endswith(B))
        self.assertEqual(p.erros, [])

    # ------------------------------------------------------------------ Cadastro e responsáveis
    def test_cadastro_grava_no_cliente_e_na_implantacao_sem_duplicar(self):
        p = self.pagina()
        pg = self.ficha(p, "cadastro")
        pg.wait_for_selector('[data-form="imp-cadastro"]')
        pg.fill('[data-form="imp-cadastro"] [name="nome"]', "Oficina Teste Ltda")
        pg.fill('[name="razao_social"]', "Oficina Teste Comércio Ltda")
        pg.fill('[name="cnpj"]', "00.000.000/0001-00")
        pg.fill('[name="uf"]', "pr")
        pg.fill('[name="publico"]', "Donos de carro da região")
        pg.click('[data-form="imp-cadastro"] button.pri')
        pg.wait_for_timeout(700)
        self.assertEqual(self.banco.args("nexo360_salvar_cliente")[-1]["p_dados"], {"nome": "Oficina Teste Ltda"}, "só o que mudou no cliente")
        cad = self.banco.args("nexo360_salvar_implantacao")[-1]["p_dados"]["cadastro"]
        self.assertEqual(cad["razao_social"], "Oficina Teste Comércio Ltda")
        self.assertEqual(cad["uf"], "PR")
        self.assertNotIn("nome", cad)
        self.assertNotIn("cidade", cad, "cidade e ramo são do cliente, não se repetem no cadastro")
        self.assertEqual(p.erros, [])

    def test_responsavel_que_aprova_os_posts(self):
        p = self.pagina()
        pg = self.ficha(p, "cadastro")
        pg.wait_for_selector('[data-imp-contato=""]')
        pg.click('[data-imp-contato=""]')
        pg.fill('#janela [name="nome"]', "Maria Teste")
        pg.fill('#janela [name="cargo"]', "Gerente")
        pg.fill('#janela [name="whatsapp"]', "45 99999 0000")
        pg.check('#janela [name="papeis"][value="aprova"]')
        pg.click("#janela button.pri")
        pg.wait_for_selector(".fin-lista li")
        dados = self.banco.args("nexo360_salvar_contato")[-1]
        self.assertEqual((dados["p_id"], dados["p_cliente"]), (None, A))
        self.assertEqual(dados["p_dados"]["papeis"], ["aprova"])
        self.assertIn("Aprova campanhas e posts", pg.inner_text(".fin-lista"))
        self.assertEqual(p.erros, [])

    # ------------------------------------------------------------------ Contrato e documentos
    def test_contrato_condicoes_e_documento_na_pasta_privada(self):
        p = self.pagina()
        pg = self.ficha(p, "contrato")
        pg.wait_for_selector('[data-form="imp-contrato"]')
        self.assertIsNotNone(pg.query_selector('[data-form="contrato"]'), "o contrato que já existia continua")
        self.assertIn("01/12/2027", pg.inner_text('[data-form="imp-contrato"]'), "vencimento calculado: contratação + 12 meses")
        pg.fill('[name="condicoes_pagamento"]', "Boleto todo dia 10")
        pg.fill('[name="responsavel_comercial"]', "Ricardo")
        pg.click('[data-form="imp-contrato"] button.pri')
        pg.wait_for_timeout(600)
        contrato = self.banco.args("nexo360_salvar_implantacao")[-1]["p_dados"]["contrato"]
        self.assertEqual(contrato["condicoes_pagamento"], "Boleto todo dia 10")
        pg.fill('[data-form="imp-doc"] [name="titulo"]', "Contrato assinado")
        pg.set_input_files('[data-form="imp-doc"] [name="arquivo"]', files=[{"name": "contrato assinado.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4 teste"}])
        pg.click('[data-form="imp-doc"] button.pri')
        pg.wait_for_selector("[data-imp-abrir-doc]")
        self.assertEqual(len(self.banco.uploads), 1)
        self.assertIn(f"/object/clientes360/{A}/", self.banco.uploads[0], "cada cliente tem a sua pasta")
        doc = self.banco.args("nexo360_registrar_documento")[-1]
        self.assertEqual(doc["p_dados"]["categoria"], "contrato")
        self.assertTrue(doc["p_dados"]["caminho"].startswith(A + "/") and doc["p_dados"]["caminho"].endswith("contrato-assinado.pdf"))
        with p.ctx.expect_page() as nova:
            pg.click("[data-imp-abrir-doc]")
        for _ in range(30):
            if self.banco.assinados: break
            pg.wait_for_timeout(100)
        self.assertTrue(self.banco.assinados, "abre por link temporário, a pasta não é pública")
        self.assertEqual(p.erros, [])

    def test_arquivo_de_tipo_estranho_nao_sobe(self):
        p = self.pagina()
        pg = self.ficha(p, "contrato")
        pg.wait_for_selector('[data-form="imp-doc"]')
        pg.fill('[data-form="imp-doc"] [name="titulo"]', "Programa")
        pg.set_input_files('[data-form="imp-doc"] [name="arquivo"]', files=[{"name": "x.exe", "mimeType": "application/x-msdownload", "buffer": b"MZ"}])
        pg.click('[data-form="imp-doc"] button.pri')
        pg.wait_for_selector(".toast.ruim")
        self.assertEqual(self.banco.uploads, [])
        self.assertEqual(self.banco.args("nexo360_registrar_documento"), [])

    # ------------------------------------------------------------------ Histórico
    def test_historico_mostra_quem_e_quando_e_aceita_registro(self):
        p = self.pagina()
        pg = self.ficha(p, "historico")
        pg.wait_for_selector(".hist li")
        texto = pg.inner_text(".hist")
        self.assertIn("outra@exemplo.com", texto)
        self.assertIn("14/12/2026", texto)
        self.assertIn("Reunião de boas-vindas", texto)
        pg.select_option("[data-imp-filtro]", "reuniao")
        self.assertEqual(pg.locator(".hist li").count(), 1)
        pg.select_option('[data-form="imp-anotar"] [name="tipo"]', "decisao")
        pg.fill('[data-form="imp-anotar"] [name="texto"]', "Focar em orçamento pelo WhatsApp")
        pg.click('[data-form="imp-anotar"] button.pri')
        pg.wait_for_timeout(700)
        self.assertEqual(self.banco.args("nexo360_anotar")[-1], {"p_cliente": A, "p_tipo": "decisao", "p_texto": "Focar em orçamento pelo WhatsApp"})
        self.assertEqual(p.erros, [])

    # ------------------------------------------------------------------ sem o banco novo, nada quebra
    def test_sem_o_banco_da_implantacao_o_resto_segue(self):
        p = self.pagina(Banco(sem_banco=True))
        pg = p.abrir("/central/#/hoje", 2000)
        pg.wait_for_selector("main h1")
        self.assertEqual(pg.inner_text("main h1"), "Hoje")
        pg.click('a[href="#/implantacao"]')
        pg.wait_for_selector(".vazio-tela")
        self.assertIn("Falta ligar o banco da Implantação", pg.inner_text("main"))
        pg.evaluate(f"location.hash = '#/cliente/{A}'")
        pg.wait_for_selector('.abas [data-aba="implantacao"]')
        pg.click('.abas [data-aba="implantacao"]')
        pg.click('.passos [data-aba="contrato"]')
        pg.wait_for_timeout(600)
        self.assertIsNotNone(pg.query_selector('[data-form="contrato"]'), "o contrato antigo continua")
        self.assertIn("Falta ligar o banco da Implantação", pg.inner_text("main"))
        self.assertEqual([e for e in p.erros if "404" not in e], [])

    # ------------------------------------------------------------------ celular
    def test_cabe_no_celular(self):
        p = self.pagina(largura=390)
        for aba, marca in (("cadastro", '[data-form="imp-cadastro"]'), ("contrato", '[data-form="imp-doc"]'), ("historico", ".hist")):
            pg = self.ficha(p, aba)
            pg.wait_for_selector(marca)
            self.assertFalse(pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"), aba)
        pg = p.abrir("/central/#/implantacao", 1500)
        pg.wait_for_selector(".cli.imp")
        self.assertFalse(pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"))
        self.assertEqual(p.erros, [])


if __name__ == "__main__":
    unittest.main()
