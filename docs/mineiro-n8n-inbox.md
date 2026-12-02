# Mineiro: ponte de leitura para o n8n

- O CRM continua recebendo pelo conector oficial WhatsApp Business do Lovable. O n8n local faz somente requisições HTTPS de saída; não precisa ser exposto à internet.
- Configure no Lovable Cloud o secret de servidor `MINEIRO_N8N_READ_TOKEN` com 32 bytes aleatórios em base64url (43 caracteres ou mais). No n8n, crie uma credencial Header Auth com `Authorization` e valor `Bearer <token>`. Nunca coloque o segredo no JSON, GitHub ou chat.
- `GET /api/public/n8n/mineiro/inbox?after=0.0` entrega até 100 mensagens e retorna `next_cursor`, `has_more` e `messages`. Reuse o cursor após concluir o processamento. Sem token válido, não há leitura. A rota não escreve no CRM e não dispara nada.
- Só inclui mensagens novas, captadas pelo webhook oficial após a implantação desta ponte. Não importa histórico e não baixa áudio ou fotos. Não expõe cadastro, telefone, dados de pedidos, pagamentos ou credenciais. O próprio texto do cliente pode conter dados pessoais.
- Importe o JSON n8n separadamente e faça um teste manual. Publique apenas uma instância do fluxo, mantendo execuções curtas; o cursor é salvo nas execuções bem-sucedidas do gatilho agendado. Restrinja o acesso ao histórico de execuções e mantenha retenção adequada. É uma ponte de captação de baixo volume, não uma fila com garantia de entrega única para efeitos externos.
- O painel do Lovable precisa apontar as mensagens recebidas para esta cópia do CRM. Uma resposta autenticada vazia não comprova que a Meta está encaminhando mensagens.
