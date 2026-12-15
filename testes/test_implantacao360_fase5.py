"""Implantação de clientes na Central Nexo 360, Fase 5 (15/12/2026): Checklist (% pronto, responsável e prazo) e Estratégia.
Regras: o que o sistema já enxerga conta sozinho; o resto a equipe marca; etapa com prazo vencido aparece no Hoje;
a Estratégia não tem calendário próprio (abre o Marketing do cliente); aprovar pede quem aprovou e não publica nada.
Rodar (da pasta painel):  testes/.venv/Scripts/python.exe -m unittest testes.test_implantacao360_fase5 -v
"""
import pathlib
import re
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import test_implantacao360 as ti
import test_implantacao360_fase4 as f4

SQL5 = ti.SQL.with_name("20261215230000_nexo360_checklist_estrategia.sql")
A = ti.A


def setUpModule():
    ti.setUpModule()


def tearDownModule():
    ti.tearDownModule()


class Banco5(f4.Banco4):
    def auto(self, c):
        i, docs = self.imp.get(c) or {}, self.docs.get(c, [])
        cli = next(x for x in self.clientes if x["id"] == c)
        est = i.get("estrategia") or {}
        return {"cadastro": bool(i.get("cadastro", {}).get("razao_social") and i.get("cadastro", {}).get("cnpj")),
                "contrato": any(d["categoria"] == "contrato" for d in docs), "servicos": bool(cli["servicos"]),
                "questionario": (self.quest.get(c) or {}).get("status") == "respondido", "responsaveis": False, "acessos": False,
                "permissoes": False, "materiais": False, "site": False, "redes": False, "concorrentes": False, "diagnostico": False,
                "estrategia": est.get("status") in ("aprovada", "em_execucao"), "planejamento": False,
                "equipe": bool(i.get("responsavel")), "liberado": False}

    def lista(self):
        l = super().lista()
        for i in l:
            c = i["cliente_id"]
            i["checklist"], i["auto"] = self.imp[c].get("checklist") or {}, self.auto(c)
            i["estrategia_status"] = (self.imp[c].get("estrategia") or {}).get("status")
        return l

    def responder(self, nome, a):
        if nome == "nexo360_implantacao":
            status, corpo = super().responder(nome, a)
            corpo["auto"] = self.auto(a["p_cliente"])
            return status, corpo
        if nome == "nexo360_salvar_etapa":
            self.chamadas.append((nome, a))
            e = self.imp[a["p_cliente"]].setdefault("checklist", {}).setdefault(a["p_etapa"], {})
            d = a["p_dados"]
            if "feito" in d:
                e.update(feito=d["feito"], feito_por="teste@exemplo.com", feito_em="2026-12-15T17:00:00Z")
            for k in ("responsavel", "prazo"):
                if k in d:
                    e[k] = d[k] or None
            return 200, e
        if nome == "nexo360_salvar_estrategia":
            self.chamadas.append((nome, a))
            d, s = a["p_dados"], self.imp[a["p_cliente"]].setdefault("estrategia", {})
            if d.get("status") == "aprovada" and s.get("status") != "aprovada" and not (d.get("aprovou") or "").strip():
                return 400, {"code": "P0001", "message": "diga_quem_aprovou"}
            s.update({k: v for k, v in d.items() if v})
            return 200, s
        return super().responder(nome, a)


class Fase5(unittest.TestCase):
    def pagina(self, banco=None, largura=1280):
        return ti.Implantacao.pagina(self, banco or Banco5(), largura)

    ficha = ti.Implantacao.ficha

    @unittest.skipUnless(SQL5.exists(), "migração do banco fica no repositório do robô")
    def test_etapas_campos_e_situacoes_iguais_ao_banco(self):
        sql = SQL5.read_text(encoding="utf-8")
        js = (ti.APP / "checklist.js").read_text(encoding="utf-8")
        arr = lambda pad: re.findall(r"'(\w+)'", re.search(pad, sql, re.S).group(1))
        etapas_js = re.findall(r'^  \["(\w+)", "', js[js.index("const ETAPAS"):js.index("const EST_ST")], re.M)
        self.assertEqual(etapas_js, arr(r"etapas360\(\) returns text\[\].*?array\[(.*?)\];"))
        campos_js = re.findall(r'^  \["(\w+)", "', js[js.index("const EST_CAMPOS"):js.index("Object.assign(ERROS_IMP")], re.M)
        self.assertEqual(campos_js, arr(r"v_campos constant text\[\] := array\[(.*?)\];"))
        st_sql = re.findall(r'"(\w+)":"', re.search(r"v_st constant jsonb := '(\{[^']*\})';\nbegin\n  perform nexo.exigir_plataforma\(\);\n  select \* into i from nexo.implantacao360 where cliente_id = p_cliente for update;\n  if i.cliente_id is null then raise exception 'inicie_a_implantacao'; end if;\n  s :=", sql).group(1))
        self.assertEqual(re.findall(r"(\w+): \[", js[js.index("const EST_ST"):js.index("// [campo, rótulo")]), st_sql)
        auto = re.search(r"checklist_auto360\(p_cliente uuid\).*?jsonb_build_object\((.*?)\n  from", sql, re.S).group(1)
        self.assertEqual(re.findall(r"^\s+'(\w+)',", auto, re.M), etapas_js, "o sistema responde por todas as etapas")

    def test_checklist_conta_sozinho_marca_prazo_e_avisa_atraso(self):
        b = Banco5()
        b.docs[A] = [{"id": "d1", "categoria": "contrato", "titulo": "Contrato", "versao": 1, "enviado_por": "x", "enviado_em": "2026-12-15T10:00:00Z", "caminho": "a/b.pdf", "link": None, "tamanho": 10}]
        b.imp[A]["checklist"] = {"site": {"prazo": "2020-01-10", "responsavel": "Ana"}}
        p = self.pagina(b)
        pg = self.ficha(p, "checklist")
        pg.wait_for_selector("ol.etapas")
        self.assertTrue(pg.is_disabled('[data-etapa-feito="contrato"]') and pg.is_checked('[data-etapa-feito="contrato"]'), "contrato anexado conta sozinho")
        self.assertTrue(pg.is_checked('[data-etapa-feito="servicos"]'))
        self.assertIn("2 de 16 etapas prontas", pg.inner_text("main"))
        self.assertIn("13%", pg.inner_text(".pct"))
        self.assertIn("Atrasada desde 10/01/2020", pg.inner_text("main"))
        pg.check('[data-etapa-feito="diagnostico"]')
        pg.wait_for_selector("text=Etapa marcada.")
        self.assertEqual(b.args("nexo360_salvar_etapa")[-1], {"p_cliente": A, "p_etapa": "diagnostico", "p_dados": {"feito": True}})
        self.assertIn("3 de 16", pg.inner_text("main"))
        pg.click('[data-etapa="liberado"]')
        pg.fill("#janela [name=responsavel]", "Ricardo")
        pg.fill("#janela [name=prazo]", "2099-02-01")
        pg.click("#janela button.pri")
        pg.wait_for_selector("text=Etapa salva.")
        self.assertEqual(b.args("nexo360_salvar_etapa")[-1]["p_dados"], {"responsavel": "Ricardo", "prazo": "2099-02-01"})
        self.assertIn("Com Ricardo · Prazo 01/02/2099", pg.inner_text("main"))
        pg.click('.etapa:has([data-etapa-feito="questionario"]) button[data-aba="questionario"]')
        pg.wait_for_selector('.passos [aria-current="step"][data-aba="questionario"]')
        pg.goto(pg.url.split("#")[0] + "#/hoje")
        pg.reload()
        pg.wait_for_selector(".afazer")
        self.assertIn("Checklist atrasado: Oficina Teste", pg.inner_text("main"))
        pg.goto(pg.url.split("#")[0] + "#/implantacao")
        pg.wait_for_selector(".cli.imp")
        self.assertIn("19% do checklist (3 de 16)", pg.inner_text(".cli.imp"))
        self.assertEqual(p.erros, [])

    def test_estrategia_completa_aprova_com_nome_e_abre_o_marketing(self):
        b = Banco5()
        b.imp[A]["cadastro"] = {"objetivos": "Encher a agenda de revisões", "publico": "Donos de carro da cidade"}
        p = self.pagina(b)
        pg = self.ficha(p, "estrategia")
        pg.wait_for_selector('form[data-form="imp-estrategia"]')
        self.assertIn("Não existe um segundo calendário", pg.inner_text("main"))
        pg.click("[data-est-completar]")
        self.assertEqual(pg.input_value("[name=objetivo]"), "Encher a agenda de revisões")
        self.assertEqual(pg.input_value("[name=publico]"), "Donos de carro da cidade")
        pg.fill("[name=conteudo]", "Dicas de manutenção, bastidores e antes e depois")
        self.assertTrue(pg.is_hidden(".est-aprovou"))
        pg.select_option("[data-est-status]", "aprovada")
        self.assertTrue(pg.is_visible(".est-aprovou"))
        pg.fill("[name=aprovou]", "Dono, por WhatsApp")
        pg.click('form[data-form="imp-estrategia"] button.pri')
        pg.wait_for_selector("text=Estratégia salva.")
        d = b.args("nexo360_salvar_estrategia")[-1]["p_dados"]
        self.assertEqual((d["status"], d["aprovou"], d["objetivo"]), ("aprovada", "Dono, por WhatsApp", "Encher a agenda de revisões"))
        self.assertIn("Aprovada", pg.inner_text("main .selos"))
        pg.click('main button[data-aba="marketing"]')
        pg.wait_for_selector('.abas [aria-selected="true"][data-aba="marketing"]')
        self.assertEqual(p.erros, [])

    def test_celular_sem_estourar(self):
        p = self.pagina(largura=390)
        for aba in ("checklist", "estrategia"):
            pg = self.ficha(p, aba)
            pg.wait_for_selector("ol.etapas" if aba == "checklist" else 'form[data-form="imp-estrategia"]')
            self.assertLessEqual(pg.evaluate("document.documentElement.scrollWidth"), 392, aba)
        self.assertEqual(p.erros, [])


if __name__ == "__main__":
    unittest.main()
