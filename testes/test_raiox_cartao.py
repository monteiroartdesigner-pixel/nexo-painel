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

    def sem_raiox(self):
        t.FICHA_EXTRA["dados"] = {k: v for k, v in (t.FICHA_EXTRA.get("dados") or {}).items() if k != "raiox"}

    def google(self, p, resposta, salvar_status=200):
        """Busca no Google e função do banco de mentira; devolve a lista do que foi salvo."""
        salvos = []
        p.ctx.route("**/functions/v1/nexo360-raiox-auto", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(resposta)))
        def salvar(r):
            salvos.append(json.loads(r.request.post_data or "{}"))
            r.fulfill(status=salvar_status, content_type="application/json", body=json.dumps({"ok": True} if salvar_status == 200 else {"message": "Could not find the function"}))
        p.ctx.route("**/rest/v1/rpc/nexo_prospect_salvar_raiox", salvar)
        return salvos

    GOOGLE = {"marcas": {"g_aparece": "tem", "g_dados": "falta", "g_avaliacoes": "falta", "s_tem": "falta", "s_whats": "falta", "r_perfil": "tem"},
              "nota": "4,7", "avaliacoes": "12", "site": "", "instagram": "@clinicateste", "instaDeBusca": False,
              "google": {"estado": "achou", "nome": "Clínica Teste", "endereco": "Curitiba", "mapa": "https://www.google.com/maps/search/?api=1&query=Cl%C3%ADnica"},
              "siteVisto": {"estado": "nenhum", "url": "", "doGoogle": False}}

    def test_sem_raiox_mostra_o_botao_montar(self):
        self.sem_raiox()
        p = self.pagina()
        pg = self.abrir_ficha(p)
        bloco = pg.locator("#drawer [data-rx-cartao]")
        self.assertIn("Ainda não tem", bloco.inner_text())
        self.assertEqual(bloco.locator("[data-rxc-montar]").inner_text().strip(), "Montar raio-x")
        self.assertEqual(bloco.locator("[data-rxc]").count(), 0)
        self.assertEqual(p.erros, [])

    def test_montar_busca_no_google_e_guarda_o_raiox(self):
        self.sem_raiox()
        p = self.pagina()
        salvos = self.google(p, self.GOOGLE)
        pg = self.abrir_ficha(p)
        pg.click("#drawer [data-rxc-montar]")
        pg.wait_for_selector("#toast.on")
        self.assertIn("Raio-x montado", pg.inner_text("#toast"))
        self.assertEqual(len(salvos), 1)
        rx = salvos[0]["p_raiox"]
        self.assertEqual(salvos[0]["p_empresa"], "e1")
        self.assertEqual(rx["google"]["nota"], 4.7)
        self.assertEqual([x["t"] for x in rx["melhorar"]], ["Só 12 avaliações no Google", "Sem site no Google", "Endereço, horário ou telefone faltando"])
        self.assertEqual([x["t"] for x in rx["bom"]], ["Nota 4,7 no Google", "Tem Instagram da empresa"])
        for x in rx["melhorar"] + rx["bom"]:
            self.assertTrue(x["onde"].startswith("https://"), x)
            self.assertLessEqual(len(x["t"]), 46)
        for x in rx["melhorar"]:
            self.assertLessEqual(len(x["d"]), 60)
        self.assertEqual(p.erros, [])

    def test_sem_a_funcao_do_banco_mostra_a_imagem_mesmo_assim(self):
        self.sem_raiox()
        p = self.pagina()
        self.google(p, self.GOOGLE, salvar_status=404)
        pg = self.abrir_ficha(p)
        pg.click("#drawer [data-rxc-montar]")
        pg.wait_for_selector("#modal.on img")
        self.assertIn("não foi guardado", pg.inner_text("#toast"))

    def test_empresa_que_o_google_nao_acha_nao_vira_raiox(self):
        self.sem_raiox()
        p = self.pagina()
        salvos = self.google(p, {"marcas": {}, "nota": "", "avaliacoes": "", "google": {"estado": "nao_achou"}})
        pg = self.abrir_ficha(p)
        pg.click("#drawer [data-rxc-montar]")
        pg.wait_for_selector("#toast.on")
        self.assertIn("Não achei a empresa no Google", pg.inner_text("#toast"))
        self.assertEqual(salvos, [])

    def test_regras_de_montagem(self):
        p = self.pagina()
        pg = self.abrir_ficha(p)
        casos = pg.evaluate("""g => {
            const e = {nome: "X", cidade: "Toledo"};
            const base = (marcas, nota, aval, extra = {}) => rxMontarDoGoogle(e, {...g, marcas, nota, avaliacoes: aval, ...extra});
            return {
              nota_baixa: base({s_tem: "tem", g_dados: "tem"}, "3,2", "40").raiox.melhorar[0].t,
              so_rede: base({s_tem: "falta", r_perfil: "tem"}, "4,8", "80", {siteVisto: {estado: "so_rede", url: "https://www.facebook.com/x"}}).raiox.melhorar.map(x => x.t),
              tudo_certo: base({s_tem: "tem", g_dados: "tem", g_fotos: "tem", r_perfil: "tem"}, "4,8", "80").erro || "",
              sem_nota: base({s_tem: "falta"}, "", "0").raiox.google,
              muitas: base({s_tem: "falta", g_dados: "tem"}, "4,9", "1234").raiox.bom.map(x => x.t),
            };
        }""", self.GOOGLE)
        self.assertEqual(casos["nota_baixa"], "Nota 3,2 no Google")
        self.assertEqual(casos["so_rede"], ["O site do Google leva para rede social"])
        self.assertIn("tudo em dia", casos["tudo_certo"])
        self.assertIsNone(casos["sem_nota"])
        self.assertEqual(casos["muitas"], ["Nota 4,9 no Google", "1.234 avaliações no Google"])
        self.assertEqual(p.erros, [])

    def test_cabe_na_ficha_no_celular(self):
        p = self.pagina(largura=390)
        pg = self.abrir_ficha(p)
        pg.wait_for_selector("#drawer [data-rx-cartao]")
        anterior = None
        for _ in range(30):   # a gaveta entra deslizando da direita: mede depois que ela para
            agora = pg.eval_on_selector("#drawer", "d => Math.round(d.getBoundingClientRect().x)")
            if agora == anterior: break
            anterior = agora; pg.wait_for_timeout(100)
        self.assertFalse(pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"))
        self.assertFalse(pg.evaluate("(() => { const d = document.querySelector('#drawer'); return d.scrollWidth > d.clientWidth + 1; })()"))
        for b in pg.locator("#drawer [data-rxc]").all():
            caixa = b.bounding_box()
            self.assertTrue(caixa["x"] >= 0 and caixa["x"] + caixa["width"] <= 390, caixa)
        self.assertEqual(p.erros, [])


if __name__ == "__main__":
    unittest.main()


class HojeDaCentral(unittest.TestCase):
    """14/12/2026: o Hoje da Central mostra o Prospect (raio-x para enviar ou montar) e o Marketing da NEXO."""

    def pagina(self, prospect, casa):
        p = t.Pagina(master=True)
        self.addCleanup(p.fechar)
        resp = {"nexo360_painel": {"clientes": [], "pedidos": []}, "nexo360_posts": [], "nexo360_links": {},
                "nexo_conteudos": casa, "nexo_prospect_raiox_hoje": prospect}
        # o financeiro fica em outro endereço: responde vazio, como se não houvesse nada a receber
        p.ctx.route("https://financeiro.nexoprospect.com/**", lambda r: r.fulfill(status=200, content_type="application/json",
                    headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}, body="{}"))
        def devolve(corpo):
            return lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(corpo))
        for nome, corpo in resp.items():
            p.ctx.route(f"**/rest/v1/rpc/{nome}", devolve(corpo))
        return p

    PROSPECT = [{"id": "11111111-1111-4111-8111-111111111111", "nome": "Ótica Teste", "cidade": "Toledo", "whatsapp": "5500000000000", "instagram": "otica", "tem_raiox": True},
                {"id": "22222222-2222-4222-8222-222222222222", "nome": "Pizzaria Teste", "cidade": "Cascavel", "whatsapp": None, "instagram": "pizza", "tem_raiox": False}]

    def test_hoje_lista_o_prospect_e_o_marketing_da_nexo(self):
        p = self.pagina(self.PROSPECT, [{"id": "c1", "status": "revisar"}, {"id": "c2", "status": "revisar"}, {"id": "c3", "status": "publicado"}])
        pg = p.abrir("/central/#/hoje", 2500)
        pg.wait_for_selector(".afazer")
        texto = pg.inner_text("main")
        self.assertIn("Revisar o Marketing da NEXO", texto)
        self.assertIn("2 peças esperando você", texto)
        self.assertIn("Enviar o raio-x: Ótica Teste", texto)
        self.assertIn("Montar o raio-x: Pizzaria Teste", texto)
        self.assertIn("só Instagram", texto)
        links = pg.eval_on_selector_all("main a.btn", "l => l.map(a => a.getAttribute('href'))")
        self.assertIn("#/marketing/robo", links)
        self.assertIn("#/prospect/11111111-1111-4111-8111-111111111111", links)
        self.assertEqual(p.erros, [])

    def test_sem_nada_pendente_nao_inventa_linha(self):
        p = self.pagina([], [{"id": "c3", "status": "publicado"}])
        pg = p.abrir("/central/#/hoje", 2500)
        pg.wait_for_selector("main h1")
        texto = pg.inner_text("main")
        self.assertNotIn("raio-x:", texto)
        self.assertNotIn("Marketing da NEXO", texto)
        self.assertEqual(p.erros, [])

    def test_abrir_no_prospect_leva_a_ficha_do_contato(self):
        p = self.pagina(self.PROSPECT, [])
        pg = p.abrir("/central/#/hoje", 2500)
        pg.wait_for_selector(".afazer")
        pg.wait_for_selector("iframe[data-quadro=prospect][data-pronto]", state="attached")   # o Prospect já carregou escondido
        pg.click('a[href="#/prospect/11111111-1111-4111-8111-111111111111"]')
        pg.wait_for_selector("iframe[data-quadro=prospect]:not([hidden])")
        quadro = next(f for f in pg.frames if f.parent_frame and "/central/" not in f.url)
        for _ in range(50):   # o Prospect abre a ficha e limpa o pedido do endereço
            if quadro.url.endswith("#/crm"): break
            pg.wait_for_timeout(100)
        self.assertTrue(quadro.url.endswith("#/crm"), quadro.url)
        self.assertEqual(pg.locator("#quadros iframe").count(), 2)
        self.assertEqual(pg.evaluate("location.hash"), "#/prospect")


    def test_prospect_e_marketing_ja_ficam_carregando_escondidos(self):
        """15/12/2026: depois que o Hoje aparece, a Central já carrega o Prospect e o Marketing por trás, para o clique ser na hora."""
        p = self.pagina([], [])
        pg = p.abrir("/central/#/hoje", 2500)
        pg.wait_for_selector("iframe[data-quadro=marketing]", state="attached")
        quadros = pg.eval_on_selector_all("#quadros iframe", "l => l.map(f => [f.dataset.quadro, f.hidden])")
        self.assertEqual(sorted(quadros), [["marketing", True], ["prospect", True]])
        self.assertTrue(pg.eval_on_selector("#quadros", "c => c.hidden"))   # o Hoje continua na tela
        pg.click('a[href="#/prospect"]')
        pg.wait_for_selector("iframe[data-quadro=prospect]:not([hidden])")
        self.assertEqual(pg.locator("#quadros iframe").count(), 2)   # não abriu um terceiro

    def test_marketing_abre_dentro_da_central_sem_baldeacao(self):
        """15/12/2026, Ricardo: "quero que ele abra já dentro da plataforma 360", sem ir para o aplicativo do Marketing."""
        p = self.pagina([], [{"id": "c1", "status": "revisar"}])
        pg = p.abrir("/central/#/marketing/robo", 3000)
        pg.wait_for_selector("iframe[data-quadro=marketing]:not([hidden])")
        fr = None
        for _ in range(40):
            fr = next((f for f in pg.frames if "marketing.html" in f.url), None)
            if fr and fr.query_selector("#telaApp:not(.oculto)"): break
            pg.wait_for_timeout(150)
        self.assertIn("embutido=1", fr.url)
        self.assertEqual(fr.eval_on_selector(".lado", "e => getComputedStyle(e).display"), "none", "sem o menu do aplicativo")
        self.assertEqual(fr.inner_text("#tituloAba"), "Aprovar")
        self.assertIsNotNone(fr.query_selector(".cab #selAgente"), "a marca se escolhe no topo")
        self.assertIn("Peças do robô", pg.inner_text(".abas"))
        pg.select_option("[data-mkt-mais]", "agente")
        pg.wait_for_timeout(800)
        self.assertEqual(pg.evaluate("location.hash"), "#/marketing/app-agente")
        self.assertEqual(fr.inner_text("#tituloAba"), "Identidade")
        self.assertEqual(pg.locator("#quadros iframe").count(), 2, "trocou de tela sem abrir outro quadro")
        pg.evaluate("location.hash = '#/marketing/marcas'")   # link antigo continua levando às peças do robô
        pg.wait_for_timeout(800)
        self.assertEqual(fr.inner_text("#tituloAba"), "Aprovar")
        self.assertFalse(pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"))
        self.assertEqual(p.erros, [])


class FichaPeloLink(unittest.TestCase):
    def test_link_com_ficha_abre_a_ficha_e_limpa_o_endereco(self):
        p = t.Pagina(master=True)
        self.addCleanup(p.fechar)
        p.ctx.route("**/rest/v1/rpc/nexo_contexto", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(CTX_MASTER)))
        pg = p.abrir("/#/crm?ficha=e1", 1800)
        pg.wait_for_selector("#drawer.on [data-reg]")
        self.assertEqual(pg.evaluate("location.hash"), "#/crm")
        self.assertEqual(p.erros, [])
