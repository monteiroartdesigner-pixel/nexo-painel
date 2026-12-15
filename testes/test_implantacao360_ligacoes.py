"""Fase 6 do onboarding (16/12/2026): as ligações finas da Implantação.
Cadastro ← Prospect (só preenche campo vazio, quem salva é a equipe), Contrato ↔ financeiro (proposta, mensalidade, faturas)
e Estratégia ↔ posts (cada post abre no editor do Marketing).
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_implantacao360_ligacoes -v
"""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_implantacao360 as ti
import test_implantacao360_ficha as fi

A = ti.A
EMPRESA = {"id": "pe1", "nome": "Oficina Teste", "cidade": "Toledo", "segmento": "Mecânica", "site": "oficinateste.com.br",
           "whatsapp": "5545900000000", "email": "contato@oficinateste.com.br", "instagram": "@oficinateste", "status": "qualificado"}
POSTS = [{"id": "p1", "cliente_id": A, "titulo": "Revisão antes da viagem", "status": "aprovar", "data": "2026-12-20", "legenda": "", "miniatura": None},
         {"id": "p2", "cliente_id": A, "titulo": "Troca de óleo", "status": "ideia", "data": "2026-12-18", "legenda": "", "miniatura": None},
         {"id": "p3", "cliente_id": A, "titulo": "Já saiu", "status": "publicado", "data": "2026-12-10", "legenda": "", "miniatura": None}]
FIN = {"ok": True, "geral": {"atraso_centavos": 0, "atrasadas": 0, "vencem_7_dias_centavos": 0, "vencem_7_dias": 0}, "niveis": {},
       "clientes": {A: {"ligado": True, "empresa": {"id": "f1", "nome": "Oficina Teste", "situacao": "active", "arquivada": False},
                        "mensalidade_centavos": 59000,
                        "propostas": [{"id": "pr1", "titulo": "Nexo 360", "situacao": "approved", "nexo360": True, "mensal_centavos": 59000, "versao": 1}],
                        "faturas": {"atrasadas": 1, "atraso_centavos": 59000, "abertas": 1, "aberto_centavos": 59000, "recebido_centavos": 0,
                                    "proximo_vencimento": "2026-12-10", "ultimas": []}}}}


def setUpModule():
    ti.setUpModule()


def tearDownModule():
    ti.tearDownModule()


class Banco8(fi.Banco7):
    def responder(self, nome, a):
        if nome == "nexo_prospect_empresas":
            self.chamadas.append((nome, a))
            return 200, [EMPRESA]
        if nome == "nexo360_posts":
            return 200, POSTS
        return super().responder(nome, a)


class Ligacoes(unittest.TestCase):
    ficha = ti.Implantacao.ficha

    def pagina(self, banco, largura=1280, fin=FIN):
        p = ti.Implantacao.pagina(self, banco, largura)
        p.ctx.route("https://financeiro.nexoprospect.com/**", lambda r: r.fulfill(status=200, content_type="application/json",
                    headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}, body=json.dumps(fin)))
        return p

    def test_cadastro_traz_do_prospect_so_no_campo_vazio(self):
        b = Banco8()
        b.imp[A]["cadastro"] = {"email": "ja@tinha.com"}
        p = self.pagina(b)
        pg = self.ficha(p, "cadastro")
        pg.wait_for_selector("#prospect-cadastro h2")
        caixa = pg.inner_text("#prospect-cadastro")
        self.assertIn("oficinateste.com.br", caixa)
        self.assertIn("@oficinateste", caixa)
        self.assertEqual(pg.get_attribute('#prospect-cadastro a[href^="#/prospect/"]', "href"), "#/prospect/pe1")
        self.assertEqual(b.args("nexo360_salvar_implantacao"), [])
        pg.click("[data-prospect-usar]")
        f = 'form[data-form="imp-cadastro"]'
        self.assertEqual(pg.input_value(f + ' [name="site"]'), "https://oficinateste.com.br")
        self.assertEqual(pg.input_value(f + ' [name="telefone"]'), "5545900000000")
        self.assertEqual(pg.input_value(f + ' [name="email"]'), "ja@tinha.com")   # já tinha: não troca
        self.assertEqual(b.args("nexo360_salvar_implantacao"), [])                 # só grava no Salvar
        self.assertEqual(p.erros, [])

    def test_contrato_mostra_o_financeiro_e_usa_a_mensalidade(self):
        for largura in (1280, 390):
            b = Banco8()
            p = self.pagina(b, largura)
            pg = self.ficha(p, "contrato")
            pg.wait_for_selector("#fin-contrato >> text=Mensalidade ativa")
            t = pg.inner_text("#fin-contrato")
            self.assertIn("R$\xa0590,00", t)
            self.assertIn("1 fatura em atraso", t)
            self.assertIn("Aprovada", t)
            self.assertTrue(pg.is_visible('#fin-contrato a[href*="/proposta?id=pr1"]'))
            pg.click("text=Gerar o contrato")
            pg.wait_for_selector(".contrato-doc")
            self.assertIn("R$\xa0590,00", pg.inner_text(".contrato-doc"))   # a ficha não tem mensalidade: vem do financeiro
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), largura + 2)
            self.assertEqual(p.erros, [])
            p.fechar()

    def test_contrato_aberto_direto_pega_a_mensalidade_quando_o_financeiro_chega(self):
        p = self.pagina(Banco8())
        pg = p.abrir(f"/central/#/contrato/{A}", 300)
        pg.wait_for_selector(".contrato-doc >> text=R$\xa0590,00", timeout=8000)
        self.assertNotIn("valor da mensalidade", pg.inner_text(".contrato-doc"))
        self.assertEqual(p.erros, [])

    def test_contrato_sem_financeiro_oferece_orcamento(self):
        p = self.pagina(Banco8(), fin={"ok": True, "geral": FIN["geral"], "niveis": {}, "clientes": {}})
        pg = self.ficha(p, "contrato")
        pg.wait_for_selector("#fin-contrato [data-fin-orcar]")
        self.assertIn("ainda não está no financeiro", pg.inner_text("#fin-contrato"))

    def test_estrategia_lista_os_proximos_posts(self):
        p = self.pagina(Banco8())
        pg = self.ficha(p, "estrategia")
        pg.wait_for_selector(".posts-est")
        itens = pg.locator(".posts-est li")
        self.assertEqual(itens.count(), 2)   # o publicado não entra
        self.assertIn("Troca de óleo", itens.nth(0).inner_text())   # o mais cedo primeiro
        self.assertEqual(pg.get_attribute(".posts-est li >> nth=1 >> a", "href"), "#/arte/p1")
        self.assertIn("1 publicado", pg.inner_text(".passo"))
        self.assertEqual(p.erros, [])

    def test_cliente_ativo_sem_empresa_vai_sozinho_para_o_financeiro(self):
        """Fechou (ativo) e não está ligado: a Central pede "garantir" uma vez, só desse cliente, e lê o status de novo."""
        pedidos = []
        vazio = {**FIN, "clientes": {A: {"ligado": False, "candidata": None}, ti.B: {"ligado": False, "candidata": None}}}

        def responde(r):
            corpo = json.loads(r.request.post_data or "{}")
            pedidos.append((corpo.get("acao"), corpo.get("cliente")))
            body = {"ok": True, "empresa": {"id": "f9", "como": "nova"}, "preenchidos": []} if corpo.get("acao") == "garantir" else vazio
            r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps(body))

        p = ti.Implantacao.pagina(self, Banco8(), 1280)
        p.ctx.route("https://financeiro.nexoprospect.com/**", responde)
        pg = p.abrir("/central/#/clientes", 1500)
        pg.wait_for_timeout(800)
        garantir = [c for a, c in pedidos if a == "garantir"]
        self.assertEqual(garantir, [A])   # B está em "proposta": não vai
        self.assertGreaterEqual([a for a, _ in pedidos].count("status"), 2)   # leu o status de novo depois
        self.assertEqual(p.erros, [])

    def test_empresa_parecida_ou_desligada_nao_liga_sozinha(self):
        pedidos = []
        sugere = {**FIN, "clientes": {A: {"ligado": False, "candidata": {"id": "f2", "nome": "Oficina Teste ME"}}}}

        def responde(r):
            corpo = json.loads(r.request.post_data or "{}")
            pedidos.append(corpo.get("acao"))
            r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps(sugere))

        p = ti.Implantacao.pagina(self, Banco8(), 1280)
        p.ctx.route("https://financeiro.nexoprospect.com/**", responde)
        pg = p.abrir("/central/#/clientes", 1500)
        pg.wait_for_timeout(800)
        self.assertNotIn("garantir", pedidos)   # candidata: quem liga é a pessoa
        pedidos.clear()
        pg.evaluate(f"localStorage.setItem('nexo_fin_desligados', JSON.stringify(['{A}']))")
        sugere["clientes"] = {A: {"ligado": False, "candidata": None}}
        pg.reload(); pg.wait_for_timeout(1500)
        self.assertNotIn("garantir", pedidos)   # desligado à mão não volta sozinho
        self.assertEqual(p.erros, [])

    def test_excluir_cliente_ligado_arquiva_a_empresa_no_financeiro_antes(self):
        ordem = []

        class Banco9(Banco8):
            def responder(self, nome, a):
                if nome == "nexo360_excluir_cliente":
                    ordem.append("excluir")
                    return 200, None
                return super().responder(nome, a)

        def responde(r):
            corpo = json.loads(r.request.post_data or "{}")
            if corpo.get("acao") == "arquivar":
                ordem.append("arquivar:" + corpo.get("cliente", ""))
                body = {"ok": False, "erro": "cobranca_aberta"}
            else:
                body = FIN
            r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps(body))

        p = ti.Implantacao.pagina(self, Banco9(), 1280)
        p.ctx.route("https://financeiro.nexoprospect.com/**", responde)
        pg = p.abrir(f"/central/#/cliente/{A}", 1500)
        pg.click(f'[data-excluir="{A}"]')
        self.assertIn("No Financeiro, a empresa vai para as arquivadas", pg.inner_text("#janela"))
        pg.click(f'[data-confirmar="{A}"]')
        pg.wait_for_timeout(800)
        self.assertEqual(ordem[:2], ["arquivar:" + A, "excluir"])
        self.assertIn("cobrança em aberto", pg.inner_text("body"))

    def test_gatilho_do_prospect_so_para_a_nexo_e_nunca_trava_o_prospect(self):
        sql = ti.SQL.with_name("20261216180000_nexo360_prospect_fechou.sql").read_text(encoding="utf-8")
        self.assertIn("new.empresa_id is distinct from '00000000-0000-4000-a000-000000000002'", sql)   # só o Prospect da NEXO
        self.assertIn("after insert on prospect.empresas", sql)                            # já nasce como cliente
        self.assertNotIn("excluido_em = null", sql)                                        # excluído na Central não volta sozinho
        self.assertIn("exception when others then", sql)                                   # erro aqui não desfaz o "cliente" do Prospect
        self.assertIn("security definer set search_path = ''", sql)
        self.assertIn("revoke all on function nexo.prospect_fechou360() from public, anon, authenticated", sql)
        self.assertIn("when (new.status = 'cliente' and old.status is distinct from 'cliente')", sql)
        self.assertIn("on conflict (cliente_id) do nothing", sql)
        rev = ti.SQL.with_name("20261216180000_nexo360_prospect_fechou.reverter.sql").read_text(encoding="utf-8")
        self.assertIn("drop trigger if exists empresas_fechou360", rev)
        self.assertIn("drop trigger if exists empresas_fechou360_novo", rev)


if __name__ == "__main__":
    unittest.main()
