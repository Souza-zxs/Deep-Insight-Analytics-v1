/**
 * Validadores de Dados
 * 
 * Define schemas Zod para validação de dados de entrada
 * Garante que os dados do Kalodata estejam no formato correto
 * 
 * Schemas:
 * - KalodataProductSchema: Validação de um produto individual
 * - IngestRequestSchema: Validação de um lote de produtos
 * - ProductFilterSchema: Validação de filtros de busca
 */

import { z } from "zod";

/**
 * Schema para um produto individual do Kalodata
 * 
 * Aceita dados brutos do JSON e valida cada campo
 * Campos marcados com .optional() são opcionais
 */
export const KalodataProductSchema = z.object({
  // IDs e identificadores
  id: z.string().describe("ID único do produto na plataforma"),
  externalId: z.string().optional().describe("ID externo alternativo"),
  
  // Informações básicas
  title: z.string().min(1).describe("Título do produto"),
  description: z.string().optional().describe("Descrição do produto"),
  category: z.string().optional().describe("Categoria do produto"),
  subcategory: z.string().optional().describe("Subcategoria"),
  
  // Preço (pode vir em centavos ou decimal)
  price: z.number().positive().describe("Preço do produto"),
  originalPrice: z.number().positive().optional().describe("Preço original"),
  currency: z.string().optional().default("BRL").describe("Moeda"),
  
  // URLs e mídia
  image: z.string().url().optional().describe("URL da imagem principal"),
  imageUrl: z.string().url().optional().describe("URL da imagem (alternativa)"),
  images: z.array(z.string().url()).optional().describe("Array de URLs de imagens"),
  productUrl: z.string().url().optional().describe("URL do produto"),
  link: z.string().url().optional().describe("Link alternativo"),
  
  // Informações de vendas
  sales: z.number().nonnegative().optional().describe("Total de vendas"),
  sold: z.number().nonnegative().optional().describe("Total vendido"),
  totalSold: z.number().nonnegative().optional().describe("Total vendido (alternativa)"),
  monthlyVolume: z.number().nonnegative().optional().describe("Volume mensal"),
  weeklyVolume: z.number().nonnegative().optional().describe("Volume semanal"),
  
  // Avaliações
  rating: z.number().min(0).max(5).optional().describe("Rating (0-5)"),
  ratingScore: z.number().optional().describe("Score de rating"),
  ratingCount: z.number().nonnegative().optional().describe("Número de avaliações"),
  reviews: z.number().nonnegative().optional().describe("Número de reviews"),
  
  // Informações da loja
  shopId: z.string().optional().describe("ID da loja"),
  shopName: z.string().optional().describe("Nome da loja"),
  shop: z.string().optional().describe("Nome da loja (alternativa)"),
  shopRating: z.number().optional().describe("Rating da loja"),
  
  // Estoque
  stock: z.number().nonnegative().optional().describe("Quantidade em estoque"),
  inventory: z.number().nonnegative().optional().describe("Inventário"),
  available: z.boolean().optional().describe("Disponível?"),
  
  // Metadados adicionais
  tags: z.array(z.string()).optional().describe("Tags do produto"),
  keywords: z.array(z.string()).optional().describe("Palavras-chave"),
  metadata: z.record(z.string(),z.any()).optional().describe("Metadados customizados"),
  
  // Dados brutos (para armazenar JSON completo)
  rawData: z.record(z.string(), z.any()).optional().describe("JSON bruto completo"),
});

/**
 * Tipo TypeScript inferido do schema
 * Usado para type-safety em todo o código
 */
export type KalodataProduct = z.infer<typeof KalodataProductSchema>;

/**
 * Schema para requisição de ingestão em lote
 * 
 * Aceita um array de produtos para serem processados
 */
export const IngestRequestSchema = z.object({
  // Plataforma de origem dos dados
  platform: z.enum(["TIKTOK_SHOP", "KALODATA"]).describe("Plataforma de origem"),
  
  // Array de produtos
  products: z.array(KalodataProductSchema).min(1).max(10000).describe("Array de produtos"),
  
  // Metadados da ingestão
  batchId: z.string().optional().describe("ID do lote"),
  timestamp: z.number().optional().describe("Timestamp da coleta"),
  source: z.string().optional().describe("Fonte dos dados"),
});

/**
 * Tipo TypeScript para requisição de ingestão
 */
export type IngestRequest = z.infer<typeof IngestRequestSchema>;

/**
 * Schema para filtros de busca de produtos
 */
export const ProductFilterSchema = z.object({
  // Filtros de categoria
  category: z.string().optional().describe("Filtrar por categoria"),
  
  // Filtros de preço
  minPrice: z.number().nonnegative().optional().describe("Preço mínimo em centavos"),
  maxPrice: z.number().nonnegative().optional().describe("Preço máximo em centavos"),
  
  // Filtros de avaliação
  minRating: z.number().min(0).max(500).optional().describe("Rating mínimo (0-500)"),
  
  // Filtros de status
  isHot: z.boolean().optional().describe("Apenas produtos em tendência"),
  isOpportunity: z.boolean().optional().describe("Apenas oportunidades"),
  isSaturated: z.boolean().optional().describe("Apenas nichos saturados"),
  
  // Busca por texto
  search: z.string().optional().describe("Buscar por título"),
  
  // Paginação
  limit: z.number().positive().max(1000).optional().default(50).describe("Limite de resultados"),
  offset: z.number().nonnegative().optional().default(0).describe("Offset para paginação"),
  
  // Ordenação
  sortBy: z.enum(["trendScore", "opportunityScore", "price", "sales", "rating"])
    .optional()
    .default("trendScore")
    .describe("Campo para ordenação"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc").describe("Ordem de classificação"),
});

/**
 * Tipo TypeScript para filtros de busca
 */
export type ProductFilter = z.infer<typeof ProductFilterSchema>;

/**
 * Função auxiliar para normalizar dados do Kalodata
 * Converte diferentes formatos de entrada para o formato padrão
 * 
 * @param raw - Dados brutos do Kalodata
 * @returns Dados normalizados
 */
export function normalizeKalodataProduct(raw: any): KalodataProduct {
  // Normaliza preço (pode vir em centavos ou decimal)
  let normalizedPrice = raw.price;
  if (normalizedPrice > 10000) {
    // Se preço é muito grande, provavelmente já está em centavos
    normalizedPrice = Math.round(normalizedPrice);
  } else {
    // Se é um valor decimal, converte para centavos
    normalizedPrice = Math.round(normalizedPrice * 100);
  }

  // Normaliza vendas (pode ter diferentes nomes)
  const totalSold = raw.totalSold || raw.sold || raw.sales || 0;

  // Normaliza rating (pode vir em 0-5 ou 0-500)
  let normalizedRating = raw.rating;
  if (normalizedRating && normalizedRating > 5) {
    // Já está em formato 0-500
    normalizedRating = normalizedRating / 100;
  }

  // Normaliza imagem (pode ter diferentes nomes)
  const imageUrl = raw.imageUrl || raw.image || raw.images?.[0];

  // Normaliza URL do produto
  const productUrl = raw.productUrl || raw.link || raw.url;

  return {
    id: raw.id || raw.externalId,
    externalId: raw.externalId,
    title: raw.title,
    description: raw.description,
    category: raw.category,
    subcategory: raw.subcategory,
    price: normalizedPrice,
    originalPrice: raw.originalPrice,
    currency: raw.currency || "BRL",
    imageUrl,
    images: raw.images,
    productUrl,
    totalSold,
    monthlyVolume: raw.monthlyVolume,
    weeklyVolume: raw.weeklyVolume,
    rating: normalizedRating,
    ratingCount: raw.ratingCount || raw.reviews,
    shopId: raw.shopId,
    shopName: raw.shopName || raw.shop,
    shopRating: raw.shopRating,
    stock: raw.stock || raw.inventory,
    tags: raw.tags,
    keywords: raw.keywords,
    metadata: raw.metadata,
    rawData: raw,
  };
}

/**
 * Função para validar e normalizar um produto
 * 
 * @param raw - Dados brutos do produto
 * @returns Dados validados e normalizados
 * @throws Erro se validação falhar
 */
export function validateAndNormalizeProduct(raw: any): KalodataProduct {
  // Primeiro normaliza
  const normalized = normalizeKalodataProduct(raw);
  
  // Depois valida
  return KalodataProductSchema.parse(normalized);
}

/**
 * Função para validar requisição de ingestão
 * 
 * @param data - Dados da requisição
 * @returns Dados validados
 * @throws Erro se validação falhar
 */
export function validateIngestRequest(data: any): IngestRequest {
  return IngestRequestSchema.parse(data);
}

/**
 * Função para validar filtros de busca
 * 
 * @param filters - Filtros a validar
 * @returns Filtros validados
 * @throws Erro se validação falhar
 */
export function validateProductFilters(filters: any): ProductFilter {
  return ProductFilterSchema.parse(filters);
}
