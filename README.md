# MockupPro - Gerador de Mockups de Uniformes

Sistema profissional para geração automática de mockups de camisetas e uniformes.

## 🚀 Instalação Rápida

```bash
# 1. Extraia os arquivos em /root/mockup-api
unzip mockup-api-v2.zip -d /root/

# 2. Entre na pasta
cd /root/mockup-api-v2

# 3. Inicie com Docker
docker compose up -d --build

# 4. Acesse
# Cliente: http://SEU_IP:8080
# Admin:   http://SEU_IP:8080/admin
```

## 📁 Estrutura

```
mockup-api-v2/
├── server.js           # API principal
├── public/
│   ├── index.html      # Interface do CLIENTE (bonita!)
│   └── admin.html      # Interface de CALIBRAÇÃO
├── config/             # Configurações salvas
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## 🎯 Funcionalidades

### Interface do Cliente (/)
- ✅ Seleção visual de modelos
- ✅ Upload de logo com drag & drop
- ✅ Escolha de posições (peito, costas, barriga, manga)
- ✅ Ajuste de tamanho do logo
- ✅ Texto personalizado na manga
- ✅ Preview em tempo real
- ✅ Download do mockup gerado
- ✅ Design moderno e responsivo

### Interface Admin (/admin)
- ✅ Calibração de posições
- ✅ Configuração por vista (frente, costas, laterais)
- ✅ Preview com logo real
- ✅ Marcadores visuais
- ✅ Export/Import de configurações

## 🔧 API Endpoints

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | /api/mockups | Lista modelos disponíveis |
| GET | /api/config | Retorna configurações |
| POST | /api/compose | Gera mockup final |
| POST | /api/config/posicao | Salva posição |
| POST | /api/preview | Gera preview |
| POST | /api/config/reset | Reseta configurações |

## 📝 Exemplo de Uso da API

```javascript
// Gerar mockup
fetch('/api/compose', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    mockup_url: 'https://supabase.../mockup.jpg',
    logo_url: 'data:image/png;base64,...',
    tipo_manga: 'curta',
    config: {
      logo_peito: { enabled: true, posicao: 'esquerdo', tamanho: 3 },
      logo_costas: { enabled: true, posicao: 'grande', tamanho: 3 },
      logo_barriga: { enabled: false, tamanho: 3 },
      texto_manga: { enabled: true, texto: 'EMPRESA', cor: '#FFFFFF' }
    }
  })
})
```

## 🎨 Nomenclatura dos Mockups

O sistema detecta automaticamente o tipo de manga pelo nome do arquivo:
- `modelo.jpg` → Manga Curta (padrão)
- `modelo-m1.jpg` → Manga Curta
- `modelo-m2.jpg` → Manga Longa
- `modelo-m0.jpg` → Sem Manga

## 📱 Responsivo

A interface se adapta a diferentes tamanhos de tela:
- Desktop: Layout em duas colunas
- Tablet: Layout adaptado
- Mobile: Layout em coluna única

## 🔒 Segurança

- CORS configurado
- Limite de upload: 50MB
- Sanitização de inputs

## 📞 Suporte

Desenvolvido para SpaceTech
