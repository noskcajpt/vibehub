# Configuração obrigatória do Supabase — VibeHub

O código do site está preparado para as funcionalidades descritas abaixo. Estas definições têm de ser ativadas no painel do projeto Supabase; não podem ser alteradas a partir de uma página estática do GitHub Pages.

## 1. Executar a migração SQL

1. Abre o projeto Supabase `nxurfosepxatjsbfqnks`.
2. Abre **SQL Editor → New query**.
3. Executa `supabase/security-account-features.sql`.
4. Executa `supabase/security-profiles-phone.sql` para retirar os campos de telefone do perfil público e guardá-los numa tabela privada.
5. Executa `supabase/restrict-public-profile-read-columns.sql` para limitar as colunas públicas e ocultar notas internas e cargos.
6. Confirma que nenhuma query apresenta erros.

Esta migração adiciona papéis de utilizador, registos de segurança, eliminação de conta, um bucket privado para anexos de mensagens e políticas RLS que exigem AAL2 quando o utilizador tem TOTP ativado. Por segurança, não tenta apagar ficheiros diretamente das tabelas internas do Storage. Limpa as referências antigas de anexos de chat na tabela de mensagens, mas os ficheiros antigos do bucket público têm de ser removidos separadamente através da Storage API ou do painel Storage. Até essa limpeza, quem tiver o URL antigo poderá ainda aceder ao ficheiro. A eliminação de conta também não apaga automaticamente ficheiros Storage nesta versão; essa limpeza precisa de uma Edge Function/Storage API com permissões de servidor. Não executar num projeto diferente.

## 2. URLs de autenticação

Em **Authentication → URL Configuration**:
- Site URL: `https://noskcajpt.github.io`
- Redirect URL: `https://noskcajpt.github.io/vibehub/`
- Redirect URL: `https://noskcajpt.github.io/vibehub/redefinir-palavra-passe.html`

Manter também os redirects exatos usados para confirmação de email e recuperação. Não usar curingas mais amplos do que o necessário.

## 3. Email e palavras-passe

Em **Authentication → Providers → Email**:
- Ativar confirmação de email.
- Confirmar o endereço de envio e o template de confirmação.
- Ativar a confirmação segura de alteração de email, se disponível.

Em **Authentication → Settings / Password** (a designação pode variar):
- Definir comprimento mínimo de 8 caracteres.
- Exigir letras e números, se a opção estiver disponível.
- Manter o hashing gerido pelo Supabase Auth; nunca guardar palavras-passe nas tabelas da aplicação.

## 4. Proteção contra abuso

Em **Authentication → Rate Limits**:
- Rever e manter limites de pedidos de email e tentativas de autenticação.
- O frontend já integra Cloudflare Turnstile e envia o token no registo e no login. A chave pública do site está no frontend e não é secreta.
- Em **Authentication → Bot and Abuse Protection / CAPTCHA**, selecionar Turnstile e configurar a chave secreta correspondente.
- Confirmar na Cloudflare que o hostname `noskcajpt.github.io` está autorizado.
- Nunca colocar a chave secreta no repositório nem no JavaScript do navegador.
- Ativar **Leaked Password Protection** para impedir palavras-passe conhecidas em fugas de dados.

Os limites, a chave secreta Turnstile e a proteção de palavras-passe comprometidas dependem da configuração do painel Supabase e têm de ser confirmados antes de abrir o registo ao público.

## 5. Login Google

Em **Authentication → Providers → Google**:
1. Criar OAuth Client ID e Client Secret na consola Google Cloud.
2. Configurar o callback URL indicado pelo Supabase.
3. Ativar Google no Supabase e guardar as credenciais.
4. Testar login, logout e retorno para `https://noskcajpt.github.io/vibehub/`.

O botão Google já está no frontend, mas só funcionará depois destes passos.

## 6. MFA

Em **Authentication → Multi-Factor Authentication**:
- Ativar TOTP.
- Definir a política de MFA adequada ao risco da aplicação.
- Testar inscrição, confirmação, novo login e desativação com uma conta de teste.

A interface VibeHub permite configurar TOTP e pede o código durante o login. A migração SQL também exige AAL2 nas operações privadas para contas com fator TOTP verificado.

## 7. Sessões

Em **Authentication → Sessions**:
- Definir duração máxima e duração de inatividade adequadas.
- Rever a expiração do JWT e a rotação de refresh tokens.
- Testar a opção de terminar todas as sessões.

## 8. Cookies HttpOnly e GitHub Pages

O VibeHub atual é uma aplicação estática no GitHub Pages e usa o cliente Supabase no navegador. Nesse modelo, a sessão padrão é gerida pelo cliente no browser; não é possível emitir cookies HttpOnly próprios a partir de GitHub Pages.

Para usar cookies HttpOnly/Secure/SameSite, será necessário migrar a camada de autenticação para um backend ou framework com SSR e gestão de cookies no servidor. Não é correto marcar este requisito como concluído na arquitetura atual.

## 9. Papéis de equipa

Depois da migração, todos os utilizadores começam com o papel `user`. Para promover uma conta a moderador ou administrador, fazê-lo apenas por SQL no painel, depois de confirmar o ID correto do utilizador:

```sql
update public.profiles
set role = 'admin'
where id = 'UUID-DO-UTILIZADOR';
```

Nunca permitir que o próprio utilizador altere o seu papel. O trigger da migração bloqueia essa tentativa.

## 10. RGPD — completar antes de abrir ao público

As páginas `termos.html` e `privacidade.html` são modelos iniciais. Inserir identidade e contacto do responsável pelo tratamento, bases legais, prazos de conservação, subcontratantes, região de alojamento, transferências internacionais, procedimento de exercício de direitos e informação sobre cookies/analytics. Pedir revisão jurídica adequada antes de recolher dados de pessoas reais.

## Checklist de validação

- [ ] Migração SQL executada sem erros.
- [ ] Confirmação de email recebida e link validado.
- [ ] Recuperação de palavra-passe recebida e link validado.
- [ ] Alteração de email confirmada.
- [ ] Login Google testado depois de configurar OAuth.
- [ ] TOTP testado num segundo dispositivo.
- [ ] Limites de tentativas e CAPTCHA testados.
- [ ] Eliminação de conta testada com conta descartável.
- [ ] Anexos de chat testados: apenas remetente e destinatário conseguem obter URLs temporários.
- [ ] Ficheiros antigos `/chat-` removidos do bucket público através do Storage API/Dashboard.
- [ ] Limpeza de ficheiros Storage na eliminação de conta implementada por Edge Function/Storage API antes de considerar essa parte concluída.
- [ ] Termos e política completados e revistos.
