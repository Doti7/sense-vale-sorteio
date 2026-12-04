/**
 * Recebe as inscrições da página do sorteio e grava na planilha "Inscrições Sorteio Vale".
 *
 * COMO INSTALAR
 * 1. Abra a planilha > Extensões > Apps Script. Apague o código que estiver lá e cole este arquivo.
 * 2. Salve. Clique em Implantar > Nova implantação > tipo "App da Web".
 *      Executar como: Eu
 *      Quem pode acessar: Qualquer pessoa
 * 3. Autorize quando o Google pedir. Copie a "URL do app da Web" (termina em /exec).
 * 4. Cole essa URL em form.endpoint, no arquivo sense-vale-core.js.
 * Se alterar este código depois, use Implantar > Gerenciar implantações > editar > Nova versão.
 *
 * As colunas existentes (Nome, Email, WhatsApp, Pedala) são preservadas; as demais são criadas à direita.
 */
var ABA = 'Página1';

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(ABA) || ss.getSheets()[0];

    var a = d.atribuicao || {}, ids = d.ids || {};
    var dados = {
      'Nome': d.nome, 'Email': d.email, 'WhatsApp': d.whatsapp, 'Pedala': d.perfil_pedal,
      'Data/Hora': Utilities.formatDate(new Date(d.timestamp || Date.now()), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'),
      'Aceita novidades': d.aceita_novidades ? 'Sim' : 'Não',
      'Aceite Regulamento e Privacidade': d.consentimento_lgpd ? 'Sim' : 'Não',
      'ID da inscrição': d.event_id,
      'utm_source': a.utm_source, 'utm_medium': a.utm_medium, 'utm_campaign': a.utm_campaign,
      'utm_content': a.utm_content, 'fbclid': a.fbclid, 'gclid': a.gclid,
      'Referrer': a.referrer, 'ga_client_id': ids.ga_client_id, 'fbp': ids.fbp, 'fbc': ids.fbc,
      'Página': d.page_url
    };

    // cabeçalhos: usa os existentes e acrescenta os que faltam
    var lastCol = Math.max(sh.getLastColumn(), 1);
    var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    if (head.join('') === '') head = [];
    Object.keys(dados).forEach(function (k) {
      if (head.indexOf(k) === -1) head.push(k);
    });
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');

    // evita duplicidade (mesmo ID de inscrição)
    var colId = head.indexOf('ID da inscrição') + 1;
    if (d.event_id && sh.getLastRow() > 1) {
      var ids_ = sh.getRange(2, colId, sh.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < ids_.length; i++) {
        if (String(ids_[i][0]) === String(d.event_id)) return resposta({ ok: true, duplicado: true });
      }
    }

    var linha = head.map(function (h) {
      var v = dados[h];
      if (v === undefined || v === null) return '';
      v = String(v);
      // evita que a planilha interprete texto como fórmula
      if (/^[=+\-@]/.test(v)) v = "'" + v;
      return v;
    });
    var r = sh.getLastRow() + 1;
    sh.getRange(r, 1, 1, linha.length).setNumberFormat('@').setValues([linha]);
    return resposta({ ok: true });
  } catch (err) {
    return resposta({ ok: false, erro: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function doGet() { return resposta({ ok: true, mensagem: 'Endpoint ativo' }); }

function resposta(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
