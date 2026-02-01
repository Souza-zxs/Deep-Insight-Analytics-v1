/**
 * Schema do Banco de Dados - Deep Insight
 * 
 * Define a estrutura de todas as tabelas do banco de dados
 * Utiliza Drizzle ORM para type-safety e migrations automáticas
 * 
 * Tabelas principais:
 * - products: Produtos capturados do TikTok Shop
 * - productSnapshots: Histórico temporal de cada produto
 * - productAnalytics: Análises calculadas para cada produto
 * - sellers: Informações dos vendedores
 * - productComparisons: Comparações entre produtos similares
 */

import {
  int,
  varchar,
  text,
  timestamp,
  decimal,
  boolean,
  mysqlTable,
  mysqlEnum,
  index,
  json,
} from "drizzle-orm/mysql-core";

/**
 * Tabela: products
 * 
 * Armazena informações principais dos produtos capturados do TikTok Shop
 * Cada produto é identificado por um externalId único da plataforma
 * 
 * Campos principais:
 * - externalId: ID único do produto no TikTok Shop (ex: "123456789")
 * - title: Título do produto
 * - currentPrice: Preço atual em centavos (ex: 9990 = R$ 99,90)
 * - totalSold: Total de unidades vendidas
 * - rating: Avaliação do produto (0-500 = 0-5.0 estrelas)
 * - trendScore: Score de tendência calculado (0-100)
 * - isHot: Flag indicando se está em alta
 * - rawData: JSON com dados brutos completos do Kalodata
 */
export const products = mysqlTable(
  "products",
  {
    // ID único do banco de dados
    id: varchar("id", { length: 36 }).primaryKey(),
    
    // ID único da plataforma (TikTok Shop)
    externalId: varchar("externalId", { length: 255 }).notNull().unique(),
    
    // Informações básicas do produto
    title: text("title").notNull(),
    description: text("description"),
    category: varchar("category", { length: 255 }),
    subcategory: varchar("subcategory", { length: 255 }),
    
    // Informações de preço (em centavos para evitar problemas de ponto flutuante)
    currentPrice: int("currentPrice").notNull(), // Preço em centavos
    originalPrice: int("originalPrice"), // Preço original antes de desconto
    currency: varchar("currency", { length: 3 }).default("BRL").notNull(),
    
    // URLs e mídia
    imageUrl: text("imageUrl"),
    imageUrls: json("imageUrls"), // Array de URLs de imagens
    productUrl: text("productUrl").notNull(),
    
    // Informações de vendas e popularidade
    totalSold: int("totalSold").default(0).notNull(), // Total de unidades vendidas
    monthlyVolume: int("monthlyVolume").default(0), // Vendas do mês atual
    weeklyVolume: int("weeklyVolume").default(0), // Vendas da semana atual
    
    // Avaliações e feedback
    rating: int("rating"), // Avaliação (0-500 = 0-5.0 estrelas)
    ratingCount: int("ratingCount").default(0), // Número de avaliações
    
    // Informações da loja
    shopId: varchar("shopId", { length: 255 }),
    shopName: varchar("shopName", { length: 255 }).notNull(),
    shopRating: int("shopRating"), // Rating da loja
    
    // Estoque
    stock: int("stock"), // Quantidade em estoque
    isOutOfStock: boolean("isOutOfStock").default(false),
    
    // Análises e scores
    trendScore: int("trendScore").default(0).notNull(), // 0-100
    opportunityScore: int("opportunityScore").default(0).notNull(), // 0-100
    competitionScore: int("competitionScore").default(0).notNull(), // 0-100
    
    // Flags de status
    isHot: boolean("isHot").default(false), // Em tendência?
    isOpportunity: boolean("isOpportunity").default(false), // Oportunidade de compra?
    isSaturated: boolean("isSaturated").default(false), // Nicho saturado?
    isNewProduct: boolean("isNewProduct").default(false), // Produto novo?
    
    // Dados brutos e metadados
    rawData: json("rawData"), // JSON completo do Kalodata
    metadata: json("metadata"), // Metadados adicionais
    
    // Timestamps
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
    lastAnalyzedAt: timestamp("lastAnalyzedAt"),
  },
  // Índices para otimizar queries
  (table) => ({
    externalIdIdx: index("idx_externalId").on(table.externalId),
    categoryIdx: index("idx_category").on(table.category),
    isHotIdx: index("idx_isHot").on(table.isHot),
    isOpportunityIdx: index("idx_isOpportunity").on(table.isOpportunity),
    trendScoreIdx: index("idx_trendScore").on(table.trendScore),
    shopIdIdx: index("idx_shopId").on(table.shopId),
    createdAtIdx: index("idx_createdAt").on(table.createdAt),
  })
);

/**
 * Tabela: productSnapshots
 * 
 * Armazena histórico temporal de cada produto
 * Permite análise de tendências ao longo do tempo
 * 
 * Um novo snapshot é criado a cada coleta de dados
 * Mantém histórico de 90 dias por padrão
 */
export const productSnapshots = mysqlTable(
  "productSnapshots",
  {
    // ID único do snapshot
    id: varchar("id", { length: 36 }).primaryKey(),
    
    // Referência ao produto
    productId: varchar("productId", { length: 36 }).notNull(),
    
    // Dados capturados neste momento
    price: int("price").notNull(), // Preço em centavos
    totalSold: int("totalSold").notNull(), // Total de vendas
    monthlyVolume: int("monthlyVolume").default(0), // Vendas do mês
    weeklyVolume: int("weeklyVolume").default(0), // Vendas da semana
    rating: int("rating"), // Avaliação
    ratingCount: int("ratingCount").default(0), // Número de avaliações
    stock: int("stock"), // Estoque disponível
    
    // Timestamp da captura
    capturedAt: timestamp("capturedAt").defaultNow().notNull(),
  },
  (table) => ({
    productIdIdx: index("idx_snapshot_productId").on(table.productId),
    capturedAtIdx: index("idx_snapshot_capturedAt").on(table.capturedAt),
  })
);

/**
 * Tabela: productAnalytics
 * 
 * Armazena análises calculadas para cada produto
 * Atualizada pelo worker a cada 15 minutos
 * 
 * Contém:
 * - Tendências de preço
 * - Aceleração de vendas
 * - Análise de competição
 * - Recomendações
 */
export const productAnalytics = mysqlTable(
  "productAnalytics",
  {
    // ID único da análise
    id: varchar("id", { length: 36 }).primaryKey(),
    
    // Referência ao produto
    productId: varchar("productId", { length: 36 }).notNull().unique(),
    
    // Tendências de preço (últimos 30 dias)
    priceChangePercent: decimal("priceChangePercent", { precision: 10, scale: 2 }), // % de mudança
    priceAverage30d: int("priceAverage30d"), // Preço médio dos últimos 30 dias
    priceMin30d: int("priceMin30d"), // Preço mínimo dos últimos 30 dias
    priceMax30d: int("priceMax30d"), // Preço máximo dos últimos 30 dias
    
    // Análise de vendas
    salesAcceleration: decimal("salesAcceleration", { precision: 10, scale: 2 }), // % de aceleração
    salesTrend: mysqlEnum("salesTrend", ["ACCELERATING", "STABLE", "DECLINING"]).default("STABLE"),
    avgDailySales: decimal("avgDailySales", { precision: 10, scale: 2 }), // Média de vendas por dia
    
    // Análise de competição
    competitorCount: int("competitorCount").default(0), // Número de concorrentes na categoria
    marketShare: decimal("marketShare", { precision: 10, scale: 2 }), // % de market share
    saturationLevel: mysqlEnum("saturationLevel", ["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
    
    // Análise de oportunidade
    priceOpportunity: mysqlEnum("priceOpportunity", ["OVERPRICED", "FAIR", "UNDERPRICED"]).default("FAIR"),
    demandLevel: mysqlEnum("demandLevel", ["LOW", "MEDIUM", "HIGH", "VERY_HIGH"]).default("MEDIUM"),
    
    // Recomendações
    recommendation: mysqlEnum("recommendation", ["BUY", "HOLD", "SELL", "WATCH"]).default("HOLD"),
    confidenceScore: int("confidenceScore").default(0), // 0-100
    
    // Análise de risco
    riskLevel: mysqlEnum("riskLevel", ["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
    riskFactors: json("riskFactors"), // Array de fatores de risco
    
    // Timestamps
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    productIdIdx: index("idx_analytics_productId").on(table.productId),
  })
);

/**
 * Tabela: sellers
 * 
 * Armazena informações dos vendedores
 * Permite análise de padrões de vendedores
 */
export const sellers = mysqlTable(
  "sellers",
  {
    // ID único do banco
    id: varchar("id", { length: 36 }).primaryKey(),
    
    // ID do vendedor na plataforma
    externalSellerId: varchar("externalSellerId", { length: 255 }).notNull().unique(),
    
    // Informações do vendedor
    name: varchar("name", { length: 255 }).notNull(),
    rating: int("rating"), // Rating do vendedor
    totalProducts: int("totalProducts").default(0), // Total de produtos
    totalSales: int("totalSales").default(0), // Total de vendas
    
    // Análise do vendedor
    averageProductPrice: int("averageProductPrice"), // Preço médio dos produtos
    responseRate: decimal("responseRate", { precision: 5, scale: 2 }), // % de resposta
    
    // Timestamps
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    externalSellerIdIdx: index("idx_seller_externalId").on(table.externalSellerId),
  })
);

/**
 * Tabela: productComparisons
 * 
 * Armazena comparações entre produtos similares
 * Útil para análise de competição
 */
export const productComparisons = mysqlTable(
  "productComparisons",
  {
    // ID único da comparação
    id: varchar("id", { length: 36 }).primaryKey(),
    
    // Produtos sendo comparados
    productId1: varchar("productId1", { length: 36 }).notNull(),
    productId2: varchar("productId2", { length: 36 }).notNull(),
    
    // Dados da comparação
    priceDifference: int("priceDifference"), // Diferença de preço em centavos
    salesDifference: int("salesDifference"), // Diferença de vendas
    ratingDifference: int("ratingDifference"), // Diferença de rating
    
    // Similarity score
    similarityScore: int("similarityScore").default(0), // 0-100
    
    // Timestamps
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    product1Idx: index("idx_comparison_product1").on(table.productId1),
    product2Idx: index("idx_comparison_product2").on(table.productId2),
  })
);

/**
 * Tipos TypeScript inferidos do schema
 * Utilizados em todo o código para type-safety
 */
export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

export type ProductSnapshot = typeof productSnapshots.$inferSelect;
export type InsertProductSnapshot = typeof productSnapshots.$inferInsert;

export type ProductAnalytics = typeof productAnalytics.$inferSelect;
export type InsertProductAnalytics = typeof productAnalytics.$inferInsert;

export type Seller = typeof sellers.$inferSelect;
export type InsertSeller = typeof sellers.$inferInsert;

export type ProductComparison = typeof productComparisons.$inferSelect;
export type InsertProductComparison = typeof productComparisons.$inferInsert;
