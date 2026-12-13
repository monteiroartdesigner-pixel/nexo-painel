"""Raio-x curto na ficha do contato (12/12/2026): uma tela de celular que o Ricardo baixa, copia ou compartilha.
O robô grava em dados.raiox; o painel desenha a imagem. Só o administrador da NEXO, na empresa da casa
(leva o nome e o WhatsApp do Ricardo).
Usa a mesma página de mentira dos outros testes (test_paineis.py).
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_raiox_cartao -v
"""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_paineis as t
from test_orcamento360 import CTX_MASTER


def setUpModule():
    t.setUpModule()


def tearDownModule():
    t.tearDownModule()


MAPA, IG = "https://www.google.com/maps/place/teste", "https://www.instagram.com/clinicateste/"
RAIOX = {"google": {"nota": 4.6, "avaliacoes": 58, "frase": "As vizinhas têm de 4,2 a 4,7", "onde": MAPA},
         "melhorar": [{"t": "Instagram sem post desde agosto", "d": "Parece fechado para quem chega", "onde": IG},
                      {"t": "Avaliações sem resposta", "d": "Quem lê acha que ninguém escuta", "onde": MAPA}],
         "bom": [{"t": "Clientes elogiam o atendimento", "onde": MAPA}], "em": "2026-12-12"}


class RaioxNaFicha(unittest.TestCase):
    def setUp(self):
        self.antes = dict(t.FICHA_EXTRA)
        t.FICHA_EXTRA["dados"] = {**(t.FICHA_EXTRA.get("dados") or {}), "raiox": RAIOX}
        self.addCleanup(lambda: (t.FICHA_EXTRA.clear(), t.FICHA_EXTRA.update(self.antes)))

    def pagina(self, master=True, largura=1280):
        p = t.Pagina(master=master, largura=largura)
        self.addCleanup(p.fechar)
        if master:
            p.ctx.route("**/rest/v1/rpc/nexo_contexto", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(CTX_MASTER)))
        return p

    def abrir_ficha(self, p):
        pg = p.abrir("/#/crm", 1800)
        pg.evaluate("abrirFicha('e1')")
        pg.wait_for_selector("#drawer.on [data-reg]")
        return pg

    def test_casa_ve_o_bloco_e_abre_a_imagem_do_celular(self):
        p = self.pagina()
        pg = self.abrir_ficha(p)
        bloco = pg.locator("#drawer [data-rx-cartao]")
        self.assertIn("Raio-x para abrir a conversa", bloco.inner_text())
        self.assertIn("nada vai sozinho", bloco.inner_text())
        self.assertEqual(bloco.locator("a[href]").count(), 4, "cada ponto e a nota têm o link de onde foram vistos")
        bloco.locator('[data-rxc="ver"]').click()
        img = pg.locator("#modal.on img")
        img.wait_for()
        pg.wait_for_function("document.querySelector('#modal.on img').naturalWidth > 0")
        self.assertEqual(pg.evaluate("[document.querySelector('#modal img').naturalWidth, document.querySelector('#modal img').naturalHeight]"), [1080, 1920])
        self.assertEqual(pg.locator('#modal [data-rxc="ver"]').count(), 0)
        self.assertEqual(p.erros, [])

    def test_enviar_no_whatsapp_abre_a_conversa_com_o_texto(self):
        p = self.pagina()
        p.ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=t.BASE)
        p.ctx.route("https://wa.me/**", lambda r: r.fulfill(content_type="text/html", body="<h1>whatsapp de mentira</h1>"))
        pg = self.abrir_ficha(p)
        b = pg.locator('#drawer [data-rxc="whats"]')
        self.assertEqual(b.inner_text().strip(), "Enviar no WhatsApp")
        with p.ctx.expect_page() as nova:
            b.click()
        url = nova.value.url
        self.assertTrue(url.startswith("https://wa.me/"), url)
        self.assertIn("raio-x", url.lower().replace("%20", " "))
        pg.wait_for_selector("#toast.on")
        self.assertIn("Imagem copiada", pg.inner_text("#toast"))
        self.assertEqual(p.erros, [])

    def test_dentro_da_central_tambem_envia(self):
        p = self.pagina()
        p.ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=t.BASE)
        p.ctx.route("https://wa.me/**", lambda r: r.fulfill(content_type="text/html", body="<h1>whatsapp de mentira</h1>"))
        # a Central mostra o Prospect num quadro, com a mesma permissão que a Central de verdade dá (central.js)
        p.ctx.route("**/central/**", lambda r: r.fulfill(content_type="text/html; charset=utf-8",
                    body="<!doctype html><title>central</title><iframe src='/#/crm' allow='clipboard-write; web-share' style='width:1200px;height:850px;border:0'></iframe>"))
        pg = p.abrir("/central/#/prospect", 2500)
        quadro = pg.frame_locator("iframe")
        quadro.locator('.kc[data-id="e1"]').click()
        b = quadro.locator('#drawer [data-rxc="whats"]')
        b.wait_for()
        with p.ctx.expect_page() as nova:
            b.click()
        self.assertTrue(nova.value.url.startswith("https://wa.me/"), nova.value.url)
        self.assertIn("Imagem copiada", quadro.locator("#toast").inner_text())
        self.assertEqual(p.erros, [])

    def test_baixar_entrega_um_png(self):
        p = self.pagina()
        pg = self.abrir_ficha(p)
        with pg.expect_download() as baixado:
            pg.click('#drawer [data-rxc="baixar"]')
        self.assertTrue(baixado.value.suggested_filename.startswith("raio-x-"), baixado.value.suggested_filename)
        self.assertTrue(baixado.value.suggested_filename.endswith(".png"))
        self.assertEqual(p.erros, [])

    def test_quem_nao_e_o_administrador_da_nexo_nao_ve_o_bloco(self):
        p = self.pagina(master=False)
        pg = self.abrir_ficha(p)
        self.assertEqual(pg.locator("[data-rx-cartao]").count(), 0)
        self.assertEqual(p.erros, [])

    def test_administrador_vendo_a_empresa_de_um_cliente_nao_ve_o_bloco(self):
        p = self.pagina()
        p.ctx.add_init_script("sessionStorage.setItem('vendas.empresa', 'emp-g')")
        pg = self.abrir_ficha(p)
        self.assertEqual(pg.locator("[data-rx-cartao]").count(), 0)
        self.assertEqual(p.erros, [])

    def test_sem_raiox_nao_aparece_nada(self):
        t.FICHA_EXTRA["dados"] = {k: v for k, v in (t.FICHA_EXTRA.get("dados") or {}).items() if k != "raiox"}
        p = self.pagina()
        pg = self.abrir_ficha(p)
        self.assertEqual(pg.locator("[data-rx-cartao]").count(), 0)
        self.assertEqual(p.erros, [])

    def test_cabe_na_ficha_no_celular(self):
        p = self.pagina(largura=390)
        pg = self.abrir_ficha(p)
        pg.wait_for_selector("#drawer [data-rx-cartao]")
        self.assertFalse(pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"))
        self.assertFalse(pg.evaluate("(() => { const d = document.querySelector('#drawer'); return d.scrollWidth > d.clientWidth + 1; })()"))
        for b in pg.locator("#drawer [data-rxc]").all():
            caixa = b.bounding_box()
            self.assertTrue(caixa["x"] >= 0 and caixa["x"] + caixa["width"] <= 390, caixa)
        self.assertEqual(p.erros, [])


if __name__ == "__main__":
    unittest.main()
