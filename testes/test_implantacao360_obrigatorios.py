"""Implantação numa aba só, com os 12 pontos obrigatórios (16/12/2026). Pedido do Ricardo: "uma aba separada para o cliente
estar configurando, com pontos importantes que não pode ficar sem preencher".
Regras: a ficha tem uma aba Implantação com as 8 partes em passos; no topo, o que falta dos obrigatórios, cada um levando ao passo
certo; "Implantação concluída" e "Em atendimento" ficam bloqueados enquanto faltar algum (e o banco também recusa).
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_implantacao360_obrigatorios -v
"""
import pathlib
import re
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_implantacao360 as ti
import test_implantacao360_fase5 as f5

SQL6 = ti.SQL.with_name("20261216100000_nexo360_obrigatorios.sql")
A = ti.A
CHAVES = ["razao_social", "cnpj", "endereco", "contato_comercial", "aprova", "servicos", "inicio", "contrato", "responsavel", "acesso", "logotipo", "estrategia"]


def setUpModule():
    ti.setUpModule()


def tearDownModule():
    ti.tearDownModule()


class Banco6(f5.Banco5):
    def __init__(self, **k):
        super().__init__(**k)
        self.completo = False

    def faltam(self, c):
        return [] if self.completo else [k for k in CHAVES if k not in ("servicos", "inicio")]

    def lista(self):
        l = super().lista()
        for i in l:
            i["faltam"] = self.faltam(i["cliente_id"])
        return l

    def responder(self, nome, a):
        if nome == "nexo360_implantacao":
            status, corpo = super().responder(nome, a)
            corpo["faltam"] = self.faltam(a["p_cliente"])
            return status, corpo
        if nome == "nexo360_salvar_implantacao" and a["p_dados"].get("status") in ("concluida", "em_atendimento") and self.faltam(a["p_cliente"]):
            self.chamadas.append((nome, a))
            return 400, {"code": "P0001", "message": "faltam_obrigatorios: " + ",".join(self.faltam(a["p_cliente"]))}
        return super().responder(nome, a)


class Obrigatorios(unittest.TestCase):
    def pagina(self, banco=None, largura=1280):
        return ti.Implantacao.pagina(self, banco or Banco6(), largura)

    ficha = ti.Implantacao.ficha

    @unittest.skipUnless(SQL6.exists(), "migração do banco fica no repositório do robô")
    def test_obrigatorios_iguais_ao_banco(self):
        sql = SQL6.read_text(encoding="utf-8")
        js = (ti.APP / "obrigatorios.js").read_text(encoding="utf-8")
        corpo = re.search(r"faltam360\(p_cliente uuid\).*?array_remove\(array\[(.*?)\], null\)", sql, re.S).group(1)
        self.assertEqual(re.findall(r"then '(\w+)' end", corpo), CHAVES)
        self.assertEqual(re.findall(r'^  \["(\w+)", "', js[js.index("const OBRIG = "):js.index("const OBRIG_NOME")], re.M), CHAVES)
        self.assertIn("after insert or update of status on nexo.implantacao360", sql)

    def test_aba_unica_mostra_o_que_falta_e_trava_a_conclusao(self):
        p = self.pagina()
        pg = p.abrir(f"/central/#/cliente/{A}", 1500)
        abas = pg.evaluate("[...document.querySelectorAll('.abas [data-aba]')].map(b => b.dataset.aba)")
        self.assertEqual(abas, ["resumo", "implantacao", "raiox", "marketing", "financeiro", "historico"])
        pg.click('.abas [data-aba="implantacao"]')
        pg.wait_for_selector(".obrig.folha")
        self.assertIn("Obrigatórios: 2 de 12", pg.inner_text(".obrig.folha"))
        self.assertEqual(pg.get_attribute('.passos [aria-current="step"]', "data-aba"), "cadastro", "abre no primeiro passo que tem falta")
        self.assertEqual(pg.inner_text('.passos [data-aba="cadastro"] .falta'), "5")
        self.assertEqual(pg.locator(".imp-faixa").count(), 1, "a faixa de status aparece uma vez só")
        self.assertEqual(pg.locator(".obrig.falta:not(.folha)").count(), 5, "razão social, CNPJ, endereço, telefone e e-mail marcados")
        self.assertTrue(pg.is_disabled('.imp-faixa option[value="concluida"]'))
        self.assertTrue(pg.is_disabled('.imp-faixa option[value="em_atendimento"]'))
        pg.click('ul.faltam button:has-text("Logotipo nos arquivos")')
        pg.wait_for_selector('.passos [aria-current="step"][data-aba="arquivos"]')
        self.assertIn("Responsável na NEXO", pg.inner_text("ul.faltam"))
        # o banco também recusa (se alguém forçar a opção)
        pg.evaluate("""() => { const o = document.querySelector('.imp-faixa option[value="concluida"]'); o.disabled = false; o.selected = true; }""")
        pg.click(".imp-faixa button")
        pg.wait_for_selector("text=Ainda faltam pontos obrigatórios")
        p.erros = [e for e in p.erros if "400" not in e]
        self.assertEqual(p.erros, [])

    def test_tudo_preenchido_libera_e_card_mostra_o_que_falta(self):
        b = Banco6()
        p = self.pagina(b)
        pg = p.abrir("/central/#/implantacao", 1500)
        pg.wait_for_selector(".cli.imp")
        self.assertIn("Falta: Razão social, CNPJ", pg.inner_text(".cli.imp"))
        b.completo = True
        pg = self.ficha(p, "checklist")
        pg.wait_for_selector(".obrig.completo")
        self.assertIn("Tudo preenchido", pg.inner_text(".obrig.folha"))
        self.assertFalse(pg.is_disabled('.imp-faixa option[value="concluida"]'))
        self.assertEqual(p.erros, [])

    def test_celular_sem_estourar(self):
        p = self.pagina(largura=390)
        pg = self.ficha(p, "cadastro")
        pg.wait_for_selector(".obrig.folha")
        self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 392)
        self.assertEqual(p.erros, [])


if __name__ == "__main__":
    unittest.main()
