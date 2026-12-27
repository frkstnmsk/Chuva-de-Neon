# Chuva de Neon — Ficha Digital

## Mesas separadas (multi-Mestre)

Cada Mestre cadastrado em `MESTRES` (dentro de `auth.js`) tem sua própria
mesa isolada no banco: fichas de jogador, NPCs, calendário, log de dados,
Godmode e o Gerenciador de Combate vivem em `mesas/{mesaId}/...` e nunca
aparecem pra outra mesa. O `mesaId` de cada mestre é o próprio login dele.

O único dado que continua compartilhado entre TODAS as mesas, de
propósito, é o Banco Global de Itens (`itensGlobais`) — assim os Mestres
podem reaproveitar o mesmo catálogo de armas/equipamentos.

Mesas e Mestres são criados e apagados no **Gerenciador de Mesas**
(`admin.html`, só administrador) — não precisa mexer no código. O login de
todo mundo (Mestre e jogador) é o **Firebase Authentication**: nenhuma
senha fica no código nem no banco. As regras de quem pode ler/gravar o quê
estão em `database.rules.json` (cole em Realtime Database → Regras).

Jogador escolhe a mesa (o Mestre) na aba **"Registrar Nova Ficha"**, na
tela de login. Essa escolha fica salva na ficha e não muda mais sozinha.
