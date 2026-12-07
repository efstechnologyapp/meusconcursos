// ---------- Resultado de cada fase ----------
// Nos detalhes do concurso, cada fase tem o botão "Informar resultado desta fase", que abre uma janela só com os
// campos de resultado. No cartão da tela inicial, a fase que aguarda resultado ganha selos: o resultado, a
// comparação com a nota mínima do edital, o corte de classificação (quando dá para saber) e o próximo passo.

const FONTES_RES = { preliminar: "Gabarito preliminar (prévia)", definitivo: "Gabarito definitivo", oficial: "Resultado oficial" };
const fmtNum = v => String(v).replace(".", ",");

// aproveitamento (%) da fase, quando há acertos e total de questões; senão, nota sobre a escala do critério
function aproveitamento(f) {
  const tot = f.objetivas && +f.objetivas.total;
  if (f.acertos !== "" && f.acertos != null && tot) return Math.round(+f.acertos / tot * 1000) / 10;
  const esc = String(f.criterio || "").match(/de (\d+) pontos/);
  if (f.nota !== "" && f.nota != null && esc) return Math.round(parseFloat(String(f.nota).replace(",", ".")) / +esc[1] * 1000) / 10;
  return null;
}
// nota mínima em % lida do resumo do critério ("Nota mínima: 70 de 100 pontos (70%)", "Nota mínima: 60% do total…")
function minimoPct(f) {
  const m = String(f.criterio || "").match(/Nota mínima:[^\n(]*?(?:\((\d+(?:,\d+)?)%\)|(\d+(?:,\d+)?)%)/);
  return m ? parseFloat((m[1] || m[2]).replace(",", ".")) : null;
}
// último colocado que segue para a fase seguinte, quando o edital permite calcular
function corteDaFase(x, f) {
  const c = String(f.criterio || "");
  const vezes = c.match(/até (\d+) vezes o número de vagas/);
  const ampla = x.vagas && parseInt(x.vagas.ampla || x.vagas.total, 10);
  if (vezes && ampla) return +vezes[1] * ampla;
  const um = c.match(/só seguem os (\d[\d.]*) mais bem classificados(?!, conforme)/);
  return um ? parseInt(um[1].replace(/\./g, ""), 10) : null;
}
function textoResultado(f) {
  const temAc = f.acertos !== "" && f.acertos != null, temNota = f.nota !== "" && f.nota != null;
  if (!temAc && !temNota) return "";
  const pct = aproveitamento(f);
  const val = temAc ? `${f.acertos} acertos${f.objetivas && f.objetivas.total ? ` de ${f.objetivas.total}` : ""}` : `nota ${f.nota}`;
  return val + (pct !== null ? ` (${fmtNum(pct)}%)` : "") + (temAc && temNota ? ` · nota ${f.nota}` : "");
}

// selos do cartão para a fase que aguarda resultado
function selosResultado(x, o) {
  if (!o) return "";
  const f = o.f, n = o.i + 1;
  const txt = textoResultado(f);
  if (!txt) return `<span class="chip">Fase ${n}: informe o resultado</span>`;
  const pct = aproveitamento(f), min = minimoPct(f), prev = f.fonte === "preliminar";
  const temAc = f.acertos !== "" && f.acertos != null;
  let h = `<span class="chip res">${n}ª fase: ${esc(temAc ? `${f.acertos} acertos${pct !== null ? ` (${fmtNum(pct)}%)` : ""}` : `nota ${f.nota}`)}${prev ? " · prévia" : ""}</span>`;
  if (min !== null && pct !== null) {
    if (pct >= min) h += `<span class="chip ok">✓ atinge a nota mínima (${fmtNum(min)}%)</span>`;
    else {
      const tot = f.objetivas && +f.objetivas.total;
      const falta = temAc && tot ? Math.ceil((min - pct) / 100 * tot - 1e-9) : null;
      h += `<span class="chip warn">abaixo da nota mínima${falta ? `: faltam ${falta} acerto${falta > 1 ? "s" : ""}` : ""}</span>`;
    }
  }
  const pos = parseInt(String(f.classificacao || ""), 10), corte = corteDaFase(x, f);
  if (pos && corte) h += pos <= corte ? `<span class="chip ok">✓ dentro do corte (até ${corte}º)</span>` : `<span class="chip warn">fora do corte (até ${corte}º)</span>`;
  const prox = prev ? "aguardando gabarito definitivo"
    : f.classificacao ? `classificação: ${f.classificacao}`
    : f.fonte === "oficial" ? "aguardando classificação" : "aguardando classificação e nota de corte";
  h += `<span class="chip">${esc(prox)}</span>`;
  return h;
}

// linha "Resultado" e botão de cada fase, nos detalhes do concurso
function htmlResultadoFase(f, i) {
  const t = textoResultado(f);
  const fonte = f.fonte === "preliminar" ? " · prévia pelo gabarito preliminar" : f.fonte === "definitivo" ? " · pelo gabarito definitivo" : "";
  return `${t ? `<div class="note"><b>Resultado:</b> ${esc(t)}${f.classificacao ? ` · classificação ${esc(f.classificacao)}` : ""}<i>${esc(fonte)}</i></div>` : ""}
    <div><button type="button" class="fase-res-bt" data-resfase="${i}">📝 ${t ? "Atualizar" : "Informar"} resultado desta fase ›</button></div>`;
}

// ---------- janela de resultado da fase ----------
let resAtual = null;
function abrirResultadoFase(id, i) {
  const x = itens.find(z => z.id === id); if (!x) return;
  const f = x.fases[i]; if (!f) return;
  resAtual = { id, i, arquivo: null };
  const tot = f.objetivas && f.objetivas.total;
  const crit = typeof htmlCriterio === "function" ? htmlCriterio({ criterio: String(f.criterio || "").split("\n").filter(l => /^Nota mínima/.test(l)).join("\n") }) : "";
  $("resConteudo").innerHTML = `
    <div class="dlg-head"><div style="flex:1;min-width:0"><h2>${esc(f.nome || "Fase " + (i + 1))}</h2><p class="sub">${esc(x.nome)}${f.data ? " · prova em " + esc(fmtCurta(f.data)) : ""}</p></div><button type="button" class="close" data-close aria-label="Fechar">×</button></div>
    ${crit}
    <div class="res-dois">
      <label>Situação<select id="rsSit">${SITUACOES.map(s => `<option${s === (f.situacao || "Aguardando") ? " selected" : ""}>${s}</option>`).join("")}</select></label>
      <label>Fonte do resultado<select id="rsFonte">${Object.entries(FONTES_RES).map(([k, v]) => `<option value="${k}"${k === (f.fonte || "preliminar") ? " selected" : ""}>${v}</option>`).join("")}</select></label>
    </div>
    <div class="res-dois">
      ${temObjetiva(f) ? `<label>Acertos${tot ? ` (de ${esc(tot)})` : ""}<input id="rsAc" type="number" min="0" inputmode="numeric" value="${esc(f.acertos ?? "")}"></label>` : ""}
      <label>Nota<input id="rsNota" inputmode="decimal" value="${esc(f.nota ?? "")}"></label>
    </div>
    <p class="note" id="rsPct"></p>
    <label>Classificação<input id="rsClass" value="${esc(f.classificacao || "")}" placeholder="ex.: 180º"></label>
    <div class="res-anexo">
      <button type="button" class="fase-res-bt" id="rsAnexar">📎 Juntar resultado (PDF)</button>
      <input type="file" accept="application/pdf,.pdf" id="rsArq" hidden>
      <span class="note" id="rsStatus">${f.resultado_arquivo ? "Juntado: " + esc(f.resultado_arquivo.nome) : "O app procura seu nº de inscrição e preenche nota e classificação."}</span>
    </div>
    <label>Observações<textarea id="rsObs" rows="2" placeholder="ex.: recursos nas questões 43 e 79">${esc(f.obs || "")}</textarea></label>
    <div class="actions"><button type="button" class="primary" id="rsSalvar">Salvar</button></div>`;
  const atualizaPct = () => {
    const g = { ...f, acertos: $("rsAc") ? $("rsAc").value : "", nota: $("rsNota").value };
    const p = aproveitamento(g), m = minimoPct(f);
    $("rsPct").innerHTML = p === null ? "" : `Aproveitamento: <b>${fmtNum(p)}%</b>` + (m === null ? "" : p >= m ? ` · atinge a nota mínima (${fmtNum(m)}%)` : ` · abaixo da nota mínima (${fmtNum(m)}%)`);
  };
  ["rsAc", "rsNota"].forEach(k => { if ($(k)) $(k).oninput = atualizaPct; });
  atualizaPct();
  $("rsAnexar").onclick = () => $("rsArq").click();
  $("rsArq").onchange = () => lerResultadoDaFase(x, f);
  $("rsSalvar").onclick = () => salvarResultadoFase();
  $("dlgVer").open && $("dlgVer").close();
  $("dlgRes").showModal();
}
async function lerResultadoDaFase(x, f) {
  const inp = $("rsArq"), arquivo = inp.files[0]; inp.value = ""; if (!arquivo) return;
  resAtual.arquivo = arquivo;
  const st = $("rsStatus"); st.textContent = "Procurando você no resultado…";
  try {
    const texto = await textoDoPdf(arquivo, 500);
    const lista = lerListaDoCandidato(texto, { nome: (usuarioAtual && usuarioAtual.nome) || "", inscricao: x.inscricao || "" }, x.tipo);
    if (!lista.encontrado) { st.textContent = "Não encontrei seu nome nem seu nº de inscrição nesse resultado. Se for a lista de aprovados, você não consta nela; confira o PDF."; return; }
    $("rsSit").value = "Aprovado"; $("rsFonte").value = "oficial";
    if (lista.nota) { $("rsNota").value = lista.nota; if (f.pontosQuestao && $("rsAc")) $("rsAc").value = Math.round(parseFloat(lista.nota.replace(",", ".")) / f.pontosQuestao); }
    if (lista.classificacao) $("rsClass").value = `${lista.classificacao}º${lista.lista ? " – " + lista.lista : ""}${lista.totalLista ? " (de " + lista.totalLista + ")" : ""}`;
    resAtual.linha = (lista.linha || "").slice(0, 200);
    ["rsSit", "rsFonte", "rsNota", "rsAc", "rsClass"].forEach(k => $(k) && $(k).classList.add("auto"));
    $("rsAc") && $("rsAc").oninput && $("rsAc").oninput();
    st.textContent = `Encontrei você: “${resAtual.linha}”. Confira e clique em Salvar.`;
  } catch (err) {
    st.textContent = err && err.message === "sem-internet" ? "Para ler o PDF é preciso internet na primeira vez." : "Não consegui abrir esse PDF.";
  }
}
function salvarResultadoFase() {
  const { id, i, arquivo, linha } = resAtual || {};
  const x = itens.find(z => z.id === id); if (!x || !x.fases[i]) return;
  const f = x.fases[i];
  f.situacao = $("rsSit").value; f.fonte = $("rsFonte").value;
  if ($("rsAc")) f.acertos = $("rsAc").value === "" ? "" : +$("rsAc").value;
  f.nota = $("rsNota").value.trim(); f.classificacao = $("rsClass").value.trim(); f.obs = $("rsObs").value;
  if (linha) f.resultado_linha = linha;
  if (arquivo) { arq("gravar", `${id}:res:${f.uid}`, arquivo).catch(() => {}); f.resultado_arquivo = { nome: arquivo.name }; }
  x.atualizado = new Date().toISOString();
  salvar(); render();
  $("dlgRes").close();
  abrirVer(id);
  toast("Resultado da fase salvo.");
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-resfase]");
  if (b && b.closest("#verConteudo")) abrirResultadoFase($("verConteudo").dataset.id, +b.dataset.resfase);
});
