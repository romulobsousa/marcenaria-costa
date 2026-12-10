-- =====================================================================
-- Marcenaria Costa — guarda das fotos dos móveis
-- Cole no SQL Editor do Supabase e clique em RUN. Roda uma vez só.
--
-- As fotos em si moram aqui, na guarda de arquivos. Quem guarda QUAL
-- foto é de QUAL móvel é o próprio orçamento: cada móvel carrega uma
-- lista de fotos dentro de orcamentos.itens, e cada foto nessa lista
-- diz se aparece para o cliente ou se é só sua.
--
-- Por isso não existe tabela nova aqui: foto apagada do móvel sai do
-- orçamento junto, sem sobrar registro solto para arrumar depois.
-- =====================================================================

-- Espaço das fotos. É "público" no mesmo sentido do bucket de PDFs: o
-- link abre sem senha, porque é assim que a foto carrega no celular do
-- cliente. O caminho tem o UUID do orçamento e o UUID da foto, então
-- ninguém adivinha o endereço da foto de outro cliente.
--
-- 6 MB por arquivo é folga: o sistema reduz a imagem no próprio
-- navegador antes de subir, e o que chega aqui costuma ter 200 a 500 KB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 6291456,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 6291456,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- ---------------------------------------------------------------------
-- Quem pode fazer o quê
--
-- Diferente dos PDFs, aqui a escrita é de toda a equipe, não só sua: o
-- marceneiro que foi medir precisa poder subir a foto do lugar na hora,
-- e o orçamento é de quem criou, não de quem fotografou.
-- ---------------------------------------------------------------------
drop policy if exists "qualquer um le as fotos"   on storage.objects;
drop policy if exists "equipe envia fotos"        on storage.objects;
drop policy if exists "equipe atualiza fotos"     on storage.objects;
drop policy if exists "equipe apaga fotos"        on storage.objects;

-- leitura: aberta, para a foto carregar na página do cliente
create policy "qualquer um le as fotos"
  on storage.objects for select
  using (bucket_id = 'fotos');

-- gravação: só quem está na equipe e liberado
create policy "equipe envia fotos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.meu_papel() is not null);

create policy "equipe atualiza fotos"
  on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.meu_papel() is not null);

create policy "equipe apaga fotos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.meu_papel() is not null);

-- =====================================================================
-- Depois desta, rode também o banco-link.sql de novo: é lá que mora a
-- regra que esconde do cliente a foto que você não liberou.
-- =====================================================================
