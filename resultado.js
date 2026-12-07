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
    <div class="dlg-head"><div style="flex:1;min-width:0"><h2>${esc(f.nome || "Fase " + (i + 1))}</h2><p class="sub">${esc(x.nome)}${f.data ? " · prova em " + esc(fmtCurta(f.data)) : ""}</p></div><button type="button" class="close" data-close aria-label="Fechar">×</button></div>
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
    <div class="res-anexo">
      <button type="button" class="fase-res-bt" id="rsAnexar">📎 Juntar resultado (PDF)</button>
      <input type="file" accept="application/pdf,.pdf" id="rsArq" hidden>
      <span class="note" id="rsStatus">${f.resultado_arquivo ? "Juntado: " + esc(f.resultado_arquivo.nome) : "O app procura seu nº de inscrição e preenche nota e classificação."}</span>
    </div>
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
  if (resAtual.ia) f.ia = resAtual.ia;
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
  if (v && v.closest("#verConteudo")) { const x = itens.find(z => z.id === $("verConteudo").dataset.id), f = x && x.fases[+v.dataset.iaver]; if (f && f.ia) verCorrecaoIA(x, f, f.ia, false); return; }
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
  const ia = resAtual.ia, n = resAtual.docs.length;
  if (ia && !resAtual.refazer) {
    const conf = (ia.conferir || []).length, m = minimoPct(resAtual.f), pct = ia.total ? Math.round(ia.acertos / ia.total * 1000) / 10 : null;
    box.innerHTML = `<div class="ia-ok"><div><b>✓ Corrigido pelo Gemini</b> <span class="note">· ${esc(new Date(ia.quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))} · ${ia.acertos} de ${ia.total}</span></div>
      <div>${m !== null && pct !== null ? (pct >= m ? `<span class="chip ok">✓ atinge a nota mínima (${fmtNum(m)}%)</span>` : `<span class="chip warn">abaixo da nota mínima (${fmtNum(m)}%)</span>`) : ""}${conf ? ` <span class="chip warn">${conf} para conferir</span>` : ""}</div>
      <div class="ia-linha"><button type="button" class="mini-bt" id="rsIAver">📄 Ver correção</button><button type="button" class="mini-bt" id="rsIAgab">📎 Gabarito da banca</button><button type="button" class="mini-bt" id="rsIArefazer">↻ Corrigir de novo</button></div></div>`;
    $("rsIAver").onclick = () => verCorrecaoIA(resAtual.x, resAtual.f, resAtual.ia, true);
    $("rsIArefazer").onclick = () => { resAtual.refazer = true; desenharBlocoIA(); };
    $("rsIAgab").onclick = () => { $("rsFonte").value = "preliminar"; desenharBlocoIA(); $("rsGab").click(); };
    return;
  }
  box.innerHTML = `<div class="ia-linha"><button type="button" class="mini-bt" id="rsDocsBt">📎 Caderno e rascunho do gabarito${n ? ` <span class="cont">${n}</span>` : ""}</button><input type="file" id="rsDocs" accept="image/*,application/pdf" multiple hidden>
      <button type="button" class="mini-ia" id="rsIAcorrigir"${n ? "" : " disabled"}>✨ Corrigir com o Gemini</button></div>
    <p class="note" id="rsIAst" style="margin:4px 0 0;font-size:12px">Fotos ou PDF · a correção leva de 5 a 8 minutos.</p>`;
  $("rsDocsBt").onclick = () => $("rsDocs").click();
  $("rsDocs").onchange = () => { resAtual.docs.push(...$("rsDocs").files); desenharBlocoIA(); };
  $("rsIAcorrigir").onclick = corrigirComIA;
}
async function corrigirComIA() {
  const { x, f, docs } = resAtual, st = () => $("rsIAst");
  if (typeof iaLigada === "function" && !iaLigada()) { st().textContent = "A IA não está disponível: confira sua chave do Gemini no seu perfil."; return; }
  $("rsIAcorrigir").disabled = true; $("rsDocsBt").disabled = true;
  const total = +(f.objetivas && f.objetivas.total) || 0;
  const instr = `Você é professor especialista em concursos para ${x.cargo || "carreiras jurídicas"}${x.banca ? ` (banca ${x.banca})` : ""}. Os arquivos são páginas do CADERNO DE QUESTÕES de uma prova objetiva de múltipla escolha, com as marcações feitas à mão pelo candidato no próprio caderno, e/ou o RASCUNHO DO GABARITO (papel em que o candidato anotou as letras que passou para a folha de respostas).
TAREFA 1: para cada questão cujo enunciado e alternativas aparecem COMPLETOS nestes arquivos{FAIXA}, resolva-a você mesmo, sem olhar a marcação do candidato, com base na lei e na jurisprudência mais recente do STF e do STJ. Informe a letra correta, a matéria, a confiança ("alta", "media" ou "baixa": baixa quando depender de fatos muito recentes, lei muito nova ou houver duas alternativas defensáveis) e um fundamento curto (até 120 caracteres, citando artigo, súmula ou tema quando houver).
TAREFA 2: leia a letra que o candidato escolheu em cada questão (marcação no caderno ou letra anotada no rascunho do gabarito; se os dois existirem, vale o rascunho do gabarito). Quando houver DUAS alternativas marcadas e uma delas estiver indicada com seta, círculo, "ok", visto ou outro destaque, essa indicada é a escolhida. Use "?" só quando não der para saber qual foi a escolhida (duas marcas sem indicação, rasura ou ilegível).
Responda só em JSON: {"questoes":[{"n":número,"materia":string,"gabarito":"A"|"B"|"C"|"D"|"E","confianca":"alta"|"media"|"baixa","fundamento":string}],"marcacoes":{"<número>":"A".."E" ou "?"}}`;
  const questoes = {}, marc = {};
  const juntar = r => {
    for (const q of (r && r.questoes) || []) { const n = parseInt(q.n, 10), g = String(q.gabarito || "").trim().toUpperCase().charAt(0); if (!n || !"ABCDE".includes(g) || !g) continue;
      const peso = { alta: 3, media: 2, baixa: 1 }[q.confianca] || 1; if (!questoes[n] || peso > questoes[n].peso) questoes[n] = { n, g, m: String(q.materia || "").slice(0, 40), c: q.confianca || "media", fu: String(q.fundamento || "").slice(0, 160), peso }; }
    for (const [k, v] of Object.entries((r && r.marcacoes) || {})) { const n = parseInt(k, 10), L = String(v || "").trim().toUpperCase().charAt(0); if (n && ("ABCDE?".includes(L)) && L && (!marc[n] || marc[n] === "?")) marc[n] = L; }
  };
  try {
    const pdfs = docs.filter(d => /pdf/i.test(d.type) || /\.pdf$/i.test(d.name)), fotos = docs.filter(d => !pdfs.includes(d));
    const partesFotos = await Promise.all(fotos.map(fotoLeve)), partesPdf = await Promise.all(pdfs.map(fotoParaParte));
    // lotes pequenos (cada chamada precisa terminar em cerca de 1 minuto no servidor): 3 fotos com 1 de sobreposição,
    // ou 10 questões por vez no PDF; 3 chamadas ao mesmo tempo; quem falhar tenta de novo no fim
    const lotes = [];
    if (partesPdf.length) { const faixas = Math.ceil((total || 100) / 10); for (let k = 0; k < faixas; k++) lotes.push({ partes: partesPdf, faixa: ` (APENAS as questões ${k * 10 + 1} a ${(k + 1) * 10})` }); }
    for (let k = 0; k < partesFotos.length; k += 2) lotes.push({ partes: partesFotos.slice(Math.max(0, k - 1), k + 2), faixa: "" });
    let feitos = 0, ultimoErro = "";
    const falhos = [];
    const espera = ms => new Promise(r => setTimeout(r, ms));
    const rodar = async lote => {
      for (let t = 0; t < 2; t++) {   // falha de conexão: espera um pouco e tenta outra vez
        try { juntar(await gemini(instr.replace("{FAIXA}", lote.faixa), { partes: lote.partes, ms: 150000, temperatura: 0 })); return true; }
        catch (e) { ultimoErro = /failed to fetch|networkerror|load failed/i.test(e.message || "") ? "falha de conexão com o servidor do app" : (e.message || String(e)); await espera(4000); }
      }
      return false;
    };
    const status = () => { st().textContent = `Corrigindo… parte ${feitos} de ${lotes.length}${falhos.length ? ` · ${falhos.length} para tentar de novo` : ""}`; };
    let prox = 0;
    const trabalhador = async () => { while (prox < lotes.length) { const l = lotes[prox++]; if (!(await rodar(l))) falhos.push(l); feitos++; status(); } };
    status();
    await trabalhador();   // uma parte por vez: o servidor do app recusa várias chamadas pesadas ao mesmo tempo
    const restantes = [];
    for (let k = 0; k < falhos.length; k++) { st().textContent = `Tentando de novo… ${k + 1} de ${falhos.length}`; if (!(await rodar(falhos[k]))) restantes.push(falhos[k]); }
    if (restantes.length === lotes.length) throw new Error(ultimoErro || "a IA não respondeu");
    resAtual.partesFalhas = restantes.length;
    const nums = Object.keys(questoes).map(Number).sort((a, b) => a - b);
    if (!nums.length) throw new Error("não encontrei questões nos arquivos");
    const lista = nums.map(n => ({ n, s: marc[n] || "", g: questoes[n].g, m: questoes[n].m, c: questoes[n].c, fu: questoes[n].fu }));
    resAtual.ia = calcularIA({ quando: new Date().toISOString(), questoes: lista, total: total || nums.length });
    if (total) { const tem = new Set(nums); resAtual.ia.faltando = []; for (let n = 1; n <= total; n++) if (!tem.has(n)) resAtual.ia.faltando.push(n); }
    resAtual.refazer = false;
    verCorrecaoIA(x, f, resAtual.ia, true);
  } catch (e) {
    st().textContent = "A correção não terminou: " + e.message + ". Tente de novo (fotos nítidas, com as páginas inteiras).";
    $("rsIAcorrigir").disabled = false; $("rsDocsBt").disabled = false;
  }
}
// acertos, matérias e questões para conferir (marcação em dúvida ou confiança baixa)
function calcularIA(ia) {
  ia.acertos = ia.questoes.filter(q => q.s && q.s === q.g).length;
  const pm = {}; ia.questoes.forEach(q => { const k = q.m || "Outras"; pm[k] = pm[k] || [0, 0]; pm[k][1]++; if (q.s === q.g) pm[k][0]++; });
  ia.materias = Object.entries(pm).map(([m, [a, n]]) => ({ m, a, n }));
  if (!ia.duvidaMarc) ia.duvidaMarc = ia.questoes.filter(q => !q.s || q.s === "?").map(q => q.n);   // a lista fica fixa enquanto a pessoa responde
  ia.conferir = ia.questoes.filter(q => q.c === "baixa").map(q => q.n);
  return ia;
}
function verCorrecaoIA(x, f, ia, podeUsar, gab) {
  gab = gab || ((resAtual && resAtual.f === f) ? resAtual.gab : f.gab) || null;
  const tot = ia.total, pct = tot ? Math.round(ia.acertos / tot * 1000) / 10 : 0, m = minimoPct(f);
  const margem = m !== null ? Math.round((pct - m) / 100 * tot) : null;
  const erradas = ia.questoes.filter(q => q.s && q.s !== "?" && q.s !== q.g);
  const qHTML = q => `<details class="ia-q"><summary><b>${q.n}</b> Sua ${esc(q.s || "—")} · Gemini ${esc(q.g)}${gab && gab.resp[q.n] ? ` · Banca ${esc(gab.resp[q.n] === "X" ? "anulada" : gab.resp[q.n])}` : ""} ${q.s === ((gab && gab.resp[q.n] && gab.resp[q.n] !== "X") ? gab.resp[q.n] : q.g) || (gab && gab.resp[q.n] === "X") ? `<span class="v">✓</span>` : `<span class="x">✗</span>`}${gab && gab.recurso.includes(q.n) ? ` <span class="note">· recurso sugerido</span>` : ""}${q.c === "baixa" ? ` <span class="note">· confiança baixa</span>` : ""}</summary><p class="note">${esc(q.m ? q.m + ". " : "")}${esc(q.fu || "")}</p></details>`;
  $("iaConteudo").innerHTML = `
    <div class="dlg-head"><div style="flex:1;min-width:0"><h2>Correção pelo Gemini</h2><p class="sub">${esc(f.nome || "")} · ${esc(x.nome)}</p></div><button type="button" class="close" data-close aria-label="Fechar">×</button></div>
    <div class="ia-resumo"><div class="ia-big">${ia.acertos} <span>de ${tot} (${fmtNum(pct)}%)</span></div>
      <div>${m !== null ? (pct >= m ? `<span class="chip ok">✓ atinge a nota mínima (${fmtNum(m)}%)</span>` : `<span class="chip warn">abaixo da nota mínima (${fmtNum(m)}%)</span>`) : ""}${margem !== null && Math.abs(margem) <= 3 ? ` <span class="chip warn">${margem >= 0 ? `margem de ${margem} ponto${margem === 1 ? "" : "s"}` : `falta${-margem > 1 ? "m" : ""} ${-margem} ponto${-margem > 1 ? "s" : ""}`}</span>` : ""}</div>
      <p class="note">Estimativa da IA. Vale conferir quando sair o gabarito preliminar da banca.</p></div>
    ${(ia.faltando || []).length ? `<div class="note crit"><div><b>Questões não corrigidas:</b> ${ia.faltando.length > 12 ? ia.faltando.length + " questões" : ia.faltando.join(", ")}. A IA não conseguiu ler essas questões nas fotos; a nota acima não conta com elas. Use “Corrigir de novo” com fotos mais nítidas dessas páginas.</div></div>` : ""}
    ${ia.duvidaMarc.length ? `<div><h4>Marcações a confirmar</h4><p class="note">O Gemini não conseguiu ler com certeza. Informe a letra que você marcou:</p><div class="ia-marc">${ia.duvidaMarc.map(n => `<label><b>${n}</b><select data-iamarc="${n}"><option value="">—</option>${"ABCDE".split("").map(L => `<option${(ia.questoes.find(q => q.n === n) || {}).s === L ? " selected" : ""}>${L}</option>`).join("")}</select></label>`).join("")}</div></div>` : ""}
    ${ia.conferir.length ? `<div><h4>Questões para conferir (confiança baixa)</h4>${ia.questoes.filter(q => ia.conferir.includes(q.n)).map(qHTML).join("")}</div>` : ""}
    <div><h4>Por matéria</h4><table class="ia-tab">${ia.materias.map(r => `<tr><td>${esc(r.m)}</td><td>${r.a} / ${r.n}</td></tr>`).join("")}</table></div>
    <div><h4>Suas respostas × Gemini <span class="note">(${erradas.length} diferentes)</span></h4>${erradas.map(qHTML).join("") || `<p class="note">Nenhuma diferença.</p>`}
      <details class="ia-q"><summary class="note">Ver todas as ${ia.questoes.length} questões</summary>${ia.questoes.map(qHTML).join("")}</details></div>
    ${gab ? `<div><h4>Gabarito ${gab.tipo} da banca</h4><p class="note" style="color:var(--ink)"><b>${gab.acertos} acertos</b>${gab.recurso.length ? ` · recurso sugerido: ${gab.recurso.join(", ")}` : " · nenhum recurso sugerido"}${gab.anuladas.length ? ` · anuladas: ${gab.anuladas.join(", ")}` : ""}</p></div>` : ""}
    <div class="actions" style="justify-content:space-between"><button type="button" class="mini-bt" id="iaPdf">📄 Baixar correção (PDF)</button><span style="display:flex;gap:8px">${podeUsar ? `<button type="button" id="iaFechar">Voltar</button><button type="button" class="primary" id="iaUsar">Usar este resultado</button>` : `<button type="button" data-close>Fechar</button>`}</span></div>`;
  $("iaPdf").onclick = () => imprimirCorrecao(x, f, ia, gab);
  $("iaConteudo").querySelectorAll("[data-iamarc]").forEach(sel => sel.onchange = () => {
    const q = ia.questoes.find(z => z.n === +sel.dataset.iamarc); if (q) q.s = sel.value || "?";
    calcularIA(ia); verCorrecaoIA(x, f, ia, podeUsar);
  });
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
  st.textContent = "Lendo o gabarito…";
  try {
    const pdf = /pdf/i.test(arq0.type) || /\.pdf$/i.test(arq0.name);
    const texto = pdf ? (await textoDoPdf(arq0, 60)).slice(0, 60000) : "";
    const tipoCad = (String(f.obs || "") + " " + String(x.obs || "")).match(/tipo\s*0?(\d)/i);
    const p = `${pdf ? "Texto de um" : "Imagem de um"} GABARITO de prova objetiva de concurso. Extraia o gabarito do cargo "${x.cargo || ""}"${tipoCad ? `, caderno/tipo ${tipoCad[1]}` : ", caderno/tipo 1 (ou o único, se não houver tipos)"}. Para cada questão, a letra correta; questão anulada: "X". Diga também se o gabarito é "preliminar" ou "definitivo". Responda só em JSON: {"tipo":"preliminar"|"definitivo","cargo":string,"caderno":string,"respostas":{"<número>":"A".."E" ou "X"}}${pdf ? "\n\nTEXTO:\n" + texto : ""}`;
    const r = await gemini(p, { ms: 180000, temperatura: 0, ...(pdf ? {} : { partes: [await fotoParaParte(arq0)] }) });
    const resp = {}; Object.entries(r.respostas || {}).forEach(([k, v]) => { const n = parseInt(k, 10), L = String(v || "").trim().toUpperCase().charAt(0); if (n && "ABCDEX".includes(L) && L) resp[n] = L; });
    const nums = Object.keys(resp); if (nums.length < 10) throw new Error("não encontrei o gabarito do seu cargo nesse arquivo");
    let acertos = 0; const recurso = [], anuladas = [];
    for (const q of ia.questoes) {
      const b = resp[q.n]; if (!b) continue;
      if (b === "X") { anuladas.push(q.n); acertos++; continue; }
      if (q.s === b) acertos++;
      else if (q.s && q.s === q.g && q.c === "alta") recurso.push(q.n);   // você marcou o que o Gemini, com confiança alta, considera certo
    }
    resAtual.gab = { tipo: r.tipo === "definitivo" ? "definitivo" : "preliminar", resp, acertos, recurso, anuladas, quando: new Date().toISOString(), cargo: r.cargo || "", caderno: r.caderno || "" };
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
  } catch (e) { st.textContent = "Não consegui ler o gabarito: " + e.message + "."; }
}

// ---------- correção em PDF (impressão do navegador: "Salvar como PDF") ----------
function imprimirCorrecao(x, f, ia, gab) {
  const linhas = ia.questoes.map(q => { const b = gab && gab.resp[q.n]; const certa = b && b !== "X" ? b : q.g; const ok = b === "X" || q.s === certa;
    return `<tr><td>${q.n}</td><td>${esc(q.m || "")}</td><td>${esc(q.s || "—")}</td><td>${esc(q.g)}${q.c === "baixa" ? "*" : ""}</td>${gab ? `<td>${esc(b === "X" ? "anulada" : b || "—")}</td>` : ""}<td>${ok ? "✓" : "✗"}</td><td>${esc(q.fu || "")}</td></tr>`; }).join("");
  const ac = gab ? gab.acertos : ia.acertos, tot = ia.total;
  $("impressao").innerHTML = `<div style="font:10pt/1.4 sans-serif">
    <h2 style="margin:0">Correção da prova objetiva · ${esc(f.nome || "")}</h2><p style="margin:2px 0 10px">${esc(x.nome)}${x.cargo ? " · " + esc(x.cargo) : ""}${f.data ? " · prova em " + esc(fmtCurta(f.data)) : ""}</p>
    <p><b>${ac} de ${tot} (${fmtNum(Math.round(ac / tot * 1000) / 10)}%)</b> ${gab ? `pelo gabarito ${gab.tipo} da banca` : "pela correção do Gemini (estimativa)"}${minimoPct(f) !== null ? ` · nota mínima ${fmtNum(minimoPct(f))}%` : ""}</p>
    ${gab && gab.recurso.length ? `<p>Recurso sugerido: questões ${gab.recurso.join(", ")}.</p>` : ""}${gab && gab.anuladas.length ? `<p>Anuladas: ${gab.anuladas.join(", ")}.</p>` : ""}
    <table style="border-collapse:collapse;width:100%" border="1" cellpadding="3"><tr><th>Nº</th><th>Matéria</th><th>Sua</th><th>Gemini</th>${gab ? "<th>Banca</th>" : ""}<th></th><th>Fundamento</th></tr>${linhas}</table>
    <p style="font-size:8pt">* confiança baixa. Documento de estudo gerado pelo app Meus Concursos; a correção da IA é uma estimativa.</p></div>`;
  setTimeout(() => window.print(), 80);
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
