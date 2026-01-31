# Deep Insight - Plataforma de Análise de Produtos TikTok Shop

**Deep Insight** é uma plataforma backend profissional para análise inteligente de produtos do TikTok Shop, funcionando como uma ponte entre estoque e venda. Utiliza dados capturados do TiktokShop para gerar análises avançadas, com algoritmos de tendência, oportunidade e risco.

## 📋 Visão Geral

Deep Insight coleta dados de produtos do TikTok Shop e fornece análises profundas, incluindo:

- **Trend Score (0-100)**: Detecta produtos em tendência baseado em aceleração de vendas
- **Opportunity Score (0-100)**: Identifica oportunidades de compra analisando preço e demanda
- **Competition Score (0-100)**: Analisa saturação de nicho e competição
- **Análise de Riscos**: Identifica fatores de risco potenciais
- **Recomendações**: Gera recomendações de ação (BUY, HOLD, SELL, WATCH)
- **Histórico Temporal**: Mantém 90 dias de histórico para análise de tendências

## 🏗️ Arquitetura

```
Dados do tiktokshop (JSON)
    ↓
Validação & Normalização (Zod)
    ↓
Banco de Dados (MySQL/TiDB)
    ├─ Products (dados principais)
    ├─ ProductSnapshots (histórico)
    ├─ ProductAnalytics (análises)
    ├─ Sellers (vendedores)
    └─ ProductComparisons (comparações)
    ↓
Engine de Análises
    ├─ Trend Score
    ├─ Opportunity Score
    ├─ Competition Score
    └─ Risk Analysis
    ↓
APIs tRPC
    ├─ Ingestão
    ├─ Consulta
    ├─ Análises
    └─ Histórico
```

## 🚀 Quick Start

### 1. Instalação

```bash
# Entrar no diretório
cd backend

# Instalar dependências
pnpm install

# Configurar variáveis de ambiente
export DATABASE_URL="mysql://user:password@localhost/deep_insight"
export NODE_ENV="development"
export PORT="3000"
```

### 2. Configurar Banco de Dados

```bash
# Criar migrations
pnpm db:push

# (Opcional) Abrir Drizzle Studio
pnpm db:studio
```

### 3. Iniciar o Servidor

```bash
# Modo desenvolvimento
pnpm dev

# Modo produção
pnpm build
pnpm start
```

### 4. Iniciar o Worker (opcional)

Em outro terminal:

```bash
# Modo desenvolvimento
pnpm worker

# Uma única execução
pnpm worker:once
```

## 📊 Endpoints Disponíveis

### Ingestão de Dados

**POST** `/api/trpc/products.ingest`
- Ingere dados do Kalodata em lote
- Cria/atualiza produtos automaticamente
- Registra snapshots para histórico

```bash
curl -X POST http://localhost:3000/api/trpc/products.ingest \
  -H "Content-Type: application/json" \
  -d '{
    "jsonData": "{\"success\":true,\"data\":[...]}",
    "batchId": "batch-001"
  }'
```

### Consulta de Produtos

**GET** `/api/trpc/products.list`
- Lista produtos com filtros avançados
- Suporta paginação e ordenação

```bash
# Produtos em tendência
curl "http://localhost:3000/api/trpc/products.list?input=%7B%22isHot%22:true%7D"

# Oportunidades de compra
curl "http://localhost:3000/api/trpc/products.list?input=%7B%22isOpportunity%22:true%7D"

# Filtro por preço
curl "http://localhost:3000/api/trpc/products.list?input=%7B%22minPrice%22:1000,%22maxPrice%22:10000%7D"
```

### Detalhes do Produto

**GET** `/api/trpc/products.detail`
- Retorna dados completos do produto
- Inclui análise e histórico

```bash
curl "http://localhost:3000/api/trpc/products.detail?input=%7B%22id%22:%22uuid-123%22%7D"
```

### Histórico de Preços

**GET** `/api/trpc/products.history`
- Retorna snapshots históricos
- Útil para gráficos de evolução

```bash
curl "http://localhost:3000/api/trpc/products.history?input=%7B%22id%22:%22uuid-123%22,%22days%22:30%7D"
```

### Análise Completa

**GET** `/api/trpc/products.analyze`
- Executa análise completa de um produto
- Calcula todos os scores

```bash
curl "http://localhost:3000/api/trpc/products.analyze?input=%7B%22id%22:%22uuid-123%22%7D"
```

### Estatísticas Gerais

**GET** `/api/trpc/products.stats`
- Retorna estatísticas agregadas
- Total de produtos, tendências, oportunidades

```bash
curl "http://localhost:3000/api/trpc/products.stats"
```

### Health Check

**GET** `/health`
- Verifica se o servidor está rodando

```bash
curl "http://localhost:3000/health"
```

## 🔄 Fluxo de Ingestão

### 1. Capturar dados do Kalodata

```json
{
  "success": true,
  "data": [
    {
      "id": "1731763206746768602",
      "product_title": "Pro3Magnésio - L-Treonina, Quelato e Dimalato - 60 Cápsulas",
      "product_rating": 4.7,
      "sale": 77215,
      "unit_price": "R$29.39",
      "min_real_price": "R$44.98",
      "max_real_price": "R$458.77",
      "revenue": "R$2.27m",
      "revenue_trend": [557302.0, 729526.0, ...],
      "creator_num": 4391,
      "creator_conversion_ratio": 0.48348895468002734,
      "commission_rate": "10%",
      "revenue_grouping_rate": "18.7%",
      "launch_date": "2025-07-15",
      "delivery_type": "local",
      "is_full_service": 0,
      "is_tokopedia": 0,
      "is_overseas": 0,
      "pri_cate_id": 700645,
      "sec_cate_id": 700646,
      "ter_cate_id": 700650,
      "gmv_A": 2.342313149399342E7,
      "gmv_B": 1.9736609156142835E7
    }
  ]
}
```

### 2. Enviar para Deep Insight

```bash
curl -X POST http://localhost:3000/api/trpc/products.ingest \
  -H "Content-Type: application/json" \
  -d '{"jsonData": "...", "batchId": "batch-001"}'
```

### 3. Sistema processa automaticamente

- ✅ Valida dados com Zod
- ✅ Normaliza preços, taxas, ratings
- ✅ Cria/atualiza produtos
- ✅ Registra snapshots
- ✅ Retorna resultado

### 4. Worker atualiza análises (a cada 15 min)

- ✅ Calcula Trend Score
- ✅ Calcula Opportunity Score
- ✅ Calcula Competition Score
- ✅ Atualiza flags (isHot, isOpportunity)
- ✅ Registra análises completas

## 📈 Algoritmos de Análise

### Trend Score (0-100)

Detecta produtos em tendência analisando aceleração de vendas.

**Fórmula:**
```
Se aceleração > 50%: score = 50 + (aceleração / 2)
Se aceleração > 20%: score = 30 + aceleração
Se aceleração > 0%:  score = aceleração * 2
```

**Exemplo:**
- Vendas 7 dias atrás: 100
- Vendas hoje: 150
- Aceleração: 50%
- **Trend Score: 75** ✓

### Opportunity Score (0-100)

Identifica oportunidades de compra analisando preço, demanda e rating.

**Critérios:**
1. Preço abaixo da média (-10%) → +40 pontos
2. Demanda alta (>50 vendas/dia) → +30-40 pontos
3. Rating bom (>4.0 estrelas) → +20 pontos

### Competition Score (0-100)

Analisa saturação do nicho baseado em competidores.

**Saturation Levels:**
- LOW: < 5 competidores
- MEDIUM: 5-20 competidores
- HIGH: > 20 competidores

### Recomendações

- **BUY**: Preço baixo + demanda alta + rating bom
- **HOLD**: Oportunidade moderada
- **SELL**: Preço alto ou demanda baixa
- **WATCH**: Monitorar antes de decidir

## 🔧 Desenvolvimento

### Adicionar Nova Análise

```typescript
// src/services/analyzer.ts
export async function myCustomAnalysis(
  productId: string,
  product: Product
): Promise<CustomAnalysisResult> {
  // Implementar análise
}
```

### Adicionar Novo Validador

```typescript
// src/validators/custom.ts
export const MySchema = z.object({
  // Definir schema
});
```

### Adicionar Novo Endpoint

```typescript
// src/routers/products.ts
export const productsRouter = router({
  myEndpoint: publicProcedure
    .input(z.object({ /* ... */ }))
    .query(async ({ input }) => {
      // Implementar endpoint
    }),
});
```

## 📚 Documentação

- **KALODATA_STRUCTURE.md** - Estrutura completa do JSON do Kalodata
- **EXAMPLES.md** - Exemplos de uso de todos os endpoints
- **Código comentado** - Todos os arquivos TypeScript têm comentários detalhados

## 🔐 Segurança

- ✅ Validação completa com Zod
- ✅ Type-safety com TypeScript
- ✅ SQL injection prevention via Drizzle ORM
- ✅ Dados brutos armazenados como JSON para auditoria

## 📈 Performance

### Escalabilidade

- Otimizado para **milhares de produtos**
- Processamento em batch (até 10.000 produtos)
- Histórico temporal de 90 dias
- Índices em campos críticos

### Métricas Esperadas

- Ingestão: ~100ms por produto
- Query de lista: <100ms para 50 produtos
- Análise: ~500ms por produto
- Worker: ~5-10 segundos para 100 produtos

## 🚀 Deployment

### Docker

```dockerfile
FROM node:22-alpine

WORKDIR /app

COPY package.json pnpm-lock.yaml ./
RUN npm install -g pnpm && pnpm install

COPY . .

RUN pnpm build

EXPOSE 3000

CMD ["pnpm", "start"]
```

### Railway/Render

1. Conectar repositório GitHub
2. Definir variáveis de ambiente:
   - `DATABASE_URL`: URL do banco MySQL
   - `NODE_ENV`: production
   - `PORT`: 3000
3. Deploy automático

### Variáveis de Ambiente

```bash
# Banco de dados
DATABASE_URL=mysql://user:password@host:3306/deep_insight

# Servidor
NODE_ENV=production
PORT=3000

# Logging
LOG_LEVEL=info
```

## 📞 Suporte

Para dúvidas sobre o código, consulte:

1. **Comentários no código** - Cada arquivo tem documentação completa
2. **EXAMPLES.md** - Exemplos práticos de uso
3. **KALODATA_STRUCTURE.md** - Estrutura de dados do Kalodata
4. **README.md** - Este arquivo

## 📝 Licença

MIT

---

**Deep Insight** - Análise Inteligente de Produtos TikTok Shop
#   D e e p - I n s i g h t - A n a l y t i c s - v 1  
 