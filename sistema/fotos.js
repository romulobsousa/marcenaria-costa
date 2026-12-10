/* =====================================================================
   Fotos dos móveis.

   Cada móvel do orçamento carrega a sua lista de fotos, e cada foto diz
   se aparece para o cliente ou se fica só para a marcenaria. É assim
   que a foto do armário velho do cliente convive com o render novo no
   mesmo lugar, sem uma vazar junto com a outra.

   O arquivo em si vai para a guarda 'fotos' do Supabase, reduzido aqui
   no navegador antes de subir: a foto de celular tem 4 ou 5 MB e nenhum
   orçamento precisa disso. Depois de reduzida fica em 200 a 500 KB, o
   que faz diferença no PDF e na página que o cliente abre no 4G.

   Quem esconde a foto não liberada é o banco, na função do link —
   não esta tela. Veja o banco-link.sql.
   ===================================================================== */

window.Fotos = (function () {
  'use strict';

  var GUARDA     = 'fotos';   // nome do bucket no Supabase
  var LADO_MAX   = 1600;      // px no lado maior: dá zoom no celular e não pesa
  var QUALIDADE  = 0.82;      // JPEG; acima disso o ganho não se vê
  var POR_MOVEL  = 8;         // teto por móvel, para o PDF não virar álbum

  function App() { return window.App; }

  function idDeFoto() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ------------------------------------------------------------------
     Endereço público da foto. O mesmo que a página do cliente usa.
     ------------------------------------------------------------------ */
  function url(caminho) {
    var cfg = window.CONFIG_ORCAMENTO || {};
    if (!caminho || !cfg.SUPABASE_URL) return '';
    return cfg.SUPABASE_URL + '/storage/v1/object/public/' + GUARDA + '/' + caminho;
  }

  /* ------------------------------------------------------------------
     As fotos de um móvel, e as que o cliente vê
     ------------------------------------------------------------------ */
  function doMovel(it) {
    return Array.isArray(it && it.fotos) ? it.fotos : [];
  }
  function liberadas(it) {
    return doMovel(it).filter(function (f) { return f && f.mostrar && f.caminho; });
  }

  /* ------------------------------------------------------------------
     Reduzir a imagem antes de subir

     Desenha num canvas no tamanho final e pede o JPEG de volta. O
     canvas também resolve de graça dois problemas: PNG gigante de
     print de tela vira JPEG leve, e a orientação que o celular grava
     no arquivo já chega aplicada pelo navegador.
     ------------------------------------------------------------------ */
  function preparar(arquivo) {
    return new Promise(function (ok, falhar) {
      if (!/^image\//.test(arquivo.type || '')) {
        return falhar(new Error('"' + arquivo.name + '" não é uma imagem.'));
      }

      var endereco = URL.createObjectURL(arquivo);
      var img = new Image();

      img.onload = function () {
        var escala = Math.min(1, LADO_MAX / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * escala));
        var h = Math.max(1, Math.round(img.height * escala));

        var tela = document.createElement('canvas');
        tela.width = w; tela.height = h;
        var pincel = tela.getContext('2d');
        // fundo branco: PNG com transparência não sai preto no JPEG
        pincel.fillStyle = '#ffffff';
        pincel.fillRect(0, 0, w, h);
        pincel.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(endereco);

        tela.toBlob(function (blob) {
          if (!blob) return falhar(new Error('Não consegui preparar "' + arquivo.name + '".'));
          ok({ blob: blob, largura: w, altura: h });
        }, 'image/jpeg', QUALIDADE);
      };

      img.onerror = function () {
        URL.revokeObjectURL(endereco);
        // o caso comum aqui é HEIC do iPhone aberto no Chrome do computador
        falhar(new Error('Não consegui abrir "' + arquivo.name +
                         '". Se for uma foto HEIC do iPhone, salve como JPEG antes.'));
      };

      img.src = endereco;
    });
  }

  /* ------------------------------------------------------------------
     Subir uma foto e devolver o registro que entra no móvel
     ------------------------------------------------------------------ */
  function subir(orcamentoId, arquivo) {
    if (!orcamentoId) {
      return Promise.reject(new Error('Salve o orçamento antes de anexar fotos.'));
    }
    return preparar(arquivo).then(function (pronta) {
      var id = idDeFoto();
      var caminho = orcamentoId + '/' + id + '.jpg';
      return App().sb.storage.from(GUARDA)
        .upload(caminho, pronta.blob, { contentType: 'image/jpeg', upsert: true })
        .then(function (r) {
          if (r.error) throw r.error;
          return {
            id: id,
            caminho: caminho,
            largura: pronta.largura,
            altura: pronta.altura,
            legenda: '',
            // nasce escondida de propósito: liberar é um ato seu, não um
            // descuido. Foto que o cliente não deveria ver não escapa
            // por esquecimento.
            mostrar: false
          };
        });
    });
  }

  /* ------------------------------------------------------------------
     Apagar o arquivo. Se falhar, não é motivo para travar nada: a foto
     já saiu do orçamento e o que resta é um arquivo órfão na guarda.
     ------------------------------------------------------------------ */
  function apagar(caminho) {
    if (!caminho) return Promise.resolve();
    return App().sb.storage.from(GUARDA).remove([caminho])
      .catch(function () { /* fica órfão; não atrapalha ninguém */ });
  }

  /* ------------------------------------------------------------------
     As fotos liberadas, carregadas, para o PDF

     O gerador do PDF é síncrono — ele desenha ponto a ponto e devolve o
     arquivo na hora. Imagem, porém, precisa ser buscada antes. Então
     quem vai gerar o PDF chama isto primeiro e passa o resultado
     adiante; o pdf.js só desenha o que já está na mão.

     Foto que não carregar é simplesmente deixada de fora: orçamento sem
     uma imagem é melhor do que orçamento nenhum.
     ------------------------------------------------------------------ */
  function paraPDF(orc) {
    var lista = [];
    (Array.isArray(orc && orc.itens) ? orc.itens : []).forEach(function (it) {
      liberadas(it).forEach(function (f) { lista.push(f); });
    });
    if (!lista.length) return Promise.resolve({});

    var mapa = {};
    return Promise.all(lista.map(function (f) {
      return fetch(url(f.caminho))
        .then(function (r) { return r.ok ? r.blob() : null; })
        .then(function (blob) { return blob ? comoTexto(blob) : null; })
        .then(function (dados) {
          if (dados) {
            mapa[f.caminho] = {
              dados: dados,
              largura: Number(f.largura) || 1600,
              altura: Number(f.altura) || 1200
            };
          }
        })
        .catch(function () {});
    })).then(function () { return mapa; });
  }

  function comoTexto(blob) {
    return new Promise(function (ok, falhar) {
      var leitor = new FileReader();
      leitor.onload = function () { ok(leitor.result); };
      leitor.onerror = function () { falhar(leitor.error); };
      leitor.readAsDataURL(blob);
    });
  }

  return {
    POR_MOVEL: POR_MOVEL,
    url: url,
    doMovel: doMovel,
    liberadas: liberadas,
    preparar: preparar,
    subir: subir,
    apagar: apagar,
    paraPDF: paraPDF
  };
})();
