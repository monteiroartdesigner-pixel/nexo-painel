"""Botão "Fazer orçamento" na ficha do contato do Prospect (11/12/2026).
Só o administrador da NEXO vê, e só na empresa da casa. Ele abre a Central, que cadastra o contato como cliente
e monta a proposta no financeiro. Usa a mesma página de mentira dos outros testes (test_paineis.py).
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_orcamento360 -v
"""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_paineis as t


def setUpModule():
    t.setUpModule()


def tearDownModule():
    t.tearDownModule()


CTX_MASTER = {"email": "dono@exemplo.com", "plataforma": True, "empresas": [
    {"id": "emp-g", "nome": "CLIENTE DE TESTE", "slug": "cliente-de-teste-00000", "status": "ativa", "papel": "plataforma",
     "agentes": [{"id": "ag-cliente", "nome": "Prospect", "slug": "prospect", "nivel": 1, "ativo": True}]},
    {"id": "emp-p", "nome": "NEXO Inteligência (teste)", "slug": "nexo-inteligencia", "status": "ativa", "papel": "plataforma",
     "agentes": [{"id": t.AG_PROSP, "nome": "Prospect", "slug": "prospect", "nivel": 1, "ativo": True}]}]}


class OrcamentoNoProspect(unittest.TestCase):
    def pagina(self, master=True, ctx=CTX_MASTER, **k):
        p = t.Pagina(master=master, **k)
        self.addCleanup(p.fechar)
        if master:
            p.ctx.route("**/rest/v1/rpc/nexo_contexto", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(ctx)))
        return p

    def ficha(self, pg):
        pg.click('.kc[data-id="e1"]')
        pg.wait_for_selector("#drawer.on [data-reg]")

    def test_administrador_da_nexo_ve_o_botao_que_leva_o_contato_para_a_central(self):
        p = self.pagina()
        pg = p.abrir("/#/crm", 1800)
        self.ficha(pg)
        b = pg.locator("#drawer [data-orcamento360]")
        self.assertEqual(b.inner_text().strip(), "Fazer orçamento")
        self.assertEqual(b.get_attribute("href"), "central/#/orcamento/e1")
        self.assertEqual((b.get_attribute("target"), b.get_attribute("rel")), ("_blank", "noopener"))   # sozinho, abre outra aba e o Prospect fica onde está
        p.ctx.route("**/central/**", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body="<h1>central de mentira</h1>"))
        with p.ctx.expect_page() as nova:
            b.click()
        nova.value.wait_for_selector("h1")
        self.assertTrue(nova.value.url.endswith("/central/#/orcamento/e1"), nova.value.url)
        self.assertEqual(p.erros, [])

    def test_cliente_do_prospect_nao_ve_o_botao(self):
        p = self.pagina(master=False)
        pg = p.abrir("/#/crm", 1800)
        self.ficha(pg)
        self.assertEqual(pg.locator("[data-orcamento360]").count(), 0)
        self.assertEqual(p.erros, [])

    def test_administrador_vendo_a_empresa_de_um_cliente_nao_ve_o_botao(self):
        p = self.pagina()
        p.ctx.add_init_script("sessionStorage.setItem('vendas.empresa', 'emp-g')")
        pg = p.abrir("/#/crm", 1800)
        self.assertIn("CLIENTE DE TESTE", pg.inner_text(".aviso-cliente"))
        self.ficha(pg)
        self.assertEqual(pg.locator("[data-orcamento360]").count(), 0)
        self.assertEqual(p.erros, [])

    def test_dentro_da_central_o_botao_troca_a_tela_da_central(self):
        p = self.pagina()
        # a Central mostra o Prospect por dentro, num quadro: o botão tem de mexer na página de fora
        p.ctx.route("**/central/**", lambda r: r.fulfill(content_type="text/html; charset=utf-8",
                    body="<!doctype html><title>central de mentira</title><iframe src='/#/crm' style='width:1200px;height:850px;border:0'></iframe>"))
        pg = p.abrir("/central/#/prospect", 2500)
        quadro = pg.frame_locator("iframe")
        quadro.locator('.kc[data-id="e1"]').click()
        b = quadro.locator("#drawer [data-orcamento360]")
        b.wait_for()
        self.assertEqual(b.get_attribute("target"), "_top")
        b.click()
        pg.wait_for_function("location.hash === '#/orcamento/e1'")
        self.assertTrue(pg.url.endswith("/central/#/orcamento/e1"), pg.url)
        self.assertEqual(pg.title(), "central de mentira", "só o endereço muda: a Central não recarrega")
        self.assertEqual(p.erros, [])

    def test_botao_cabe_na_ficha_no_celular(self):
        p = self.pagina(largura=390)
        pg = p.abrir("/#/crm", 1800)
        pg.evaluate("abrirFicha('e1')")
        pg.wait_for_selector("#drawer.on [data-orcamento360]")
        self.assertFalse(pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"))
        self.assertFalse(pg.evaluate("(() => { const d = document.querySelector('#drawer'); return d.scrollWidth > d.clientWidth + 1; })()"))
        caixa = pg.locator("[data-orcamento360]").bounding_box()
        self.assertTrue(caixa["x"] >= 0 and caixa["x"] + caixa["width"] <= 390, caixa)
        self.assertEqual(p.erros, [])


if __name__ == "__main__":
    unittest.main()
