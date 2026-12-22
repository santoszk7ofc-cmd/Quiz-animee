
# Anime Quiz Multiplayer

Quiz online em tempo real com Node.js, Express e Socket.IO.

## Requisitos
- Node.js 18 ou superior
- npm

## Executar
1. Extraia o ZIP.
2. Abra o terminal dentro da pasta `quiz-multiplayer`.
3. Execute `npm install`.
4. Execute `npm start`.
5. Abra `http://localhost:3000` no navegador.

Para jogar com amigos em outros celulares/computadores, publique o projeto em um serviço que suporte Node.js e WebSockets (por exemplo, Render, Railway ou VPS). O GitHub Pages sozinho não hospeda o servidor Socket.IO.

## Conta de demonstração
- Usuário: `Jose`
- Senha: `Jose1234`

## Painel VIP
- Entre com a conta e clique em **Acesso VIP** no canto inferior.
- Senha de demonstração: `VIP2026`
- O painel recebe pergunta e resposta diretamente do servidor apenas para a sessão autenticada como administradora.

## Variáveis de ambiente recomendadas
Defina antes de publicar:
- `SESSION_SECRET`: segredo longo e aleatório para sessões.
- `ADMIN_PASSWORD`: senha forte do painel VIP.
- `DEMO_PASSWORD`: senha da conta de demonstração.
- `NODE_ENV=production`

Exemplo (Linux/macOS):
```bash
SESSION_SECRET="troque-por-um-segredo-longo" ADMIN_PASSWORD="uma-senha-forte" DEMO_PASSWORD="outra-senha-forte" NODE_ENV=production npm start
```

## Importante sobre segurança
Este projeto é uma base funcional/demo, não um sistema de autenticação empresarial. A conta de exemplo é compartilhada e deve ser substituída. Para produção, implemente cadastro individual, banco de dados, limitação de tentativas, HTTPS, armazenamento persistente, proteção CSRF e controles de acesso. A sessão em memória não é adequada para múltiplas instâncias/escala.

## Acervo
O arquivo `data/questions.json` contém 104 perguntas por anime (Naruto e One Piece), com 26 perguntas-base em quatro formulações/dificuldades. As perguntas são textos originais de trivia, não transcrições de episódios ou mangás.
