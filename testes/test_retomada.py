"""Fila "Para retomar" e primeira mensagem sem link (17/12/2026, diagnóstico do funil do Prospect).
Roda com o Supabase falso de test_paineis (mesmo servidor local e mesmo navegador)."""
import datetime
import json
import urllib.parse
import unittest

import test_paineis as T
from test_paineis import Pagina, EMPRESAS_P, TAREFAS, LINKS, setUpModule, tearDownModule  # noqa: F401 (o módulo sobe o servidor)

AGORA = datetime.datetime.now(datetime.timezone.utc)


def dias(n):
    return (AGORA - datetime.timedelta(days=n)).isoformat()


def contato(**k):
    base = {"ult_saida": None, "ult_entrada": None, "saidas": 0, "ult_auto": None, "ult_abordagem": None, "abordagens": 0,
            "ult_retomada": None, "retomadas": 0}
    base.update(k)
    return base


MSG = "Olá, tudo bem? Aqui é da Oficina Alfa. Vi o perfil de vocês. Posso mostrar?"
PORT = "https://exemplo.com.br/portfolio"
FRASE = "Deixo aqui alguns sites que já fiz:"


def emp(i, nome, status, ct, **extra):
    return {"id": f"r{i}", "nome": nome, "status": status, "pontuacao": 70, "cidade": "Maringá", "estado": "PR", "pais": "BR",
            "segmento": "oficina", "whatsapp": "5544999990000", "contato": ct,
            "campanhas": [{"id": "c1", "nome": "Sites", "prioridade": "alta", "idioma": "pt", "mensagem_pt": MSG,
                           "link_id": "ln1", "link_origem": "ia", "link_chamada": FRASE}], **extra}


class Retomada(unittest.TestCase):
    def setUp(self):
        self.antes = list(EMPRESAS_P)
        LINKS.clear(); LINKS["lista"] = [{"id": "ln1", "nome": "Portfólio de sites", "url": PORT, "quando": None}]
        EMPRESAS_P[:] = [
            emp(1, "Sem Resposta 4 Dias", "abordado", contato(ult_saida=dias(4), saidas=1)),
            emp(2, "Sem Resposta 1 Dia", "abordado", contato(ult_saida=dias(1), saidas=1)),
            emp(3, "Dois Contatos 5 Dias", "abordado", contato(ult_saida=dias(5), saidas=2)),
            emp(4, "Pediu Valor", "respondeu", contato(ult_saida=dias(6), ult_entrada=dias(3), saidas=2)),
            emp(5, "Só Robô Respondeu", "respondeu", contato(ult_saida=dias(2.1), ult_entrada=dias(2), ult_auto=dias(2), saidas=1)),
            emp(6, "Tem Tarefa", "respondeu", contato(ult_saida=dias(6), ult_entrada=dias(3), saidas=2)),
            emp(7, "Três Contatos", "abordado", contato(ult_saida=dias(9), saidas=3)),
            emp(8, "Primeiro Contato", "qualificado", None),
            emp(9, "Robô Já Retomado", "respondeu", contato(ult_saida=dias(5), ult_entrada=dias(6), ult_auto=dias(6), saidas=1,
                                                          ult_retomada=dias(5), retomadas=1)),
        ]
        TAREFAS[:] = [{"id": "t1", "empresa": "r6", "empresa_nome": "Tem Tarefa", "titulo": "Ligar", "vence_em": "2099-01-01", "feita": False}]

    def tearDown(self):
        EMPRESAS_P[:] = self.antes; TAREFAS.clear(); LINKS.clear()

    def abrir(self, largura=1440):
        p = Pagina(largura=largura)
        p.ctx.route("https://wa.me/**", lambda r: r.fulfill(status=200, content_type="text/html", body="ok"))
        return p, p.abrir("/index.html#/enviar", 1800)

    def test_cada_um_no_proximo_passo_certo(self):
        for largura in (1440, 390):
            p, pg = self.abrir(largura)
            try:
                cartoes = pg.eval_on_selector_all(".rt-card", "cs => cs.map(c => [c.querySelector('h2').textContent, c.querySelector('.badge').textContent])")
                self.assertEqual(cartoes, [["Pediu Valor", "Interessado parado"], ["Só Robô Respondeu", "Só o robô respondeu"],
                                           ["Sem Resposta 4 Dias", "2º contato"], ["Dois Contatos 5 Dias", "Último contato"],
                                           ["Robô Já Retomado", "Último contato"]])
                self.assertEqual(pg.inner_text('#nav a[href="#/enviar"] .cnt'), "6", "5 para retomar + 1 primeiro contato")
                self.assertEqual([h.inner_text() for h in pg.query_selector_all('.fila-card[data-fila] h2')], ["Primeiro Contato"])
                sobra = pg.evaluate("() => [document.documentElement.scrollWidth - window.innerWidth, ...[...document.querySelectorAll('#main .card')].map(e => e.scrollWidth - e.clientWidth)]")
                self.assertLessEqual(max(sobra), 1, f"{largura}: {sobra}")
                if T.os.environ.get("NEXO_FOTOS"):
                    pg.screenshot(path=T.os.path.join(T.os.environ["NEXO_FOTOS"], f"retomada-{largura}.png"), full_page=True)
                self.assertEqual(p.erros, [])
            finally:
                p.fechar()

    def test_primeira_mensagem_sem_link_e_link_no_segundo_contato(self):
        p, pg = self.abrir()
        try:
            primeira = pg.inner_text('.fila-card[data-fila="r8"] .fila-msg').strip()
            self.assertNotIn(PORT, primeira, "a 1ª mensagem vai sem link")
            href = pg.get_attribute('.fila-card[data-fila="r8"] .fila-enviar', "href")
            self.assertNotIn(urllib.parse.quote(PORT, safe=""), href)
            segunda = pg.inner_text('[data-rt="r1"] .fila-msg')
            self.assertTrue(segunda.rstrip().endswith(FRASE + "\n" + PORT), segunda)
            interessado = pg.inner_text('[data-rt="r4"] .fila-msg')
            self.assertIn("Fica melhor", interessado)
            self.assertNotIn("disposição", interessado)
            self.assertNotIn(PORT, pg.inner_text('[data-rt="r5"] .fila-msg'), "para o robô, só a pergunta")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_sim_enviei_registra_a_retomada(self):
        p, pg = self.abrir()
        try:
            pg.click('[data-rt-abrir="r4"]'); pg.wait_for_timeout(900)
            self.assertIn("Enviou a mensagem?", pg.inner_text('[data-rt="r4"]'))
            pg.click('[data-rt-sim="r4"]'); pg.wait_for_timeout(900)
            reg = [a for n, a in p.args if n == "nexo_prospect_registrar"]
            self.assertEqual([(r["p_empresa"], r["p_tipo"], r["p_texto"]) for r in reg], [("r4", "nota", "Retomada: Proposta de horário")])
            tar = [a for n, a in p.args if n == "nexo_prospect_salvar_tarefa"]
            self.assertEqual([(t["p_empresa"], t["p_titulo"]) for t in tar], [("r4", "Confirmar o horário proposto")])
            pg.click('[data-rt-abrir="r1"]'); pg.wait_for_timeout(900)
            pg.click('[data-rt-sim="r1"]'); pg.wait_for_timeout(900)
            reg = [a for n, a in p.args if n == "nexo_prospect_registrar"][-1]
            self.assertEqual((reg["p_tipo"], reg["p_texto"]), ("abordagem", "Retomada: 2º contato"))
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_banco_sem_a_migracao_nao_quebra(self):
        for e in EMPRESAS_P:
            e.pop("contato", None)
        p, pg = self.abrir()
        try:
            self.assertEqual(pg.query_selector_all(".rt-card"), [])
            self.assertEqual(pg.text_content("#pcTit").strip(), "Primeiro contato 1")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()

    def test_mostra_dez_por_vez(self):
        EMPRESAS_P[:] = [emp(100 + i, f"Sem Resposta {i:02d}", "abordado", contato(ult_saida=dias(4 + i / 100), saidas=1)) for i in range(12)]
        p, pg = self.abrir(390)
        try:
            self.assertEqual(len(pg.query_selector_all(".rt-card")), 10)
            self.assertEqual(pg.inner_text(".rt-mais"), "Mostrando 10 de 12. Os outros 2 aparecem conforme você envia.")
            self.assertEqual(pg.inner_text('#nav a[href="#/enviar"] .cnt'), "12")
            self.assertEqual(p.erros, [])
        finally:
            p.fechar()


if __name__ == "__main__":
    unittest.main()
