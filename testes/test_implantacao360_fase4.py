"""Implantação de clientes na Central Nexo 360, Fase 4 (15/12/2026): Diagnóstico com fontes e Questionário pelo link.
Regras: cada informação diz de onde veio; sugestão nasce "a validar"; o cliente responde sem login, só pelo link dele;
as respostas completam o Cadastro só onde ele está vazio; nada é enviado ao cliente sozinho.
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_implantacao360_fase4 -v
"""
import pathlib
import re
import sys
import unittest
import urllib.parse

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_implantacao360 as ti
import test_implantacao360_fase3 as f3

SQL4 = ti.SQL.with_name("20261215200000_nexo360_diagnostico_questionario.sql")
A = ti.A
TOKEN = "ab" * 32


def setUpModule():
    ti.setUpModule()


def tearDownModule():
    ti.tearDownModule()


class Banco4(f3.Banco3):
    def __init__(self, **k):
        super().__init__(**k)
        self.diag = {A: []}
        self.quest = {}
        self.clientes[0]["entrada"] = {"raiox": {"em": "2026-12-10", "marcas": {"g_aparece": "tem", "g_avaliacoes": "falta", "s_tem": "falta"}}}

    def lista(self):
        l = super().lista()
        for i in l:
            g = self.diag.get(i["cliente_id"], [])
            i["diagnostico"], i["a_validar"] = len(g), sum(x["precisa_validar"] for x in g)
            q = self.quest.get(i["cliente_id"])
            i["questionario"] = {k: q.get(k) for k in ("status", "respondido_em", "revisado_em")} if q else None
        return l

    def responder(self, nome, a):
        if nome == "nexo360_implantacao":
            status, corpo = super().responder(nome, a)
            corpo["diagnostico"] = self.diag.get(a["p_cliente"], [])
            corpo["questionario"] = self.quest.get(a["p_cliente"])
            return status, corpo
        if nome.startswith(("nexo360_salvar_diagnostico", "nexo360_diagnostico_lote", "nexo360_excluir_diagnostico", "nexo360_questionario")):
            self.chamadas.append((nome, a))
        if nome == "nexo360_salvar_diagnostico":
            d = a["p_dados"]
            l = self.diag.setdefault(a["p_cliente"] or A, [])
            x = next((y for y in l if y["id"] == a["p_id"]), None)
            if x is None:
                x = {"id": f"g{len(self.chamadas)}", "autor": "teste@exemplo.com", "confiabilidade": "media", "precisa_validar": d.get("origem") == "sugestao" and "precisa_validar" not in d}
                l.append(x)
            x.update({k: v for k, v in d.items()})
            return 200, x
        if nome == "nexo360_diagnostico_lote":
            for e in a["p_itens"]:
                self.diag.setdefault(a["p_cliente"], []).append({"id": f"g{len(self.diag[a['p_cliente']])}x", "autor": "teste@exemplo.com", **e})
            return 200, {"incluidos": len(a["p_itens"])}
        if nome == "nexo360_questionario_link":
            q = self.quest.setdefault(a["p_cliente"], {"token": TOKEN, "status": "aberto", "respostas": {}, "respondido_em": None, "revisado_em": None})
            if a.get("p_novo"):
                q["token"] = "cd" * 32
            if a.get("p_reabrir"):
                q["status"] = "aberto"
            return 200, q
        if nome == "nexo360_questionario_revisado":
            self.quest[a["p_cliente"]]["revisado_em"] = "2026-12-15T16:00:00Z"
            return 200, {"ok": True}
        if nome == "nexo360_questionario":
            q = next((q for q in self.quest.values() if q["token"] == a["p_token"]), None)
            if not q:
                return 400, {"code": "P0001", "message": "link_nao_vale"}
            return 200, {"empresa": "Oficina Teste", "status": q["status"], "respostas": q["respostas"], "respondido_em": q["respondido_em"]}
        if nome == "nexo360_questionario_salvar":
            q = next(q for q in self.quest.values() if q["token"] == a["p_token"])
            if q["status"] != "aberto":
                return 400, {"code": "P0001", "message": "ja_enviado"}
            q["respostas"] = a["p_respostas"]
            if a["p_enviar"]:
                q["status"], q["respondido_em"] = "respondido", "2026-12-15T15:00:00Z"
            return 200, {"ok": True}
        return super().responder(nome, a)


class Fase4(unittest.TestCase):
    def pagina(self, banco=None, largura=1280):
        return ti.Implantacao.pagina(self, banco or Banco4(), largura)

    ficha = ti.Implantacao.ficha

    # ------------------------------------------------------------------ banco e tela falam a mesma língua
    @unittest.skipUnless(SQL4.exists(), "migração do banco fica no repositório do robô")
    def test_perguntas_e_listas_iguais_ao_banco_e_link_so_para_responder(self):
        sql = SQL4.read_text(encoding="utf-8")
        app = ti.APP
        perg_js = re.findall(r'\["(\w+)", "', (app / "perguntas.js").read_text(encoding="utf-8").split("const PERGUNTAS = ")[1])
        perg_js = [k for k in perg_js if k not in ("Sobre", "O", "Divulgação", "Aprovação")]
        perg_sql = re.findall(r"'(\w+)'", re.search(r"perguntas360\(\) returns text\[\].*?array\[(.*?)\];", sql, re.S).group(1))
        self.assertEqual(perg_js, perg_sql)
        js = (app / "diagnostico.js").read_text(encoding="utf-8")
        chk = lambda col: sorted(re.findall(r"'(\w+)'", re.search(col + r"\s+text not null(?: default '\w+')? check \(\w+ in \((.*?)\)\)", sql, re.S).group(1)))
        bloco = lambda ini: js[js.index(ini):js.index("};", js.index(ini))]
        self.assertEqual(sorted(re.findall(r"(\w+): ", bloco("const DIAG_AREA ="))), chk("area"))
        self.assertEqual(sorted(re.findall(r"(\w+): \[", bloco("const DIAG_ORIGEM ="))), chk("origem"))
        anon = re.search(r"grant execute on function ([^;]*?) to anon, authenticated;", sql, re.S).group(1)
        self.assertEqual(sorted(re.findall(r"public\.(\w+)\(", anon)), ["nexo360_questionario", "nexo360_questionario_salvar"],
                         "quem tem o link só lê e responde o próprio questionário")
        self.assertNotRegex(sql.lower(), r"\bsenha\b\s+text")

    # ------------------------------------------------------------------ Diagnóstico
    def test_diagnostico_traz_o_raiox_e_marca_o_que_falta_validar(self):
        p = self.pagina()
        pg = self.ficha(p, "diagnostico")
        pg.wait_for_selector("[data-diag-raiox]")
        self.assertIn("conferiu 3 pontos", pg.inner_text("main"))
        pg.click("[data-diag-raiox]")
        pg.wait_for_selector("h3.diag-area")
        itens = self.banco.args("nexo360_diagnostico_lote")[0]["p_itens"]
        self.assertEqual(len(itens), 3)
        self.assertTrue(all(i["origem"] == "verificado" and i["fonte"] == "Raio-x da Central" and i["data"] == "2026-12-10" for i in itens))
        self.assertIn("Poucas avaliações de clientes", pg.inner_text("main"))
        self.assertEqual(pg.locator("[data-diag-raiox]").count(), 0, "não traz de novo o que já está aqui")
        # sugestão nasce "falta validar"
        pg.click('[data-diag=""]')
        pg.select_option("#janela select[name=area]", "concorrencia")
        pg.select_option("#janela select[name=origem]", "sugestao")
        pg.fill("#janela textarea[name=informacao]", "O concorrente da esquina tem mais avaliações")
        pg.click("#janela button.pri")
        pg.wait_for_selector("main .selo:has-text('Falta validar')")
        self.assertIn("1 falta validar", pg.inner_text("main"))
        pg.click("[data-diag-validar]")
        pg.wait_for_selector("text=Marcado como validado.")
        self.assertNotIn("Falta validar", pg.inner_text("main .fin-lista"))
        self.assertEqual(p.erros, [])

    # ------------------------------------------------------------------ Questionário, lado da equipe
    def test_questionario_link_whatsapp_hoje_e_cadastro_sem_apagar(self):
        b = Banco4()
        b.imp[A]["cadastro"] = {"cnpj": "11.111.111/0001-11"}
        b.contatos[A] = [{"id": "c1", "cliente_id": A, "nome": "Maria Teste", "whatsapp": "5511900000000", "papeis": ["proprietario"]}]
        p = self.pagina(b)
        pg = self.ficha(p, "questionario")
        pg.wait_for_selector("[data-quest-criar]")
        pg.click("[data-quest-criar]")
        pg.wait_for_selector("[data-quest-link]")
        self.assertTrue(pg.input_value("[data-quest-link]").endswith("/central/questionario.html#" + TOKEN))
        zap = pg.get_attribute('a:has-text("Mandar no WhatsApp")', "href")
        self.assertIn("wa.me/5511900000000", zap)
        self.assertIn(TOKEN, urllib.parse.unquote(zap))
        self.assertIn("Oi, Maria!", urllib.parse.unquote(zap))
        # o cliente responde (direto no banco falso) e a Central mostra no Hoje
        b.quest[A].update(status="respondido", respondido_em="2026-12-15T15:00:00Z",
                          respostas={"razao_social": "Oficina Teste Ltda", "cnpj": "22.222.222/0001-22", "como_chegam": "Indicação"})
        pg.goto(pg.url.split("#")[0] + "#/hoje")
        pg.reload()
        pg.wait_for_selector(".afazer")
        self.assertIn("Questionário respondido: Oficina Teste", pg.inner_text("main"))
        pg.click('[data-imp-aba="questionario"]')
        pg.wait_for_selector("dl.quest")
        self.assertIn("Indicação", pg.inner_text("main"))
        self.assertIn("Diferente do que já está no Cadastro", pg.inner_text("main"))
        pg.click("[data-quest-cadastro]")
        pg.wait_for_selector("text=Respostas levadas ao Cadastro.")
        enviado = b.args("nexo360_salvar_implantacao")[-1]["p_dados"]["cadastro"]
        self.assertEqual(enviado, {"razao_social": "Oficina Teste Ltda"}, "só o campo vazio; o CNPJ que já estava não muda")
        self.assertTrue(b.args("nexo360_questionario_revisado"))
        self.assertEqual(p.erros, [])

    # ------------------------------------------------------------------ Questionário, lado do cliente (sem login)
    def test_cliente_responde_salva_depois_envia_e_link_errado_avisa(self):
        b = Banco4()
        b.quest[A] = {"token": TOKEN, "status": "aberto", "respostas": {"cnpj": "33"}, "respondido_em": None, "revisado_em": None}
        for largura in (1280, 390):
            b.quest[A].update(status="aberto", respostas={"cnpj": "33"})
            p = self.pagina(b, largura)
            pg = p.abrir("/central/questionario.html#" + TOKEN, 1200)
            pg.wait_for_selector("form#q")
            self.assertEqual(pg.input_value("[name=cnpj]"), "33", "rascunho volta")
            self.assertEqual(pg.locator("input[type=password]").count(), 0)
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), largura + 2)
            pg.fill("[name=produtos]", "Troca de óleo e revisão")
            pg.click("[data-salvar]")
            pg.wait_for_selector("text=Pode fechar e voltar pelo mesmo link")
            self.assertEqual(b.quest[A]["respostas"], {"cnpj": "33", "produtos": "Troca de óleo e revisão"})
            pg.click("form#q .btn.pri")
            pg.wait_for_selector(".enviado")
            self.assertEqual(b.quest[A]["status"], "respondido")
            self.assertIn("Troca de óleo e revisão", pg.inner_text(".lido"))
            self.assertEqual(p.erros, [])
            p.fechar()
        p = self.pagina(b)
        pg = p.abrir("/central/questionario.html#" + "ef" * 32, 1200)
        pg.wait_for_selector(".aviso-tela")
        self.assertIn("não vale mais", pg.inner_text(".aviso-tela"))
        pg = p.abrir("/central/questionario.html#abc", 800)
        pg.wait_for_selector(".aviso-tela")
        self.assertIn("Link incompleto", pg.inner_text(".aviso-tela"))


if __name__ == "__main__":
    unittest.main()
