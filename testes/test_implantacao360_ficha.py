"""Link para o cliente preencher a implantação (16/12/2026). Pedido do Ricardo: "preciso de um link para o cliente preencher
a implementação e que fique integrado com o cadastro dele após salvo".
Regras: a equipe cria o link na aba Implantação (copiar / WhatsApp que ele mesmo envia); o cliente abre sem senha, preenche dados
da empresa, responsáveis, contas (nunca senha) e logotipo; cada "Salvar" já entra na ficha; "Terminei" só passa sem faltar obrigatório dele.
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_implantacao360_ficha -v
"""
import copy
import pathlib
import re
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_implantacao360 as ti
import test_implantacao360_obrigatorios as ob

SQL7 = ti.SQL.with_name("20261216120000_nexo360_ficha_cliente.sql")
A = ti.A
TOKEN = "ab" * 32
DO_CLIENTE = ["razao_social", "cnpj", "endereco", "contato_comercial", "aprova", "acesso", "logotipo"]


def setUpModule():
    ti.setUpModule()


def tearDownModule():
    ti.tearDownModule()


class Banco7(ob.Banco6):
    def __init__(self, **k):
        super().__init__(**k)
        self.ficha = {}
        self.f_cad = {}
        self.f_contatos = []
        self.f_acessos = []
        self.f_logo = False

    def faltam_cliente(self):
        f = []
        for k in ("razao_social", "cnpj", "endereco"):
            if not self.f_cad.get(k):
                f.append(k)
        if not (self.f_cad.get("telefone") or self.f_cad.get("email")):
            f.append("contato_comercial")
        if not any("aprova" in c["papeis"] and c["whatsapp"] for c in self.f_contatos):
            f.append("aprova")
        if not self.f_acessos:
            f.append("acesso")
        if not self.f_logo:
            f.append("logotipo")
        return f

    def responder(self, nome, a):
        if nome == "nexo360_implantacao":
            status, corpo = super().responder(nome, a)
            corpo["ficha"] = self.ficha.get(a["p_cliente"])
            return status, corpo
        if nome.startswith("nexo360_ficha"):
            self.chamadas.append((nome, a))
        if nome == "nexo360_ficha_link":
            f = self.ficha.setdefault(a["p_cliente"], {"token": TOKEN, "status": "aberta", "salvo_em": None, "enviado_em": None})
            if a.get("p_novo"):
                f["token"] = "cd" * 32
            return 200, f
        if nome == "nexo360_ficha":
            if not any(f["token"] == a["p_token"] for f in self.ficha.values()):
                return 400, {"code": "P0001", "message": "link_nao_vale"}
            f = self.ficha[A]
            return 200, {"empresa": "Oficina Teste", "status": f["status"], "cadastro": self.f_cad,
                         "contatos": [{"nome": c["nome"], "cargo": c.get("cargo"), "papeis": c["papeis"], "whatsapp": bool(c["whatsapp"])} for c in self.f_contatos],
                         "acessos": [{"plataforma": x["plataforma"], "usuario": x["usuario"]} for x in self.f_acessos],
                         "logotipo": self.f_logo, "faltam": self.faltam_cliente()}
        if nome == "nexo360_ficha_salvar":
            d = a["p_dados"]
            self.f_cad.update({k: v for k, v in d.get("cadastro", {}).items() if v})
            self.f_contatos += [c for c in d.get("contatos", []) if c["nome"]]
            self.f_acessos += d.get("acessos", [])
            self.f_logo = self.f_logo or bool(d.get("logotipo"))
            self.ficha[A]["salvo_em"] = "2026-12-16T13:00:00Z"
            if a["p_concluir"]:
                f = self.faltam_cliente()
                if f:
                    return 400, {"code": "P0001", "message": "faltam_obrigatorios: " + ",".join(f)}
                self.ficha[A]["status"] = "enviada"
            return 200, {"ok": True}
        return super().responder(nome, a)


class Ficha(unittest.TestCase):
    def pagina(self, banco=None, largura=1280):
        return ti.Implantacao.pagina(self, banco or Banco7(), largura)

    ficha = ti.Implantacao.ficha

    @unittest.skipUnless(SQL7.exists(), "migração do banco fica no repositório do robô")
    def test_campos_iguais_ao_banco_e_link_so_preenche(self):
        sql = SQL7.read_text(encoding="utf-8")
        js = (ti.APP / "ficha.js").read_text(encoding="utf-8")
        campos_sql = re.findall(r"'(\w+)'", re.search(r"campos constant text\[\] := array\[(.*?)\];", sql, re.S).group(1))
        campos_js = re.findall(r'^  \["(\w+)", "', js[js.index("const EMPRESA = "):js.index("const PAPEIS")], re.M)
        self.assertEqual(campos_js, campos_sql)
        sub = re.findall(r"'(\w+)'", re.search(r"where k in \((.*?)\);", sql, re.S).group(1))
        self.assertEqual(sub, DO_CLIENTE)
        self.assertEqual(sorted(re.findall(r"(\w+): \"", js[js.index("const FALTA = "):js.index("const ERROS")])), sorted(DO_CLIENTE))
        self.assertTrue(set(DO_CLIENTE) <= set(ob.CHAVES))
        plats_sql = re.findall(r"'(\w+)'", re.search(r"plats constant text\[\] := array\[(.*?)\];", sql, re.S).group(1))
        self.assertEqual(sorted(re.findall(r"(\w+): \"", js[js.index("const PLAT = "):js.index("const FALTA")])), sorted(plats_sql))
        anon = re.search(r"grant execute on function ([^;]*?) to anon, authenticated;", sql, re.S).group(1)
        self.assertEqual(sorted(re.findall(r"public\.(\w+)\(", anon)), ["nexo360_ficha", "nexo360_ficha_salvar"])
        self.assertNotRegex(sql.lower(), r"\bsenha\b\s+text")

    def test_equipe_cria_o_link_na_aba_implantacao(self):
        b = Banco7()
        p = self.pagina(b)
        pg = self.ficha(p, "cadastro")
        pg.wait_for_selector("[data-ficha-criar]")
        pg.click("[data-ficha-criar]")
        pg.wait_for_selector("[data-ficha-link]")
        self.assertTrue(pg.input_value("[data-ficha-link]").endswith("/central/ficha.html#" + TOKEN))
        self.assertIn("Esperando o cliente", pg.inner_text(".ficha-link"))
        self.assertEqual(p.erros, [])

    def test_cliente_preenche_salva_e_so_termina_completo(self):
        b = Banco7()
        b.ficha[A] = {"token": TOKEN, "status": "aberta", "salvo_em": None, "enviado_em": None}
        b.f_cad = {"razao_social": "Oficina Teste Ltda"}
        for largura in (1280, 390):
            b.ficha[A]["status"] = "aberta"
            b.f_cad, b.f_contatos, b.f_acessos, b.f_logo = {"razao_social": "Oficina Teste Ltda"}, [], [], False
            p = self.pagina(b, largura)
            pg = p.abrir("/central/ficha.html#" + TOKEN, 1200)
            pg.wait_for_selector("form#f")
            self.assertEqual(pg.input_value("[name=razao_social]"), "Oficina Teste Ltda", "o que já está no cadastro aparece")
            self.assertIn("Ainda faltam 6 itens", pg.inner_text(".faltando"))
            self.assertEqual(pg.locator("input[type=password]").count(), 0)
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), largura + 2)
            # senha no campo de usuário é barrada
            pg.select_option("#acessos [name=plataforma]", "instagram")
            pg.fill("#acessos [name=usuario]", "minha senha 123")
            pg.click("[data-salvar]")
            pg.wait_for_selector("text=Não escreva senha")
            pg.fill("#acessos [name=usuario]", "@oficinateste")
            pg.fill("[name=cnpj]", "12.345.678/0001-90")
            pg.fill("#pessoas [name=nome]", "Maria Souza")
            pg.fill("#pessoas [name=whatsapp]", "(45) 99999-1234")
            pg.check("#pessoas [name=papeis][value=aprova]")
            pg.click("[data-salvar]")
            pg.wait_for_selector("text=Já chegou na NEXO")
            ult = b.args("nexo360_ficha_salvar")[-1]
            self.assertFalse(ult["p_concluir"])
            self.assertEqual(ult["p_dados"]["contatos"][0]["papeis"], ["aprova"])
            self.assertIn("Maria Souza", pg.inner_text("ul.ja"), "quem foi salvo aparece como já cadastrado")
            # Terminei recusado: ainda falta endereço, contato e logotipo
            pg.click("form#f .btn.pri")
            pg.wait_for_selector("text=Para terminar, ainda falta")
            self.assertNotEqual(b.ficha[A]["status"], "enviada")
            pg.fill("[name=endereco]", "Rua das Flores, 100, Centro, Toledo")
            pg.fill("[name=telefone]", "4532520000")
            pg.fill("#e-logo", "https://drive.google.com/logo")
            pg.click("form#f .btn.pri")
            pg.wait_for_selector(".enviado")
            self.assertEqual(b.ficha[A]["status"], "enviada")
            p.erros = [e for e in p.erros if "400" not in e]
            self.assertEqual(p.erros, [])
            p.fechar()
        p = self.pagina(b)
        pg = p.abrir("/central/ficha.html#" + "ef" * 32, 1200)
        pg.wait_for_selector(".aviso-tela")
        self.assertIn("não vale mais", pg.inner_text(".aviso-tela"))


if __name__ == "__main__":
    unittest.main()
