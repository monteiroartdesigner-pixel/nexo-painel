"""Implantação de clientes na Central Nexo 360, Fase 3 (15/12/2026): abas Acessos e Arquivos.
Regra do Ricardo: senha de cliente não entra no NEXO; o acesso guarda só onde está e quem tem.
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_implantacao360_fase3 -v
"""
import pathlib
import re
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_implantacao360 as ti

SQL3 = ti.SQL.with_name("20261215180000_nexo360_acessos_arquivos.sql")
A = ti.A


def setUpModule():
    ti.setUpModule()


def tearDownModule():
    ti.tearDownModule()


class Banco3(ti.Banco):
    def __init__(self, **k):
        super().__init__(**k)
        self.acessos = {A: []}

    def lista(self):
        l = super().lista()
        for i in l:
            ac = self.acessos.get(i["cliente_id"], [])
            i["acessos"] = len(ac)
            i["acessos_pendentes"] = sum(a["status"] in ("pendente", "solicitado", "com_problema") for a in ac)
        return l

    def responder(self, nome, a):
        if nome == "nexo360_implantacao":
            self.chamadas.append((nome, a))
            c = a["p_cliente"]
            return 200, {"implantacao": self.imp.get(c), "contatos": self.contatos.get(c, []), "documentos": self.docs.get(c, []),
                         "acessos": self.acessos.get(c, []), "historico": self.hist.get(c, [])}
        if nome == "nexo360_salvar_acesso":
            self.chamadas.append((nome, a))
            d = a["p_dados"]
            if any(re.search(r"(senha|password|pass|pin)\s*[:=]", d.get(k) or "", re.I) for k in ("nome", "endereco", "usuario", "responsavel", "observacao")):
                return 400, {"code": "P0001", "message": "nao_guarde_senha"}
            l = self.acessos.setdefault(a["p_cliente"] or A, [])
            x = next((y for y in l if y["id"] == a["p_id"]), None)
            if x is None:
                x = {"id": f"ac{len(self.chamadas)}", "cliente_id": a["p_cliente"]}
                l.append(x)
            x.update({k: (v or None) for k, v in d.items()})
            return 200, x
        if nome == "nexo360_excluir_acesso":
            self.chamadas.append((nome, a))
            for l in self.acessos.values():
                l[:] = [y for y in l if y["id"] != a["p_id"]]
            return 200, {"ok": True}
        if nome == "nexo360_versoes":
            self.chamadas.append((nome, a))
            return 200, [{"id": "d2", "versao": 2, "titulo": "Logotipo", "caminho": A + "/2-logo.png", "link": None, "tamanho": 2048,
                          "enviado_por": "teste@exemplo.com", "enviado_em": "2026-12-15T14:00:00Z"},
                         {"id": "d1", "versao": 1, "titulo": "Logotipo", "caminho": A + "/1-logo.png", "link": None, "tamanho": 1024,
                          "enviado_por": "outra@exemplo.com", "enviado_em": "2026-12-10T14:00:00Z"}]
        return super().responder(nome, a)


DOCS = [{"id": "d2", "categoria": "marca", "titulo": "Logotipo", "caminho": A + "/2-logo.png", "link": None, "tamanho": 2048, "versao": 2,
         "enviado_por": "teste@exemplo.com", "enviado_em": "2026-12-15T14:00:00Z"},
        {"id": "d3", "categoria": "foto", "titulo": "Fachada da oficina", "caminho": None, "link": "https://drive.google.com/x", "tamanho": None, "versao": 1,
         "enviado_por": "teste@exemplo.com", "enviado_em": "2026-12-15T14:05:00Z"},
        {"id": "d4", "categoria": "contrato", "titulo": "Contrato assinado", "caminho": A + "/c.pdf", "link": None, "tamanho": 90000, "versao": 1,
         "enviado_por": "teste@exemplo.com", "enviado_em": "2026-12-15T14:06:00Z"}]


class Fase3(unittest.TestCase):
    # Usa a mesma montagem da Fase 2 sem herdar os testes dela (senão rodariam duas vezes).
    def pagina(self, banco=None, largura=1280):
        return ti.Implantacao.pagina(self, banco or Banco3(), largura)

    ficha = ti.Implantacao.ficha

    # ------------------------------------------------------------------ banco e tela falam a mesma língua
    @unittest.skipUnless(SQL3.exists(), "migração do banco fica no repositório do robô")
    def test_listas_da_tela_sao_as_do_banco_e_nao_ha_senha(self):
        sql = SQL3.read_text(encoding="utf-8")
        js = (ti.APP / "implantacao.js").read_text(encoding="utf-8")
        chk = lambda col: re.findall(r"'(\w+)'", re.search(col + r"\s+text not null(?: default '\w+')? check \(\w+ in \((.*?)\)\)", sql, re.S).group(1))
        bloco = lambda ini, fim: js[js.index(ini):js.index(fim, js.index(ini))]
        self.assertEqual(sorted(re.findall(r"(\w+): \"", bloco("const PLAT =", "};"))), sorted(chk("plataforma")))
        self.assertEqual(sorted(re.findall(r"(\w+): \"", bloco("const PERM =", "};"))), sorted(chk("permissao")))
        self.assertEqual(sorted(re.findall(r"(\w+): \[\"", bloco("const AC_ST =", "};"))), sorted(chk("status")))
        cat_sql = re.findall(r"'(\w+)'", re.search(r"documentos360_categoria_check\s+check \(categoria in \((.*?)\)\)", sql, re.S).group(1))
        self.assertEqual(sorted(re.findall(r"(\w+): \"", bloco("const DOC_CAT =", "};"))), sorted(cat_sql))
        tabela = re.search(r"create table if not exists nexo.acessos360 \((.*?)\n\);", sql, re.S).group(1)
        self.assertNotRegex(tabela.lower(), r"senha|password|token", "acesso não tem campo de senha")
        self.assertIn("nexo.auditoria", sql)

    # ------------------------------------------------------------------ Acessos
    def test_acessos_sem_senha_com_sugestoes_e_alerta_no_hoje(self):
        p = self.pagina()
        pg = self.ficha(p, "acessos")
        pg.wait_for_selector(".aviso-senha")
        self.assertIn("Senha não fica no NEXO", pg.inner_text(".aviso-senha"))
        self.assertIn("+ Instagram", pg.inner_text(".sugestoes"))
        pg.click('.sugestoes [data-plataforma="instagram"]')
        pg.wait_for_selector("#janela[open] form[data-form=imp-acesso]")
        self.assertEqual(pg.input_value("#janela select[name=plataforma]"), "instagram")
        self.assertEqual(pg.locator("#janela input[type=password]").count(), 0, "não existe campo de senha")
        pg.fill("#janela input[name=endereco]", "@oficinateste")
        pg.fill("#janela textarea[name=observacao]", "senha: 123456")
        pg.click("#janela button.pri")
        pg.wait_for_selector(".toast, .aviso", timeout=5000)
        self.assertIn("Senha não fica no NEXO", pg.inner_text("body"))
        self.assertEqual(self.banco.acessos[A], [], "não gravou a senha")
        pg.fill("#janela textarea[name=observacao]", "Pedir convite de administrador no Meta Business")
        pg.select_option("#janela select[name=status]", "solicitado")
        pg.fill("#janela input[name=cofre]", "https://cofre.exemplo.com/item/1")
        pg.click("#janela button.pri")
        pg.wait_for_selector(".fin-lista li[data-busca]")
        texto = pg.inner_text("main")
        self.assertIn("Solicitado ao cliente", texto)
        self.assertIn("@oficinateste", texto)
        self.assertEqual(pg.get_attribute('a:has-text("Abrir no gerenciador")', "href"), "https://cofre.exemplo.com/item/1")
        self.assertNotIn("+ Instagram", pg.inner_text(".sugestoes"))
        # Hoje avisa o acesso esperando e leva direto para a aba
        pg.click('a[href="#/hoje"]')
        pg.wait_for_selector(".afazer")
        self.assertIn("Acessos: Oficina Teste", pg.inner_text("main"))
        pg.click('[data-imp-aba="acessos"]')
        pg.wait_for_selector(".aviso-senha")
        # editar para liberado e retirar
        pg.click("[data-imp-acesso]:has-text('Editar')")
        pg.select_option("#janela select[name=status]", "liberado")
        pg.click("#janela button.pri")
        pg.wait_for_selector(".fin-lista .selo.ok")
        self.assertEqual(len(self.banco.acessos[A]), 1, "editou o mesmo acesso, não criou outro")
        pg.click("[data-imp-tirar-acesso]")
        pg.wait_for_selector("text=Nenhum acesso cadastrado ainda.")
        self.assertEqual([e for e in p.erros if "status of 400" not in e], [], "só a recusa da senha, que é de propósito")

    # ------------------------------------------------------------------ Arquivos
    def test_arquivos_por_pasta_busca_versoes_e_contrato_so_com_o_contrato(self):
        b = Banco3()
        b.docs[A] = [dict(d) for d in DOCS]
        p = self.pagina(b)
        pg = self.ficha(p, "arquivos")
        pg.wait_for_selector("details.pasta")
        pastas = pg.locator("details.pasta[open] summary").all_inner_texts()
        self.assertTrue(any(x.startswith("Logotipo e marca") for x in pastas))
        self.assertTrue(any(x.startswith("Fotos") for x in pastas))
        self.assertTrue(any(x.startswith("Contratos e propostas") for x in pastas))
        pg.fill("[data-imp-busca]", "fachada")
        self.assertTrue(pg.is_visible("text=Fachada da oficina"))
        self.assertFalse(pg.is_visible(".passo details.pasta >> text=Logotipo"))
        pg.fill("[data-imp-busca]", "nada disso")
        self.assertTrue(pg.is_visible("[data-imp-nada]"))
        pg.fill("[data-imp-busca]", "")
        # versões: lista a atual e a antiga, e a antiga abre por link temporário
        pg.click("[data-imp-versoes]")
        pg.wait_for_selector("#janela[open] [data-imp-abrir-versao]")
        self.assertIn("Versão 1", pg.inner_text("#janela"))
        with pg.context.expect_page():
            pg.click('#janela [data-imp-abrir-versao="d1"]')
        for _ in range(30):
            if b.assinados:
                break
            pg.wait_for_timeout(100)
        self.assertTrue(any("1-logo.png" in u for u in b.assinados), "abriu a versão antiga, pela pasta privada")
        pg.keyboard.press("Escape")
        # anexar na pasta Fotos pelo link do Drive
        pg.select_option(".imp-doc select[name=categoria]", "foto")
        pg.fill(".imp-doc input[name=titulo]", "Equipe na frente da loja")
        pg.fill(".imp-doc input[name=link]", "https://drive.google.com/y")
        pg.click(".imp-doc button.pri")
        pg.wait_for_selector("text=Equipe na frente da loja")
        self.assertEqual(b.args("nexo360_registrar_documento")[-1]["p_dados"]["categoria"], "foto")
        # a aba Contrato mostra só os documentos do contrato
        pg.click('.passos [data-aba="contrato"]')
        pg.wait_for_selector("text=Ver todos os arquivos")
        main = pg.inner_text("main")
        self.assertIn("Contrato assinado", main)
        self.assertNotIn("Fachada da oficina", main)
        self.assertEqual(p.erros, [])

    def test_cabe_no_celular_fase3(self):
        b = Banco3()
        b.docs[A] = [dict(d) for d in DOCS]
        b.acessos[A] = [{"id": "x1", "cliente_id": A, "plataforma": "meta_business", "nome": None, "endereco": "https://business.facebook.com/um-endereco-bem-comprido-para-testar",
                         "usuario": "contato@exemplo.com", "responsavel": "O dono", "permissao": "convite_oficial", "status": "liberado",
                         "validado_em": "2026-12-15", "cofre": None, "observacao": None}]
        p = self.pagina(b, largura=390)
        for aba in ("acessos", "arquivos"):
            pg = self.ficha(p, aba)
            pg.wait_for_selector(".aviso-senha" if aba == "acessos" else "details.pasta")
            largura = pg.evaluate("document.documentElement.scrollWidth")
            self.assertLessEqual(largura, 392, f"aba {aba} estoura a largura")
        self.assertEqual(p.erros, [])


if __name__ == "__main__":
    unittest.main()
