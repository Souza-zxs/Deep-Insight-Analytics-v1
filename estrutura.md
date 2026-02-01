# Estrutura do JSON do Kalodata

## Resposta Principal

```json
//{
  //"success": boolean,
  //"data": [Product[], ...],
  //"message": null | string,
  //"cached": boolean,
  //"code": null | string
//} 
```

## Estrutura de um Produto

```json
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
```

## Mapeamento de Campos

| Campo Kalodata | Tipo | Descrição | Mapeamento |
|---|---|---|---|
| `id` | STRING | ID único do produto | `externalId` |
| `product_title` | STRING | Título do produto | `title` |
| `product_rating` | FLOAT | Rating (0-5) | `rating` |
| `sale` | INT | Total de vendas | `totalSold` |
| `unit_price` | STRING | Preço unitário (ex: "R$29.39") | `currentPrice` |
| `min_real_price` | STRING | Preço mínimo | `minPrice` |
| `max_real_price` | STRING | Preço máximo | `maxPrice` |
| `revenue` | STRING | Receita total (ex: "R$2.27m") | `revenue` |
| `revenue_trend` | FLOAT[] | Array com receita dos últimos 30 dias | `revenueTrend` |
| `creator_num` | INT | Número de criadores | `creatorCount` |
| `creator_conversion_ratio` | FLOAT | Taxa de conversão de criadores | `creatorConversionRatio` |
| `commission_rate` | STRING | Taxa de comissão (ex: "10%") | `commissionRate` |
| `revenue_grouping_rate` | STRING | Taxa de agrupamento de receita | `revenueGroupingRate` |
| `launch_date` | STRING | Data de lançamento (YYYY-MM-DD) | `launchDate` |
| `delivery_type` | STRING | Tipo de entrega (local/international) | `deliveryType` |
| `is_full_service` | INT | É serviço completo? (0/1) | `isFullService` |
| `is_tokopedia` | INT | É Tokopedia? (0/1) | `isTokopedia` |
| `is_overseas` | INT | É internacional? (0/1) | `isOverseas` |
| `pri_cate_id` | INT | ID categoria primária | `primaryCategoryId` |
| `sec_cate_id` | INT | ID categoria secundária | `secondaryCategoryId` |
| `ter_cate_id` | INT | ID categoria terciária | `tertiaryCategoryId` |
| `gmv_A` | FLOAT | GMV A (Gross Merchandise Value) | `gmvA` |
| `gmv_B` | FLOAT | GMV B | `gmvB` |

## Conversões Necessárias

### Preço
- **Entrada**: String com formato "R$29.39"
- **Saída**: INT em centavos (2939)
- **Conversão**: `parseFloat(price.replace("R$", "")) * 100`

### Receita
- **Entrada**: String com formato "R$2.27m"
- **Saída**: INT em centavos
- **Conversão**: 
  ```typescript
  const revenue = "R$2.27m";
  const value = parseFloat(revenue.replace("R$", "").replace("m", "")) * 1000000 * 100;
  ```

### Taxa (%)
- **Entrada**: String com formato "18.7%"
- **Saída**: FLOAT
- **Conversão**: `parseFloat(rate.replace("%", ""))`

### Rating
- **Entrada**: FLOAT (0-5)
- **Saída**: INT (0-500)
- **Conversão**: `rating * 100`

### Data
- **Entrada**: String (YYYY-MM-DD)
- **Saída**: TIMESTAMP
- **Conversão**: `new Date(launchDate)`

## Campos Calculados

### Revenue Trend Array
- Array com 30 valores (últimos 30 dias)
- Cada valor é a receita daquele dia
- Pode ser usado para calcular tendências

### Análises Derivadas
- **Daily Average Revenue**: `sum(revenue_trend) / 30`
- **Sales Acceleration**: `(recent_sales - old_sales) / old_sales * 100`
- **Revenue Acceleration**: `(recent_revenue - old_revenue) / old_revenue * 100`

## Exemplo de Produto Normalizado

```typescript
{
  externalId: "1731763206746768602",
  title: "Pro3Magnésio - L-Treonina, Quelato e Dimalato - 60 Cápsulas",
  currentPrice: 2939, // em centavos
  minPrice: 4498,
  maxPrice: 45877,
  totalSold: 77215,
  rating: 470, // 4.7 * 100
  revenue: 227000000, // em centavos
  revenueTrend: [557302, 729526, ...],
  creatorCount: 4391,
  creatorConversionRatio: 0.48348895468002734,
  commissionRate: 10,
  revenueGroupingRate: 18.7,
  launchDate: new Date("2025-07-15"),
  deliveryType: "local",
  isFullService: false,
  isTokopedia: false,
  isOverseas: false,
  primaryCategoryId: 700645,
  secondaryCategoryId: 700646,
  tertiaryCategoryId: 700650,
  gmvA: 23423131.49,
  gmvB: 19736609.16,
}
```

## Notas Importantes

1. **Preços em String**: Todos os preços vêm como strings formatadas em Real (R$)
2. **Valores em Notação Científica**: GMV vem em notação científica (ex: 2.342313149399342E7)
3. **Revenue Trend**: Array com 30 elementos, útil para análise de tendências
4. **Categorias**: Existem 3 níveis de categorias (primária, secundária, terciária)
5. **Flags Booleanas**: Vêm como INT (0/1), precisam ser convertidas para boolean
6. **Dados Históricos**: Revenue trend permite análise de 30 dias de histórico
