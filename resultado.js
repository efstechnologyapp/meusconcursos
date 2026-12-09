// ---------- Resultado de cada fase ----------
// Nos detalhes do concurso, cada fase tem o botão "Informar resultado desta fase", que abre uma janela só com os
// campos de resultado. No cartão da tela inicial, a fase que aguarda resultado ganha selos: o resultado, a
// comparação com a nota mínima do edital, o corte de classificação (quando dá para saber) e o próximo passo.

const FONTES_RES = { ia: "Correção pela IA (Gemini)", preliminar: "Gabarito preliminar (prévia)", definitivo: "Gabarito definitivo", oficial: "Resultado oficial" };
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
  const pct = aproveitamento(f), min = minimoPct(f), prev = f.fonte === "preliminar", ia = f.fonte === "ia";
  const temAc = f.acertos !== "" && f.acertos != null;
  let h = `<span class="chip res">${n}ª fase: ${esc(temAc ? `${f.acertos} acertos${pct !== null ? ` (${fmtNum(pct)}%)` : ""}` : `nota ${f.nota}`)}${prev ? (f.gab ? " · gabarito preliminar" : " · prévia") : ia ? " · Gemini" : ""}</span>`;
  if (min !== null && pct !== null) {
    if (pct >= min) h += `<span class="chip ok">✓ atinge a nota mínima (${fmtNum(min)}%)</span>`;
    else {
      const tot = f.objetivas && +f.objetivas.total;
      const falta = temAc && tot ? Math.ceil((min - pct) / 100 * tot - 1e-9) : null;
      h += `<span class="chip warn">abaixo da nota mínima${falta ? `: falta${falta > 1 ? "m" : ""} ${falta} acerto${falta > 1 ? "s" : ""}` : ""}</span>`;
    }
  }
  const pos = parseInt(String(f.classificacao || ""), 10), corte = corteDaFase(x, f);
  if (pos && corte) h += pos <= corte ? `<span class="chip ok">✓ dentro do corte (até ${corte}º)</span>` : `<span class="chip warn">fora do corte (até ${corte}º)</span>`;
  const rec = !ia && f.gab ? (f.gab.recurso || []).length : 0;
  if (rec) h += `<span class="chip warn">${rec} ${rec > 1 ? "questões" : "questão"} com recurso sugerido</span>`;
  const conf = ia && f.ia ? (f.ia.conferir || []).length : 0;
  if (conf) h += `<span class="chip warn">${conf} ${conf > 1 ? "questões" : "questão"} para conferir</span>`;
  const prox = ia ? "aguardando gabarito preliminar" : prev ? "aguardando gabarito definitivo"
    : f.classificacao ? `classificação: ${f.classificacao}`
    : f.fonte === "oficial" ? "aguardando classificação" : "aguardando classificação e nota de corte";
  h += `<span class="chip">${esc(prox)} (${n}ª fase)</span>`;
  return h;
}

// linha "Resultado" e botão de cada fase, nos detalhes do concurso
function htmlResultadoFase(f, i) {
  const t = textoResultado(f);
  const fonte = f.fonte === "ia" ? " · estimativa do Gemini" : f.fonte === "preliminar" ? " · prévia pelo gabarito preliminar" : f.fonte === "definitivo" ? " · pelo gabarito definitivo" : "";
  return `${t ? `<div class="note"><b>Resultado:</b> ${esc(t)}${f.classificacao ? ` · classificação ${esc(f.classificacao)}` : ""}<i>${esc(fonte)}</i></div>` : ""}
    <div class="res-bts">${f.ia ? `<button type="button" class="fase-res-bt" data-iaver="${i}">📄 Ver correção${f.gab ? "" : " da IA"}</button>` : ""}<button type="button" class="fase-res-bt" data-resfase="${i}">📝 ${t ? "Atualizar" : "Informar"} resultado desta fase ›</button></div>`;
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
    <div class="dlg-head"><div style="flex:1;min-width:0"><h2>${esc(f.nome || "Fase " + (i + 1))}</h2><p class="sub">${esc(x.nome)}${f.data ? " · prova em " + esc(fmtCurta(f.data)) : ""}</p></div><button type="button" class="close min-ic" id="rsMinIc" hidden aria-label="Minimizar" title="Minimizar: a correção continua">–</button><button type="button" class="close" data-close aria-label="Fechar">×</button></div>
    ${crit}
    <div class="res-dois">
      <label>Situação<select id="rsSit">${SITUACOES.map(s => `<option value="${s}"${s === (f.situacao || "Aguardando") ? " selected" : ""}>${s === "Aguardando" && f.data && diasAte(f.data) < 0 ? "Prova feita, aguardando resultado" : s}</option>`).join("")}</select></label>
      <label>Fonte do resultado<select id="rsFonte">${Object.entries(FONTES_RES).map(([k, v]) => `<option value="${k}"${k === (f.fonte || (temObjetiva(f) && !textoResultado(f) ? "ia" : "preliminar")) ? " selected" : ""}>${v}</option>`).join("")}</select></label>
    </div>
    <div id="rsIA"></div>
    <div class="res-dois">
      ${temObjetiva(f) ? `<label>Acertos${tot ? ` (de ${esc(tot)})` : ""}<input id="rsAc" type="number" min="0" inputmode="numeric" value="${esc(f.acertos ?? "")}"></label>` : ""}
      <label>Nota<input id="rsNota" inputmode="decimal" value="${esc(f.nota ?? "")}"></label>
    </div>
    <p class="note" id="rsPct"></p>
    <label>Classificação<input id="rsClass" value="${esc(f.classificacao || "")}" placeholder="ex.: 180º"></label>
    <label>Observações<textarea id="rsObs" rows="2" placeholder="ex.: recursos nas questões 43 e 79">${esc(f.obs || "")}</textarea></label>
    <p class="note" id="rsAvisoIA" hidden style="font-size:12px">Em amarelo: preenchido pela correção da IA. Confira e toque em Salvar.</p>
    <div class="actions"><button type="button" class="primary" id="rsSalvar">Salvar</button></div>`;
  const atualizaPct = () => {
    const g = { ...f, acertos: $("rsAc") ? $("rsAc").value : "", nota: $("rsNota").value };
    const p = aproveitamento(g), m = minimoPct(f);
    $("rsPct").innerHTML = p === null ? "" : `Aproveitamento: <b>${fmtNum(p)}%</b>` + (m === null ? "" : p >= m ? ` · atinge a nota mínima (${fmtNum(m)}%)` : ` · abaixo da nota mínima (${fmtNum(m)}%)`);
  };
  ["rsAc", "rsNota"].forEach(k => { if ($(k)) $(k).oninput = atualizaPct; });
  resAtual.ia = f.ia || null; resAtual.gab = f.gab || null; resAtual.x = x; resAtual.f = f; resAtual.docs = [];
  $("rsFonte").onchange = desenharBlocoIA; desenharBlocoIA();
  atualizaPct();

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
  if (resAtual.ia) f.ia = resAtual.ia;
  // só apaga a tarefa (e as fotos) se ela já terminou: correção rodando ou interrompida nunca se perde ao salvar
  const jbS = lerJob(id, f.uid), rodandoAqui = iaJob && iaJob.id === id && iaJob.uid === f.uid && iaJob.estado === "rodando";
  if (f.fonte === "ia" && f.ia && !rodandoAqui && (!jbS || jbS.estado === "pronto")) apagarJob(id, f.uid);
  if (resAtual.gab) f.gab = resAtual.gab;
  if (arquivo) { arq("gravar", `${id}:res:${f.uid}`, arquivo).catch(() => {}); f.resultado_arquivo = { nome: arquivo.name }; }
  x.atualizado = new Date().toISOString();
  salvar(); render();
  $("dlgRes").close();
  abrirVer(id);
  toast("Resultado da fase salvo.");
}
document.addEventListener("click", e => {
  const v = e.target.closest("[data-iaver]");
  if (v && v.closest("#verConteudo")) { const x = itens.find(z => z.id === $("verConteudo").dataset.id), f = x && x.fases[+v.dataset.iaver]; if (f && f.ia) verCorrecaoIA(x, f, f.ia, false, f.gab || null); return; }
  const b = e.target.closest("[data-resfase]");
  if (b && b.closest("#verConteudo")) abrirResultadoFase($("verConteudo").dataset.id, +b.dataset.resfase);
});

// ---------- correção pela IA (Gemini) ----------
// Fotos ou PDF do caderno e da folha de respostas. O Gemini resolve cada questão (lei e jurisprudência do STF/STJ),
// lê as marcações do candidato e o app compara e calcula a nota. Fotos vão em lotes de 5 (com 1 de sobreposição, para
// questões que começam numa página e terminam na outra); PDF vai inteiro, pedindo 25 questões por vez.
function desenharBlocoIA() {
  const box = $("rsIA"); if (!box || !resAtual) return;
  if ($("rsFonte").value !== "ia") { box.innerHTML = htmlBlocoGabarito(); ligarBlocoGabarito(); return; }
  const n = resAtual.docs.length, x = resAtual.x, f = resAtual.f, jb = iaJob && iaJob.id === x.id && iaJob.uid === f.uid ? iaJob : null;
  if (jb && jb.estado === "rodando") {
    const p = textoProgressoIA();
    box.innerHTML = `<div class="ia-linha"><button type="button" class="mini-bt" disabled>📎 Caderno e rascunho do gabarito <span class="cont">${jb.nDocs}</span></button></div>
      <p class="note" id="rsIAst" style="margin:4px 0 0;font-size:12px">Corrigindo… ${esc(p.txt)}${jb.msg ? " · " + esc(jb.msg) : ""}</p>
      <p class="note" style="margin:2px 0 0;font-size:12px">Cada parte corrigida fica salva na hora. Se o app fechar ou a internet cair, abra a fase e toque em “Continuar”.</p>`;
    const mi = $("rsMinIc"); if (mi) { mi.hidden = false; mi.onclick = minimizarIA; }
    return;
  }
  if ($("rsMinIc")) $("rsMinIc").hidden = true;
  const salvo = lerJob(x.id, f.uid);
  if (salvo && salvo.estado === "pronto" && salvo.ia && !resAtual.refazer) resAtual.ia = salvo.ia; // a correção nova vale mais que a salva antes
  if (salvo && salvo.lotes && salvo.feitos.length < salvo.lotes && !resAtual.refazer) {
    box.innerHTML = `<div class="ia-ok"><div><b>Correção interrompida</b> <span class="note">· ${salvo.feitos.length} de ${salvo.lotes} partes já corrigidas e salvas</span></div>
      ${jb && jb.msg ? `<p class="note" style="margin:0;font-size:12px">${esc(jb.msg)}</p>` : ""}
      <div class="ia-linha"><button type="button" class="mini-ia" id="rsIAcont">▶ Continuar de onde parou</button><button type="button" class="mini-bt" id="rsIArecom">Recomeçar</button></div></div>`;
    $("rsIAcont").onclick = () => corrigirComIA(true);
    $("rsIArecom").onclick = () => { apagarJob(x.id, f.uid); if (iaJob && iaJob.id === x.id && iaJob.uid === f.uid) { iaJob = null; desenharSeloIA(); } desenharBlocoIA(); };
    return;
  }
  const rem = andamentoRemoto(f);
  if (rem && rem.estado !== "pronto" && !resAtual.refazer) {
    const quando = rem.min < 1 ? "agora há pouco" : `há ${rem.min} min`;
    box.innerHTML = `<div class="ia-ok"><div><b>${rem.onde === "celular" ? "📱" : "💻"} Correção ${rem.estado === "erro" ? "parada" : "em andamento"} no ${esc(rem.onde)}</b> <span class="note">· ${rem.feitos} de ${rem.n || "?"} partes · atualizado ${quando}</span></div>
      ${rem.srv ? `<p class="note" style="margin:0;font-size:12px">A correção roda no servidor: dá para acompanhar e usar o resultado também aqui.</p><div class="ia-linha"><button type="button" class="mini-bt" id="rsIAadotar">▶ Acompanhar neste aparelho</button></div>` : `<p class="note" style="margin:0;font-size:12px">${rem.estado === "erro" ? `Abra esta fase no ${esc(rem.onde)} e toque em “Continuar de onde parou”: as fotos e as partes já corrigidas estão lá.` : `As fotos e a correção ficam no ${esc(rem.onde)}. Quando terminar e você salvar lá, o resultado aparece aqui sozinho.`}</p>`}</div>`;
    if ($("rsIAadotar")) $("rsIAadotar").onclick = () => adotarCorrecaoServidor(x, f, rem);
    return;
  }
  if (rem && rem.estado === "pronto" && !resAtual.refazer) {
    box.innerHTML = `<div class="ia-ok"><div><b>${rem.onde === "celular" ? "📱" : "💻"} Correção pronta no ${esc(rem.onde)}</b></div><p class="note" style="margin:0;font-size:12px">${rem.srv ? "A correção foi feita no servidor: dá para abrir o resultado aqui." : `Abra esta fase no ${esc(rem.onde)} para conferir e salvar o resultado; depois ele aparece aqui.`}</p>${rem.srv ? `<div class="ia-linha"><button type="button" class="mini-bt" id="rsIAadotar">📄 Abrir o resultado aqui</button></div>` : ""}</div>`;
    if ($("rsIAadotar")) $("rsIAadotar").onclick = () => adotarCorrecaoServidor(x, f, rem);
    return;
  }
  const ia = resAtual.ia;
  if (ia && !resAtual.refazer) {
    const conf = (ia.conferir || []).length, m = minimoPct(resAtual.f), pct = ia.total ? Math.round(ia.acertos / ia.total * 1000) / 10 : null;
    box.innerHTML = `<div class="ia-ok"><div><b>✓ Corrigido pelo Gemini</b> <span class="note">· ${esc(new Date(ia.quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))} · ${ia.acertos} de ${ia.total}</span></div>
      <div>${m !== null && pct !== null ? (pct >= m ? `<span class="chip ok">✓ atinge a nota mínima (${fmtNum(m)}%)</span>` : `<span class="chip warn">abaixo da nota mínima (${fmtNum(m)}%)</span>`) : ""}${conf ? ` <span class="chip warn">${conf} para conferir</span>` : ""}</div>
      <div class="ia-linha"><button type="button" class="mini-bt" id="rsIAver">📄 Ver correção</button><button type="button" class="mini-bt" id="rsIAgab">📎 Gabarito da banca</button><button type="button" class="mini-bt" id="rsIArefazer">↻ Corrigir de novo</button></div></div>`;
    $("rsIAver").onclick = () => verCorrecaoIA(resAtual.x, resAtual.f, resAtual.ia, true);
    $("rsIArefazer").onclick = () => { resAtual.refazer = true; resAtual.ia = null; apagarJob(resAtual.x.id, resAtual.f.uid); desenharBlocoIA(); };
    $("rsIAgab").onclick = () => { $("rsFonte").value = "preliminar"; desenharBlocoIA(); $("rsGab").click(); };
    return;
  }
  box.innerHTML = `<div class="ia-linha"><button type="button" class="mini-bt" id="rsDocsBt">📎 Caderno e rascunho do gabarito${n ? ` <span class="cont">${n}</span>` : ""}</button><input type="file" id="rsDocs" accept="image/*,application/pdf" multiple hidden>
      <button type="button" class="mini-ia${n ? "" : " vazio"}" id="rsIAcorrigir">✨ Corrigir com o Gemini</button></div>
    ${f.repoProva ? `<p class="repo-ok">📚 O caderno desta prova já está no repositório (“${esc(f.repoProva.nome)}”). Para corrigir, junte só se quiser trocar as fotos.</p>` : `<div class="ia-repo"><input type="checkbox" id="rsRepo" ${resAtual.repo === false ? "" : "checked"}><span><b>📚 Guardar o caderno no repositório de provas</b><br><span class="note">O app junta as fotos num PDF e envia como “${esc(nomeRepoProva(x, f))}”. O gabarito vai depois, quando você juntar o da banca.</span></span></div>`}
    <p class="note" id="rsIAst" style="margin:4px 0 0;font-size:12px">${jb && jb.estado === "erro" && jb.msg ? esc(jb.msg) : n ? `${n} arquivo${n > 1 ? "s" : ""} pronto${n > 1 ? "s" : ""} · toque em “Corrigir com o Gemini” (leva de 5 a 8 minutos).` : resAtual.refazer ? "Para corrigir de novo, junte outra vez as fotos (ou o PDF) do caderno: as da correção anterior foram apagadas quando você salvou o resultado." : "Primeiro, junte as fotos (ou o PDF) do caderno com as suas marcações em “Caderno e rascunho do gabarito”; depois toque em “Corrigir com o Gemini”."}</p>`;
  $("rsDocsBt").onclick = () => $("rsDocs").click();
  if ($("rsRepo")) $("rsRepo").onchange = () => { resAtual.repo = $("rsRepo").checked; };
  $("rsDocs").onchange = () => { resAtual.docs.push(...$("rsDocs").files); desenharBlocoIA(); };
  // sem arquivos, o botão explica o que fazer e já abre a escolha das fotos
  $("rsIAcorrigir").onclick = () => { if (!resAtual.docs.length) { $("rsIAst").innerHTML = "<b>Faltam as fotos.</b> Escolha as fotos (ou o PDF) do caderno com as suas marcações e toque de novo em “Corrigir com o Gemini”."; $("rsDocs").click(); return; } corrigirComIA(false); };
}
// ---------- correção pela IA como tarefa: continua minimizada e retoma depois de qualquer falha ----------
// Cada parte corrigida é gravada na hora (localStorage) e as fotos ficam guardadas no aparelho (IndexedDB).
// Se o app fechar, a internet cair ou o servidor falhar, "Continuar" manda só as partes que faltam.
let iaJob = null;
const chaveJob = (id, uid) => `mc-iajob:${(usuarioAtual && usuarioAtual.email) || ""}:${id}:${uid}`;
function lerJob(id, uid) { try { return JSON.parse(localStorage.getItem(chaveJob(id, uid)) || "null"); } catch (e) { return null; } }
function gravarJob(jb) { try { const { t0, sessao, ...resto } = jb; localStorage.setItem(chaveJob(jb.id, jb.uid), JSON.stringify(resto)); } catch (e) {} try { publicarAndamento(jb); } catch (e) {} }
// ---------- andamento visível nos outros aparelhos (vai junto com o concurso na sincronização) ----------
// Só o resumo (parte X de Y, situação e hora); fotos e respostas ficam no aparelho que está corrigindo.
const ID_APARELHO = (() => { try { let a = localStorage.getItem("mc-aparelho-id"); if (!a) { a = Math.random().toString(36).slice(2, 10); localStorage.setItem("mc-aparelho-id", a); } return a; } catch (e) { return "x"; } })();
const NOME_APARELHO = /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent) ? "celular" : "computador";
function faseDoJob(id, uid) { const x = itens.find(z => z.id === id); const f = x && (x.fases || []).find(z => z.uid === uid); return f ? { x, f } : null; }
function publicarAndamento(jb) {
  const a = faseDoJob(jb.id, jb.uid); if (!a) return;
  const estado = jb.estado === "pronto" || jb.estado === "erro" ? jb.estado : "rodando";
  const n = (jb.lotes || 0), feitos = (jb.feitos || []).length, ant = a.f.iaAnd;
  const srv = jb.servidor ? { id: jb.servidor.id, nMain: jb.servidor.nMain, nMarc: jb.servidor.nMarc, total: jb.total } : null;
  if (ant && ant.aparelho === ID_APARELHO && ant.estado === estado && ant.feitos === feitos && ant.n === n && !!ant.srv === !!srv) return;
  a.f.iaAnd = { aparelho: ID_APARELHO, onde: NOME_APARELHO, estado, feitos, n, quando: new Date().toISOString(), ...(srv ? { srv } : {}) };
  a.x.atualizado = new Date().toISOString(); salvar();
}
function limparAndamento(id, uid) {
  const a = faseDoJob(id, uid); if (!a || !a.f.iaAnd || a.f.iaAnd.aparelho !== ID_APARELHO) return;
  delete a.f.iaAnd; a.x.atualizado = new Date().toISOString(); salvar();
}
// correção feita em outro aparelho (a parada há mais de 10 min sem notícia conta como interrompida)
function andamentoRemoto(f) {
  const r = f && f.iaAnd; if (!r || r.aparelho === ID_APARELHO) return null;
  const velho = Date.now() - new Date(r.quando).getTime() > 10 * 60000;
  return Object.assign({}, r, { estado: r.estado === "rodando" && velho && !r.srv ? "erro" : r.estado, min: Math.max(0, Math.round((Date.now() - new Date(r.quando).getTime()) / 60000)) });
}
function primeiroRemoto() {
  for (const x of (typeof itens !== "undefined" ? itens : [])) for (const [i, f] of (x.fases || []).entries()) { const r = andamentoRemoto(f); if (r) return { x, i, f, r }; }
  return null;
}
function apagarJob(id, uid) {
  const jb = lerJob(id, uid); try { localStorage.removeItem(chaveJob(id, uid)); } catch (e) {}
  try { limparAndamento(id, uid); } catch (e) {}
  if (jb) for (let k = 0; k < (jb.nDocs || 0); k++) arq("apagar", `${id}:iadoc:${uid}:${k}`).catch(() => {});
  if (iaJob && iaJob.id === id && iaJob.uid === uid && iaJob.estado !== "rodando") { iaJob = null; desenharSeloIA(); }
}
// segunda leitura: só as marcações do candidato, para conferir a primeira
function instrLeitura() {
  return `Os arquivos são fotos do CADERNO DE QUESTÕES de uma prova objetiva com marcações feitas à mão pelo candidato e/ou do RASCUNHO DO GABARITO. NÃO resolva as questões. Só ${REGRA_MARC}
Responda só em JSON: {"marcacoes":{"<número>":{"letra":"A".."E" ou "?","certeza":"alta"|"baixa","obs":string}}}`;
}
const REGRA_MARC = 'leia, com muita atenção, a letra que o candidato escolheu em cada questão que aparece nas fotos (marcação no caderno ou letra anotada no rascunho do gabarito; se os dois existirem, vale o rascunho do gabarito). Quando houver DUAS alternativas marcadas e uma delas estiver indicada com seta, círculo, "ok", visto ou outro destaque, essa indicada é a escolhida. Use "?" quando não der para saber qual foi a escolhida. Certeza "alta" só quando a marca é nítida e inequívoca; "baixa" quando a marca é fraca, fica entre duas letras, há rasura, seta, duas marcas ou a foto não está nítida naquele ponto. Em "obs", explique a dúvida em poucas palavras (ex.: "marca entre B e C").';
function instrIA(x) {
  return `Você é professor especialista em concursos para ${x.cargo || "carreiras jurídicas"}${x.banca ? ` (banca ${x.banca})` : ""}. Os arquivos são páginas do CADERNO DE QUESTÕES de uma prova objetiva de múltipla escolha, com as marcações feitas à mão pelo candidato no próprio caderno, e/ou o RASCUNHO DO GABARITO (papel em que o candidato anotou as letras que passou para a folha de respostas).
TAREFA 1: para cada questão cujo enunciado e alternativas aparecem COMPLETOS nestes arquivos{FAIXA}, resolva-a você mesmo, sem olhar a marcação do candidato, com base na lei e na jurisprudência mais recente do STF e do STJ. Informe a letra correta, a matéria, a confiança ("alta", "media" ou "baixa": baixa quando depender de fatos muito recentes, lei muito nova ou houver duas alternativas defensáveis) e um fundamento curto (até 120 caracteres, citando artigo, súmula ou tema quando houver).
TAREFA 2: leia a letra que o candidato escolheu em cada questão (marcação no caderno ou letra anotada no rascunho do gabarito; se os dois existirem, vale o rascunho do gabarito). Quando houver DUAS alternativas marcadas e uma delas estiver indicada com seta, círculo, "ok", visto ou outro destaque, essa indicada é a escolhida. Use "?" só quando não der para saber qual foi a escolhida (duas marcas sem indicação, rasura ou ilegível). Para cada leitura, diga a certeza: "alta" só quando a marca é nítida e inequívoca; "baixa" quando a marca é fraca, fica entre duas letras, há rasura, seta, duas marcas ou a foto não está nítida naquele ponto. Em "obs", explique em poucas palavras a dúvida (ex.: "marca entre B e C").
Seja direto: não escreva o raciocínio, só o JSON.
Responda só em JSON: {"questoes":[{"n":número,"materia":string,"gabarito":"A"|"B"|"C"|"D"|"E","confianca":"alta"|"media"|"baixa","fundamento":string}],"marcacoes":{"<número>":{"letra":"A".."E" ou "?","certeza":"alta"|"baixa","obs":string}}}`;
}
// lotes na mesma ordem sempre (para retomar): PDF em faixas de 10 questões; fotos de 3 em 3 com 1 de sobreposição
async function montarLotes(docs, total) {
  const pdfs = docs.filter(d => /pdf/i.test(d.type) || /\.pdf$/i.test(d.name)), fotos = docs.filter(d => !pdfs.includes(d));
  const partesFotos = await Promise.all(fotos.map(fotoLeve)), partesPdf = await Promise.all(pdfs.map(fotoParaParte));
  const lotes = [];
  if (partesPdf.length) { const faixas = Math.ceil((total || 100) / 10); for (let k = 0; k < faixas; k++) lotes.push({ partes: partesPdf, faixa: ` (APENAS as questões ${k * 10 + 1} a ${(k + 1) * 10})` }); }
  for (let k = 0; k < partesFotos.length; k += 2) lotes.push({ partes: partesFotos.slice(Math.max(0, k - 1), k + 2), faixa: "" });
  return lotes;
}
function juntarIA(jb, r) {
  for (const q of (r && r.questoes) || []) { const n = parseInt(q.n, 10), g = String(q.gabarito || "").trim().toUpperCase().charAt(0); if (!n || !g || !"ABCDE".includes(g)) continue;
    const peso = { alta: 3, media: 2, baixa: 1 }[q.confianca] || 1; if (!jb.questoes[n] || peso > jb.questoes[n].peso) jb.questoes[n] = { n, g, m: String(q.materia || "").slice(0, 40), c: q.confianca || "media", fu: String(q.fundamento || "").slice(0, 160), peso }; }
  juntarMarc(jb, r, "marc");
}
// marcações: {"12":"B"} ou {"12":{"letra":"B","certeza":"baixa","obs":"marca entre B e C"}}
function juntarMarc(jb, r, campo) {
  jb[campo] = jb[campo] || {}; jb[campo + "Inf"] = jb[campo + "Inf"] || {};
  for (const [k, v] of Object.entries((r && r.marcacoes) || {})) {
    const n = parseInt(k, 10), o = v && typeof v === "object" ? v : { letra: v }, L = String(o.letra || "").trim().toUpperCase().charAt(0);
    if (!n || !L || !"ABCDE?".includes(L)) continue;
    const atual = jb[campo][n], inf = { c: o.certeza === "baixa" ? "baixa" : "alta", obs: String(o.obs || "").slice(0, 80) };
    if (!atual || atual === "?" || (jb[campo + "Inf"][n] || {}).c === "baixa" && inf.c === "alta" && L !== "?") { jb[campo][n] = L; jb[campo + "Inf"][n] = inf; }
  }
}
function resultadoDoJob(jb) {
  const nums = Object.keys(jb.questoes).map(Number).sort((a, b) => a - b);
  const duv = [];
  const questoes = nums.map(n => {
    const a = jb.marc[n] || "", b = (jb.marc2 || {})[n] || "", ia1 = (jb.marcInf || {})[n] || {}, ia2 = (jb.marc2Inf || {})[n] || {};
    const temSegunda = !!jb.lotes2;
    let s = a && a !== "?" ? a : b && b !== "?" ? b : "", motivo = "";
    if (!a && !b) motivo = "marcação não encontrada nas fotos";
    else if (a === "?" || (!a && b === "?")) motivo = ia1.obs || ia2.obs || "duas marcas ou rasura, sem indicação clara";
    else if (temSegunda && b && b !== "?" && a !== b) motivo = `as duas leituras discordam: ${a} ou ${b}`;
    else if (temSegunda && b === "?") motivo = ia2.obs || "a segunda leitura ficou em dúvida";
    else if (ia1.c === "baixa" || ia2.c === "baixa") motivo = ia1.obs || ia2.obs || "leitura duvidosa";
    if (motivo) duv.push(n);
    return { n, s, g: jb.questoes[n].g, m: jb.questoes[n].m, c: jb.questoes[n].c, fu: jb.questoes[n].fu, ...(motivo ? { motivo } : {}) };
  });
  const ia = calcularIA({ quando: new Date().toISOString(), total: jb.total || nums.length, questoes, duvidaMarc: duv });
  if (jb.total) { const tem = new Set(nums); ia.faltando = []; for (let n = 1; n <= jb.total; n++) if (!tem.has(n)) ia.faltando.push(n); }
  return ia;
}
async function corrigirComIA(continuar, minimizado) {
  const { x, f } = resAtual, id = x.id, uid = f.uid, i = x.fases.indexOf(f);
  if (iaJob && iaJob.estado === "rodando") { toast("Já há uma correção em andamento. Espere terminar."); return; }
  if (typeof iaLigada === "function" && !iaLigada()) { const st = $("rsIAst"); if (st) st.textContent = "A IA não está disponível: confira sua chave do Gemini no seu perfil."; return; }
  let jb = continuar === true ? lerJob(id, uid) : null, docs = resAtual.docs;
  if (jb) {
    docs = [];
    for (let k = 0; k < (jb.servidor ? 0 : jb.nDocs); k++) { const b = await arq("ler", `${id}:iadoc:${uid}:${k}`).catch(() => null); if (!b) { toast("As fotos guardadas não foram encontradas neste aparelho. Junte as fotos de novo e toque em Corrigir."); apagarJob(id, uid); desenharBlocoIA(); return; } docs.push(new File([b], (jb.nomes || [])[k] || `foto${k}.jpg`, { type: b.type })); }
  } else {
    apagarJob(id, uid);
    jb = { id, uid, i, nome: x.nome, fase: f.nome || `Fase ${i + 1}`, total: +(f.objetivas && f.objetivas.total) || 0, nDocs: docs.length, nomes: docs.map(d => d.name), feitos: [], questoes: {}, marc: {}, lotes: 0, repo: resAtual.repo !== false && !f.repoProva, repoOk: !!f.repoProva };
    for (let k = 0; k < docs.length; k++) await arq("gravar", `${id}:iadoc:${uid}:${k}`, docs[k]).catch(() => {});
    gravarJob(jb);
  }
  const retomarSrv = jb.servidor && jb.estado === "erro";
  iaJob = Object.assign(jb, { estado: "rodando", msg: jb.servidor ? "consultando o servidor…" : "Preparando as fotos…", t0: Date.now(), sessao: 0, min: !!minimizado, ultimoErroSrv: retomarSrv ? "sim" : "" });
  desenharBlocoIA(); desenharSeloIA();
  const espera = ms => new Promise(r => setTimeout(r, ms));
  let ultimoErro = "";
  const rodar = async (lote, k) => {
    for (let t = 0; t < 2; t++) {
      try { juntarIA(iaJob, await gemini(instrIA(x).replace("{FAIXA}", lote.faixa), { partes: lote.partes, ms: 150000, temperatura: 0 })); return true; }
      catch (e) { ultimoErro = /failed to fetch|networkerror|load failed/i.test(e.message || "") ? "falha de conexão com o servidor do app" : (e.message || String(e));
        iaJob.msg = `parte ${k + 1}: ${ultimoErro}${t === 0 ? " · tentando de novo…" : ""}`; atualizarProgressoIA(); await espera(4000); }
    }
    return false;
  };
  try {
    if (iaJob.repo && !iaJob.repoOk) {
      iaJob.msg = "guardando o caderno no repositório de provas…"; atualizarProgressoIA();
      try { iaJob.provaId = await guardarCadernoNoRepo(x, f, docs); iaJob.repoOk = true; iaJob.repoErro = ""; }
      catch (e) { iaJob.repoErro = e.message; toast("Não consegui guardar o caderno no repositório: " + e.message + ". A correção continua neste aparelho."); }
      iaJob.msg = ""; gravarJob(iaJob);
    }
    // caderno no repositório: a correção roda no servidor (segue com o app fechado e aparece em qualquer aparelho)
    if (iaJob.servidor || (iaJob.repoOk && !iaJob.local)) {
      if (await corrigirNoServidor(x, f)) return;
      iaJob.local = true; gravarJob(iaJob);   // servidor sem a correção em segundo plano: segue aqui, como antes
    }
    const lotes = await montarLotes(docs, iaJob.total); iaJob.lotes = lotes.length; gravarJob(iaJob);
    const falhos = [];
    for (let k = 0; k < lotes.length; k++) {
      if (iaJob.feitos.includes(k)) continue;
      iaJob.msg = ""; iaJob.atual = k; atualizarProgressoIA();
      if (await rodar(lotes[k], k)) { iaJob.feitos.push(k); iaJob.sessao++; gravarJob(iaJob); } else falhos.push(k);
      atualizarProgressoIA();
    }
    for (const k of falhos) { iaJob.atual = k; iaJob.msg = "tentando de novo as partes que falharam…"; atualizarProgressoIA(); if (await rodar(lotes[k], k)) { iaJob.feitos.push(k); iaJob.sessao++; gravarJob(iaJob); } }
    if (!iaJob.feitos.length) throw new Error(ultimoErro || "a IA não respondeu");
    if (iaJob.feitos.length < iaJob.lotes) throw new Error(`${iaJob.lotes - iaJob.feitos.length} parte(s) não responderam (${ultimoErro})`);
    if (!Object.keys(iaJob.questoes).length) throw new Error("não encontrei questões nos arquivos");
    const fotos = docs.filter(d => !(/pdf/i.test(d.type) || /\.pdf$/i.test(d.name)));
    if (fotos.length) {
      const partes = await Promise.all(fotos.map(fotoLeve)), l2 = [];
      for (let k = 0; k < partes.length; k += 4) l2.push(partes.slice(k, k + 4));
      iaJob.lotes2 = l2.length; iaJob.feitos2 = iaJob.feitos2 || [];
      for (let k = 0; k < l2.length; k++) {
        if (iaJob.feitos2.includes(k)) continue;
        iaJob.atual2 = k; iaJob.msg = `conferindo suas marcações · ${k + 1} de ${l2.length}`; atualizarProgressoIA();
        try { juntarMarc(iaJob, await gemini(instrLeitura(), { partes: l2[k], ms: 120000, temperatura: 0 }), "marc2"); iaJob.feitos2.push(k); gravarJob(iaJob); }
        catch (e) { try { juntarMarc(iaJob, await gemini(instrLeitura(), { partes: l2[k], ms: 120000, temperatura: 0 }), "marc2"); iaJob.feitos2.push(k); gravarJob(iaJob); } catch (e2) { /* sem a conferência desta parte, vale a primeira leitura */ } }
      }
      iaJob.msg = "";
    }
    iaJob.ia = resultadoDoJob(iaJob);
    iaJob.faltaramPartes = iaJob.lotes - iaJob.feitos.length;
    iaJob.estado = "pronto"; gravarJob(iaJob);
    concluirIA();
  } catch (e) {
    iaJob.estado = "erro"; iaJob.msg = `A correção parou: ${e.message}. ${iaJob.feitos.length ? `As ${iaJob.feitos.length} partes já corrigidas ficaram salvas: toque em “Continuar” para tentar o resto.` : "Tente de novo daqui a pouco."}`;
    gravarJob(iaJob); desenharBlocoIA(); desenharSeloIA();
  }
}
const naJanelaDoJob = () => iaJob && resAtual && resAtual.x && resAtual.x.id === iaJob.id && resAtual.f && resAtual.f.uid === iaJob.uid && $("dlgRes").open;
// ---------- correção no servidor ----------
// O app monta os pedidos (10 questões cada + conferência das marcações) e o servidor roda um a um com o caderno do repositório.
// true = a correção foi (ou está sendo) feita pelo servidor; false = o Apps Script ainda não tem isso (corrige neste aparelho).
async function corrigirNoServidor(x, f) {
  const espera = ms => new Promise(r => setTimeout(r, ms));
  if (!iaJob.servidor) {
    const prova = iaJob.provaId || await idCadernoRepo(x, f); if (!prova) return false;
    const faixas = Math.ceil((iaJob.total || 100) / 10), prompts = [];
    for (let k = 0; k < faixas; k++) prompts.push(instrIA(x).replace("{FAIXA}", ` (APENAS as questões ${k * 10 + 1} a ${(k + 1) * 10})`));
    for (let k = 0; k < faixas; k += 2) prompts.push(instrLeitura() + `\nLeia APENAS as questões ${k * 10 + 1} a ${Math.min(faixas, k + 2) * 10}.`);
    iaJob.msg = "enviando a correção ao servidor…"; atualizarProgressoIA();
    const r = await postLongo({ acao: "iaLoteIniciar", prova, prompts, temperatura: 0 }, 90000);
    if (!r.ok) { if (/desconhecida/i.test(r.erro || "")) return false; throw new Error(r.erro || "o servidor não aceitou a correção"); }
    iaJob.servidor = { id: r.id, nMain: faixas, nMarc: prompts.length - faixas }; iaJob.lotes = prompts.length; iaJob.feitos = []; iaJob.msg = "";
    gravarJob(iaJob);
  } else if (iaJob.estado === "rodando" && iaJob.ultimoErroSrv) {
    await postLongo({ acao: "iaLoteRetomar", id: iaJob.servidor.id }, 60000).catch(() => {});
  }
  const sv = iaJob.servidor; let falhasRede = 0;
  for (;;) {
    let st;
    try { st = await postLongo({ acao: "iaLoteStatus", id: sv.id }, 60000); falhasRede = 0; }
    catch (e) { if (++falhasRede >= 6) throw new Error("sem conexão com o servidor do app (a correção continua lá: toque em Continuar depois)"); await espera(10000); continue; }
    if (!st.ok) { if (st.naoExiste) { delete iaJob.servidor; iaJob.local = true; gravarJob(iaJob); return false; } throw new Error(st.erro || "falha ao consultar o servidor"); }
    (st.res || []).forEach((res, k) => {
      if (!res || iaJob.feitos.includes(k)) return;
      if (k < sv.nMain) juntarIA(iaJob, res); else juntarMarc(iaJob, res, "marc2");
      iaJob.feitos.push(k); iaJob.sessao++;
    });
    iaJob.msg = st.estado === "rodando" ? (iaJob.feitos.length >= sv.nMain ? "conferindo suas marcações (no servidor)" : "no servidor · pode fechar o app") : "";
    gravarJob(iaJob); atualizarProgressoIA();
    if (st.estado === "pronto") break;
    if (st.estado === "erro") { iaJob.ultimoErroSrv = st.erro || "falha"; throw new Error(`${st.falhos.length} parte(s) não responderam no servidor (${st.erro || "falha na IA"})`); }
    await espera(10000);
  }
  if (!Object.keys(iaJob.questoes).length) throw new Error("não encontrei questões no caderno");
  iaJob.ia = resultadoDoJob(iaJob);
  iaJob.faltaramPartes = 0; iaJob.estado = "pronto"; gravarJob(iaJob);
  concluirIA();
  return true;
}
function textoProgressoIA() {
  const jb = iaJob, n = jb.lotes || 0, feitos = jb.feitos.length, pct = n ? Math.floor(feitos / n * 100) : 0;
  const ms = jb.sessao ? (Date.now() - jb.t0) / jb.sessao * (n - feitos) : 0, m = Math.round(ms / 60000);
  const resta = !jb.sessao || feitos >= n ? "" : m < 1 ? "menos de 1 min" : `≈ ${m} min restantes`;
  return { n, feitos, pct, resta, txt: n ? `parte ${Math.min(feitos + 1, n)} de ${n}${resta ? " · " + resta : ""}` : "preparando…" };
}
function atualizarProgressoIA() {
  if (naJanelaDoJob()) { const st = $("rsIAst"); if (st) { const p = textoProgressoIA(); st.textContent = `Corrigindo… ${p.txt}${iaJob.msg ? " · " + iaJob.msg : ""}`; } }
  desenharSeloIA();
}
function concluirIA() {
  if (naJanelaDoJob() && !iaJob.min) { resAtual.ia = iaJob.ia; resAtual.refazer = false; desenharBlocoIA(); desenharSeloIA(); verCorrecaoIA(resAtual.x, resAtual.f, resAtual.ia, true); }
  else { iaJob.min = true; desenharSeloIA(); }
}
function minimizarIA() { if (!iaJob) return; iaJob.min = true; $("dlgRes").open && $("dlgRes").close(); desenharSeloIA(); }
function reabrirIA() {
  const jb = iaJob; if (!jb) return; jb.min = false; desenharSeloIA();
  const x = itens.find(z => z.id === jb.id); if (!x) return;
  const i = x.fases.findIndex(f => f.uid === jb.uid); if (i < 0) return;
  $("dlgVer").open && $("dlgVer").close();
  abrirResultadoFase(jb.id, i);
  if (jb.estado === "pronto" && jb.ia) { resAtual.ia = jb.ia; desenharBlocoIA(); verCorrecaoIA(x, x.fases[i], jb.ia, true); }
}
// selo no canto: correção minimizada (andamento), pronta (verde) ou parada (laranja)
function desenharSeloIA() {
  let el = $("iaSelo");
  const jb = iaJob;
  if (!jb || !jb.min) {
    const rm = !jb && primeiroRemoto();
    if (!rm) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "iaSelo"; document.body.appendChild(el); }
    const r = rm.r, ond = `${esc(siglaCurta(rm.x.nome))} · ${esc(String(rm.f.nome || "").replace(/\s*[–-].*$/, ""))}`;
    const tit = r.estado === "pronto" ? `✓ Correção pronta no ${esc(r.onde)}` : r.estado === "erro" ? `⏸ Correção interrompida no ${esc(r.onde)}` : `${r.onde === "celular" ? "📱" : "💻"} Corrigindo no ${esc(r.onde)}`;
    el.className = "ia-selo" + (r.estado === "pronto" ? " ok" : r.estado === "erro" ? " erro" : "");
    el.innerHTML = `<div class="r"><b>${tit}</b><button type="button" data-iaselo>abrir</button></div><div class="r"><small>${ond}</small><small>${r.n ? `${r.feitos} de ${r.n} partes` : "preparando…"}</small></div>`;
    el.querySelector("[data-iaselo]").onclick = () => { $("dlgVer").open && $("dlgVer").close(); abrirResultadoFase(rm.x.id, rm.i); };
    return;
  }
  if (!el) { el = document.createElement("div"); el.id = "iaSelo"; document.body.appendChild(el); }
  const onde = `${esc(siglaCurta(jb.nome))} · ${esc(String(jb.fase).replace(/\s*[–-].*$/, ""))}`;
  if (jb.estado === "pronto") {
    const ia = jb.ia, pct = ia.total ? Math.round(ia.acertos / ia.total * 1000) / 10 : 0;
    el.className = "ia-selo ok"; el.innerHTML = `<div class="r"><b>✓ Correção pronta</b><button type="button" data-iaselo>ver resultado</button></div><div class="r"><small>${onde} · ${ia.acertos} de ${ia.total} (${fmtNum(pct)}%)</small></div>`;
  } else if (jb.estado === "erro") {
    el.className = "ia-selo erro"; el.innerHTML = `<div class="r"><b>⏸ Correção interrompida</b><span class="bts"><button type="button" data-iaselo>abrir</button><button type="button" class="cont" data-iacont>▶ continuar</button></span></div><div class="r"><small>${onde}</small><small>${jb.feitos.length} de ${jb.lotes || "?"} partes salvas</small></div>`;
  } else {
    const p = textoProgressoIA();
    el.className = "ia-selo"; el.innerHTML = `<div class="r"><b>✨ Corrigindo a prova</b><button type="button" data-iaselo>abrir</button></div><div class="r"><small>${onde}</small><small>${p.n ? `parte ${Math.min(p.feitos + 1, p.n)} de ${p.n} · ${p.pct}%` : "preparando…"}</small></div><div class="bar"><i style="width:${p.pct}%"></i></div>${p.resta || jb.msg ? `<div class="r"><small>${esc(jb.msg || p.resta)}</small></div>` : ""}`;
  }
  el.querySelector("[data-iaselo]").onclick = reabrirIA;
  const ct = el.querySelector("[data-iacont]"); if (ct) ct.onclick = continuarPeloSelo;
}
// "▶ continuar" no selo vermelho: retoma sem abrir a janela (só as partes que faltam)
function continuarPeloSelo() {
  const jb = iaJob; if (!jb) return;
  const x = itens.find(z => z.id === jb.id); if (!x) return;
  const i = x.fases.findIndex(f => f.uid === jb.uid); if (i < 0) return;
  const f = x.fases[i];
  if (!naJanelaDoJob()) resAtual = { id: x.id, i, arquivo: null, x, f, docs: [], ia: f.ia || null, gab: f.gab || null };
  corrigirComIA(true, !naJanelaDoJob());
}
const siglaCurta = nome => typeof siglaDoOrgao === "function" ? siglaDoOrgao(nome) : nome;
// ao entrar no app: correção que ficou pela metade aparece no selo (laranja), para continuar
// outro aparelho começou a correção no servidor: este passa a acompanhar (e pode usar o resultado)
function adotarCorrecaoServidor(x, f, rem) {
  const s = rem.srv, i = x.fases.indexOf(f);
  const jb = { id: x.id, uid: f.uid, i, nome: x.nome, fase: f.nome || `Fase ${i + 1}`, total: s.total || +(f.objetivas && f.objetivas.total) || 0, nDocs: 0, nomes: [], feitos: [], questoes: {}, marc: {}, lotes: s.nMain + s.nMarc, repoOk: true, servidor: { id: s.id, nMain: s.nMain, nMarc: s.nMarc }, estado: "rodando" };
  gravarJob(jb); resAtual.refazer = false;
  corrigirComIA(true, false);
}
// correção que está no servidor: volta a ser acompanhada (minimizada, no selo) sem abrir a janela
function acompanharServidor(jb) {
  const x = itens.find(z => z.id === jb.id), f = x && (x.fases || []).find(z => z.uid === jb.uid); if (!x || !f) return;
  if (!resAtual || resAtual.id !== x.id || resAtual.f !== f) resAtual = { id: x.id, i: x.fases.indexOf(f), arquivo: null, x, f, docs: [], ia: f.ia || null, gab: f.gab || null };
  gravarJob(Object.assign(jb, { estado: jb.estado === "erro" ? "erro" : "rodando" }));
  corrigirComIA(true, true);
}
function avisarCorrecoesInterrompidas() {
  try {
    if (iaJob) return;
    const pre = `mc-iajob:${(usuarioAtual && usuarioAtual.email) || ""}:`;
    for (let k = 0; k < localStorage.length; k++) {
      const ch = localStorage.key(k); if (!ch || !ch.startsWith(pre)) continue;
      const jb = JSON.parse(localStorage.getItem(ch) || "null");
      if (!jb || !itens.some(z => z.id === jb.id)) continue;
      if (jb.servidor && jb.estado === "rodando") { resAtual = resAtual && resAtual.id === jb.id ? resAtual : null; acompanharServidor(jb); return; }
      if (jb.estado === "pronto" || (jb.lotes && jb.feitos.length < jb.lotes)) { iaJob = Object.assign(jb, { estado: jb.estado === "pronto" ? "pronto" : "erro", min: true, t0: Date.now(), sessao: 0 }); desenharSeloIA(); return; }
    }
  } catch (e) {}
}
setTimeout(() => { const t = setInterval(() => { if (typeof itens !== "undefined" && itens.length && usuarioAtual) { clearInterval(t); avisarCorrecoesInterrompidas(); } }, 2000); }, 3000);
// acertos, matérias e questões para conferir (marcação em dúvida ou confiança baixa)
function calcularIA(ia) {
  ia.acertos = ia.questoes.filter(q => q.s && q.s === q.g).length;
  const pm = {}; ia.questoes.forEach(q => { const k = q.m || "Outras"; pm[k] = pm[k] || [0, 0]; pm[k][1]++; if (q.s === q.g) pm[k][0]++; });
  ia.materias = Object.entries(pm).map(([m, [a, n]]) => ({ m, a, n }));
  if (!ia.duvidaMarc) ia.duvidaMarc = ia.questoes.filter(q => !q.s || q.s === "?").map(q => q.n);   // a lista fica fixa enquanto a pessoa responde
  ia.conferir = ia.questoes.filter(q => q.c === "baixa").map(q => q.n);
  return ia;
}
// uma tela só: nota, confirmações pendentes, por matéria e a tabela de respostas (você, IA e banca).
// Cores: pela banca quando houver gabarito; antes disso, pelo gabarito da IA.
function corpoCorrecao(ia, gab, f) {
  const ref = q => gab ? gab.resp[q.n] : q.g;
  const certa = q => { const r = ref(q); return r === "X" || (!!r && q.s === r); };
  const pm = {};
  ia.questoes.forEach(q => { if (!ref(q)) return; const k = q.m || "Outras"; pm[k] = pm[k] || [0, 0]; pm[k][1]++; if (certa(q)) pm[k][0]++; });
  const pend = ia.duvidaMarc.filter(n => !(ia.questoes.find(q => q.n === n) || {}).ok);
  const metade = Math.ceil(ia.questoes.length / 2);
  const an = (gab && gab.analise) || {}, divs = divergenciasIA(ia, gab);
  const resumoAn = () => { const v = divs.map(q => an[q.n]).filter(Boolean); if (!v.length) return "";
    const c = k => v.filter(a => a.quem === k).length, pts = divs.reduce((t, q) => t + efeitoRecurso(q, gab, an[q.n]), 0);
    return `<p class="note" style="color:var(--ink)">Analisadas ${v.length} de ${divs.length}: banca certa em ${c("banca")}, IA certa em ${c("ia")}${c("duvida") ? `, dúvida em ${c("duvida")}` : ""}.${pts > 0 ? ` <b>Se os recursos forem aceitos: +${pts} ponto${pts > 1 ? "s" : ""}.</b>` : ""} Toque nas linhas com ⚖️ para ver a análise.</p>`; };
  const rp = f && ((itens.flatMap(z => z.fases || []).find(y => y.uid === f.uid)) || f).repoProva;
  const quadroDiv = gab && divs.length ? `<div class="ia-conf" id="iaDivBox"><h4>Divergências IA × banca <span class="note">(${divs.length})</span></h4>
      <p class="note">O Gemini reavalia as questões em que o gabarito dele difere do da banca, diz quem está certo e, quando a banca parece errada, monta o fundamento do recurso. ${rp ? "" : "Junte as fotos ou o PDF do caderno de questões."}</p>
      ${rp ? `<p class="repo-ok">📚 O caderno desta prova já está no repositório (“${esc(rp.nome)}”). Não precisa juntar de novo: basta tocar em ⚖️ ${Object.keys(an).length ? "Analisar de novo" : "Analisar divergências"}.</p>` : `<p class="repo-nao">O caderno desta prova ainda não está no repositório.</p>`}
      ${resumoAn()}<div class="ia-linha">${rp ? `<button type="button" class="mini-bt" id="iaDivRepo">⚖️ ${Object.keys(an).length ? "Analisar de novo" : "Analisar divergências"}</button><button type="button" class="mini-bt" id="iaDivBt">📎 trocar o caderno</button>` : `<button type="button" class="mini-bt" id="iaDivBt">⚖️ ${Object.keys(an).length ? "Analisar de novo" : "Analisar divergências"} (juntar fotos)</button>`}<input type="file" id="iaDivArq" accept="image/*,application/pdf,.pdf" multiple hidden></div>
      ${rp ? "" : `<div class="ia-repo"><input type="checkbox" id="iaDivGuardar" checked><span><b>📚 Guardar também o caderno no repositório de provas</b><br><span class="note">Assim, da próxima vez, não precisa juntar as fotos.</span></span></div>`}
      <div class="ia-linha" id="iaDivProntos" hidden><span class="note" id="iaDivQtd"></span><button type="button" class="mini-ia" id="iaDivIr">⚖️ Analisar</button></div>
      <p class="note" id="iaDivSt">${divJob && divJob.uid === (f && f.uid) ? textoDivJob() : ""}</p></div>` : "";
  const tabela = lista => `<table class="ia-resp"><tr><th>Nº</th><th>Você</th><th>IA</th>${gab ? "<th>Banca</th>" : ""}</tr>${lista.map(q => `<tr data-iagrade="${q.n}" class="${ref(q) ? (certa(q) ? "v" : "x") : ""}"><td>${q.n}${an[q.n] && an[q.n].quem !== "banca" ? "⚖️" : ""}</td><td><b>${esc(q.s || "—")}</b></td><td>${esc(q.g || "—")}</td>${gab ? `<td>${esc(gab.resp[q.n] === "X" ? "anul." : gab.resp[q.n] || "—")}</td>` : ""}</tr>`).join("")}</table>`;
  return `${(ia.faltando || []).length ? `<div class="note crit"><div><b>Questões não corrigidas:</b> ${ia.faltando.length > 12 ? ia.faltando.length + " questões" : ia.faltando.join(", ")}. A IA não conseguiu ler essas questões nas fotos; a nota acima não conta com elas.</div></div>` : ""}
    ${pend.length ? `<div class="ia-conf"><h4>Confirme suas respostas <span class="note">(${pend.length} pendente${pend.length > 1 ? "s" : ""})</span></h4><p class="note">A leitura das fotos ficou em dúvida nestas questões. Escolha a letra que você marcou.</p>
      ${pend.map(n => `<div class="ia-conf-l"><div><b>Questão ${n}</b></div><div class="ia-letras">${"ABCDE".split("").map(L => `<button type="button" data-iaconf="${n}" data-l="${L}">${L}</button>`).join("")}</div></div>`).join("")}</div>` : ""}
    <div><h4>Por matéria</h4><table class="ia-tab">${Object.entries(pm).map(([m, [a, n]]) => `<tr><td>${esc(m)}</td><td>${a} / ${n}</td></tr>`).join("")}</table></div>
    ${quadroDiv}
    <div><h4>Tabela de respostas</h4><p class="note">Você (lida nas fotos), IA (gabarito do Gemini)${gab ? " e Banca" : ""}. Verde: acerto; vermelho: erro ${gab ? "pelo gabarito da banca" : "pelo gabarito da IA, até você juntar o da banca"}. Toque numa linha para corrigir a sua letra.${gab && gab.anuladas.length ? ` Anuladas contam como acerto.` : ""}${gab && gab.recurso.length ? ` <b>Recurso sugerido:</b> ${gab.recurso.join(", ")}.` : ""}</p>
      <div class="ia-resp-2">${tabela(ia.questoes.slice(0, metade))}${tabela(ia.questoes.slice(metade))}</div>
      <div id="iaGradeEd" class="ia-resp-ed" hidden></div></div>`;
}
// ---------- repositório de provas: o caderno vai no dia da prova; o gabarito, quando a banca publicar ----------
function nomeRepoProva(x, f) {
  const org = String(x.sigla || (typeof siglaDoOrgao === "function" ? siglaDoOrgao(x.nome) : x.nome)).toUpperCase().replace(/[\s\-_.\/]+/g, "");
  const ano = String(f.data || "").slice(0, 4);
  return `${[org, ano].filter(Boolean).join("/")}${x.banca ? " - " + x.banca : ""} - prova objetiva`;
}
const nomeRepoGab = nomeProva => nomeProva.replace(/ - prova objetiva$/, " - gabarito prova objetiva");
// foto → JPEG reduzido com as medidas (para montar o PDF)
function jpegReduzido(file, max, q) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const b = atob(c.toDataURL("image/jpeg", q).split(",")[1]), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i);
      ok({ w: c.width, h: c.height, u8 }); };
    img.onerror = () => falha(new Error(`não consegui abrir "${file.name}"`)); img.src = url;
  });
}
// PDF simples: uma foto por página, na ordem escolhida (sem biblioteca)
function pdfDeJpegs(imgs) {
  const enc = new TextEncoder(), partes = [], offs = []; let tam = 0;
  const put = d => { const b = typeof d === "string" ? enc.encode(d) : d; partes.push(b); tam += b.length; };
  const obj = (n, corpo, stream) => { offs[n] = tam; put(`${n} 0 obj\n${corpo}\n`); if (stream) { put("stream\n"); put(stream); put("\nendstream\n"); } put("endobj\n"); };
  put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const kids = imgs.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${imgs.length} >>`);
  imgs.forEach((im, i) => {
    const p = 3 + i * 3, W = 595, H = Math.round(im.h * W / im.w), cont = `q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;
    obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im${i} ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
    obj(p + 1, `<< /Length ${cont.length} >>`, enc.encode(cont));
    obj(p + 2, `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.u8.length} >>`, im.u8);
  });
  const n = 3 + imgs.length * 3, xref = tam;
  put(`xref\n0 ${n}\n0000000000 65535 f \n${offs.slice(1, n).map(o => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(partes, { type: "application/pdf" });
}
async function arquivoComoPdf(docs, nome) {
  const pdf = docs.find(d => /pdf/i.test(d.type) || /\.pdf$/i.test(d.name)); if (pdf) return pdf;
  // até ~10 MB: o servidor manda o caderno inteiro ao Gemini a cada parte da correção (limite do Gemini: ~20 MB por pedido)
  for (const [max, q] of [[1300, 0.7], [1150, 0.65], [1000, 0.6], [850, 0.55]]) {
    const imgs = []; for (const d of docs) imgs.push(await jpegReduzido(d, max, q));
    const b = pdfDeJpegs(imgs); if (b.size < 10 * 1048576) return new File([b], nome + ".pdf", { type: "application/pdf" });
  }
  throw new Error("as fotos passam de 10 MB mesmo reduzidas");
}
function blobBase64(b) { return new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = falha; r.readAsDataURL(b); }); }
async function enviarAoRepo(x, nomeProva, papel, arquivo) {
  const cargo = typeof cargoPadrao === "function" ? cargoPadrao(x.cargo || "") : x.cargo || "";
  const r = await postLongo({ acao: "enviarProva", tipo: "objetiva", cargo, nome: nomeProva, nomeFinal: papel === "prova" ? nomeProva : nomeRepoGab(nomeProva), papel, nomeArquivo: arquivo.name, mime: "application/pdf", base64: await blobBase64(arquivo) }, 300000);
  if (!r.ok) throw new Error(/desconhecida/i.test(r.erro || "") ? "o Apps Script ainda não tem o envio de provas" : r.erro || "falha no envio");
  if (typeof repo !== "undefined") repo = null;   // a lista de Provas anteriores é recarregada
  return r;
}
function faseDoItem(x, f) { const it = itens.find(z => z.id === x.id); return { it, fz: it && (it.fases || []).find(z => z.uid === f.uid) }; }
async function guardarCadernoNoRepo(x, f, docs) {
  const nome = nomeRepoProva(x, f), arquivo = await arquivoComoPdf(docs, nome.replace(/[\/]/g, "-"));
  const r = await enviarAoRepo(x, nome, "prova", arquivo);
  const { it, fz } = faseDoItem(x, f); if (fz) { fz.repoProva = { nome, id: r.id || "", quando: new Date().toISOString() }; f.repoProva = fz.repoProva; it.atualizado = new Date().toISOString(); salvar(); }
  return r.id || "";
}
// id do caderno no repositório (guardado na fase; se faltar, procura pelo nome)
async function idCadernoRepo(x, f) {
  const rp = (faseDoItem(x, f).fz || f).repoProva; if (!rp) return "";
  await carregarRepo(true).catch(() => {});   // o arquivo pode ter sido substituído no repositório: vale o atual, pelo nome
  const it = ((repo && repo.itens) || []).find(i => i.nome.toLowerCase() === rp.nome.toLowerCase());
  if (it && it.id !== rp.id) { rp.id = it.id; salvar(); }
  return it ? it.id : rp.id || "";
}
// gabarito da banca juntado na fase: vai sozinho para o repositório, como gabarito da prova guardada
async function enviarGabaritoAoRepo(x, f, arquivo, tipo, st) {
  const { it, fz } = faseDoItem(x, f), rp = (fz && fz.repoProva) || f.repoProva; if (!rp) return;
  const mostra = t => { if (st && st.isConnected) { const p = st.querySelector(".repo-st") || st.appendChild(Object.assign(document.createElement("span"), { className: "repo-st" })); p.innerHTML = (st.textContent.replace(p.textContent, "").trim() ? "<br>" : "") + t; } };
  try {
    mostra("📚 Enviando o gabarito ao repositório…");
    const pdf = /pdf/i.test(arquivo.type) || /\.pdf$/i.test(arquivo.name) ? arquivo : await arquivoComoPdf([arquivo], "gabarito");
    await enviarAoRepo(x, rp.nome, "gabarito", pdf);
    if (fz) { fz.repoGab = tipo; it.atualizado = new Date().toISOString(); salvar(); }
    mostra(`📚 Enviado ao repositório como gabarito ${tipo === "definitivo" ? "definitivo " : ""}de “${esc(rp.nome)}”.`);
  } catch (e) { mostra(`Não consegui enviar o gabarito ao repositório: ${esc(e.message)}.`); }
}
// ---------- divergências IA × banca: o Gemini reavalia e, se a banca errou, fundamenta o recurso ----------
function divergenciasIA(ia, gab) { return gab ? ia.questoes.filter(q => q.g && gab.resp[q.n] && gab.resp[q.n] !== "X" && q.g !== gab.resp[q.n]) : []; }
// quanto a sua nota muda se o recurso for aceito (alterar a letra ou anular)
function efeitoRecurso(q, gab, a) {
  if (!a || a.quem === "banca") return 0;
  const b = gab.resp[q.n], acertava = q.s === b;
  if (a.pedido === "anular") return acertava ? 0 : 1;
  const nova = /^[A-E]$/.test(a.certa || "") ? a.certa : "";
  if (!nova || nova === b) return 0;
  return (q.s === nova ? 1 : 0) - (acertava ? 1 : 0);
}
function htmlAnalise(q, gab, a) {
  const b = gab.resp[q.n], quem = a.quem === "ia" ? `a IA (${esc(q.g)})` : a.quem === "banca" ? `a banca (${esc(b)})` : "há dúvida razoável";
  const ef = efeitoRecurso(q, gab, a), efTxt = a.quem === "banca" ? "" : ef > 0 ? ` Para você: +${ef} ponto se o recurso for aceito.` : ef < 0 ? ` Atenção: você marcou a letra da banca; se o gabarito mudar, você perde ${-ef} ponto.` : " Para você: a nota não muda.";
  return `<div class="ia-analise"><b>⚖️ Questão ${q.n} · IA ${esc(q.g)} × Banca ${esc(b)}</b><br>
    <b>Quem está certo:</b> ${quem}${a.seguranca ? `, segurança ${esc(a.seguranca === "media" ? "média" : a.seguranca)}` : ""}.<br>
    <b>Por quê:</b> ${esc(a.porque || "")}
    ${a.quem !== "banca" && a.recurso ? `<br><b>Fundamento para recurso${a.pedido === "anular" ? " (anulação)" : a.certa ? ` (alterar para ${esc(a.certa)})` : ""}:</b> ${esc(a.recurso)}` : ""}<span class="note">${efTxt}</span></div>`;
}
// ---------- análise das divergências no servidor (segue com o app fechado; selo próprio) ----------
let divJob = null, iaVista = null;
const chaveDiv = (id, uid) => `mc-divjob:${(usuarioAtual && usuarioAtual.email) || ""}:${id}:${uid}`;
function gravarDivJob() { try { if (divJob) localStorage.setItem(chaveDiv(divJob.id, divJob.uid), JSON.stringify(divJob)); } catch (e) {} }
function apagarDivJob() { try { if (divJob) localStorage.removeItem(chaveDiv(divJob.id, divJob.uid)); } catch (e) {} divJob = null; desenharSeloDiv(); }
function textoDivJob() {
  const j = divJob; if (!j) return "";
  const n = j.grupos.length, k = j.feitos.length;
  if (j.estado === "erro") return `Análise interrompida: ${k} de ${n} partes prontas. ${j.erro || ""} Toque em “▶ continuar” no selo ou em “Analisar de novo”.`;
  if (j.estado === "pronto") return "Pronto: divergências analisadas.";
  return `Analisando no servidor… parte ${Math.min(k + 1, n)} de ${n} · pode minimizar ou fechar o app`;
}
const pegaVista = () => {   // a correção que está (ou estava) na tela para esta análise
  const j = divJob; if (!j) return null;
  if (iaVista && iaVista.f.uid === j.uid) return iaVista;
  const x = itens.find(z => z.id === j.id), f = x && (x.fases || []).find(z => z.uid === j.uid);
  return f && f.ia && f.gab ? { x, f, ia: f.ia, gab: f.gab, podeUsar: false } : null;
};
function desenharSeloDiv() {
  let el = $("divSelo"); const j = divJob;
  const naTela = j && $("dlgIA") && $("dlgIA").open && iaVista && iaVista.f.uid === j.uid;
  if (!j || naTela) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "divSelo"; document.body.appendChild(el); }
  el.style.bottom = $("iaSelo") ? "112px" : "";
  const n = j.grupos.length, k = j.feitos.length, onde = `${esc(siglaCurta(j.nome))} · ${esc(String(j.fase).replace(/\s*[–-].*$/, ""))}`;
  if (j.estado === "pronto") { el.className = "ia-selo ok"; el.innerHTML = `<div class="r"><b>✓ Divergências analisadas</b><button type="button" data-dvver>ver</button></div><div class="r"><small>${onde}</small></div>`; }
  else if (j.estado === "erro") { el.className = "ia-selo erro"; el.innerHTML = `<div class="r"><b>⏸ Análise interrompida</b><span class="bts"><button type="button" data-dvver>abrir</button><button type="button" class="cont" data-dvcont>▶ continuar</button></span></div><div class="r"><small>${onde}</small><small>${k} de ${n} partes prontas</small></div>`; }
  else { el.className = "ia-selo"; el.innerHTML = `<div class="r"><b>⚖️ Analisando divergências</b><button type="button" data-dvver>abrir</button></div><div class="r"><small>${onde}</small><small>parte ${Math.min(k + 1, n)} de ${n} · no servidor</small></div>`; }
  el.querySelector("[data-dvver]").onclick = () => {
    const v = pegaVista(); if (!v) { toast("Abra a correção desta fase para ver a análise."); return; }
    if (j.estado === "pronto") apagarDivJob();
    $("dlgVer") && $("dlgVer").open && $("dlgVer").close();
    verCorrecaoIA(v.x, v.f, v.ia, v.podeUsar, v.gab); desenharSeloDiv();
  };
  const ct = el.querySelector("[data-dvcont]"); if (ct) ct.onclick = () => retomarDivJob();
}
async function retomarDivJob() {
  if (!divJob) return;
  divJob.estado = "rodando"; divJob.erro = ""; gravarDivJob(); desenharSeloDiv(); atualizaDivTela();
  try { await postLongo({ acao: "iaLoteRetomar", id: divJob.srvId }, 60000); } catch (e) {}
  acompanharDiv();
}
function atualizaDivTela() { const st = $("iaDivSt"); if (st && iaVista && divJob && iaVista.f.uid === divJob.uid) st.textContent = textoDivJob(); }
function juntaAnalises(gab, lista, validos) {
  gab.analise = gab.analise || {}; let novos = 0;
  for (const a of lista || []) { const n = +a.n; if (!validos.includes(n)) continue; novos++;
    gab.analise[n] = { certa: String(a.certa || "").toUpperCase().slice(0, 1), quem: ["ia", "banca", "duvida"].includes(a.quem) ? a.quem : "duvida", seguranca: a.seguranca || "", porque: String(a.porque || ""), pedido: a.pedido === "anular" ? "anular" : a.pedido === "alterar" ? "alterar" : "", recurso: String(a.recurso || "") }; }
  return novos;
}
let acompanhandoDiv = false;
async function acompanharDiv() {
  if (acompanhandoDiv || !divJob) return; acompanhandoDiv = true;
  const espera = ms => new Promise(r => setTimeout(r, ms)); let falhas = 0;
  try {
    while (divJob && divJob.estado === "rodando") {
      let st;
      try { st = await postLongo({ acao: "iaLoteStatus", id: divJob.srvId }, 60000); falhas = 0; }
      catch (e) { if (++falhas >= 6) { divJob.estado = "erro"; divJob.erro = "Sem conexão com o servidor (a análise continua lá)."; break; } await espera(10000); continue; }
      if (!st.ok) { divJob.estado = "erro"; divJob.erro = st.erro || ""; break; }
      const v = pegaVista();
      (st.res || []).forEach((res, k) => {
        if (!res || divJob.feitos.includes(k)) return;
        if (v) juntaAnalises(v.gab, res.analises, divJob.grupos[k]);
        divJob.feitos.push(k);
      });
      if (v && !v.podeUsar) persistirCorrecao(v.x, v.f, v.ia, v.gab);
      if (st.estado === "pronto") divJob.estado = "pronto";
      else if (st.estado === "erro") { divJob.estado = "erro"; divJob.erro = `${(st.falhos || []).length} parte(s) não responderam (${st.erro || "falha na IA"}).`; }
      gravarDivJob(); desenharSeloDiv(); atualizaDivTela();
      if (divJob.estado !== "rodando") break;
      await espera(10000);
    }
  } finally {
    acompanhandoDiv = false; gravarDivJob(); desenharSeloDiv();
    const v = pegaVista();
    if (v && $("dlgIA").open && iaVista && divJob && iaVista.f.uid === divJob.uid) {
      const y = $("iaConteudo").closest(".dlg") || $("iaConteudo"), topo = y.scrollTop;
      verCorrecaoIA(v.x, v.f, v.ia, v.podeUsar, v.gab); y.scrollTop = topo;
      if (divJob && divJob.estado === "pronto") apagarDivJob();
    }
  }
}
// inicia no servidor, lendo o caderno do repositório. false = o Apps Script não tem isso (analisa no aparelho)
async function divNoServidor(x, f, ia, gab) {
  const prova = await idCadernoRepo(x, f); if (!prova) return false;
  const divs = divergenciasIA(ia, gab), grupos = [], prompts = [];
  for (let k = 0; k < divs.length; k += 4) grupos.push(divs.slice(k, k + 4).map(q => q.n));
  grupos.forEach(g => {
    const lista = g.map(n => { const q = ia.questoes.find(z => z.n === n); return `${n} (IA ${q.g}, banca ${gab.resp[n]}, candidato ${q.s || "em branco"}${q.m ? ", " + q.m : ""})`; }).join("; ");
    prompts.push(`Você é professor experiente de cursinho para concursos (${x.cargo || "cargo"} – ${x.nome}${x.banca ? ", banca " + x.banca : ""}). O arquivo anexo é o caderno de questões da prova objetiva.
Nas questões da lista abaixo, o gabarito que você (IA) montou diverge do gabarito ${gab.tipo} da banca. Para cada questão da lista, localize-a no caderno, leia o enunciado e TODAS as alternativas e reavalie com rigor e honestidade. Não defenda a resposta da IA por teimosia: a banca costuma estar certa. Só diga que a banca errou se houver fundamento sólido (texto de lei, súmula, tese de repercussão geral ou repetitivo, jurisprudência pacífica, doutrina majoritária, erro material, duas alternativas corretas ou nenhuma correta). Se for tema controvertido, use "duvida".
Lista: ${lista}.
Responda SOMENTE JSON: {"analises":[{"n":número,"certa":"letra que você considera correta","quem":"banca" | "ia" | "duvida","seguranca":"alta" | "media" | "baixa","porque":"2 a 4 frases explicando, citando o fundamento (artigo, súmula, julgado)","pedido":"alterar" | "anular" | "","recurso":"se quem for ia ou duvida: fundamentos objetivos do recurso em 3 a 5 frases, no tom de recurso administrativo; senão vazio"}]}`);
  });
  const r = await postLongo({ acao: "iaLoteIniciar", prova, prompts, temperatura: 0.2 }, 90000);
  if (!r.ok) { if (/desconhecida/i.test(r.erro || "")) return false; throw new Error(r.erro || "o servidor não aceitou a análise"); }
  const i = x.fases.findIndex(z => z.uid === f.uid);
  divJob = { id: x.id, uid: f.uid, nome: x.nome, fase: f.nome || `Fase ${i + 1}`, srvId: r.id, grupos, feitos: [], estado: "rodando", erro: "" };
  gravarDivJob(); desenharSeloDiv(); atualizaDivTela();
  acompanharDiv();
  return true;
}
// ao abrir o app: análise que estava no servidor volta a ser acompanhada (ou aparece no selo, se parou)
function retomarDivAoAbrir() {
  try {
    const pre = `mc-divjob:${(usuarioAtual && usuarioAtual.email) || ""}:`;
    for (let k = 0; k < localStorage.length; k++) {
      const ch = localStorage.key(k); if (!ch || !ch.startsWith(pre)) continue;
      const j = JSON.parse(localStorage.getItem(ch) || "null"); if (!j || !itens.some(z => z.id === j.id)) continue;
      divJob = j; desenharSeloDiv(); if (j.estado === "rodando") acompanharDiv(); return;
    }
  } catch (e) {}
}
setTimeout(() => { const t = setInterval(() => { if (typeof itens !== "undefined" && itens.length && usuarioAtual) { clearInterval(t); retomarDivAoAbrir(); } }, 2000); }, 3500);
async function analisarDivergencias(x, f, ia, gab, podeUsar, doRepo) {
  const inp = $("iaDivArq"), docs = doRepo ? [] : [...inp.files]; inp.value = ""; if (!doRepo && !docs.length) return;
  const guardar = !doRepo && $("iaDivGuardar") && $("iaDivGuardar").checked;
  const st = () => $("iaDivSt"), divs = divergenciasIA(ia, gab); if (!divs.length) return;
  const bt = $("iaDivBt"); if (bt) bt.disabled = true;
  const aviso = t => { if (st()) st().textContent = t; };
  try {
    if (divJob && divJob.estado === "rodando") { aviso("Já há uma análise em andamento."); return; }
    if (divJob) apagarDivJob();
    // fotos novas com "guardar no repositório": vão ao repositório primeiro, e a análise roda no servidor
    if (!doRepo && guardar) { aviso("📚 Guardando o caderno no repositório…"); try { await guardarCadernoNoRepo(x, f, docs); doRepo = true; } catch (e) { toast("Não consegui guardar o caderno no repositório: " + e.message); } }
    if (doRepo) { aviso("Enviando a análise ao servidor…"); if (await divNoServidor(x, f, ia, gab)) { ["iaDivBt", "iaDivRepo"].forEach(k => $(k) && ($(k).disabled = true)); if ($("iaMinDiv")) $("iaMinDiv").hidden = false; return; } }
    const lotes = [];
    if (doRepo) {
      // o texto das questões vem do repositório (lido uma vez e guardado; serve também para Provas anteriores)
      aviso("Abrindo o caderno no repositório…");
      const rp = (faseDoItem(x, f).fz || f).repoProva;
      await carregarRepo(true);
      const it = ((repo && repo.itens) || []).find(i => i.nome.toLowerCase() === rp.nome.toLowerCase());
      if (!it) throw new Error(`não achei “${rp.nome}” no repositório`);
      let g = await questoesGuardadas(it);
      const faixas = [...new Set(divs.map(q => Math.floor((q.n - 1) / LOTE)))];
      for (let k = 0; k < faixas.length; k++) {
        const de = faixas[k] * LOTE + 1, ate = de + LOTE - 1;
        if (g && divs.every(q => q.n < de || q.n > ate || g.questoes.some(z => z.numero === q.n && z.enunciado))) continue;
        aviso(`Lendo as questões ${de} a ${ate} do caderno… (${k + 1} de ${faixas.length})`);
        g = await extrairLote(it, de, ate);
      }
      const txt = q => { const z = g && g.questoes.find(y => y.numero === q.n); return z && z.enunciado ? `QUESTÃO ${q.n}:\n${z.texto_base ? z.texto_base + "\n" : ""}${z.enunciado}\n${(z.alternativas || []).map(a => a.letra + ") " + a.texto).join("\n")}` : ""; };
      const comTexto = divs.filter(txt);
      for (let k = 0; k < comTexto.length; k += 6) lotes.push({ texto: comTexto.slice(k, k + 6).map(txt).join("\n\n"), qs: comTexto.slice(k, k + 6) });
    } else {
      aviso("Preparando as fotos…");
      const pdfs = docs.filter(d => /pdf/i.test(d.type) || /\.pdf$/i.test(d.name)), fotos = docs.filter(d => !pdfs.includes(d));
      const pf = await Promise.all(fotos.map(fotoLeve)), pp = await Promise.all(pdfs.map(fotoParaParte));
      for (let k = 0; k < pf.length; k += 2) lotes.push({ partes: pf.slice(Math.max(0, k - 1), k + 2), qs: divs });
      if (pp.length) for (let k = 0; k < divs.length; k += 4) lotes.push({ partes: pp, qs: divs.slice(k, k + 4) });
    }
    gab.analise = gab.analise || {};
    const novo = {};
    for (let i = 0; i < lotes.length; i++) {
      const faltam = lotes[i].qs.filter(q => !novo[q.n]); if (!faltam.length) continue;
      aviso(`Analisando… parte ${i + 1} de ${lotes.length} · ${Object.keys(novo).length} de ${divs.length} questões analisadas`);
      const lista = faltam.map(q => `${q.n} (IA ${q.g}, banca ${gab.resp[q.n]}, candidato ${q.s || "em branco"}${q.m ? ", " + q.m : ""})`).join("; ");
      const p = `Você é professor experiente de cursinho para concursos (${x.cargo || "cargo"} – ${x.nome}${x.banca ? ", banca " + x.banca : ""}). ${lotes[i].texto ? "Abaixo está o texto das questões, tirado do caderno da prova objetiva." : "As imagens são páginas do caderno de questões da prova objetiva."}
Nas questões da lista abaixo, o gabarito que você (IA) montou diverge do gabarito ${gab.tipo} da banca. Para cada questão da lista ${lotes[i].texto ? "" : "que aparecer nas imagens"}, leia o enunciado e TODAS as alternativas e reavalie com rigor e honestidade. Não defenda a resposta da IA por teimosia: a banca costuma estar certa. Só diga que a banca errou se houver fundamento sólido (texto de lei, súmula, tese de repercussão geral ou repetitivo, jurisprudência pacífica, doutrina majoritária, erro material, duas alternativas corretas ou nenhuma correta). Se for tema controvertido, use "duvida".
Lista: ${lista}.
Responda SOMENTE JSON: {"analises":[{"n":número,"certa":"letra que você considera correta","quem":"banca" | "ia" | "duvida","seguranca":"alta" | "media" | "baixa","porque":"2 a 4 frases explicando, citando o fundamento (artigo, súmula, julgado)","pedido":"alterar" | "anular" | "","recurso":"se quem for ia ou duvida: fundamentos objetivos do recurso em 3 a 5 frases, no tom de recurso administrativo; senão vazio"}]}
${lotes[i].texto ? "\n\n" + lotes[i].texto : "Não inclua questões que não aparecem nas imagens."}`;
      const op = { ...(lotes[i].partes ? { partes: lotes[i].partes } : {}), ms: 150000, temperatura: 0.2 };
      let r; try { r = await gemini(p, op); }
      catch (e) { aviso(`A conexão falhou na parte ${i + 1}; tentando de novo…`); await new Promise(ok => setTimeout(ok, 4000)); r = await gemini(p, op); }
      for (const a of (r && r.analises) || []) { const n = +a.n; if (divs.some(q => q.n === n) && !novo[n]) novo[n] = { certa: String(a.certa || "").toUpperCase().slice(0, 1), quem: ["ia", "banca", "duvida"].includes(a.quem) ? a.quem : "duvida", seguranca: a.seguranca || "", porque: String(a.porque || ""), pedido: a.pedido === "anular" ? "anular" : a.pedido === "alterar" ? "alterar" : "", recurso: String(a.recurso || "") }; }
      Object.assign(gab.analise, novo); if (!podeUsar) persistirCorrecao(x, f, ia, gab);
    }
    const sem = divs.filter(q => !novo[q.n]).map(q => q.n);
    verCorrecaoIA(x, f, ia, podeUsar, gab);
    aviso(sem.length ? `Pronto. Não achei ${doRepo ? "no caderno" : "nas fotos"} ${sem.length > 12 ? sem.length + " das questões" : "as questões " + sem.join(", ")}; junte as páginas delas e toque em “Analisar de novo”.` : "Pronto: todas as divergências analisadas.");
  } catch (e) { aviso("Não consegui terminar a análise: " + e.message + ". O que já foi analisado ficou salvo; tente de novo."); verCorrecaoIA(x, f, ia, podeUsar, gab); }
  finally { if ($("iaDivBt") && !(divJob && divJob.estado === "rodando")) $("iaDivBt").disabled = false; }
}
// acertos pela banca, refeitos depois que você corrige uma marcação
function recalcularGab(gab, ia) {
  let ac = 0; const rec = [];
  for (const q of ia.questoes) { const b = gab.resp[q.n]; if (!b) continue; if (b === "X" || q.s === b) ac++; else if (q.s && q.s === q.g && q.c === "alta") rec.push(q.n); }
  gab.acertos = ac; gab.recurso = rec;
}
// grava a correção (suas letras, acertos e nota) na fase do concurso, sem depender da janela da fase
function persistirCorrecao(x0, f0, ia, gab) {
  const x = itens.find(z => z.id === x0.id), f = x && (x.fases || []).find(z => z.uid === f0.uid); if (!f) return;
  f.ia = ia; if (gab) f.gab = gab;
  const usaGab = gab && f.fonte !== "oficial", usaIA = !gab && f.fonte === "ia";
  if (usaGab || usaIA) {
    const ac = usaGab ? gab.acertos : ia.acertos, tot = ia.total, escala = String(f.criterio || "").match(/de (\d+) pontos/);
    if (usaGab) f.fonte = gab.tipo;
    f.acertos = ac; f.nota = String(escala && tot ? Math.round(ac * (+escala[1]) / tot * 100) / 100 : ac).replace(".", ",");
    if (usaGab && (!f.obs || /^Recurso sugerido:/.test(f.obs))) f.obs = gab.recurso.length ? `Recurso sugerido: questões ${gab.recurso.join(", ").replace(/, (\d+)$/, " e $1")} (a banca diverge da sua resposta, que o Gemini considera certa).` : "";
  }
  if ($("dlgRes").open && $("rsObs") && (!$("rsObs").value || /^Recurso sugerido:/.test($("rsObs").value))) $("rsObs").value = f.obs || "";
  x.atualizado = new Date().toISOString(); salvar(); render();
}
function aplicarGabNosCampos() {
  const g = resAtual.gab, f = resAtual.f, tot = resAtual.ia.total, escala = String(f.criterio || "").match(/de (\d+) pontos/);
  $("rsFonte").value = g.tipo;
  if ($("rsAc")) $("rsAc").value = g.acertos;
  $("rsNota").value = String(escala && tot ? Math.round(g.acertos * (+escala[1]) / tot * 100) / 100 : g.acertos).replace(".", ",");
  ["rsFonte", "rsAc", "rsNota"].forEach(k => $(k) && $(k).classList.add("auto"));
  $("rsAc") && $("rsAc").oninput && $("rsAc").oninput();
  desenharBlocoIA();
}
function verCorrecaoIA(x, f, ia, podeUsar, gab) {
  iaVista = { x, f, ia, podeUsar, gab }; setTimeout(desenharSeloDiv, 0);
  gab = gab || ((resAtual && resAtual.f === f) ? resAtual.gab : f.gab) || null;
  const tot = ia.total, acT = gab ? gab.acertos : ia.acertos, pct = tot ? Math.round(acT / tot * 1000) / 10 : 0, m = minimoPct(f);
  const margem = m !== null ? Math.round((pct - m) / 100 * tot) : null;
  $("iaConteudo").innerHTML = `
    <div class="dlg-head"><div style="flex:1;min-width:0"><h2>${gab ? `Correção pelo gabarito ${gab.tipo === "definitivo" ? "definitivo" : "preliminar"} da banca` : "Correção pelo Gemini"}</h2><p class="sub">${esc(f.nome || "")} · ${esc(x.nome)}</p></div><button type="button" class="close min-ic" id="iaMinDiv" hidden aria-label="Minimizar" title="Minimizar">–</button><button type="button" class="close" data-close aria-label="Fechar">×</button></div>
    <div class="ia-resumo"><div class="ia-big">${acT} <span>de ${tot} (${fmtNum(pct)}%)</span></div>
      <div>${m !== null ? (pct >= m ? `<span class="chip ok">✓ atinge a nota mínima (${fmtNum(m)}%)</span>` : `<span class="chip warn">abaixo da nota mínima (${fmtNum(m)}%)</span>`) : ""}${margem !== null && Math.abs(margem) <= 3 ? ` <span class="chip warn">${margem >= 0 ? `margem de ${margem} ponto${margem === 1 ? "" : "s"}` : `falta${-margem > 1 ? "m" : ""} ${-margem} ponto${-margem > 1 ? "s" : ""}`}</span>` : ""}</div>
      <p class="note">${gab ? `Acertos contados com as letras que você marcou, lidas nas fotos do caderno. Se alguma letra sua estiver errada, toque na questão e corrija.` : "Estimativa da IA. Vale conferir quando sair o gabarito preliminar da banca."}</p></div>
    ${corpoCorrecao(ia, gab, f)}
    <div class="actions" style="justify-content:space-between"><button type="button" class="mini-bt" id="iaPdf">📄 Baixar correção (PDF)</button><span style="display:flex;gap:8px">${podeUsar ? `<button type="button" id="iaFechar">Voltar</button><button type="button" class="primary" id="iaUsar">Usar este resultado</button>` : `<button type="button" class="primary" id="iaSalvar">Salvar</button>`}</span></div>`;
  $("iaPdf").onclick = () => imprimirCorrecao(x, f, ia, gab);
  $("iaConteudo").querySelectorAll("[data-iagrade]").forEach(bt => bt.onclick = () => {
    const n = +bt.dataset.iagrade, q = ia.questoes.find(z => z.n === n) || {}, ed = $("iaGradeEd");
    $("iaConteudo").querySelectorAll("[data-iagrade].sel").forEach(b => b.classList.remove("sel")); bt.classList.add("sel");
    ed.hidden = false; ed.innerHTML = `<div class="ia-conf-l"><div><b>Questão ${n}</b><br><span class="note">você marcou</span></div><div class="ia-letras">${"ABCDE".split("").map(L => `<button type="button" data-iafix="${n}" data-l="${L}" class="${q.s === L ? "sel" : ""}">${L}</button>`).join("")}<button type="button" class="ia-resp-x" data-iaedfecha aria-label="Fechar">×</button></div></div>`;
    const aq = gab && gab.analise && gab.analise[n]; if (aq) ed.insertAdjacentHTML("beforeend", htmlAnalise(q, gab, aq));
    ed.querySelector("[data-iaedfecha]").onclick = () => { ed.hidden = true; bt.classList.remove("sel"); };
    ligarFix();
  });
  const ligarFix = () => $("iaConteudo").querySelectorAll("[data-iaconf],[data-iafix]").forEach(bt => bt.onclick = () => {
    const q = ia.questoes.find(z => z.n === +(bt.dataset.iaconf || bt.dataset.iafix)); if (!q) return;
    const aberta = bt.dataset.iafix ? q.n : null;
    q.s = bt.dataset.l; q.ok = 1;
    calcularIA(ia); if (gab) { recalcularGab(gab, ia); if (resAtual && resAtual.gab === gab && $("dlgRes").open) aplicarGabNosCampos(); }
    if (!podeUsar) persistirCorrecao(x, f, ia, gab);   // cada letra corrigida já fica salva na fase
    if (iaJob && iaJob.ia === ia) gravarJob(iaJob);   // a confirmação não se perde se o app fechar
    const y = $("iaConteudo").closest(".dlg") || $("iaConteudo"), topo = y.scrollTop;
    verCorrecaoIA(x, f, ia, podeUsar, gab);
    if (aberta) { const tudo = $("iaConteudo").querySelector("details.todas"); if (tudo) tudo.open = true; $("iaConteudo").querySelectorAll(`[data-iafix="${aberta}"]`).forEach(b => b.closest("details").open = true); }
    y.scrollTop = topo;
    if (aberta) { const g = $("iaConteudo").querySelector(`[data-iagrade="${aberta}"]`); if (g) g.click(); }
  });
  ligarFix();
  if ($("iaDivBt")) {
    $("iaDivBt").onclick = () => $("iaDivArq").click();
    $("iaDivArq").onchange = () => {   // escolher o arquivo só prepara; a análise começa no botão
      const n = $("iaDivArq").files.length; if (!n) return;
      $("iaDivQtd").textContent = n === 1 ? `1 arquivo pronto (${$("iaDivArq").files[0].name})` : `${n} arquivos prontos`;
      $("iaDivProntos").hidden = false;
    };
    $("iaDivIr").onclick = () => analisarDivergencias(x, f, ia, gab, podeUsar);
  }
  if ($("iaDivRepo")) $("iaDivRepo").onclick = () => analisarDivergencias(x, f, ia, gab, podeUsar, true);
  const rodandoAqui = divJob && divJob.uid === f.uid && divJob.estado === "rodando";
  if (rodandoAqui) { ["iaDivBt", "iaDivRepo"].forEach(k => $(k) && ($(k).disabled = true)); }
  const mn = $("iaMinDiv"); if (mn) { mn.hidden = !rodandoAqui; mn.onclick = () => $("dlgIA").close(); }
  if (!podeUsar) $("iaSalvar").onclick = () => {
    persistirCorrecao(x, f, ia, gab); $("dlgIA").close();
    if ($("dlgVer").open && !$("dlgRes").open) abrirVer(x.id);
    toast("Correção salva.");
  };
  if (podeUsar) {
    $("iaFechar").onclick = () => { $("dlgIA").close(); desenharBlocoIA(); };
    $("iaUsar").onclick = () => usarResultadoIA(ia);
  }
  if ($("dlgRes").open) { /* a janela da fase continua aberta por baixo */ }
  if (!$("dlgIA").open) $("dlgIA").showModal();
}
function usarResultadoIA(ia) {
  const f = resAtual.f;
  $("dlgIA").close();
  resAtual.ia = ia; resAtual.refazer = false;
  const esc100 = String(f.criterio || "").match(/de (\d+) pontos/), tot = ia.total;
  const nota = esc100 && tot ? Math.round(ia.acertos * (+esc100[1]) / tot * 100) / 100 : ia.acertos;
  $("rsFonte").value = "ia";
  if ($("rsAc")) $("rsAc").value = ia.acertos;
  $("rsNota").value = String(nota).replace(".", ",");
  if (ia.conferir.length && !$("rsObs").value) $("rsObs").value = `Conferir com o gabarito da banca: ${ia.conferir.length > 1 ? "questões" : "questão"} ${ia.conferir.join(", ").replace(/, (\d+)$/, " e $1")}.`;
  ["rsSit", "rsFonte", "rsAc", "rsNota", "rsObs"].forEach(k => $(k) && $(k).classList.add("auto"));
  $("rsAc") && $("rsAc").oninput && $("rsAc").oninput();
  desenharBlocoIA();
  const aviso = $("rsAvisoIA"); if (aviso) aviso.hidden = false;
}

// ---------- gabarito da banca: recalcula com as respostas já lidas pela IA ----------
function htmlBlocoGabarito() {
  const ia = resAtual.ia, g = resAtual.gab; if (!ia) return "";
  const info = g ? `<p class="note" style="margin:4px 0 0;font-size:12px">✓ Gabarito ${g.tipo === "definitivo" ? "definitivo" : "preliminar"} lido: <b style="color:var(--ink)">${g.acertos} acertos</b>${g.recurso.length ? ` · recurso sugerido: ${g.recurso.join(", ")}` : ""}${g.anuladas.length ? ` · anuladas: ${g.anuladas.join(", ")}` : ""}</p>` : "";
  return `<div class="ia-linha"><button type="button" class="mini-bt" id="rsGabBt">📎 Gabarito da banca (PDF)</button><input type="file" id="rsGab" accept="application/pdf,.pdf,image/*" hidden>
    ${g ? `<button type="button" class="mini-bt" id="rsIAver2">📄 Ver correção</button>` : ""}</div>
    <p class="note" id="rsGabSt" style="margin:4px 0 0;font-size:12px">${g ? "" : "O app recalcula com as suas respostas já lidas pela IA."}</p>${info}`;
}
function ligarBlocoGabarito() {
  if (!$("rsGabBt")) return;
  $("rsGabBt").onclick = () => $("rsGab").click();
  $("rsGab").onchange = lerGabaritoBanca;
  if ($("rsIAver2")) $("rsIAver2").onclick = () => verCorrecaoIA(resAtual.x, resAtual.f, resAtual.ia, false, resAtual.gab);
}
async function lerGabaritoBanca() {
  const inp = $("rsGab"), arq0 = inp.files[0]; inp.value = ""; if (!arq0) return;
  const { x, f, ia } = resAtual, st = $("rsGabSt");
  const t0 = Date.now(); let etapa = "1 de 2 · abrindo o arquivo";
  const mostra = () => { if (st.isConnected) st.textContent = `Lendo o gabarito… ${etapa} · ${Math.round((Date.now() - t0) / 1000)} s`; };
  mostra(); const relogio = setInterval(mostra, 1000);
  try {
    const pdf = /pdf/i.test(arq0.type) || /\.pdf$/i.test(arq0.name);
    const texto = pdf ? trechoDoCargo(await textoDoPdf(arq0, 60), x.cargo) : "";
    if (pdf && texto.replace(/\s/g, "").length < 50) throw new Error("o PDF não tem texto legível (parece imagem); tire um print da parte do seu cargo e junte a imagem");
    // gabarito em tabela simples (nº + letra): o próprio app lê, sem internet e na hora
    const local = pdf ? gabaritoDoTexto(texto, ia.total) : null;
    if (!local) { etapa = "2 de 2 · o Gemini está extraindo as respostas do seu cargo"; mostra(); }
    const tipoCad = (String(f.obs || "") + " " + String(x.obs || "")).match(/tipo\s*0?(\d)/i);
    const p = `${pdf ? "Texto de um" : "Imagem de um"} GABARITO de prova objetiva de concurso. Extraia o gabarito do cargo "${x.cargo || ""}"${tipoCad ? `, caderno/tipo ${tipoCad[1]}` : ", caderno/tipo 1 (ou o único, se não houver tipos)"}. Para cada questão, a letra correta; questão anulada: "X". Diga também se o gabarito é "preliminar" ou "definitivo". Responda só em JSON: {"tipo":"preliminar"|"definitivo","cargo":string,"caderno":string,"respostas":{"<número>":"A".."E" ou "X"}}${pdf ? "\n\nTEXTO:\n" + texto : ""}`;
    const op = { ms: 120000, temperatura: 0, ...(pdf ? {} : { partes: [await fotoParaParte(arq0)] }) };
    let r; if (local) r = { tipo: /definitiv/i.test(texto) ? "definitivo" : "preliminar", respostas: local };
    else try { r = await gemini(p, op); } catch (e1) { etapa = "2 de 2 · a conexão falhou, tentando de novo"; mostra(); await new Promise(ok => setTimeout(ok, 4000)); r = await gemini(p, op); }
    const resp = {}; Object.entries(r.respostas || {}).forEach(([k, v]) => { const n = parseInt(k, 10), L = String(v || "").trim().toUpperCase().charAt(0); if (n && "ABCDEX".includes(L) && L) resp[n] = L; });
    const nums = Object.keys(resp); if (nums.length < 10) throw new Error("não encontrei o gabarito do seu cargo nesse arquivo");
    let acertos = 0; const recurso = [], anuladas = [];
    for (const q of ia.questoes) {
      const b = resp[q.n]; if (!b) continue;
      if (b === "X") { anuladas.push(q.n); acertos++; continue; }
      if (q.s === b) acertos++;
      else if (q.s && q.s === q.g && q.c === "alta") recurso.push(q.n);   // você marcou o que o Gemini, com confiança alta, considera certo
    }
    resAtual.gab = { tipo: r.tipo === "definitivo" || ($("rsFonte") && $("rsFonte").value === "definitivo") ? "definitivo" : "preliminar", analise: (resAtual.gab && resAtual.gab.analise) || undefined, resp, acertos, recurso, anuladas, quando: new Date().toISOString(), cargo: r.cargo || "", caderno: r.caderno || "" };
    const escala = String(f.criterio || "").match(/de (\d+) pontos/), tot = ia.total;
    $("rsFonte").value = resAtual.gab.tipo;
    if ($("rsAc")) $("rsAc").value = acertos;
    $("rsNota").value = String(escala && tot ? Math.round(acertos * (+escala[1]) / tot * 100) / 100 : acertos).replace(".", ",");
    const obsUser = $("rsObs").value.split("\n").filter(l => l.trim() && !/^(Conferir com o gabarito|Recurso sugerido)/.test(l)).join("\n");
    if (recurso.length) $("rsObs").value = (obsUser ? obsUser + "\n" : "") + `Recurso sugerido: ${recurso.length > 1 ? "questões" : "questão"} ${recurso.join(", ").replace(/, (\d+)$/, " e $1")} (a banca diverge da sua resposta, que o Gemini considera certa).`;
    ["rsFonte", "rsAc", "rsNota", "rsObs"].forEach(k => $(k) && $(k).classList.add("auto"));
    $("rsAc") && $("rsAc").oninput && $("rsAc").oninput();
    $("rsAvisoIA").hidden = false; $("rsAvisoIA").textContent = "Em amarelo: recalculado pelo gabarito da banca. Confira e toque em Salvar.";
    desenharBlocoIA();
    enviarGabaritoAoRepo(x, f, arq0, resAtual.gab.tipo, $("rsGabSt"));   // em segundo plano
  } catch (e) { st.textContent = "Não consegui ler o gabarito: " + e.message + (/fetch/i.test(e.message) ? " (a conexão caiu: mantenha o app aberto na tela e tente de novo)." : "."); }
  finally { clearInterval(relogio); }
}
// lê "01 B 02 C …" direto do texto; se houver número repetido com letras diferentes (vários cargos) ou faltarem questões, deixa para o Gemini
function gabaritoDoTexto(txt, total) {
  const r = {}, re = /(?:^|[^\d])(\d{1,3})\s*[-–.:)]?\s+(ANULAD[AO]|[A-E]|X|\*)(?![A-Za-zÀ-ú])/g; let m;
  while ((m = re.exec(txt))) {
    const n = +m[1], L = /^[A-E]$/.test(m[2]) ? m[2] : "X";
    if (!n || n > (total || 200)) continue;
    if (r[n] && r[n] !== L) return null;
    r[n] = L;
  }
  const tot = total || Object.keys(r).length;
  for (let n = 1; n <= tot; n++) if (!r[n]) return null;
  return tot >= 10 ? r : null;
}
// O PDF da banca traz o gabarito de todos os cargos: manda ao Gemini só os trechos do seu (mais rápido e não estoura o tempo)
function trechoDoCargo(txt, cargo) {
  txt = String(txt || "");
  const sem = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const base = sem(txt), chave = sem(String(cargo || "")).split(/[^a-z]+/).filter(w => w.length > 3).sort((a, b) => b.length - a.length)[0];
  if (!chave || base.indexOf(chave) < 0) return txt.slice(0, 20000);
  const partes = []; let pos = 0, ult = -1;
  while (partes.length < 4 && (pos = base.indexOf(chave, pos)) >= 0) {
    const ini = Math.max(0, pos - 1500, ult), fim = Math.min(txt.length, pos + 6000);
    if (fim > ini) partes.push(txt.slice(ini, fim)); ult = fim; pos = fim;
  }
  return partes.join("\n…\n").slice(0, 24000);
}

// ---------- correção em PDF (impressão do navegador: "Salvar como PDF") ----------
function imprimirCorrecao(x, f, ia, gab) {
  const ref = q => gab ? gab.resp[q.n] : q.g, certa = q => { const r = ref(q); return r === "X" || (!!r && q.s === r); };
  const an = (gab && gab.analise) || {};
  // fundamento de cada resposta; o recurso (quando houver) vem na própria linha da questão
  const fund = q => {
    const a = an[q.n], partes = [];
    if (a) partes.push(`<b>${a.quem === "ia" ? "A IA considera a banca errada" : a.quem === "banca" ? "Banca certa" : "Questão controvertida"}${a.certa && a.quem !== "banca" ? ` (correta: ${esc(a.certa)})` : ""}.</b> ${esc(a.porque)}`);
    else if (q.fu) partes.push(esc(q.fu));
    if (a && a.quem !== "banca" && a.recurso) partes.push(`<span class="ic-rec">⚖️ <b>Recurso${a.pedido === "anular" ? " (anulação)" : a.certa ? ` (alterar para ${esc(a.certa)})` : ""}:</b> ${esc(a.recurso)}${(() => { const e = efeitoRecurso(q, gab, a); return e > 0 ? ` <i>Se aceito: +${e} ponto para você.</i>` : e < 0 ? ` <i>Se aceito: −${-e} ponto para você.</i>` : ""; })()}</span>`);
    else if (gab && (gab.recurso || []).includes(q.n)) partes.push(`<span class="ic-rec">⚖️ <b>Recurso sugerido:</b> sua resposta coincide com a da IA, com confiança alta.</span>`);
    return partes.join("<br>");
  };
  const tot = ia.total, ac = gab ? gab.acertos : ia.acertos, pct = tot ? Math.round(ac / tot * 1000) / 10 : 0, m = minimoPct(f);
  const margem = m !== null && tot ? ac - Math.ceil(m / 100 * tot - 1e-9) : null;
  const pm = {}; ia.questoes.forEach(q => { if (!ref(q)) return; const k = q.m || "Outras"; pm[k] = pm[k] || [0, 0]; pm[k][1]++; if (certa(q)) pm[k][0]++; });
  const linhas = ia.questoes.map(q => `<tr class="${ref(q) ? (certa(q) ? "v" : "x") : ""}"><td>${q.n}</td><td>${esc(q.m || "")}</td><td><b>${esc(q.s || "—")}</b></td><td>${esc(q.g || "—")}</td>${gab ? `<td>${esc(gab.resp[q.n] === "X" ? "anul." : gab.resp[q.n] || "—")}</td>` : ""}<td>${ref(q) ? (certa(q) ? "✓" : "✗") : ""}</td><td class="ic-fu">${fund(q)}</td></tr>`).join("");
  const cand = nomeDoCandidato();
  $("impressao").innerHTML = `
    <div class="imp-cab">${x.logo ? `<img src="${x.logo}" alt="">` : ""}<div><h1>${esc(x.nome)}</h1>
      ${cand ? `<p class="imp-cand">Candidato(a): <b>${esc(cand)}</b></p>` : ""}
      <p>${esc([x.cargo, x.banca].filter(Boolean).join(" · "))}</p>
      <p>${esc([x.inscricao && "Inscrição nº " + x.inscricao, vagasNaLinha(x.vagas)].filter(Boolean).join(" · "))}</p></div></div>
    <div class="imp-fase">${gab ? `Correção pelo gabarito ${gab.tipo === "definitivo" ? "definitivo" : "preliminar"} da banca` : "Correção pelo Gemini (estimativa)"} · ${esc(f.nome || "")}${f.data ? " · prova em " + esc(fmtCurta(f.data)) : ""}</div>
    <div class="ic-res"><div class="ic-big">${ac} <span>de ${tot} (${fmtNum(pct)}%)</span></div>
      <div>${m !== null ? (pct >= m ? `<span class="ic-chip ok">✓ atinge a nota mínima (${fmtNum(m)}%)</span>` : `<span class="ic-chip no">abaixo da nota mínima (${fmtNum(m)}%)</span>`) : ""}${margem !== null && margem >= 0 ? ` <span class="ic-chip wr">margem de ${margem} ponto${margem === 1 ? "" : "s"}</span>` : margem !== null ? ` <span class="ic-chip wr">falta${-margem > 1 ? "m" : ""} ${-margem} ponto${-margem > 1 ? "s" : ""}</span>` : ""}</div>
      <p>${gab ? "Acertos contados com as letras que você marcou, lidas nas fotos do caderno e conferidas por você." : "Estimativa da IA. Vale conferir quando sair o gabarito preliminar da banca."}</p></div>
    <div class="imp-sec"><h3>Por matéria</h3><table class="ic-tab">${Object.entries(pm).map(([k, [a, n]]) => `<tr><td>${esc(k)}</td><td>${a} / ${n}</td></tr>`).join("")}</table></div>
    <div class="ic-sec"><h3>Respostas e fundamentos</h3><table class="ic-q"><thead><tr><th>Nº</th><th>Matéria</th><th>Você</th><th>IA</th>${gab ? "<th>Banca</th>" : ""}<th></th><th>Fundamento</th></tr></thead><tbody>${linhas}</tbody></table></div>
    <p class="imp-rod">Documento de estudo gerado pelo app Meus Concursos em ${esc(new Date().toLocaleString("pt-BR"))}. A análise da IA é uma estimativa; confira os fundamentos antes de recorrer.</p>`;
  const tituloAntigo = document.title, orgao = x.sigla || (String(x.nome || "").length > 28 ? siglaDoOrgao(x.nome) : x.nome);
  document.title = ["Meus Concursos", "Correção", cand.split(/\s+/)[0], orgao, f.nome].filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]/g, "-");
  setTimeout(() => { window.print(); setTimeout(() => { document.title = tituloAntigo; }, 1000); }, 80);
}

// fotos da prova: 1600 px no lado maior e JPEG 0,8 (legível para a IA e leve para o servidor do app)
function fotoLeve(f) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok({ inline_data: { mime_type: "image/jpeg", data: c.toDataURL("image/jpeg", 0.8).split(",")[1] } }); };
    img.onerror = () => falha(new Error(`não consegui abrir "${f.name}"`)); img.src = url;
  });
}

// fechar a janela da fase com a correção em andamento só minimiza (vira o selo no canto)
document.addEventListener("DOMContentLoaded", () => { const d = $("dlgRes"); if (d) d.addEventListener("close", () => { if (iaJob && iaJob.estado === "rodando" && !iaJob.min) { iaJob.min = true; desenharSeloIA(); } }); });

document.addEventListener("DOMContentLoaded", () => { const d = $("dlgIA"); if (d) d.addEventListener("close", () => setTimeout(desenharSeloDiv, 0)); });

// janela aberta (modal) deixa o resto da tela sem toque: o selo vai para dentro da janela de cima
function lugarDosSelos() {
  const ds = [...document.querySelectorAll("dialog[open]")], alvo = ds.length ? ds[ds.length - 1] : document.body;
  ["iaSelo", "divSelo"].forEach(id => { const el = document.getElementById(id); if (el && el.parentNode !== alvo) alvo.appendChild(el); });
}
new MutationObserver(lugarDosSelos).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["open"], childList: true });
