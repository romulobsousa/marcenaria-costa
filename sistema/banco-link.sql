-- =====================================================================
-- Marcenaria Costa — leitura pública de um orçamento pelo link
-- Cole no SQL Editor do Supabase e clique em RUN. Roda uma vez só.
--
-- Por que uma função e não uma permissão de leitura na tabela:
-- liberar a tabela deixaria qualquer pessoa com a chave pública do site
-- listar TODOS os seus orçamentos. Esta função devolve um, e só um,
-- e apenas quando quem chama já sabe o UUID exato — que só existe no
-- link que você mandou para aquele cliente.
-- =====================================================================

-- ---------------------------------------------------------------------
-- As fotos liberadas de cada móvel
--
-- Cada móvel carrega uma lista de fotos, e cada foto diz se aparece
-- para o cliente. A escolha tem de ser aplicada AQUI, no banco, e não
-- na página: o caminho da foto abre sem senha, então mandar o caminho
-- e pedir para a página não mostrar seria o mesmo que mostrar.
--
-- Esta função reescreve a lista de móveis deixando, em cada um, só as
-- fotos marcadas — e de cada foto manda só o que a página precisa para
-- desenhar. O 'mostrar' não sai daqui.
-- ---------------------------------------------------------------------
create or replace function public.itens_sem_foto_escondida(p_itens jsonb)
returns jsonb
language sql
immutable
as $$
  select coalesce(
    jsonb_agg(
      (t.item - 'fotos') || jsonb_build_object('fotos', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'caminho', f.value->>'caminho',
                 'legenda', coalesce(f.value->>'legenda', ''),
                 'largura', nullif(f.value->>'largura', '')::int,
                 'altura',  nullif(f.value->>'altura',  '')::int))
        from jsonb_array_elements(coalesce(t.item->'fotos', '[]'::jsonb)) f
        where coalesce((f.value->>'mostrar')::boolean, false)
          and coalesce(f.value->>'caminho', '') <> ''
      ), '[]'::jsonb))
      order by t.ord),
    '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb))
       with ordinality as t(item, ord);
$$;

create or replace function public.orcamento_por_link(p_id uuid)
returns json
language sql
security definer
set search_path = public
as $$
  select json_build_object(
    'numero',          o.numero,
    'criado_em',       o.criado_em,
    'cliente_nome',    o.cliente_nome,
    'cliente_endereco',o.cliente_endereco,
    'itens',           public.itens_sem_foto_escondida(o.itens::jsonb),
    'desconto',        o.desconto,
    'prazo_entrega',   o.prazo_entrega,
    'forma_pagamento', o.forma_pagamento,
    'observacoes',     o.observacoes,
    'validade_dias',   o.validade_dias,
    'status',          o.status,
    -- caminho do PDF dentro da guarda de arquivos, para o botão "Baixar em PDF"
    'pdf',             o.user_id::text || '/' || o.id::text || '.pdf'
  )
  from public.orcamentos o
  where o.id = p_id
    and o.status in ('enviado','aprovado')   -- rascunho não vaza por link
  limit 1;
$$;

-- Repare no que NÃO sai: telefone e e-mail do cliente, e nada de outros
-- orçamentos. Rascunhos e recusados também não abrem. E, dos móveis,
-- não sai nenhuma foto que você não tenha liberado.

revoke all on function public.orcamento_por_link(uuid) from public;
grant execute on function public.orcamento_por_link(uuid) to anon, authenticated;

-- A função das fotos é chamada por dentro da de cima, que é security
-- definer; ninguém precisa alcançá-la de fora.
revoke all on function public.itens_sem_foto_escondida(jsonb) from public;
