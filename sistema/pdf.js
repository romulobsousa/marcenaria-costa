/* =====================================================================
   Geração do PDF do orçamento.
   Desenhado ponto a ponto com jsPDF: o texto sai selecionável e o
   arquivo fica leve (uns 30 KB), diferente de "printar" a tela.
   ===================================================================== */

window.gerarPDF = (function () {
  'use strict';

  var TINTA      = [27, 24, 18];
  var TINTA_2    = [86, 80, 63];
  var TINTA_3    = [139, 131, 113];
  var LATAO      = [143, 102, 32];
  var LINHA      = [214, 205, 188];
  var FUNDO_SUAVE= [246, 242, 234];

  var M = 42;              // margem
  var L = 595.28;          // largura A4 em pt
  var A = 841.89;          // altura A4 em pt

  function dinheiro(v) {
    return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', {
      minimumFractionDigits: 2, maximumFractionDigits: 2
    });
  }

  function dataBR(iso) {
    var d = iso ? new Date(iso) : new Date();
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function somaDias(iso, dias) {
    var d = iso ? new Date(iso) : new Date();
    d.setDate(d.getDate() + (Number(dias) || 0));
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function limpaTel(t) { return String(t || '').replace(/\D/g, ''); }

  /* ---------------------------------------------------------------
     As fotos liberadas de um móvel, desenhadas abaixo dele.

     As imagens chegam prontas em opcoes.imagens (caminho → dados),
     carregadas por quem chamou: este gerador é síncrono e desenha
     ponto a ponto, então não há como ele mesmo ir buscar na rede.
     Foto que não esteja no mapa é simplesmente pulada.
     --------------------------------------------------------------- */
  function desenhaFotos(doc, fotos, imagens, x, y, largura, nome) {
    var POR_LINHA = 3;
    var VAO       = 8;
    var lado = (largura - VAO * (POR_LINHA - 1)) / POR_LINHA;

    var prontas = fotos.filter(function (f) { return imagens[f.caminho]; });
    if (!prontas.length) return y;

    /* Uma altura só para todas as casas da grade.

       Sem isso, foto em pé e foto deitada no mesmo móvel ficam
       penduradas em alturas diferentes e a página vira um remendo. Com
       a altura única, a foto entra inteira na casa e centralizada:
       nada é cortado, e a sobra lê como moldura em vez de buraco.

       O teto é o quadrado — uma foto em pé não estica a grade além
       disso, senão um móvel sozinho come a página toda. */
    var alturaCasa = 0;
    prontas.forEach(function (f) {
      var img = imagens[f.caminho];
      alturaCasa = Math.max(alturaCasa, Math.min(lado, lado * img.altura / img.largura));
    });

    for (var k = 0; k < prontas.length; k += POR_LINHA) {
      if (y + alturaCasa > A - 110) {
        doc.addPage();
        y = M + 20;
        /* o resto das fotos cai numa página onde o nome do móvel não
           está mais: sem esta linha, o cliente vira a folha e encontra
           fotos soltas sem saber de que móvel são */
        if (nome) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
          doc.text(String(nome).toUpperCase() + '  ·  CONTINUAÇÃO', x, y);
          y += 14;
        }
      }

      prontas.slice(k, k + POR_LINHA).forEach(function (f, c) {
        var img = imagens[f.caminho];
        var escala = Math.min(lado / img.largura, alturaCasa / img.altura);
        var w = img.largura * escala;
        var h = img.altura * escala;
        var px = x + c * (lado + VAO) + (lado - w) / 2;
        var py = y + (alturaCasa - h) / 2;
        try {
          doc.addImage(img.dados, 'JPEG', px, py, w, h);
          doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]);
          doc.setLineWidth(0.4);
          doc.rect(px, py, w, h);
        } catch (e) { /* uma foto ruim não derruba o orçamento */ }
      });

      y += alturaCasa + VAO;
    }

    return y;
  }

  /* o cliente lê este PDF: telefone sai escrito como se fala */
  function telBonito(t) {
    var n = limpaTel(t);
    if (n.length === 11) return '(' + n.slice(0,2) + ') ' + n.slice(2,7) + '-' + n.slice(7);
    if (n.length === 10) return '(' + n.slice(0,2) + ') ' + n.slice(2,6) + '-' + n.slice(6);
    return String(t || '');
  }

  return function gerarPDF(orc, opcoes) {
    opcoes = opcoes || {};
    var emp = (window.CONFIG_ORCAMENTO && window.CONFIG_ORCAMENTO.empresa) || {};
    var jsPDFctor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!jsPDFctor) throw new Error('Biblioteca de PDF não carregou. Verifique sua conexão e recarregue a página.');

    var doc = new jsPDFctor({ unit: 'pt', format: 'a4', compress: true });
    var y = 0;
    /* fotos já carregadas, por caminho. Sem elas o PDF sai igual ao de
       antes — só texto e valores. */
    var imagens = opcoes.imagens || {};

    /* ---------------- cabeçalho ---------------- */
    /* A logomarca vem embutida em logo-dados.js. Se por algum motivo ela
       não estiver ali, o nome escrito entra no lugar e o PDF sai igual. */
    var logo = window.LOGO_ORCAMENTO;
    var alturaTopo = logo ? 128 : 108;

    doc.setFillColor(FUNDO_SUAVE[0], FUNDO_SUAVE[1], FUNDO_SUAVE[2]);
    doc.rect(0, 0, L, alturaTopo, 'F');
    doc.setFillColor(LATAO[0], LATAO[1], LATAO[2]);
    doc.rect(0, 0, L, 3, 'F');

    var yContato = 76;

    if (logo) {
      var larguraLogo = 112;
      var alturaLogo = larguraLogo * logo.altura / logo.largura;
      try {
        doc.addImage(logo.dados, 'JPEG', M, 22, larguraLogo, alturaLogo);
        yContato = 22 + alturaLogo + 16;
      } catch (e) {
        logo = null;                      // deu errado: cai no nome escrito
      }
    }

    if (!logo) {
      doc.setFont('times', 'bold');
      doc.setFontSize(21);
      doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
      doc.text(emp.nome || 'Marcenaria', M, 46);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
      doc.text((emp.subtitulo || '') + (emp.cidade ? '  ·  ' + emp.cidade : ''), M, 62);
    }

    var contato = [];
    if (emp.telefone) contato.push(emp.telefone);
    if (emp.site) contato.push(emp.site);
    if (emp.email) contato.push(emp.email);
    if (emp.documento) contato.push(emp.documento);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
    doc.text(contato.join('   ·   '), M, yContato);

    // bloco do número, à direita
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(LATAO[0], LATAO[1], LATAO[2]);
    doc.text('ORÇAMENTO', L - M, 42, { align: 'right' });

    doc.setFont('times', 'bold');
    doc.setFontSize(19);
    doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
    doc.text('Nº ' + String(orc.numero || 0).padStart(3, '0'), L - M, 62, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
    doc.text(dataBR(orc.criado_em), L - M, 76, { align: 'right' });

    y = alturaTopo + 32;

    /* ---------------- cliente ---------------- */
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
    doc.text('PARA', M, y);
    y += 15;

    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
    doc.text(orc.cliente_nome || 'Cliente', M, y);
    y += 15;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(TINTA_2[0], TINTA_2[1], TINTA_2[2]);
    var dadosCli = [];
    if (orc.cliente_telefone) dadosCli.push(telBonito(orc.cliente_telefone));
    if (orc.cliente_email) dadosCli.push(orc.cliente_email);
    if (orc.cliente_endereco) dadosCli.push(orc.cliente_endereco);
    if (dadosCli.length) { doc.text(dadosCli.join('   ·   '), M, y); y += 14; }

    y += 12;

    /* ---------------- tabela de itens ---------------- */
    var COL_DESC = M;
    var COL_QTD  = 348;
    var COL_UNIT = 408;
    var COL_TOT  = L - M;

    doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]);
    doc.setLineWidth(0.8);
    doc.line(M, y, L - M, y);
    y += 14;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
    doc.text('MÓVEL', COL_DESC, y);
    doc.text('QTD', COL_QTD, y, { align: 'right' });
    doc.text('VALOR UNIT.', COL_UNIT + 52, y, { align: 'right' });
    doc.text('TOTAL', COL_TOT, y, { align: 'right' });
    y += 8;
    doc.setLineWidth(0.5);
    doc.line(M, y, L - M, y);
    y += 16;

    var itens = Array.isArray(orc.itens) ? orc.itens : [];
    var subtotal = 0;

    itens.forEach(function (it) {
      var qtd = Number(it.qtd) || 0;
      var val = Number(it.valor) || 0;
      var tot = qtd * val;
      subtotal += tot;

      // quebra de página
      if (y > A - 210) {
        doc.addPage();
        y = M + 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
      var desc = doc.splitTextToSize(it.descricao || 'Item', COL_QTD - COL_DESC - 24);
      doc.text(desc, COL_DESC, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(TINTA_2[0], TINTA_2[1], TINTA_2[2]);
      doc.text(String(qtd), COL_QTD, y, { align: 'right' });
      doc.text(dinheiro(val), COL_UNIT + 52, y, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
      doc.text(dinheiro(tot), COL_TOT, y, { align: 'right' });

      var alturaDesc = desc.length * 12;
      y += alturaDesc;

      if (it.detalhes) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
        var det = doc.splitTextToSize(it.detalhes, COL_QTD - COL_DESC - 24);
        det.forEach(function (linha) {
          if (y > A - 190) { doc.addPage(); y = M + 20; }
          doc.text(linha, COL_DESC, y + 2);
          y += 11;
        });
        y += 2;
      }

      /* as fotos pegam a largura inteira da página, não só a coluna da
         descrição: render de cozinha apertado em 3 cm não vende nada */
      var fotos = (window.Fotos && window.Fotos.liberadas)
        ? window.Fotos.liberadas(it)
        : (Array.isArray(it.fotos) ? it.fotos.filter(function (f) {
            return f && f.mostrar && f.caminho;
          }) : []);
      if (fotos.length) {
        y = desenhaFotos(doc, fotos, imagens, M, y + 4, L - 2 * M, it.descricao);
      }

      y += 8;
      doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]);
      doc.setLineWidth(0.4);
      doc.line(M, y, L - M, y);
      y += 15;
    });

    /* ---------------- totais ---------------- */
    if (y > A - 190) { doc.addPage(); y = M + 20; }

    var desconto = Number(orc.desconto) || 0;
    var total = Math.max(0, subtotal - desconto);
    var xRot = 360;

    if (desconto > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(TINTA_2[0], TINTA_2[1], TINTA_2[2]);
      doc.text('Subtotal', xRot, y);
      doc.text(dinheiro(subtotal), COL_TOT, y, { align: 'right' });
      y += 16;
      doc.setTextColor(TINTA_2[0], TINTA_2[1], TINTA_2[2]);
      doc.text('Desconto', xRot, y);
      doc.text('- ' + dinheiro(desconto), COL_TOT, y, { align: 'right' });
      y += 18;
    }

    doc.setFillColor(FUNDO_SUAVE[0], FUNDO_SUAVE[1], FUNDO_SUAVE[2]);
    doc.roundedRect(xRot - 16, y - 14, L - M - xRot + 16, 38, 5, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(TINTA_2[0], TINTA_2[1], TINTA_2[2]);
    doc.text('TOTAL', xRot, y + 5);
    doc.setFont('times', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(LATAO[0], LATAO[1], LATAO[2]);
    doc.text(dinheiro(total), COL_TOT, y + 8, { align: 'right' });
    y += 48;

    /* ---------------- condições ---------------- */
    var cond = [];
    if (orc.prazo_entrega) cond.push(['Prazo de entrega', orc.prazo_entrega]);
    if (orc.forma_pagamento) cond.push(['Forma de pagamento', orc.forma_pagamento]);
    cond.push(['Validade desta proposta', somaDias(orc.criado_em, orc.validade_dias || 15) +
               ' (' + (orc.validade_dias || 15) + ' dias)']);

    if (cond.length) {
      if (y > A - 170) { doc.addPage(); y = M + 20; }
      doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]);
      doc.setLineWidth(0.8);
      doc.line(M, y, L - M, y);
      y += 18;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
      doc.text('CONDIÇÕES', M, y);
      y += 15;

      cond.forEach(function (c) {
        if (y > A - 120) { doc.addPage(); y = M + 20; }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
        doc.text(c[0], M, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(TINTA_2[0], TINTA_2[1], TINTA_2[2]);
        var txt = doc.splitTextToSize(String(c[1]), L - M - 178);
        doc.text(txt, M + 160, y);
        y += Math.max(14, txt.length * 12) + 4;
      });
      y += 6;
    }

    if (orc.observacoes) {
      if (y > A - 130) { doc.addPage(); y = M + 20; }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
      doc.text('OBSERVAÇÕES', M, y);
      y += 14;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(TINTA_2[0], TINTA_2[1], TINTA_2[2]);
      var obs = doc.splitTextToSize(String(orc.observacoes), L - 2 * M);
      obs.forEach(function (linha) {
        if (y > A - 100) { doc.addPage(); y = M + 20; }
        doc.text(linha, M, y);
        y += 12;
      });
    }

    /* ---------------- rodapé em todas as páginas ---------------- */
    var paginas = doc.internal.getNumberOfPages();
    for (var p = 1; p <= paginas; p++) {
      doc.setPage(p);
      doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]);
      doc.setLineWidth(0.5);
      doc.line(M, A - 52, L - M, A - 52);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(TINTA_3[0], TINTA_3[1], TINTA_3[2]);
      doc.text((emp.nome || '') + (emp.telefone ? '  ·  ' + emp.telefone : '') +
               (emp.site ? '  ·  ' + emp.site : ''), M, A - 36);
      if (paginas > 1) {
        doc.text('Página ' + p + ' de ' + paginas, L - M, A - 36, { align: 'right' });
      }
    }

    var nome = 'Orcamento-' + String(orc.numero || 0).padStart(3, '0') +
               (orc.cliente_nome ? '-' + orc.cliente_nome.trim().split(/\s+/)[0] : '') + '.pdf';
    nome = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]/g, '');

    if (opcoes.retornarBlob) return { blob: doc.output('blob'), nome: nome, total: total };
    doc.save(nome);
    return { nome: nome, total: total };
  };
})();
